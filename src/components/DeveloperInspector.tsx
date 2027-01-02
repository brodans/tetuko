import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clipboard,
  Code2,
  Download,
  Eraser,
  X,
  Zap,
} from 'lucide-react';
import { subscribeToApiTraffic, type ApiTrafficEntry } from '../lib/devTraffic';

const formatPayload = (value: unknown) => {
  if (value === undefined || value === null) return 'null';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

export default function DeveloperInspector({
  enabled,
  onClose,
}: {
  enabled: boolean;
  onClose?: () => void;
}) {
  const [entries, setEntries] = useState<ApiTrafficEntry[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [panelWidth, setPanelWidth] = useState(420);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fabY, setFabY] = useState(96);
  const [desktop, setDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  const dragRef = useRef<{
    active: boolean;
    startY: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    startY: 0,
    originY: 96,
    moved: false,
  });
  const dragState = useRef<{ active: boolean }>({ active: false });

  useEffect(() => {
    if (!enabled) return;
    const unsub = subscribeToApiTraffic((entry) => {
      setEntries((current) => [...current, entry].slice(-120));
    });
    return () => {
      unsub();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    setSelectedId(null);
    if (window.innerWidth < 1024) setMobileOpen(true);
  }, [enabled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const isDesktop = window.innerWidth >= 1024;
      setDesktop(isDesktop);
      const maxY = Math.max(window.innerHeight - 52, 8);
      setFabY((prev) => Math.min(Math.max(prev, 8), maxY));
      if (isDesktop) {
        const maxWidth = Math.max(window.innerWidth - 560, 340);
        const next = Math.min(
          Math.max(window.innerWidth * 0.34, 340),
          Math.min(680, maxWidth),
        );
        setPanelWidth((prev) =>
          prev ? Math.min(Math.max(prev, 340), Math.min(720, maxWidth)) : next,
        );
      }
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || window.innerWidth >= 1024)
      return;
    const handleMove = (event: MouseEvent | TouchEvent) => {
      if (!dragRef.current.active) return;
      const point = 'touches' in event ? event.touches[0] : event;
      const dy = point.clientY - dragRef.current.startY;
      const nextY = Math.min(
        Math.max(dragRef.current.originY + dy, 8),
        Math.max(window.innerHeight - 52, 8),
      );
      if (Math.abs(dy) > 4) dragRef.current.moved = true;
      setFabY(nextY);
      if ('touches' in event && event.cancelable) event.preventDefault();
    };
    const handleStop = () => {
      dragRef.current.active = false;
    };
    window.addEventListener('mousemove', handleMove as EventListener);
    window.addEventListener('mouseup', handleStop);
    window.addEventListener('touchmove', handleMove as EventListener, {
      passive: false,
    });
    window.addEventListener('touchend', handleStop);
    return () => {
      window.removeEventListener('mousemove', handleMove as EventListener);
      window.removeEventListener('mouseup', handleStop);
      window.removeEventListener('touchmove', handleMove as EventListener);
      window.removeEventListener('touchend', handleStop);
    };
  }, [enabled]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const offset = enabled && desktop ? panelWidth : 0;
    document.documentElement.style.setProperty(
      '--dev-panel-right-offset',
      `${offset}px`,
    );
    return () => {
      document.documentElement.style.removeProperty('--dev-panel-right-offset');
    };
  }, [enabled, desktop, panelWidth]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !desktop) return;
    const handleMove = (event: MouseEvent) => {
      if (!dragState.current.active) return;
      const nextWidth = Math.min(
        Math.max(window.innerWidth - event.clientX, 340),
        720,
      );
      setPanelWidth(nextWidth);
    };
    const stop = () => {
      dragState.current.active = false;
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', stop);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', stop);
    };
  }, [enabled, desktop]);

  useEffect(() => {
    if (!enabled || !mobileOpen || typeof document === 'undefined' || desktop)
      return;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [enabled, mobileOpen, desktop]);

  const selectedEntry =
    entries.find((entry) => entry.id === selectedId) ??
    entries[entries.length - 1];
  const successCount = entries.filter((entry) => !entry.error).length;
  const errorCount = entries.length - successCount;

  const exportLog = () => {
    const content = entries
      .map((entry) =>
        [
          `=== ${entry.endpoint} | ${entry.timestamp} | ${entry.duration}ms | ${entry.method || '-'} ===`,
          '[REQUEST]',
          formatPayload(entry.payload),
          entry.error ? '[ERROR]' : '[RESPONSE]',
          formatPayload(
            entry.error
              ? { error: entry.error, status: entry.status }
              : entry.response,
          ),
          '',
        ].join('\n'),
      )
      .join('\n');
    const url = URL.createObjectURL(
      new Blob([content], { type: 'text/plain;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `tetuko-api-log-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copySelected = async () => {
    if (!selectedEntry) return;
    try {
      await navigator.clipboard.writeText(formatPayload(selectedEntry));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const responsePreview = useMemo(() => {
    if (!selectedEntry) return '';
    return formatPayload(
      selectedEntry.error
        ? { error: selectedEntry.error, status: selectedEntry.status }
        : selectedEntry.response,
    );
  }, [selectedEntry]);

  const closeInspector = () => {
    if (!desktop) {
      setMobileOpen(false);
      return;
    }
    if (onClose) onClose();
    else window.dispatchEvent(new Event('close-developer-inspector'));
  };

  if (!enabled) return null;

  const panelBody = (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-blue-200 dark:border-blue-800/50 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400">
            <Code2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-slate-800 dark:text-slate-100">
              Network Inspector
            </p>
            <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              Developer Mode
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="hidden sm:inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 tabular-nums text-[11px] font-bold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
            {successCount} OK
          </span>
          <span className="hidden sm:inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 tabular-nums text-[11px] font-bold text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
            {errorCount} ERR
          </span>
          <button
            type="button"
            onClick={closeInspector}
            className="grid h-8 w-8 place-items-center rounded-xl text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100"
            aria-label="Tutup inspector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 px-3 py-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 tabular-nums text-[11px] font-bold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />{' '}
          LIVE
        </span>
        <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
          {entries.length} request
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEntries([])}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100"
            title="Bersihkan log"
          >
            <Eraser className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={exportLog}
            disabled={!entries.length}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30"
            title="Unduh log"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={copySelected}
            disabled={!selectedEntry}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30"
            title="Salin detail"
          >
            <Clipboard className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        className={`grid min-h-0 flex-1 ${desktop ? 'grid-rows-[220px_minmax(0,1fr)]' : 'grid-rows-[38%_minmax(0,1fr)]'}`}
      >
        <div className="min-h-0 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5">
          <div className="h-full space-y-1.5 overflow-y-auto pr-0.5 custom-scrollbar">
            {entries.length === 0 ? (
              <div className="py-8 text-center text-[11px] text-slate-500 dark:text-slate-400">
                <span className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-2xl bg-slate-100 dark:bg-slate-800">
                  <Zap className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                </span>
                Belum ada trafik API.
              </div>
            ) : (
              entries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedId(entry.id)}
                  className={`w-full rounded-xl border px-3 py-2 text-left transition-all ${
                    selectedEntry?.id === entry.id
                      ? 'border-blue-300/70 dark:border-blue-700/60 bg-blue-50 dark:bg-blue-950/20 shadow-sm'
                      : 'border-transparent bg-slate-50 dark:bg-slate-800/40 hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${entry.error ? 'bg-rose-500' : 'bg-emerald-500'}`}
                    />
                    <span className="truncate tabular-nums text-[11px] font-semibold tracking-tight text-slate-700 dark:text-slate-200">
                      {entry.endpoint}
                    </span>
                    {entry.method ? (
                      <span className="ml-auto shrink-0 rounded-md bg-slate-200/70 dark:bg-slate-700 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                        {entry.method}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex justify-between tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {new Date(entry.timestamp).toLocaleTimeString('id-ID')}
                    </span>
                    <span>{entry.duration}ms</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950/30 p-3">
          {selectedEntry ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2 pb-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 tabular-nums text-[11px] font-bold ${
                    selectedEntry.error
                      ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300'
                  }`}
                >
                  {selectedEntry.error ? 'ERROR' : 'RESPONSE'} ·{' '}
                  {selectedEntry.status ?? '-'}
                </span>
                <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedEntry.duration} ms
                </span>
              </div>

              <div className="mt-1 grid min-h-0 flex-1 grid-rows-2 gap-3">
                <section className="flex min-h-0 flex-col">
                  <h3 className="mb-1.5 flex shrink-0 items-center gap-1 tabular-nums text-[11px] font-bold text-blue-600 dark:text-blue-400">
                    <ChevronDown className="h-3 w-3" /> Request Payload
                  </h3>
                  <pre className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300 shadow-sm custom-scrollbar">
                    {formatPayload(selectedEntry.payload)}
                  </pre>
                </section>
                <section className="flex min-h-0 flex-col">
                  <h3
                    className={`mb-1.5 flex shrink-0 items-center gap-1 tabular-nums text-[11px] font-bold ${selectedEntry.error ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                  >
                    <ChevronUp className="h-3 w-3" /> Response Output
                  </h3>
                  <pre className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300 shadow-sm custom-scrollbar">
                    {responsePreview}
                  </pre>
                </section>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm">
                <Code2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </span>
              Pilih request untuk melihat detail.
            </div>
          )}
        </div>
      </div>

      {copied && (
        <div className="absolute bottom-4 right-4 flex items-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-1.5 text-[11px] font-bold text-white shadow-xl">
          <Check className="h-3.5 w-3.5" /> Tersalin
        </div>
      )}
    </>
  );

  if (!desktop) {
    return (
      <>
        {!mobileOpen && (
          <button
            type="button"
            onClick={() => {
              if (!dragRef.current.moved) setMobileOpen(true);
              dragRef.current.moved = false;
            }}
            style={{ top: `${fabY}px` }}
            className="developer-inspector-layer fixed right-4 z-[500] flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-[11px] font-extrabold text-slate-700 dark:text-slate-100 shadow-[0_14px_34px_-14px_rgba(15,23,42,0.45)] touch-none select-none transition-all active:scale-95"
            onMouseDown={(event) => {
              dragRef.current = {
                active: true,
                startY: event.clientY,
                originY: fabY,
                moved: false,
              };
            }}
            onTouchStart={(event) => {
              const touch = event.touches[0];
              dragRef.current = {
                active: true,
                startY: touch.clientY,
                originY: fabY,
                moved: false,
              };
            }}
          >
            <span className="grid h-6 w-6 place-items-center rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
              <Code2 className="h-3.5 w-3.5" />
            </span>
            <span>Dev</span>
            {errorCount > 0 ? (
              <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[11px] font-bold text-white">
                {errorCount}
              </span>
            ) : null}
          </button>
        )}

        {mobileOpen && (
          <>
            <button
              type="button"
              aria-label="Tutup panel developer"
              className="developer-inspector-layer fixed inset-0 z-[499] bg-slate-950/45 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <aside
              className="developer-inspector-layer fixed inset-x-2 z-[500] flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.55)]"
              style={{
                top: 'max(12px, env(safe-area-inset-top))',
                bottom: 'max(8px, env(safe-area-inset-bottom))',
              }}
            >
              {panelBody}
            </aside>
          </>
        )}
      </>
    );
  }

  return (
    <aside
      className="developer-inspector-layer relative z-30 ml-3 flex h-full shrink-0 select-none flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-[0_18px_44px_-20px_rgba(15,23,42,0.28)] transition-all duration-150"
      style={{ width: `${panelWidth}px`, maxWidth: 'min(68vw, 680px)' }}
    >
      <div
        onMouseDown={(event) => {
          event.preventDefault();
          dragState.current.active = true;
        }}
        className="absolute left-0 top-0 z-20 h-full w-2 cursor-col-resize hover:bg-blue-500/10"
        title="Seret untuk mengubah lebar"
      />
      <div className="flex h-full min-h-0 flex-col overflow-hidden pl-1">
        {panelBody}
      </div>
    </aside>
  );
}
