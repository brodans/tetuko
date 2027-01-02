import { getTodayWIB, getTodayWIBWithDaysOffset } from '../lib/dateFormatter';
import { useAppContext } from '../context/AppContext';
import { useServerContext } from '../hooks/useServerContext';
import { useToast } from '../components/ui/Toast';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  rpcAddIjin,
  rpcGetMasterTipeIjin,
  rpcJenisIjin,
  rpcTipeIjin,
  rpcUploadLampiranIjin,
  type JenisIjinView,
  type MasterTipeIjinView,
  type TipeIjinMap,
} from '../lib/apiCalls';
import {
  ActionButton,
  Alert,
  Card,
  CardTitle,
  EmptyState,
  Field,
  Textarea,
} from '../components/ui/Surface';
import { FileCheck2, History, Send } from 'lucide-react';
import Dropdown from '../components/ui/Dropdown';
import DatePicker from '../components/ui/DatePicker';
import Dropzone from '../components/ui/Dropzone';
import { RiwayatIzinPanel } from '../features/perizinan/RiwayatIzinPanel';

/**
 * Batas lampiran.
 *
 * ⚠️ Lampiran TIDAK lagi dikirim sebagai base64 di dalam `add_ijin`.
 * Berkas diunggah terpisah ke `POST /importfile` (multipart) memakai
 * `id` izin yang baru dibuat — persis seperti aplikasi v89. Batas 5 MB
 * mengikuti limit route `/api/upload`.
 */
const MAX_ATTACHMENT_BYTES = 5_000_000;
type TabPerizinan = 'pengajuan' | 'riwayat';

const EMPTY_FORM = {
  jenisIjin: '',
  tipeIjin: '',
  alasan: '',
  tglIjinDari: getTodayWIB(),
  tglIjinSampai: getTodayWIB(),
  /** Nama berkas lampiran yang dipilih; '' = tidak ada. */
  berkasName: '',
};

export default function Perizinan() {
  const { pegawai, loginForm, setActivePage } = useAppContext();
  const { context, ready } = useServerContext();
  const toast = useToast();
  const [tabAktif, setTabAktif] = useState<TabPerizinan>('pengajuan');

  // Katalog izin datang dari tiga endpoint terpisah:
  //   `jenis_ijin`        → daftar jenis izin (Id, Nama, TipeId)
  //   `getmastertipeijin` → pengelompokan (Id, Nama, Tipe[] = id tipe yang valid)
  //   `tipe_ijin`         → peta id tipe → label
  const [jenisList, setJenisList] = useState<JenisIjinView[]>([]);
  const [masterList, setMasterList] = useState<MasterTipeIjinView[]>([]);
  const [tipeMap, setTipeMap] = useState<TipeIjinMap>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  /** Berkas lampiran yang dipilih — dikirim ke `/importfile`, bukan ke JSON. */
  const [lampiran, setLampiran] = useState<File | null>(null);

  const loadData = useCallback(async () => {
    if (!ready) return;
    setError(null);
    try {
      // `list_ijin` hanya menerima page + limit — penyaringan tanggal
      // dilakukan lokal karena tidak ada param rentang tanggal di server.
      const [master, jenis, tipe] = await Promise.all([
        rpcGetMasterTipeIjin(context),
        rpcJenisIjin(context, { masterTipeIjin: 0, absen: 0 }),
        rpcTipeIjin(context),
      ]);
      setMasterList(master);
      setJenisList(jenis);
      setTipeMap(tipe);
    } catch (err: any) {
      setError(err?.message ?? 'Gagal memuat data perizinan.');
    }
  }, [context, ready]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // ── Katalog terkelompok ───────────────────────────────────────────
  // `getmastertipeijin` memberi kelompok (mis. "Izin", "Cuti") beserta
  // daftar id `tipe_ijin` yang valid; `jenis_ijin` punya `TipeId` yang
  // menunjuk ke `Id` kelompok tersebut.
  const grouped = useMemo(() => {
    const byMaster = new Map<number, JenisIjinView[]>();
    for (const item of jenisList) {
      const bucket = byMaster.get(item.tipeId) ?? [];
      bucket.push(item);
      byMaster.set(item.tipeId, bucket);
    }
    return masterList
      .map((master) => ({ master, items: byMaster.get(master.id) ?? [] }))
      .filter((group) => group.items.length > 0);
  }, [jenisList, masterList]);

  const selectedJenis = useMemo(
    () => jenisList.find((item) => String(item.id) === form.jenisIjin) ?? null,
    [jenisList, form.jenisIjin],
  );

  const selectedMaster = useMemo(
    () =>
      selectedJenis
        ? (masterList.find((item) => item.id === selectedJenis.tipeId) ?? null)
        : null,
    [masterList, selectedJenis],
  );

  /** Opsi tipe yang valid untuk jenis izin terpilih. */
  const tipeOptions = useMemo(() => {
    const ids = selectedMaster?.tipe ?? [];
    return ids.map((id) => ({
      id,
      label: tipeMap[String(id)] || `Tipe ${id}`,
    }));
  }, [selectedMaster, tipeMap]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!form.jenisIjin) {
      setError('Pilih jenis izin.');
      return;
    }
    if (!form.tipeIjin) {
      setError('Pilih tipe izin.');
      return;
    }
    if (!form.alasan.trim()) {
      setError('Alasan wajib diisi.');
      return;
    }
    if (form.tglIjinSampai < form.tglIjinDari) {
      setError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    setSubmitting(true);
    try {
      // Lima param wajib `add_ijin`: tgl_ijin, tgl_ijin_sampai, alasan,
      // jenis_ijin, tipe_ijin. Lampiran TIDAK ikut — lihat langkah 2.
      const result = await rpcAddIjin(context, {
        jenisIjin: form.jenisIjin,
        tipeIjin: form.tipeIjin,
        alasan: form.alasan.trim(),
        tglIjin: form.tglIjinDari,
        tglIjinSampai: form.tglIjinSampai,
      });

      if (result === null) {
        setError('Server pusat menolak pengajuan. Periksa kembali data Anda.');
        return;
      }

      // Langkah 2 — lampiran. `add_ijin` mengembalikan `id` izin; berkas
      // baru bisa diunggah setelah id itu ada, karena
      // `POST /service/importfile` mengaitkan berkas lewat `id` — bukan
      // lewat `add_ijin`.
      //
      // ⚠️ Endpoint unggah belum terverifikasi di sisi server (ENDPOINT.md
      // §2.1), jadi kegagalan di sini tidak boleh menjatuhkan pengajuan
      // yang sudah tercatat: keduanya dilaporkan terpisah.
      const izinId = Number((result as { id?: number }).id ?? 0);
      if (lampiran && izinId > 0) {
        setUploading(true);
        try {
          const upload = await rpcUploadLampiranIjin(context, {
            id: izinId,
            file: lampiran,
          });
          if (upload === null) {
            // Pengajuan sudah tercatat; hanya lampiran yang gagal.
            toast.error('Pengajuan tersimpan, tetapi lampiran gagal diunggah.');
          } else {
            toast.success('Pengajuan dan lampiran berhasil dikirim.');
          }
        } catch (err: any) {
          toast.error(
            `Pengajuan tersimpan, tetapi lampiran gagal: ${err?.message ?? 'tidak diketahui'}`,
          );
        } finally {
          setUploading(false);
        }
      } else {
        toast.success('Pengajuan izin berhasil dikirim.');
      }

      setForm({
        ...EMPTY_FORM,
        tglIjinDari: getTodayWIB(),
        tglIjinSampai: getTodayWIB(),
      });
      setLampiran(null);
    } catch (err: any) {
      setError(err?.message ?? 'Gagal mengirim pengajuan izin.');
    } finally {
      setSubmitting(false);
    }
  };

  /**
   * Pilih lampiran. Berkas disimpan apa adanya — tidak diubah jadi base64.
   *
   * Aplikasi v89 hanya menerima `image/jpeg` dan `application/pdf`
   * (lihat `PickFileContract`), jadi jenis lain ditolak di sini agar
   * tidak gagal saat diunggah.
   */
  const handleFile = (file: File | null) => {
    /*
     * ⚠️ `null` berarti **hapus**, bukan "abaikan".
     *
     * Semula `if (!file) return` ada di baris pertama, jadi ketika `Dropzone`
     * mengirim `null` dari tombol hapus, lampiran lama **tidak** ikut
     * terhapus — nama berkasnya hilang dari layar tapi `File`-nya masih
     * terkirim saat pengajuan. Hasilnya berkas yang sudah dihapus tetap
     * terunggah.
     */
    if (!file) {
      setLampiran(null);
      setForm((prev) => ({ ...prev, berkasName: '' }));
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error(
        `Lampiran maksimal ${Math.round(MAX_ATTACHMENT_BYTES / 1_000_000)} MB.`,
      );
      return;
    }
    const tipe = file.type.toLowerCase();
    const didukung = tipe === 'image/jpeg' || tipe === 'application/pdf';
    if (!didukung) {
      toast.error('Lampiran harus berupa foto JPG atau berkas PDF.');
      return;
    }
    setLampiran(file);
    setForm((prev) => ({ ...prev, berkasName: file.name }));
  };

  if (!ready || !pegawai) {
    return (
      <Card>
        {error && <Alert tone="rose">{error}</Alert>}
        <EmptyState message="Belum terhubung ke server pusat." />
        <div className="flex justify-center">
          <ActionButton onClick={() => setActivePage('tabBeranda')}>
            Ke Beranda
          </ActionButton>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-700/60 dark:bg-slate-800/60">
        <div className="px-3 py-3 sm:px-5">
          <div
            className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900/70"
            role="tablist"
            aria-label="Bagian Perizinan"
          >
            {(
              [
                { id: 'pengajuan', label: 'Pengajuan Izin', icon: FileCheck2 },
                { id: 'riwayat', label: 'Riwayat Izin', icon: History },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const aktif = tabAktif === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`tab-perizinan-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={aktif}
                  aria-controls={`panel-perizinan-${tab.id}`}
                  onClick={() => setTabAktif(tab.id)}
                  className={`flex min-h-12 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-center text-[11px] font-bold leading-tight transition-colors sm:gap-2 sm:px-3 sm:text-sm ${
                    aktif
                      ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section
        id="panel-perizinan-pengajuan"
        role="tabpanel"
        aria-labelledby="tab-perizinan-pengajuan"
        hidden={tabAktif !== 'pengajuan'}
        className="min-w-0"
      >
        <div className="space-y-6">
          {error && <Alert tone="rose">{error}</Alert>}

          {/* ── Formulir ────────────────────────────────────────────── */}
          <Card>
            <CardTitle>Formulir Pengajuan</CardTitle>

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Jenis Izin">
                <Dropdown
                  value={form.jenisIjin}
                  onChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      jenisIjin: value,
                      // Tipe harus diulang karena tiap jenis punya daftar tipe sendiri.
                      tipeIjin: '',
                    }))
                  }
                  opsi={[
                    { value: '', label: '— Pilih jenis —' },
                    ...grouped.flatMap((group) =>
                      group.items.map((item) => ({
                        value: String(item.id),
                        label: item.nama,
                        hint: group.master.nama,
                        group: group.master.nama,
                      })),
                    ),
                  ]}
                  disabled={jenisList.length === 0}
                  searchable
                  placeholder="— Pilih jenis izin —"
                  aria-label="Jenis izin"
                />
              </Field>

              <Field label="Tipe Izin">
                <Dropdown
                  value={form.tipeIjin}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, tipeIjin: value }))
                  }
                  opsi={[
                    { value: '', label: '— Pilih tipe —' },
                    ...tipeOptions.map((item) => ({
                      value: String(item.id),
                      label: item.label,
                    })),
                  ]}
                  disabled={!selectedJenis || tipeOptions.length === 0}
                  placeholder="— Pilih tipe izin —"
                  aria-label="Tipe izin"
                />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <DatePicker
                  className="w-full"
                  label="Tanggal Mulai"
                  value={form.tglIjinDari}
                  onChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      tglIjinDari: value,
                      // Jenis setengah hari hanya berlaku satu hari.
                      tglIjinSampai: selectedJenis?.setengahHari
                        ? value
                        : prev.tglIjinSampai,
                    }))
                  }
                  max={getTodayWIBWithDaysOffset(365)}
                />
                <DatePicker
                  className="w-full"
                  label="Tanggal Selesai"
                  value={form.tglIjinSampai}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, tglIjinSampai: value }))
                  }
                  min={form.tglIjinDari}
                  max={getTodayWIBWithDaysOffset(365)}
                  disabled={selectedJenis?.setengahHari ?? false}
                />
              </div>

              {selectedJenis?.setengahHari && (
                <Alert tone="blue">
                  Jenis{' '}
                  <span className="font-semibold">{selectedJenis.nama}</span>{' '}
                  ditandai
                  <span className="font-semibold"> setengah hari</span> di
                  server, jadi tanggal selesai otomatis disamakan dengan tanggal
                  mulai.
                </Alert>
              )}

              <Field label="Alasan">
                <Textarea
                  value={form.alasan}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      alasan: event.target.value.slice(0, 500),
                    }))
                  }
                  placeholder="Contoh: Cuti Tahunan, sakit, tugas luar kantor..."
                />
              </Field>

              <Field label="Lampiran">
                {/*
                 * `Dropzone` — Area seret, plus tombol "Pilih Berkas" di
                 * dalamnya. `handleFile` tetap satu-satunya tempat validasi
                 * jenis dan ukuran; komponen ini tidak menyalin aturannya, jadi
                 * tidak ada jalan (klik atau seret) yang bisa melewati
                 * pemeriksaan.
                 */}
                <Dropzone
                  value={form.berkasName}
                  onPilih={handleFile}
                  accept="image/jpeg,application/pdf"
                  label="Seret berkas ke sini, atau klik untuk memilih"
                  hint={`JPG atau PDF, maks ${Math.round(MAX_ATTACHMENT_BYTES / 1_000_000)} MB`}
                />
              </Field>

              {/*
               * Reset di kiri, Kirim di kanan.
               *
               * Tombol utama (mengirim) berdiri di ujung kanan — tempat yang
               * dibaca terakhir dan karena itu disengaja: pengguna mengisi
               * form dari atas, jadi aksi pamungkasnya ada di ujung alur.
               * Reset Form yang sekunder cukup menempel di kiri.
               *
               * Di mobile `grow` membuat Kirim memenuhi sisa lebar (jadi
               * besar dan mudah ditekan); di desktop `sm:grow-0` mengembalikan
               * ukurannya, `ml-auto` mendorongnya ke kanan, dan `sm:px-6`
               * memanjangkannya sedikit agar labelnya bernapas.
               */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <ActionButton
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setForm({
                      ...EMPTY_FORM,
                      tglIjinDari: getTodayWIB(),
                      tglIjinSampai: getTodayWIB(),
                    });
                    setLampiran(null);
                  }}
                >
                  Reset Form
                </ActionButton>
                <ActionButton
                  type="submit"
                  loading={submitting || uploading}
                  disabled={false}
                  icon={<Send className="w-4 h-4" />}
                  className="ml-auto grow sm:grow-0 sm:px-6"
                >
                  {uploading ? 'Mengunggah Lampiran...' : 'Kirim Pengajuan'}
                </ActionButton>
              </div>
            </form>
          </Card>
        </div>
      </section>
      <section
        id="panel-perizinan-riwayat"
        role="tabpanel"
        aria-labelledby="tab-perizinan-riwayat"
        hidden={tabAktif !== 'riwayat'}
        className="min-w-0"
      >
        <RiwayatIzinPanel
          key={(pegawai?.nip || loginForm.username) ?? ''}
          aktif={tabAktif === 'riwayat'}
        />
      </section>
    </div>
  );
}
