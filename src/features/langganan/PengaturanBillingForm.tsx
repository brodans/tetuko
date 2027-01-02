import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BATAS_PESAN_WA,
  LABEL_SATUAN,
  TEMPLATE_WA_DEFAULT,
  deskripsiDurasi,
  formatRuang,
  formatRuang as formatRuangWa,
  formatRupiah,
  infoBank,
  normalisasiNomorWa,
  paketEfektif,
  type PaketLangganan,
  type PengaturanBilling,
  type RekeningBank,
  type SatuanDurasi,
} from '../../lib/langganan';
import { ringkasQRIS, validateQRIS } from '../../lib/qris';
import {
  ActionButton,
  Alert,
  Badge,
  Card,
  CardTitle,
  EmptyState,
  Field,
  Input,
  NumberField,
  Textarea,
} from '../../components/ui/Surface';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { AksiIcon } from './AksiIcon';
import Dropdown from '../../components/ui/Dropdown';

const KartuQrisPreview = lazy(() => import('../../components/KartuQris'));

// ═══════════════════════════════════════════════════════════════════════
//  Pengaturan paket (tab Metode & Paket)
// ═══════════════════════════════════════════════════════════════════════

export function PengaturanPaket({
  pengaturan,
  onSimpan,
  onEditRekening,
  onMuatUlang,
  menyegarkan,
}: {
  pengaturan: PengaturanBilling;
  onSimpan: (nilai: PengaturanBilling) => Promise<void>;
  onEditRekening: (rek: RekeningBank) => void;
  onMuatUlang: () => void;
  menyegarkan: boolean;
}) {
  return (
    <div className="space-y-6">
      <PengaturanBillingForm
        nilai={pengaturan}
        onSimpan={onSimpan}
        onEditRekening={onEditRekening}
        onMuatUlang={onMuatUlang}
        menyegarkan={menyegarkan}
      />
    </div>
  );
}

/**
 * Form pengaturan pembayaran.
 *
 * Form di dalam tab "Metode & Paket"; penyimpanan tetap ditangani pemilik tab
 * melalui `onSimpan`.
 */
function PengaturanBillingForm({
  nilai,
  onSimpan,
  onEditRekening,
  onMuatUlang,
  menyegarkan,
}: {
  nilai: PengaturanBilling;
  onSimpan: (nilai: PengaturanBilling) => Promise<void>;
  onEditRekening: (rek: RekeningBank) => void;
  onMuatUlang: () => void;
  menyegarkan: boolean;
}) {
  const [draft, setDraft] = useState<PengaturanBilling>(nilai);
  const [menyimpan, setMenyimpan] = useState(false);
  const [qrisError, setQrisError] = useState<string[]>([]);

  // Sinkronkan kalau nilai dari luar berubah (mis. setelah muat ulang).
  useEffect(() => {
    setDraft(nilai);
  }, [nilai]);

  const cekQris = (teks: string) => {
    setDraft((prev) => ({ ...prev, qrisStatis: teks }));
    setQrisError(teks.trim() ? validateQRIS(teks).errors : []);
  };

  // Nomor WA divalidasi langsung saat admin mengetik — bukan hanya saat
  // disimpan — supaya kesalahan format kelihatan sebelum menekan Simpan.
  const waHasil = useMemo(
    () => normalisasiNomorWa(draft.nomorWa),
    [draft.nomorWa],
  );
  const waValid = waHasil.ok;
  const waPesan = waHasil.pesan ?? '';

  const ringkasanQris = useMemo(() => {
    if (!draft.qrisStatis.trim()) return null;
    const hasil = validateQRIS(draft.qrisStatis);
    if (!hasil.valid) return null;
    return ringkasQRIS(draft.qrisStatis);
  }, [draft.qrisStatis]);

  const ubahPaket = (id: string, patch: Partial<PaketLangganan>) => {
    setDraft((prev) => ({
      ...prev,
      paket: prev.paket.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    }));
  };

  const tambahPaket = () => {
    setDraft((prev) => ({
      ...prev,
      paket: [
        ...prev.paket,
        {
          id: `paket-${Date.now()}`,
          label: 'Paket Baru',
          harga: 25_000,
          durasi: 1,
          satuan: 'bulan' as const,
          keterangan: '',
        },
      ],
    }));
  };

  const hapusPaket = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      paket: prev.paket.filter((item) => item.id !== id),
    }));
  };

  const simpan = async () => {
    // QRIS hanya divalidasi kalau diisi — QRIS opsional.
    if (draft.qrisStatis.trim()) {
      const hasil = validateQRIS(draft.qrisStatis);
      if (!hasil.valid) {
        setQrisError(hasil.errors);
        return;
      }
    }
    setMenyimpan(true);
    try {
      await onSimpan({
        ...draft,
        // Nomor disimpan dalam bentuk ternormalkan (`62…`), bukan apa yang
        // diketik — supaya semua bentuk yang sama berakhir di URL yang sama.
        nomorWa: normalisasiNomorWa(draft.nomorWa).nomor,
        // Rekening & paket dinormalkan: id kosong diganti, urutan dibersihkan.
        rekening: draft.rekening.map((rek, index) => ({
          ...rek,
          id: rek.id || `rek-${index}-${Date.now()}`,
          urutan: index,
        })),
      });
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Metode yang diizinkan */}
      <Card>
        <CardTitle
          action={
            <ActionButton
              size="sm"
              variant="ghost"
              onClick={onMuatUlang}
              loading={menyegarkan}
              icon={<RefreshCw className="h-4 w-4" />}
              aria-label="Muat ulang metode pembayaran"
              title="Muat ulang"
            >
              <span className="hidden sm:inline">Muat Ulang</span>
            </ActionButton>
          }
        >
          Metode Pembayaran
        </CardTitle>
        <div className="space-y-2.5">
          {(
            [
              {
                value: 'qris',
                label: 'QRIS Manual',
                hint: 'QRIS statis dari bank, dibuat dinamis per tagihan',
              },
              {
                value: 'qris_midtrans',
                label: 'QRIS via Midtrans',
                hint: 'QRIS dinamis dari payment gateway',
              },
              {
                value: 'transfer',
                label: 'Transfer Bank',
                hint: 'Virtual account atau rekening manual',
              },
            ] as const
          ).map((item) => {
            const aktif = draft.metodeAktif.includes(item.value);
            return (
              <button
                key={item.value}
                type="button"
                onClick={() =>
                  setDraft((prev) => {
                    const metodeAktif = aktif
                      ? prev.metodeAktif.filter((m) => m !== item.value)
                      : [...prev.metodeAktif, item.value];
                    return {
                      ...prev,
                      metodeAktif,
                      ...(item.value === 'qris_midtrans'
                        ? { midtransAktif: !aktif }
                        : {}),
                    };
                  })
                }
                className={`w-full flex items-start gap-3 p-3 rounded-xl border text-left transition-colors ${
                  aktif
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <span
                  className={`mt-0.5 w-4 h-4 rounded-md border-2 flex items-center justify-center shrink-0 ${
                    aktif
                      ? 'border-blue-500 bg-blue-500'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {aktif && <CheckCircle2 className="w-3 h-3 text-white" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                    {item.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* QRIS manual */}
      {draft.metodeAktif.includes('qris') && (
        <Card>
          <CardTitle
            action={
              <Badge
                tone={
                  qrisError.length
                    ? 'rose'
                    : ringkasanQris
                      ? 'emerald'
                      : 'slate'
                }
              >
                {!draft.qrisStatis.trim()
                  ? 'Belum diisi'
                  : qrisError.length
                    ? 'Tidak valid'
                    : 'Valid'}
              </Badge>
            }
          >
            QRIS Manual
          </CardTitle>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Tempel string QRIS statis dari aplikasi bank. Nominal akan
            ditambahkan otomatis per tagihan.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:items-stretch sm:grid-cols-[minmax(0,1fr)_160px]">
            <div className="flex min-w-0 flex-col gap-3">
              <Textarea
                value={draft.qrisStatis}
                onChange={(event) => cekQris(event.target.value)}
                rows={6}
                placeholder="Tempel string QRIS dari aplikasi bank"
                className="tabular-nums text-xs"
              />
              {ringkasanQris && (
                <div className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] dark:border-slate-700 dark:bg-slate-900/40">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    {ringkasanQris.namaPenerbit || 'QRIS valid'} ·{' '}
                    {ringkasanQris.kotaMerchant}
                  </p>
                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                    {ringkasanQris.metode === 'dinamis'
                      ? 'QRIS dinamis'
                      : 'QRIS statis'}{' '}
                    ·{' '}
                    {ringkasanQris.nominal
                      ? `nominal ${ringkasanQris.nominal}`
                      : 'nominal saat transaksi'}
                  </p>
                </div>
              )}
            </div>
            {ringkasanQris && (
              <div className="flex justify-center sm:justify-end">
                <Suspense
                  fallback={
                    <div className="flex aspect-[440/580] w-40 items-center justify-center rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                      <LoaderCircle className="h-5 w-5 animate-spin text-slate-400" />
                    </div>
                  }
                >
                  <KartuQrisPreview
                    qrisString={draft.qrisStatis.trim()}
                    lebar={160}
                    keteranganFooter="QRIS Statis · nominal saat transaksi"
                  />
                </Suspense>
              </div>
            )}
          </div>
          {qrisError.length > 0 && (
            <ul className="mt-2 space-y-1">
              {qrisError.map((err, i) => (
                <li
                  key={i}
                  className="text-[11px] text-rose-500 flex items-start gap-1.5"
                >
                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                  {err}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {/* Konfirmasi WhatsApp */}
      <Card>
        <CardTitle
          action={
            <Badge
              tone={
                waValid ? 'emerald' : draft.nomorWa.trim() ? 'rose' : 'slate'
              }
            >
              {waValid
                ? 'Aktif'
                : draft.nomorWa.trim()
                  ? 'Nomor tidak valid'
                  : 'Belum diisi'}
            </Badge>
          }
        >
          Konfirmasi WhatsApp
        </CardTitle>
        <div>
          <Field
            label="Nomor WhatsApp"
            hint={
              waValid
                ? `Akan disimpan sebagai +${waHasil.nomor}`
                : waPesan || 'Format bebas: 0812…, 812…, +62 812…'
            }
          >
            <Input
              value={draft.nomorWa}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, nomorWa: event.target.value }))
              }
              placeholder="0812-3456-7890"
              className="tabular-nums"
              inputMode="numeric"
            />
          </Field>
        </div>

        <div className="mt-4">
          <Field label="Template Pesan">
            <Textarea
              value={draft.templateWa}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  templateWa: event.target.value,
                }))
              }
              rows={9}
              placeholder={TEMPLATE_WA_DEFAULT}
              className="tabular-nums text-xs"
            />
          </Field>
          {draft.templateWa.length > BATAS_PESAN_WA && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5">
              Template lebih dari {formatRuangWa(BATAS_PESAN_WA)} karakter —
              sisanya akan dipotong saat dikirim.
            </p>
          )}
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({ ...prev, templateWa: TEMPLATE_WA_DEFAULT }))
            }
            className="mt-2 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
          >
            Kembalikan ke template bawaan
          </button>
        </div>
      </Card>

      {/* Rekening bank */}
      {draft.metodeAktif.includes('transfer') && (
        <Card>
          <CardTitle
            action={
              <ActionButton
                size="sm"
                variant="ghost"
                onClick={() =>
                  onEditRekening({
                    id: `rek-${Date.now()}`,
                    kodeBank: 'bri',
                    nomorRekening: '',
                    atasNama: '',
                    catatan: '',
                    urutan: draft.rekening.length,
                    aktif: true,
                  })
                }
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Tambah
              </ActionButton>
            }
          >
            Rekening Transfer
          </CardTitle>
          {draft.rekening.filter((r) => r.aktif).length === 0 ? (
            <EmptyState
              message="Belum ada rekening aktif."
              hint="Tambahkan minimal satu rekening supaya transfer bank bisa dipilih."
            />
          ) : (
            <div className="space-y-2">
              {draft.rekening.map((rek) => (
                <div
                  key={rek.id}
                  className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/30"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {infoBank(rek.kodeBank) && (
                        <span
                          className="w-6 h-6 rounded-md flex items-center justify-center overflow-hidden shrink-0"
                          style={{
                            backgroundColor: infoBank(rek.kodeBank)!.warna,
                          }}
                        >
                          <img
                            src={infoBank(rek.kodeBank)!.ikon}
                            alt=""
                            className="w-full h-full object-contain p-0.5 bg-white"
                          />
                        </span>
                      )}
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {infoBank(rek.kodeBank)?.nama ?? 'Bank tidak dikenal'}
                      </p>
                    </div>
                    <p className="text-sm tabular-nums text-slate-600 dark:text-slate-300 mt-0.5">
                      {rek.nomorRekening || '—'}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      a.n. {rek.atasNama || '—'}
                    </p>
                  </div>
                  <AksiIcon
                    icon={Pencil}
                    label="Ubah"
                    onClick={() => onEditRekening(rek)}
                  />
                  <AksiIcon
                    icon={Trash2}
                    label="Hapus"
                    tone="rose"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        rekening: prev.rekening.filter((r) => r.id !== rek.id),
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Paket langganan */}
      <Card>
        <CardTitle
          action={
            <ActionButton
              size="sm"
              variant="ghost"
              onClick={tambahPaket}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Tambah Paket
            </ActionButton>
          }
        >
          Paket Langganan
        </CardTitle>
        <div className="space-y-3">
          {draft.paket.map((item) => (
            <div
              key={item.id}
              className="p-2 sm:p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/30"
            >
              {/*
               * Tata letak tiga tahap, dan hanya yang terakhir yang 12 kolom.
               *
               * ⚠️ Versi sebelumnya `sm:grid-cols-12` — 12 kolom sejak 640 px.
               * Setelah `gap-2.5` dan padding kartu, satu kolom hanya dapat
               * ±34 px, jadi field Harga dapat ±70 px. Field itu punya prefix
               * "Rp" dan format ribuan ("Rp 1.500.000"), jadi angkanya
               * **terpotong** — persis yang dilaporkan: nominalnya tidak
               * terlihat.
               *
               * "12 kolom" terdengar seperti presisi, padahal efeknya
               * sebaliknya di lebar mana pun yang bukan monitor besar.
               *
               * Yang dipakai sekarang:
               *
               * | Lebar        | Kolom | Susunan                                        |
               * |--------------|-------|------------------------------------------------|
               * | < 640 px     |   6   | Nama (2) + Harga (4); Durasi (2) + Satuan (4)  |
               * | 640–1279 px  |   2   | Nama penuh, lalu pasangan field                |
               * | ≥ 1280 px    |  12   | Nama/Harga/Durasi/Satuan (4/3/2/3) + Hapus     |
               *
               * Hapus **satu sel** dengan Satuan, bukan kolom sendiri: sebagai
               * kolom terpisah, tombolnya didorong ke ujung kanan sel selebar
               * seperduabelas kartu, sehingga jarak dari dropdown Satuan
               * terlihat menganga. Di dalam satu `flex`, tombol itu menempel
               * tepat di kanan Satuan di semua breakpoint.
               *
               * Porsi lebar di layar monitor diberikan ke **Harga**, bukan ke
               * Nama atau Satuan. Alasannya isi kolom: `Nama Paket` berupa teks
               * pendek yang bisa mentok, `Satuan` cuma "Bulan"/"Tahun", dan
               * `Durasi` satu atau dua digit — tapi `Harga` harus memuat "Rp"
               * plus angka beribu-ribu, dan itu satu-satunya field yang benar-
               * benar tidak muat kalau dikecilkan.
               *
               * ## Kenapa TIDAK ADA `hint` di field mana pun
               *
               * `Field` merender `label → input → hint`. Jadi field ber-hint
               * punya tinggi **lebih besar** daripada yang tidak punya — dan
               * dengan `items-end`, yang sejajar adalah **bawah** wrapper, bukan
               * input-nya.
               *
               * Akibatnya dua field yang punya hint ("Harga" dan "Satuan")
               * terlihat melayang, dan tombol Hapus — yang tidak punya `Field`
               * sama sekali — mendarat di garis paling bawah, yaitu sejajar
               * dengan **teks hint**, bukan dengan input. Persis "kolomnya tidak
               * lurus" yang dilaporkan.
               *
               * Kedua hint itu memang tidak menambah informasi:
               *
               * - "Ribuan terlihat jelas." — input sudah punya prefix "Rp" dan
               *   angka beribu-ribu yang dititik. Petunjuknya sudah di tempatnya.
               * - `deskripsiDurasi(...)` — mengulang baris ringkasan tepat di
               *   bawah blok ini ("Dipakai pengguna sebagai Rp 100.000 per
               *   1 bulan").
               *
               * Sekarang keempat field sama tinggi, jadi `items-end`
               * menjajikannya benar-benar. Penjelasan dipindah ke satu tempat:
               * baris ringkasan.
               */}
              <div className="grid grid-cols-6 gap-2 items-end sm:grid-cols-2 sm:gap-2.5 xl:grid-cols-12">
                <div className="col-span-2 sm:col-span-2 xl:col-span-4">
                  <Field label="Nama Paket">
                    <Input
                      value={item.label}
                      onChange={(event) =>
                        ubahPaket(item.id, { label: event.target.value })
                      }
                    />
                  </Field>
                </div>
                <div className="col-span-4 min-w-0 sm:col-span-1 xl:col-span-3">
                  <Field label="Harga">
                    <NumberField
                      min={1}
                      step={5000}
                      value={item.harga}
                      onChange={(harga) => ubahPaket(item.id, { harga })}
                      aria-label={`Harga paket ${item.label}`}
                      prefix="Rp"
                      format={formatRuang}
                      hideSteppersBelowSm
                    />
                  </Field>
                </div>
                <div className="col-span-2 min-w-0 sm:col-span-1 xl:col-span-2">
                  <Field label="Durasi">
                    <NumberField
                      min={1}
                      max={120}
                      value={item.durasi}
                      onChange={(durasi) => ubahPaket(item.id, { durasi })}
                      aria-label={`Durasi paket ${item.label}`}
                    />
                  </Field>
                </div>
                {/*
                 * Satuan dan Hapus berbagi satu sel.
                 *
                 * Sebelumnya Hapus punya sel sendiri selebar 1 kolom dan
                 * didorong ke ujung kanannya. Karena tombolnya hanya 40 px,
                 * sisa selnya jadi celah kosong yang memisahkan tombol dari
                 * dropdown Satuan — makin lebar kartunya, makin lebar
                 * celahnya. Di dalam `flex`, tombolnya selalu menempel di
                 * kanan Satuan: `items-end` menyelaraskan dasarnya dengan
                 * field, `shrink-0` menjaga ukurannya, `flex-1` memberi
                 * Satuan sisa ruang.
                 */}
                <div className="col-span-4 min-w-0 sm:col-span-2 xl:col-span-3">
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Field label="Satuan">
                        <Dropdown
                          value={item.satuan}
                          onChange={(value: string) =>
                            ubahPaket(item.id, {
                              satuan: value as SatuanDurasi,
                            })
                          }
                          opsi={(['bulan', 'tahun', 'hari'] as const).map(
                            (satuan) => ({
                              value: satuan,
                              label: LABEL_SATUAN[satuan],
                            }),
                          )}
                          aria-label="Satuan durasi"
                        />
                      </Field>
                    </div>
                    <AksiIcon
                      icon={Trash2}
                      label={`Hapus paket ${item.label}`}
                      tone="rose"
                      className="h-10 w-10 shrink-0"
                      onClick={() => hapusPaket(item.id)}
                    />
                  </div>
                </div>
              </div>

              {/* Ringkasan yang dibaca orang, bukan yang diketik. */}
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Dipakai pengguna sebagai{' '}
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatRupiah(item.harga)}
                </strong>{' '}
                per {deskripsiDurasi(item.durasi, item.satuan)}
              </p>
            </div>
          ))}
        </div>
        {paketEfektif(draft).length === 0 && (
          <Alert tone="amber">
            Tidak ada paket yang valid. Tambahkan minimal satu paket dengan
            harga dan durasi lebih dari nol — tanpa itu pengguna tidak punya apa
            pun untuk dibeli.
          </Alert>
        )}
      </Card>

      <div className="flex justify-center sm:justify-end">
        <ActionButton
          onClick={() => void simpan()}
          loading={menyimpan}
          icon={<BadgeCheck className="w-4 h-4" />}
        >
          Simpan Pengaturan
        </ActionButton>
      </div>
    </div>
  );
}
