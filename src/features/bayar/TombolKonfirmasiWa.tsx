import IkonWa from '../../components/ui/IkonWa';
import { ShieldCheck } from 'lucide-react';

/**
 * Satu-satunya tombol konfirmasi untuk QRIS manual dan transfer bank.
 *
 * ## Kenapa digabung
 *
 * Sebelumnya ada dua tombol terpisah: "Konfirmasi via WhatsApp" (memberi tahu
 * admin) dan "Saya Sudah Bayar" (mengaktifkan langganan). Keduanya menyatakan
 * hal yang sama — *saya sudah bayar* — dan tidak ada keadaan di mana salah satu
 * melakukan lebih banyak dari yang lain. Yang terjadi di lapangan: pengguna
 * menekan yang WhatsApp, mengira sudah selesai, lalu menunggu jawaban yang
 * tidak pernah datang.
 *
 * Sekarang satu tekanan tombol berarti dua hal sekaligus:
 *
 * 1. `onKonfirmasi()` → server menerima "saya sudah bayar" (menghitung
 *    durasi, menulis Firestore lewat Admin SDK).
 * 2. Tautan `wa.me` terbuka dengan pesan konfirmasi yang sudah terisi.
 *
 * ## Kenapa ikonnya inline, bukan `<img>`
 *
 * Tombolnya hijau `#25D366` — warna resmi WhatsApp — jadi ikon WhatsApp
 * berwarna hijau di atas hijau akan lenyap. Dulu ada `public/ico/wa.svg` untuk
 * dimuat lewat `<img>`, dan itu salah: `fill` di dalam SVG tidak mewarisi
 * `currentColor`, jadi warna ikonnya terkunci di hijau apa pun warna tombol.
 * Karena itu ikonnya `IkonWa`, komponen JSX dengan `fill="currentColor"`,
 * dan kelas `text-white` pada elemen induknya yang menentukan warnanya.
 *
 * Berkas `wa.svg`-nya sendiri sudah dihapus. Tidak ada yang memakainya —
 * favicon memakai PNG di `public/assets/`, dan satu-satunya tempat ikon WhatsApp
 * muncul adalah `IkonWa`. Berkas yang tidak dirujuk hanya menambah ukuran
 * unggahan dan menahan salinan glif yang sama dua kali.
 *
 * ## Tanpa nomor WhatsApp
 *
 * `url` null berarti nomor admin belum diisi atau formatnya salah. Tombolnya
 * tetap ada — kali ini sebagai `<button>` biasa yang hanya mengaktifkan —
 * beserta peringatan. Sembunyikan tombolnya sama dengan mengunci pengguna
 * yang uangnya sudah keluar di luar aplikasi.
 *
 * Diekspor supaya bisa diuji dengan `renderToStaticMarkup`. Tombol ini
 * berada di langkah yang butuh interaksi (pilih paket → pilih metode → QR),
 * sehingga tidak akan pernah muncul di render statis apa adanya.
 */
export function TombolKonfirmasiWa({
  url,
  bekerja,
  onKonfirmasi,
}: {
  url: string | null;
  bekerja: boolean;
  onKonfirmasi: () => void;
}) {
  const gayaTombol =
    'w-full px-4 py-3 rounded-xl text-white transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70';

  /*
   * Label dua baris, bukan satu.
   *
   * Satu baris harus memaksakan satu kalimat untuk dua hal yang berbeda:
   * memberitahu server "saya sudah bayar" dan membuka WhatsApp. Hasilnya
   * kalimat yang tidak jelas artinya. Dua baris menyelesaikannya tanpa
   * menambah tombol: baris pertama menyatakan niat, baris kedua akibatnya.
   */
  const isi = bekerja ? (
    <span className="text-sm font-bold">Memproses…</span>
  ) : (
    <span className="text-left leading-tight">
      <span className="block text-sm font-bold">Saya Sudah Bayar</span>
      <span className="block text-[11px] font-medium text-white/85">
        Buka WhatsApp &amp; kirim tagihan
      </span>
    </span>
  );

  return (
    <div className="space-y-2 pt-1">
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => {
            // ⚠️ `preventDefault` hanya dipanggil saat sedang memproses.
            // Yang normal justru navigasi itu sendiri yang dibutuhkan:
            // membuka WhatsApp adalah bagian dari aksi ini, bukan efek
            // samping yang perlu ditahan.
            if (bekerja) {
              event.preventDefault();
              return;
            }
            onKonfirmasi();
          }}
          className={`${gayaTombol} bg-[#25D366] hover:bg-[#1eb855] active:bg-[#199c4a] ${
            bekerja ? 'pointer-events-none' : ''
          }`}
        >
          <IkonWa className="w-6 h-6 text-white shrink-0" />
          {isi}
        </a>
      ) : (
        <button
          type="button"
          onClick={onKonfirmasi}
          disabled={bekerja}
          className={`${gayaTombol} bg-[#25D366] hover:bg-[#1eb855] active:bg-[#199c4a]`}
        >
          <IkonWa className="w-6 h-6 text-white shrink-0" />
          {isi}
        </button>
      )}

      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 leading-relaxed flex items-start gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        Tekan sekali saja: WhatsApp terbuka dengan detail tagihan, dan
        pembayaranmu langsung tercatat. Setelah itu aplikasi menunggu 5 menit —
        jangan tutup halamannya.
      </p>

      {!url && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400 leading-relaxed">
          Nomor WhatsApp admin belum diisi atau formatnya salah, jadi konfirmasi
          tidak bisa dikirim. Bayar dulu, lalu minta administrator mengaktifkan
          langgananmu.
        </p>
      )}

      {/*
       * Tidak ada tombol "kembali ke pilihan metode" di sini.
       *
       * Semula ada, dan itu membuat **dua** jalan keluar dari langkah QR yang
       * melakukan hal sama: tombol itu dan tombol tutup (X) di header modal.
       * Hanya salah satunya yang terlihat, jadi yang lain Diam dan jelas tidak
       * melakukan apa-apa.
       *
       * Yang tersisa sekarang hanya tombol tutup, dan itu sudah cukup. Menutup
       * dialog sama dengan kembali ke "pilih paket": efek yang di atas me-reset
       * langkah ke `pilih-paket` setiap kali dialog dibuka — kuncinya nama akun,
       * bukan objek `ringkasan`, jadi tidak ikut ter-reset oleh render ulang.
       *
       * Yang **tidak** hilang adalah kemampuan ganti paket: tombol "Ubah" di
       * `RingkasanPaket` masih ada, dan `GerbangLangganan` menampilkannya lagi
       * begitu tagihan dibatalkan.
       */}
    </div>
  );
}
