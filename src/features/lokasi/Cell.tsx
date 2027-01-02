export function Cell({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-700/50 px-3 py-2">
      <dt className="text-[11px] font-bold text-slate-400 dark:text-slate-500">
        {label}
      </dt>
      <dd
        className={`mt-0.5 text-slate-700 dark:text-slate-200 truncate ${
          mono ? 'tabular-nums' : ''
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
