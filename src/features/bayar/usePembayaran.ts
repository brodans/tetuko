import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../../components/ui/Toast';
import { aktifkanLangganan } from '../../lib/aktivasiLangganan';
import { APP_NAME } from '../../lib/envConfig';
import {
  idTagihan,
  isiPesanWa,
  tautanWa,
  type DokumenTagihan,
  type MetodePembayaran,
  type PaketLangganan,
  type PengaturanBilling,
  type RekeningBank,
  type RingkasanLangganan,
} from '../../lib/langganan';
import {
  buatTransaksi,
  cekMidtransServer,
  midtransTersedia,
  muatSnap,
} from '../../lib/midtrans';
import { qrisDinamis } from '../../lib/qris';
import { formatTanggalLokal, formatTanggalWaktuLokal } from '../../lib/tanggal';

export { TombolKonfirmasiWa } from './TombolKonfirmasiWa';

/** Langkah di dalam dialog pembayaran. */
type Langkah =
  'pilih-paket' | 'pilih-metode' | 'qris' | 'transfer' | 'menunggu' | 'selesai';

export interface BayarProps {
  ringkasan: RingkasanLangganan | null;

  pengaturan: PengaturanBilling;

  paket: PaketLangganan[];

  /**
   * `orderId` tagihan yang **sudah ada** dan harus diselesaikan.
   *
   * Aturan server: satu akun hanya boleh punya satu tagihan `menunggu`. Kalau
   * tagihan itu ada, `GerbangLangganan` menawarkannya untuk dilanjutkan, dan
   * objek ini meneruskan `orderId`-nya ke sini.
   *
   * Dengan `orderId` ini, `mulai()` **tidak** membuat dokumen baru — ia melompat
   * langsung ke QR/instruksi transfer untuk tagihan yang sama. Tanpa ini,
   * menekan "Lanjutkan Pembayaran" akan ditolak server dengan 409, dan
   * pengguna terjebak persis di keadaan yang seharusnya kita perbaiki.
   */
  lanjutkanOrderId?: string | null;

  /**
   * Tagihan milik pemanggil, terbaru dulu.
   *
   * Dipakai untuk mengambil **nominal** tagihan yang sedang dilanjutkan. Sumber
   * itu penting: `qrisDinamis()` mengunci nominal ke dalam QR, jadi kalau
   * nominal dihitung ulang dari harga paket saat ini sementara tagihannya dibuat
   * dengan harga lama, QR-nya tidak cocok dengan tagihan dan verifikasi
   * pembayaran gagal jauh setelah pengguna transfer.
   */
  tagihan: DokumenTagihan[];

  /**
   * Paket yang harus langsung terpilih saat dialog dibuka.
   *
   * Kalau diisi, dialog **tidak** membuka langkah "pilih paket" — ia langsung ke
   * "pilih metode" untuk paket ini. Dipakai `GerbangLangganan` untuk dua hal:
   *
   * 1. **Kartu paket yang diklik** di layar gerbang. Di situ paketnya sudah
   *    dipilih oleh orang itu; memintanya memilih ulang adalah pekerjaan
   *    sia-sia. Kalau tidak, "pilih paket" jadi langkah pertama **setiap kali**,
   *    bukan hanya dari tombol atas.
   * 2. **Tagihan yang sudah ada** (`lanjutkanOrderId`), yang paketnya diketahui
   *    dari dokumen tagihan — bukan dari kartu mana pun yang diklik.
   *
   * `null` = mulai dari "pilih paket". Hanya itu yang benar untuk tombol
   * "Lakukan Pembayaran" di atas, karena di titik itu memang belum ada paket
   * yang dipilih.
   */
  paketTerpilihAwal?: string | null;

  onClose: () => void;

  onSelesai: () => Promise<void>;

  /**
   * Dipanggil setelah server menerima permintaan aktivasi manual.
   *
   * Gerbang memakainya untuk masuk ke layar "Mohon Tunggu" — dialog ini
   * lalu ditutup, jadi tidak ada tombol yang bisa ditekan selama masa
   * tunggu.
   */
  onTungguVerifikasi: (info: {
    username: string;
    orderId: string;
    paket: string;
    nominal: number;
  }) => void;
}

/** Ambil token Snap untuk satu transaksi. */
async function snapToken(
  orderId: string,
  nominal: number,
  labelPaket: string,
  username: string,
): Promise<string> {
  const hasil = await buatTransaksi({
    transaction_details: {
      order_id: orderId,
      gross_amount: nominal,
    },
    item_details: [
      { price: nominal, quantity: 1, name: `${APP_NAME} — ${labelPaket}` },
    ],
    customer_details: { first_name: username },
    enabled_payments: ['other_qris'],
  });
  const token = (hasil as Record<string, unknown>).token;
  if (typeof token !== 'string' || !token) {
    throw new Error('Token Midtrans tidak diterima. Hubungi administrator.');
  }
  return token;
}

/** Alur pembayaran: paket, metode, QRIS atau transfer, selesai. */
export function usePembayaran({
  ringkasan,
  pengaturan,
  paket,
  lanjutkanOrderId,
  tagihan,
  paketTerpilihAwal,
  onClose,
  onSelesai,
  onTungguVerifikasi,
}: BayarProps) {
  const toast = useToast();
  const [langkah, setLangkah] = useState<Langkah>('pilih-paket');
  const [terpilih, setTerpilih] = useState<PaketLangganan | null>(null);
  const [orderId, setOrderId] = useState('');
  const [tagihanLokal, setTagihanLokal] = useState<{
    orderId: string;
    paketId: string;
  } | null>(null);
  const [qrTeks, setQrTeks] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [rekening, setRekening] = useState<RekeningBank | null>(null);
  const [bekerja, setBekerja] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const mulaiBerjalan = useRef(false);
  const aktivasiBerjalan = useRef(false);
  const [masaAkhir, setMasaAkhir] = useState('');
  const [perbesar, setPerbesar] = useState(false);
  const [perluCekMidtrans, setPerluCekMidtrans] = useState(false);
  const snapAktifRef = useRef(false);

  // Midtrans baru dinyatakan siap setelah key klien dan server sama-sama terverifikasi.
  const [midtransAda, setMidtransAda] = useState<boolean | null>(null);

  useEffect(() => {
    if (!pengaturan.midtransAktif) {
      setMidtransAda(false);
      return;
    }
    setMidtransAda(null);
    let hidup = true;
    void cekMidtransServer().then((ada) => {
      if (hidup) setMidtransAda(ada && midtransTersedia());
    });
    return () => {
      hidup = false;
    };
  }, [pengaturan.midtransAktif]);

  /*
   * Reset saat dibuka — state di atas bertahan antar pembukaan modal.
   *
   * ⚠️ Ketergantungannya `ringkasan?.username`, **bukan** objek `ringkasan`.
   *
   * Semula dependensinya objek itu. `GerbangLangganan` membangun ringkasan
   * baru di setiap `muat()` (`ringkasanLangganan(...)` selalu mengembalikan
   * objek baru), dan `muat()` dipanggil lagi setiap kali pengguna menekan
   * "Cek lagi" atau menyelesaikan pembayaran. Setiap pemanggilan itu berarti
   * objek baru dengan isi yang belum tentu berbeda — dan efek ini langsung
   * mengosongkan seluruh isian: paket yang sudah dipilih, `orderId` yang
   * sudah dibuat, QR yang sudah dirender, rekening yang sudah disalin.
   *
   * Yang dimaksud justru satu hal saja: "mulai dari nol untuk akun ini".
   * Jadi kuncinya nama akun. Perubahan akun = form baru; pemuatan ulang
   * untuk akun yang sama = hasil yang sama, tidak ada yang perlu di-reset.
   */
  const usernameRingkasan = ringkasan?.username ?? '';
  useEffect(() => {
    if (!usernameRingkasan) return;
    setLangkah('pilih-paket');
    setTerpilih(null);
    setOrderId('');
    setTagihanLokal(null);
    setQrTeks('');
    setQrDataUrl(null);
    setRekening(null);
    setGalat(null);
    setMasaAkhir('');
    setPerbesar(false);
    setPerluCekMidtrans(false);
    setBekerja(false);
  }, [usernameRingkasan]);

  /**
   * Buka langsung di "pilih metode" kalau paketnya sudah diketahui.
   *
   * Berjalan **setiap** dialog dibuka (kuncinya `terbuka`), bukan hanya saat
   * akun berubah. Ini penting karena efek reset di atas tidak ikut berjalan
   * lagi pada pembukaan kedua untuk akun yang sama — tanpa efek ini, menutup
   * lalu membuka dialog akan kembali ke "pilih paket" dan mengabaikan paket
   * yang tadi diklik.
   *
   * Urutannya penting: efek reset (`usernameRingkasan`) didaftarkan lebih dulu,
   * jadi efek ini berjalan sesudahnya dan boleh menimpanya.
   */
  const terbuka = Boolean(ringkasan);
  useEffect(() => {
    if (!terbuka) return;

    /*
     * Dua sumber paket, dan urutannya penting: tagihan yang sedang
     * dilanjutkan menang. Kalau kartu paket diklik **sambil** ada tagihan
     * `menunggu`, yang dibayar harus tagihan itu — bukan paket baru. Membuat
     * tagihan kedua pasti ditolak server, jadi tanpa ini dialognya akan
     * terlihat seperti bekerja lalu gagal di langkah terakhir.
     */
    const idPaket = lanjutkanOrderId
      ? tagihan.find((item) => item.orderId === lanjutkanOrderId)?.paketId
      : paketTerpilihAwal;

    if (!idPaket) return;
    const paketFound = paket.find((item) => item.id === idPaket);
    if (!paketFound) {
      /*
       * Paket tagihan sudah tidak dijual (dihapus dari pengaturan, atau
       * dinonaktifkan). Menampilkan "pilih paket" di sini akan berakhir dengan
       * tagihan tetap menggantung dan tidak ada jalan keluar — jadi pengguna
       * dikasih tahu untuk membatalkan dulu.
       */
      setLangkah('pilih-paket');
      setGalat(
        'Paket pada tagihan ini sudah tidak tersedia, jadi tidak bisa dilanjutkan. ' +
          'Batalkan tagihannya dulu, lalu pilih paket yang lain.',
      );
      return;
    }
    setTerpilih(paketFound);
    setLangkah('pilih-metode');
  }, [terbuka, paketTerpilihAwal, lanjutkanOrderId, tagihan, paket]);

  /**
   * Metode yang benar-benar bisa dipakai.
   *
   * Disaring dari konfigurasi, bukan hanya dari `metodeAktif`: QRIS tanpa
   * string, transfer tanpa rekening, dan Midtrans tanpa server key
   * semuanya tidak bisa dipakai — menampilkannya hanya menghasilkan error
   * setelah pengguna memilih.
   */
  const metodeTersedia = useMemo(() => {
    const daftar: MetodePembayaran[] = [];
    if (pengaturan.metodeAktif.includes('qris') && pengaturan.qrisStatis.trim())
      daftar.push('qris');
    if (
      pengaturan.midtransAktif &&
      pengaturan.metodeAktif.includes('qris_midtrans') &&
      midtransAda === true
    ) {
      daftar.push('qris_midtrans');
    }
    const rekAktif = pengaturan.rekening.filter(
      (item) => item.aktif && item.nomorRekening.trim(),
    );
    if (pengaturan.metodeAktif.includes('transfer') && rekAktif.length > 0)
      daftar.push('transfer');
    return daftar;
  }, [pengaturan, midtransAda]);
  const memeriksaMidtrans = pengaturan.midtransAktif && midtransAda === null;

  /** Buat tagihan, lalu siapkan QR atau instruksi transfer. */
  const mulai = useCallback(
    async (paketDipilih: PaketLangganan, metode: MetodePembayaran) => {
      if (!ringkasan || mulaiBerjalan.current) return;
      mulaiBerjalan.current = true;
      setBekerja(true);
      setGalat(null);
      const tagihanLokalPaket =
        tagihanLokal?.paketId === paketDipilih.id ? tagihanLokal : null;

      /*
       * Melanjutkan tagihan yang sudah ada: jangan buat dokumen baru.
       *
       * Server menolak pembuatan tagihan kedua dengan 409, jadi memanggil
       * `buatTagihan` di sini akan berakhir dengan error — dan tombol
       * "Lanjutkan Pembayaran" menjadi tidak berguna. `idTagihan()` di atas
       * hanya dipakai untuk tagihan baru; saat melanjutkan, `orderId` milik
       * dokumen yang sudah ada yang dipakai.
       */
      const idLanjut = lanjutkanOrderId?.trim() || null;
      const id =
        idLanjut ?? tagihanLokalPaket?.orderId ?? idTagihan(paketDipilih.id);
      setOrderId(id);

      try {
        /*
         * Impor dinamis: `langgananFirestore` menarik SDK Firestore
         * (140 kB gzip). Modul ini diimpor secara statis oleh
         * `GerbangLangganan`, yang ada di jalur muat awal — jadi impor statis
         * di sini akan menarik SDK itu ke bundle awal dan memperlambat halaman
         * login untuk semua orang, termasuk yang langganannya masih aktif.
         *
         * `buatTagihan` baru dibutuhkan setelah orang menekan tombol bayar,
         * jadi di situ pula modulnya baru diunduh.
         *
         * ⚠️ Sekarang dari `akunFirestore`, bukan `langgananFirestore`:
         * penulisan tagihan harus lewat server, karena `jatim_tagihan` ditutup
         * untuk tulis klien. Lihat catatan panjang di kepala
         * `lib/langgananFirestore.ts`.
         */
        /*
         * Saat melanjutkan, nominal dan paket diambil dari **dokumen tagihan
         * yang sudah ada**, bukan dari paket yang dipilih di dialog.
         *
         * Kenapa: `qrisDinamis()` mengunci nominal ke dalam QR. Kalau nominal
         * dihitung ulang dari harga paket saat ini sementara tagihan lama
         * dibuat dengan harga lama, QR-nya jadi tidak cocok dengan tagihan —
         * dan verifikasi pembayaran akan gagal jauh setelah pengguna
         * transfer. Worst case: harga naik di tengah.
         */
        const idPakai = idLanjut ?? id;

        if (idLanjut) {
          const lanjut = tagihan.find((item) => item.orderId === idLanjut);
          const nominalLanjut = Number(lanjut?.nominal);
          if (
            lanjutkanOrderId &&
            Number.isFinite(nominalLanjut) &&
            nominalLanjut > 0
          ) {
            if (metode === 'qris') {
              setQrTeks(
                qrisDinamis(pengaturan.qrisStatis, { nominal: nominalLanjut }),
              );
              setLangkah('qris');
            } else if (metode === 'transfer') {
              const rekAktif = pengaturan.rekening.filter(
                (item) => item.aktif && item.nomorRekening.trim(),
              );
              setRekening(rekAktif[0] ?? null);
              setLangkah('transfer');
            } else {
              setPerluCekMidtrans(true);
              const hasil = await terapkan(
                idPakai,
                paketDipilih,
                'qris_midtrans',
              );
              if (hasil.ok) {
                selesaikanLangganan(hasil.masaAkhir);
              } else {
                setGalat(hasil.pesan);
              }
            }
            return;
          }
        }

        const { buatTagihan } = await import('../../lib/langgananFirestore');
        if (!tagihanLokalPaket) {
          await buatTagihan({
            orderId: id,
            username: ringkasan.username,
            usernameLabel:
              (ringkasan as any).usernameLabel || ringkasan.username,
            paketId: paketDipilih.id,
            paketLabel: paketDipilih.label,
            nominal: paketDipilih.harga,
            durasi: paketDipilih.durasi,
            satuan: paketDipilih.satuan,
            metode,
          });
          setTagihanLokal({ orderId: id, paketId: paketDipilih.id });
        }

        if (metode === 'qris') {
          // QRIS statis → dinamis. Nominal terkunci di dalam QR, jadi
          // pengguna tidak bisa membayar kurang dari yang ditagih.
          setQrTeks(
            qrisDinamis(pengaturan.qrisStatis, { nominal: paketDipilih.harga }),
          );
          setLangkah('qris');
        } else if (metode === 'transfer') {
          const rekAktif = pengaturan.rekening.filter(
            (item) => item.aktif && item.nomorRekening.trim(),
          );
          setRekening(rekAktif[0] ?? null);
          setLangkah('transfer');
        } else {
          await jalankanSnap(id, paketDipilih, metode);
        }
      } catch (err: any) {
        setGalat(err?.message ?? 'Gagal menyiapkan pembayaran.');
        setLangkah('pilih-paket');
      } finally {
        mulaiBerjalan.current = false;
        setBekerja(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ringkasan, pengaturan, lanjutkanOrderId, tagihan, tagihanLokal],
  );

  /**
   * Buka Midtrans Snap lalu tunggu callback-nya.
   *
   * Snap hanya mendukung satu popup aktif; membuka yang kedua tanpa
   * menunggu yang pertama membuat keduanya tidak bisa dipakai.
   */
  const jalankanSnap = async (
    id: string,
    paketDipilih: PaketLangganan,
    metode: MetodePembayaran,
  ) => {
    if (snapAktifRef.current) {
      setGalat(
        'Jendela Midtrans masih terbuka. Tutup dulu sebelum membuka lagi.',
      );
      setLangkah('pilih-paket');
      return;
    }
    snapAktifRef.current = true;
    setLangkah('menunggu');
    setGalat(null);

    try {
      await muatSnap();
      const token = await snapToken(
        id,
        paketDipilih.harga,
        paketDipilih.label,
        ringkasan!.username,
      );
      if (!window.snap) throw new Error('Midtrans Snap belum siap.');

      window.snap.pay(token, {
        onSuccess: () => {
          snapAktifRef.current = false;
          setPerluCekMidtrans(true);
          setelahMidtrans(id, paketDipilih, metode);
        },
        onPending: () => {
          snapAktifRef.current = false;
          setLangkah('pilih-metode');
          setGalat(
            'Transaksi masih menunggu. Selesaikan pembayaran di aplikasi Midtrans lalu ulangi.',
          );
        },
        onError: () => {
          snapAktifRef.current = false;
          setLangkah('pilih-metode');
          setGalat('Pembayaran gagal. Coba lagi atau pilih metode lain.');
        },
        onClose: () => {
          snapAktifRef.current = false;
          setLangkah('pilih-metode');
        },
      });
    } catch (err: any) {
      snapAktifRef.current = false;
      setLangkah('pilih-metode');
      setGalat(err?.message ?? 'Gagal membuka Midtrans Snap.');
    }
  };

  /**
   * Minta server memperpanjang masa aktif.
   *
   * ⚠️ Peramban tidak menulis Firestore lagi. Server yang menghitung harga
   * dan durasi, memverifikasi Midtrans, lalu menulis dokumennya — sehingga
   * mengedit `masaAkhir` lewat DevTools tidak punya efek apa pun
   * (`firestore.rules` menutup jalur tulis dari klien).
   *
   * Idempoten terhadap `orderId` di sisi server, jadi menekan tombol
   * berulang tidak menambah bulan berulang.
   *
   * Fungsi ini **tidak** memutuskan apa yang ditampilkan selanjutnya — hanya
   * melaporkan hasilnya. Midtrans membuka layar "Selesai", sedangkan QRIS dan
   * transfer menyerahkan kendali ke gerbang (layar "Mohon Tunggu"). Kalau
   * pemanggil menentukan sendiri kesalahannya, satu jalur yang lupa menangani
   * `ok: false` akan membuat pengguna mengira sudah bayar padahal tidak.
   */
  async function terapkan(
    id: string,
    paketDipilih: PaketLangganan,
    metode: MetodePembayaran,
  ): Promise<{ ok: boolean; pesan: string; masaAkhir: string }> {
    const gagal = (pesan: string) => ({ ok: false, pesan, masaAkhir: '' });
    if (!ringkasan) return gagal('Sesi tidak valid. Muat ulang halaman.');
    if (aktivasiBerjalan.current)
      return gagal('Pembayaran sedang diproses. Tunggu sebentar.');
    aktivasiBerjalan.current = true;
    setBekerja(true);
    setGalat(null);
    try {
      const hasil = await aktifkanLangganan({
        username: ringkasan.username,
        usernameLabel: (ringkasan as any).usernameLabel || ringkasan.username,
        orderId: id,
        paketId: paketDipilih.id,
        paketLabel: paketDipilih.label,
        nominal: paketDipilih.harga,
        durasi: paketDipilih.durasi,
        satuan: paketDipilih.satuan,
        metode,
      });
      if (!hasil.ok)
        return gagal(hasil.pesan ?? 'Server menolak pembayaran ini.');
      return { ok: true, pesan: '', masaAkhir: hasil.masaAkhir ?? '' };
    } catch (err: any) {
      return gagal(err?.message ?? 'Gagal menghubungi server pembayaran.');
    } finally {
      aktivasiBerjalan.current = false;
      setBekerja(false);
    }
  }

  function selesaikanLangganan(akhir: string) {
    setMasaAkhir(akhir);
    setPerluCekMidtrans(false);
    setLangkah('selesai');
    toast.success(`Langganan aktif sampai ${formatTanggalLokal(akhir)}.`);
  }

  /**
   * Midtrans selesai — langsung minta server mengaktifkan.
   *
   * ⚠️ Verifikasi TIDAK dilakukan di sini. `onSuccess` Snap dipanggil saat
   * pengguna menekan "Kembali", yang sama sekali bukan bukti pembayaran —
   * pengguna bisa belum membayar apa pun. Verifikasi yang menentukan ada
   * di server (`/api/billing/aktivasi`), satu-satunya tempat yang punya
   * `Server Key`.
   */
  const setelahMidtrans = async (
    id: string,
    paketDipilih: PaketLangganan,
    metode: MetodePembayaran,
  ) => {
    // `bekerja` sudah ditangani di dalam `terapkan()`.
    const hasil = await terapkan(id, paketDipilih, metode);
    if (!hasil.ok) {
      setLangkah('pilih-metode');
      setGalat(hasil.pesan);
      return;
    }
    selesaikanLangganan(hasil.masaAkhir);
  };

  const cekUlangPembayaranMidtrans = async () => {
    if (!terpilih || !orderId) return;
    const hasil = await terapkan(orderId, terpilih, 'qris_midtrans');
    if (!hasil.ok) {
      setGalat(hasil.pesan);
      return;
    }
    selesaikanLangganan(hasil.masaAkhir);
  };

  /**
   * Satu tombol untuk QRIS manual dan transfer bank.
   *
   * Tekanannya berarti dua hal sekaligus: "saya sudah membayar" (dikirim ke
   * server) dan "beri tahu admin" (WhatsApp terbuka dengan pesan terisi).
   *
   * ⚠️ Bila server menolak, **tidak** masuk ke layar tunggu — pesannya
   * ditampilkan apa adanya di dialog. Menunggu 5 menit padahal server sudah
   * menolak dari awal hanya membuang waktu orang yang uangnya benar-benar
   * sudah keluar.
   */
  const konfirmasiManual = async (metode: MetodePembayaran) => {
    if (!terpilih || !orderId) return;
    const hasil = await terapkan(orderId, terpilih, metode);
    if (!hasil.ok) {
      setGalat(hasil.pesan);
      return;
    }
    onTungguVerifikasi({
      username: ringkasan?.username ?? '',
      orderId,
      paket: terpilih.label,
      nominal: terpilih.harga,
    });
  };

  /**
   * Tautan konfirmasi WhatsApp.
   *
   * `null` bila nomor belum diisi atau formatnya tidak valid. Tombolnya tetap
   * muncul (dengan peringatan), bukan disembunyikan — menyembunyikannya akan
   * membuat tombol konfirmasi hilang total, dan pengguna tidak punya jalan
   * apa pun untuk mengaktifkan langganannya.
   */
  const pesanWa = useMemo(() => {
    if (!terpilih || !ringkasan) return null;
    return isiPesanWa(pengaturan.templateWa, {
      app: APP_NAME,
      nama: '',
      username: ringkasan.username,
      orderId,
      nominal: terpilih.harga,
      paket: terpilih.label,
      tanggal: formatTanggalWaktuLokal(new Date().toISOString()),
    });
  }, [terpilih, ringkasan, pengaturan.templateWa, orderId]);

  const urlWa = useMemo(
    () => (pesanWa ? tautanWa(pengaturan.nomorWa, pesanWa) : null),
    [pesanWa, pengaturan.nomorWa],
  );

  const unduh = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `qris-${ringkasan?.username ?? 'pembayaran'}-${orderId}.png`;
    link.click();
  };

  // Lebar kartu mengikuti ruang modal; di layar sempit QR tetap terbaca.
  const lebarKartu = 264;

  return {
    ringkasan,
    onClose,
    langkah,
    galat,
    paket,
    bekerja,
    metodeTersedia,
    memeriksaMidtrans,
    setTerpilih,
    setLangkah,
    terpilih,
    setOrderId,
    orderId,
    perluCekMidtrans,
    cekUlangPembayaranMidtrans,
    mulai,
    setPerbesar,
    qrDataUrl,
    lebarKartu,
    qrTeks,
    setQrDataUrl,
    unduh,
    urlWa,
    konfirmasiManual,
    rekening,
    toast,
    masaAkhir,
    onSelesai,
    perbesar,
  };
}

export type DataBayar = ReturnType<typeof usePembayaran>;
