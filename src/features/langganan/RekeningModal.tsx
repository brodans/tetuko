import {
  DAFTAR_BANK,
  type RekeningBank,
  validasiKodeBank,
} from '../../lib/langganan';
import { useEffect, useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Landmark } from 'lucide-react';
import { Field, Input } from '../../components/ui/Surface';

// ═══════════════════════════════════════════════════════════════════════
//  Dialog: rekening
// ═══════════════════════════════════════════════════════════════════════

export function RekeningModal({
  rekening,
  onClose,
  onSimpan,
}: {
  rekening: RekeningBank | null;
  onClose: () => void;
  onSimpan: (nilai: RekeningBank) => Promise<void>;
}) {
  const [draft, setDraft] = useState<RekeningBank | null>(rekening);
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    setDraft(rekening);
  }, [rekening]);

  if (!draft) return null;

  const simpan = async () => {
    if (!draft.nomorRekening.trim() || !draft.atasNama.trim()) return;
    if (validasiKodeBank(draft.kodeBank)) return;
    setMenyimpan(true);
    try {
      await onSimpan({ ...draft, aktif: true });
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <Modal
      open={Boolean(rekening)}
      onClose={onClose}
      title={rekening?.nomorRekening ? 'Ubah Rekening' : 'Tambah Rekening'}
      icon={<Landmark className="w-5 h-5 text-blue-500" />}
      size="sm"
      footer={
        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <button
            type="button"
            onClick={onClose}
            className="sm:flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void simpan()}
            disabled={menyimpan}
            className="sm:flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
          >
            {menyimpan ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div>
          <p className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5 ml-1">
            Bank Tujuan
          </p>
          {/*
           * ⚠️ Responsive, bukan `grid-cols-5` tetap.
           *
           * Setiap sel punya lebar minimum yang tidak bisa dikecilkan: ikon
           * 32 px + `p-2` (16 px) + `border-2` (4 px) = 52 px, dan grid item
           * punya `min-width: auto` sehingga menolak menyusut di bawah itu.
           * Lima kolom berarti 5 × 52 + 4 × 8 = 292 px.
           *
           * Modal di HP 360 px lebarnya `min(100%, 100vw - 2rem)` = 328 px, dan
           * dikurangi `px-5` isinya cuma 288 px — jadi grid meluber ±4 px, dan
           * di HP 320 px jadi ±44 px. Tombol bank terakhir keluar dari modal.
           *
           * Dua kolom di layar sempit memberi tiap sel ~140 px, jauh di atas
           * kebutuhannya. Di `sm` ke atas modal sudah 384 px, jadi lima kolom
           * kembali muat dengan lega.
           */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {DAFTAR_BANK.map((item) => {
              const dipilih = draft.kodeBank === item.kode;
              return (
                <button
                  key={item.kode}
                  type="button"
                  onClick={() => setDraft({ ...draft, kodeBank: item.kode })}
                  aria-pressed={dipilih}
                  title={item.nama}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border-2 transition-colors ${
                    dipilih
                      ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden"
                    style={{ backgroundColor: item.warna }}
                  >
                    <img
                      src={item.ikon}
                      alt={item.nama}
                      className="w-full h-full object-contain p-1 bg-white"
                    />
                  </span>
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 leading-none text-center break-words">
                    {item.nama}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5">
            Hanya lima bank ini yang didukung — ikonnya dipakai di layar
            pembayaran pengguna.
          </p>
        </div>
        <Field label="Nomor Rekening">
          <Input
            value={draft.nomorRekening}
            onChange={(event) =>
              setDraft({ ...draft, nomorRekening: event.target.value })
            }
            placeholder="1234567890"
            className="tabular-nums"
          />
        </Field>
        <Field label="Atas Nama">
          <Input
            value={draft.atasNama}
            onChange={(event) =>
              setDraft({ ...draft, atasNama: event.target.value })
            }
            placeholder="PT Contoh"
          />
        </Field>
        <Field label="Catatan" hint="Contoh: Biaya admin Rp 2.500">
          <Input
            value={draft.catatan ?? ''}
            onChange={(event) =>
              setDraft({ ...draft, catatan: event.target.value })
            }
          />
        </Field>
      </div>
    </Modal>
  );
}
