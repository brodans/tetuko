import { type ReactNode } from 'react';

// ═══════════════════════════════════════════════════════════════════════
//  Judul halaman
// ═══════════════════════════════════════════════════════════════════════

export function PageHeader({
  title,
  subtitle,
  icon,
  action,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {icon && (
          <div className="w-11 h-11 rounded-2xl bg-blue-500/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/10">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {/*
       * Kelompok aksi berdiri **di kanan judul pada semua lebar layar** — bukan
       * turun ke bawah judul di ponsel. Itu yang membuat tombol Muat Ulang /
       * Sync di Beranda dan Presensi sejajar dengan judul.
       *
       * `shrink-0`: tanpa itu, yang ditekan lebih dulu adalah **tombolnya**,
       * bukan judul. Judul sudah punya `min-w-0` + `truncate`, jadi aman
       * menyusut; tombol tidak — label "Muat Ulang" lalu turun ke dua baris di
       * dalam tombol, dan terakhir hurufnya terpotong.
       *
       * `flex-wrap` + `justify-end`: kalau benar-benar tidak muat (mis. layar
       * 360 px dengan banyak tombol berlabel), tombol membungkus ke baris
       * berikutnya di dalam kolom kanan ini, tetap rata kanan — bukan
       * menembus keluar viewport.
       */}
      {action && (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {action}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  Kartu / panel
// ═══════════════════════════════════════════════════════════════════════

export function Card({
  children,
  className = '',
  padded = true,
  ref,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
  /** Dipakai halaman Pengaturan untuk menggulir ke card password. */
  ref?: React.Ref<HTMLElement>;
}) {
  return (
    <section
      ref={ref}
      className={`bg-white dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 rounded-2xl shadow-sm ${padded ? 'p-5 sm:p-6' : ''} ${className}`}
    >
      {children}
    </section>
  );
}

export function CardTitle({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 mb-4">
      <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">
        {children}
      </h2>
      {action}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
//  Statistik
// ═══════════════════════════════════════════════════════════════════════

const TILE_TONES = {
  blue: 'from-blue-500/10 to-blue-500/0 text-blue-600 dark:text-blue-400',
  emerald:
    'from-emerald-500/10 to-emerald-500/0 text-emerald-600 dark:text-emerald-400',
  amber: 'from-amber-500/10 to-amber-500/0 text-amber-600 dark:text-amber-400',
  rose: 'from-rose-500/10 to-rose-500/0 text-rose-600 dark:text-rose-400',
  violet:
    'from-violet-500/10 to-violet-500/0 text-violet-600 dark:text-violet-400',
  slate: 'from-slate-500/10 to-slate-500/0 text-slate-600 dark:text-slate-400',
} as const;

export type TileTone = keyof typeof TILE_TONES;

export function StatTile({
  label,
  value,
  hint,
  icon,
  tone = 'blue',
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  tone?: TileTone;
}) {
  return (
    <div
      className={`rounded-2xl bg-gradient-to-br ${TILE_TONES[tone]} border border-slate-200/70 dark:border-slate-700/60 bg-white dark:bg-slate-800/60 p-4 shadow-sm`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
          {label}
        </p>
        {icon}
      </div>
      <p className="mt-2 text-xl sm:text-2xl font-bold tabular-nums text-slate-800 dark:text-slate-100 truncate">
        {value}
      </p>
      {hint && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
          {hint}
        </p>
      )}
    </div>
  );
}
