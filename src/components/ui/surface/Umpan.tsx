import { type ReactNode } from 'react';
import {
  AlertCircle,
  CircleAlert,
  CircleCheck,
  Inbox,
  Info,
} from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════
//  Status
// ═══════════════════════════════════════════════════════════════════════

const BADGE_TONES = {
  slate:
    'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600',
  blue: 'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-500/20',
  emerald:
    'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20',
  amber:
    'bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-500/20',
  rose: 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/20',
  violet:
    'bg-violet-50 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-500/20',
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({
  children,
  tone = 'slate',
}: {
  children: ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${BADGE_TONES[tone]}`}
    >
      {children}
    </span>
  );
}

/**
 * Kotak informasi dengan warna sesuai nada.
 *
 * ## Ikon ikut nadanya — bukan selalu tanda peringatan
 *
 * Versi ini selalu menggambar `AlertCircle` apa pun nadanya, sehingga
 * `tone="blue"` (memberi tahu) dan `tone="emerald"` (kabar baik) tetap tampil
 * dengan segitiga peringatan di sebelah kirinya. Pemanggil yang memang
 * butuh ikon sendiri lalu menambahkan ikon kedua di dalam `children` —
 * hasilnya **dua tanda peringatan untuk satu kalimat**.
 *
 * Di halaman Presensi itu yang terlihat:
 *
 *     Waktu sekarang 08:56 WIB - jadwal (JATIM) PEMPROV 5 HARI KERJA
 *     berada di dalam rentang jam kerja.
 *
 * tampil dengan segitiga peringatan *dan* ikon info, padahal kalimat itu
 * kabar biasa, bukan peringatan.
 *
 * Karena itu ikon sekarang ditentukan oleh nada:
 *
 * | nada      | ikon          | artinya                 |
 * |-----------|---------------|-------------------------|
 * | `amber`   | `AlertCircle` | perlu-hatian            |
 * | `rose`    | `CircleAlert` | gagal                   |
 * | `blue`    | `Info`        | memberi tahu, netral    |
 * | `emerald` | `CircleCheck` | berhasil / dalam aturan |
 *
 * `icon={false}` mematikan ikon untuk pemanggil yang tidak butuh ikon sama
 * sekali; `icon={<...>}` untuk ikon kustom.
 */
export function Alert({
  children,
  tone = 'amber',
  icon,
}: {
  children: ReactNode;
  tone?: 'amber' | 'rose' | 'blue' | 'emerald';
  /** Ikon kustom, atau `false` untuk mematikan ikon bawaan. */
  icon?: ReactNode | false;
}) {
  const tones = {
    amber:
      'bg-amber-50/80 border-amber-200 text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/20 dark:text-amber-400',
    rose: 'bg-rose-50/80 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/20 dark:text-rose-400',
    blue: 'bg-blue-50/80 border-blue-200 text-blue-700 dark:bg-blue-500/10 dark:border-blue-500/20 dark:text-blue-400',
    emerald:
      'bg-emerald-50/80 border-emerald-200 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/20 dark:text-emerald-400',
  } as const;

  const bawaan = {
    amber: <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />,
    rose: <CircleAlert className="w-4 h-4 shrink-0 mt-0.5" />,
    blue: <Info className="w-4 h-4 shrink-0 mt-0.5" />,
    emerald: <CircleCheck className="w-4 h-4 shrink-0 mt-0.5" />,
  } as const;
  const ikon = icon === false ? null : (icon ?? bawaan[tone]);

  return (
    <div
      className={`flex items-start gap-2.5 p-3.5 rounded-xl text-sm font-medium border ${tones[tone]}`}
    >
      {ikon}
      <span className="leading-relaxed break-words">{children}</span>
    </div>
  );
}

export function EmptyState({
  message,
  hint,
}: {
  message: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
        <Inbox className="w-6 h-6 text-slate-400 dark:text-slate-500" />
      </div>
      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
        {message}
      </p>
      {hint && (
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500 max-w-sm">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-700/60 ${className}`}
    />
  );
}

export function SkeletonTable({
  columns = 6,
  rows = 5,
}: {
  columns?: number;
  rows?: number;
}) {
  return (
    <div className="space-y-3" role="status" aria-label="Memuat tabel">
      <div
        aria-hidden="true"
        className="grid gap-3 border-b border-slate-200 dark:border-slate-700 px-3 pb-3"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: columns }, (_, index) => (
          <Skeleton key={index} className="h-3 w-3/4" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          aria-hidden="true"
          className="grid items-center gap-3 rounded-xl border border-slate-100 dark:border-slate-700/60 px-3 py-3"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }, (_, column) => (
            <Skeleton
              key={column}
              className={`h-3 ${column === 0 ? 'w-4/5' : column === columns - 1 ? 'w-1/2' : 'w-3/5'}`}
            />
          ))}
        </div>
      ))}
      <span className="sr-only">Memuat data...</span>
    </div>
  );
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" role="status" aria-label="Memuat daftar">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-3"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
        </div>
      ))}
      <span className="sr-only">Memuat data...</span>
    </div>
  );
}
