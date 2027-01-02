import { QrCode } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════
//  Komponen kecil
// ═══════════════════════════════════════════════════════════════════════

/** Tombol ikon tabel — dipakai untuk setiap aksi baris. */
export function AksiIcon({
  icon: Icon,
  label,
  onClick,
  tone = 'slate',
  className = '',
}: {
  icon: typeof QrCode;
  label: string;
  onClick: () => void;
  tone?: 'emerald' | 'rose' | 'violet' | 'slate';
  /**
   * Kelas tambahan, khusus untuk penyesuaian tinggi.
   *
   * Ada karena `h-9 w-9` (36 px) tidak sama dengan tinggi `Input` (40 px).
   * Di dalam tabel selisih 4 px tidak terasa, tapi di baris form yang
   * disejajarkan dengan `items-end` justru terlihat meleset. Jadi pemanggil
   * boleh menimpanya dengan `h-10 w-10` saat butuh sejajar dengan field.
   */
  className?: string;
}) {
  /*
   * Warna dipisah jadi `teks` (warna ikon) dan `latar` (warna saat hover),
   * karena sekarang tombolnya punya bidang sungguhan — bukan lagi area
   * 28 px yang hanya kelihatan saat kursor menyentuhnya.
   */
  const warna = {
    emerald: {
      teks: 'text-emerald-500',
      latar: 'hover:bg-emerald-50 dark:hover:bg-emerald-950/40',
    },
    rose: {
      teks: 'text-rose-500',
      latar: 'hover:bg-rose-50 dark:hover:bg-rose-950/40',
    },
    violet: {
      teks: 'text-violet-500',
      latar: 'hover:bg-violet-50 dark:hover:bg-violet-950/40',
    },
    slate: {
      teks: 'text-slate-500',
      latar: 'hover:bg-slate-100 dark:hover:bg-slate-700',
    },
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      /*
       * `h-9` + `w-9` memberi area sentuh 36 px, bukan 28 px seperti
       * `p-1.5` di sekeliling ikon 14 px. Di layar sentuh perbedaan itu
       * menentukan tombol dianggap atau tidak, dan `disabled:opacity-40`
       * disimpan supaya state mati tetap terbaca.
       */
      className={`h-9 w-9 inline-flex items-center justify-center rounded-xl border border-transparent
        transition-colors shrink-0 disabled:opacity-40 ${warna.teks} ${warna.latar} ${className}
        hover:border-current/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1
        focus-visible:ring-current dark:focus-visible:ring-offset-slate-900`}
    >
      <Icon className="w-4 h-4" />
    </button>
  );
}
