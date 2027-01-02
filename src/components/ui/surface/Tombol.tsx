import { type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════
//  Tombol
// ═══════════════════════════════════════════════════════════════════════

export type ButtonVariant =
  'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'warning';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-blue-600 text-white hover:bg-blue-700 active:translate-y-0',
  secondary:
    'bg-slate-100 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-700',
  ghost:
    'bg-transparent text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  warning: 'bg-amber-500 text-white hover:bg-amber-600',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs gap-1.5 rounded-lg',
  md: 'px-4 py-2.5 text-sm gap-2 rounded-xl',
  lg: 'px-6 py-3.5 text-sm gap-2 rounded-xl',
};

/**
 * Kelas dasar tombol.
 *
 * Diekstrak supaya komponen yang membuat tombolnya sendiri — `TombolMenu`
 * — warnanya sama persis, bukan "hampir sama".
 */
export function gayaTombol(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
): string {
  return `${VARIANTS[variant]} ${SIZES[size]}`;
}

/*
 * ⚠️ `ref` ikut menjadi prop biasa.
 *
 * `TombolMenu` harus tahu posisi tombolnya supaya panelnya bisa ditempelkan
 * tepat di bawahnya — seperti yang dilakukan `AksiMenu` dan `DatePicker`.
 * Tanpa `ref` yang diteruskan, satu-satunya jalan adalah `forwardRef`, dan
 * `forwardRef` sendiri tidak lagi perlu sejak React 19.
 */
interface ActionButtonProps extends React.ComponentPropsWithRef<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}

/*
 * ⚠️ `whitespace-nowrap` + `shrink-0` di dalam `className` — bukan detail tampilan.
 *
 * Tombol adalah flex item di hampir setiap baris aksi di aplikasi ini. Tanpa
 * `whitespace-nowrap`, ruang yang kurang sedikit membuat label turun ke baris
 * kedua **di dalam tombol**: tombol setinggi 30 px berisi dua baris teks 12 px,
 * dan huruf terakhir bisa terpotong. Tanpa `shrink-0`, tombol ikut menyusut
 * lebih dulu daripada teks di sebelahnya — padahal teks itu sudah punya
 * `truncate` yang tahu harus memotong dirinya sendiri.
 *
 * Dua kelas inilah yang membuat baris aksi tidak pernah "mepet di kanan".
 */
export function ActionButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  block = false,
  className = '',
  children,
  disabled,
  ...rest
}: ActionButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 whitespace-nowrap shrink-0 ${gayaTombol(variant, size)} ${block ? 'w-full' : ''} ${className}`}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}
