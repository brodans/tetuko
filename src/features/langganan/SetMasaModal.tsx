import { type RingkasanLangganan } from '../../lib/langganan';
import { useEffect, useState } from 'react';
import {
  getTodayWIB,
  getTodayWIBWithDaysOffset,
} from '../../lib/dateFormatter';
import { Modal } from '../../components/ui/Modal';
import { Clock } from 'lucide-react';
import { Field } from '../../components/ui/Surface';
import DatePicker from '../../components/ui/DatePicker';

// ═══════════════════════════════════════════════════════════════════════
//  Dialog: setel masa aktif
// ═══════════════════════════════════════════════════════════════════════

export function SetMasaModal({
  ringkasan,
  onClose,
  onSimpan,
}: {
  ringkasan: RingkasanLangganan | null;
  onClose: () => void;
  onSimpan: (iso: string) => void;
}) {
  const [tanggal, setTanggal] = useState('');

  useEffect(() => {
    if (ringkasan?.masaAkhir) setTanggal(ringkasan.masaAkhir.slice(0, 10));
    else if (ringkasan) setTanggal(getTodayWIB());
  }, [ringkasan]);

  if (!ringkasan) return null;

  return (
    <Modal
      open={Boolean(ringkasan)}
      onClose={onClose}
      title="Setel Tanggal Masa Aktif"
      icon={<Clock className="w-5 h-5 text-blue-500" />}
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
            onClick={() =>
              onSimpan(new Date(`${tanggal}T23:59:59+07:00`).toISOString())
            }
            disabled={!tanggal}
            className="sm:flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
          >
            Simpan
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {/*
         * `DatePicker`, bukan `<input type="date">`.
         *
         * Kolom tanggal native punya dua masalah yang tidak bisa diabaikan di
         * dialog ini. Pertama, format dan tombolnya beda per OS, jadi
         * "tampilan" dialog admin tidak sama sekali antara Android dan iPhone.
         * Kedua, dan lebih serius: nilainya dikembalikan sebagai
         * `YYYY-MM-DD` dalam **lokalitas perangkat**, sementara semua batas
         * langganan lain dihitung di WIB. Di perangkat yang jamnya tidak WIB,
         * tanggal yang sama akan tampil berbeda sehari.
         *
         * `DatePicker` sudah menampilkan kalender dan mengembalikan
         * `YYYY-MM-DD` lewat `getTodayWIB()`, jadi sumbernya satu: WIB.
         */}
        <Field
          label="Tanggal Berakhir"
          hint="Setel 23:59:59 WIB — akun baru terkunci setelah waktu ini lewat."
        >
          <DatePicker
            value={tanggal}
            onChange={setTanggal}
            aria-label="Tanggal berakhir"
          />
        </Field>
        {/*
         * `getTodayWIBWithDaysOffset`, bukan `new Date()` + `toISOString()`.
         *
         * `toISOString()` menghasilkan waktu **UTC**. Di WIB, `new Date()`
         * jam 07:00 atau lebih awal masih "hari kemarin" dalam UTC — jadi
         * "+30 Hari" yang diklik pukul 08:00 bisa menghasilkan tanggal satu
         * hari lebih cepat dari yang tertulis di tombolnya. Tombolnya sendiri
         * sudah terlihat benar, jadi yang melesetnya tidak akan ketahuan.
         */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTanggal(getTodayWIBWithDaysOffset(30))}
            className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            +30 Hari
          </button>
          <button
            type="button"
            onClick={() => setTanggal(getTodayWIBWithDaysOffset(-1))}
            className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            Kemarin
          </button>
        </div>
      </div>
    </Modal>
  );
}
