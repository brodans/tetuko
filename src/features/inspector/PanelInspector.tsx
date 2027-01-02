import { useState, type ReactNode } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clipboard,
  Code2,
  Download,
  Eraser,
  X,
  Zap,
} from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import type { ApiTrafficEntry } from '../../lib/devTraffic';
import { unduhTeks } from '../../lib/unduh';
import { formatIsi, isiBalasan, susunLog } from './formatTrafik';
import type { Trafik } from './useTrafik';

const LENCANA = {
  hijau:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300',
  merah:
    'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300',
};

function Lencana({
  warna,
  children,
}: {
  warna: keyof typeof LENCANA;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${LENCANA[warna]}`}
    >
      {children}
    </span>
  );
}

function TombolAlat({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 [&_svg]:h-4 [&_svg]:w-4"
    >
      {children}
    </button>
  );
}

function BarisTrafik({
  entry,
  terpilih,
  onPilih,
}: {
  entry: ApiTrafficEntry;
  terpilih: boolean;
  onPilih: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPilih}
      aria-pressed={terpilih}
      className={`w-full rounded-xl border px-3 py-2 text-left transition-colors ${
        terpilih
          ? 'border-blue-300/70 bg-blue-50 dark:border-blue-700/60 dark:bg-blue-950/30'
          : 'border-transparent bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/40 dark:hover:bg-slate-800'
      }`}
    >
      <span className="flex items-center gap-2">
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${entry.error ? 'bg-rose-500' : 'bg-emerald-500'}`}
        />
        <span className="truncate font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
          {entry.endpoint}
        </span>
      </span>
      <span className="mt-1 flex justify-between text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
        <span>{new Date(entry.timestamp).toLocaleTimeString('id-ID')}</span>
        <span>{entry.duration} ms</span>
      </span>
    </button>
  );
}

function KotakIsi({
  judul,
  ikon,
  warna,
  isi,
}: {
  judul: string;
  ikon: ReactNode;
  warna: string;
  isi: string;
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <h3
        className={`mb-1.5 flex shrink-0 items-center gap-1 text-[11px] font-bold [&_svg]:h-3 [&_svg]:w-3 ${warna}`}
      >
        {ikon} {judul}
      </h3>
      <pre className="custom-scrollbar min-h-0 flex-1 select-text overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        {isi}
      </pre>
    </section>
  );
}

function Kosong({ ikon, teks }: { ikon: ReactNode; teks: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500 [&_svg]:h-5 [&_svg]:w-5">
        {ikon}
      </span>
      {teks}
    </div>
  );
}

/** Isi inspector: dua kolom di desktop, dua baris di ponsel. */
export function PanelInspector({
  trafik,
  sempit,
  onTutup,
}: {
  trafik: Trafik;
  sempit: boolean;
  onTutup: () => void;
}) {
  const toast = useToast();
  const [tersalin, setTersalin] = useState(false);
  const { entries, pilihan, jumlahBerhasil, jumlahGagal } = trafik;

  const salin = async () => {
    if (!pilihan) return;
    try {
      await navigator.clipboard.writeText(susunLog([pilihan]));
      setTersalin(true);
      window.setTimeout(() => setTersalin(false), 1600);
    } catch {
      toast.error('Detail tidak bisa disalin.');
    }
  };

  const unduh = () =>
    unduhTeks(
      `tetuko-api-${new Date().toISOString().slice(0, 10)}.txt`,
      susunLog(entries),
      'text/plain',
    );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-2.5 border-b border-slate-200 px-3 py-2.5 dark:border-slate-700">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
          <Code2 className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-extrabold text-slate-800 dark:text-slate-100">
            Network Inspector
          </p>
          <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Live · {entries.length} request
          </p>
        </div>
        <Lencana warna="hijau">{jumlahBerhasil} OK</Lencana>
        <Lencana warna="merah">{jumlahGagal} ERR</Lencana>
        <TombolAlat label="Tutup inspector" onClick={onTutup}>
          <X />
        </TombolAlat>
      </header>

      <div
        className={`flex min-h-0 flex-1 ${sempit ? 'flex-col' : 'flex-row'}`}
      >
        <div
          className={`custom-scrollbar min-h-0 space-y-1.5 overflow-y-auto border-slate-200 p-2.5 dark:border-slate-700 ${
            sempit ? 'h-[36%] shrink-0 border-b' : 'w-[42%] shrink-0 border-r'
          }`}
        >
          {entries.length === 0 ? (
            <Kosong ikon={<Zap />} teks="Belum ada trafik API." />
          ) : (
            [...entries]
              .reverse()
              .map((entry) => (
                <BarisTrafik
                  key={entry.id}
                  entry={entry}
                  terpilih={pilihan?.id === entry.id}
                  onPilih={() => trafik.pilih(entry.id)}
                />
              ))
          )}
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 bg-slate-50 p-3 dark:bg-slate-950/30">
          {pilihan ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-2">
                <Lencana warna={pilihan.error ? 'merah' : 'hijau'}>
                  {pilihan.method || 'POST'} · {pilihan.status ?? '-'}
                </Lencana>
                <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {pilihan.duration} ms
                </span>
              </div>
              <KotakIsi
                judul="Request"
                ikon={<ArrowUpRight />}
                warna="text-blue-600 dark:text-blue-400"
                isi={formatIsi(pilihan.payload)}
              />
              <KotakIsi
                judul={pilihan.error ? 'Error' : 'Response'}
                ikon={<ArrowDownLeft />}
                warna={
                  pilihan.error
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }
                isi={isiBalasan(pilihan)}
              />
            </>
          ) : (
            <Kosong
              ikon={<Code2 />}
              teks="Pilih request untuk melihat detail."
            />
          )}
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-end gap-1 border-t border-slate-200 px-2 py-1 dark:border-slate-700">
        <TombolAlat
          label="Bersihkan log"
          onClick={trafik.bersihkan}
          disabled={!entries.length}
        >
          <Eraser />
        </TombolAlat>
        <TombolAlat
          label="Unduh log"
          onClick={unduh}
          disabled={!entries.length}
        >
          <Download />
        </TombolAlat>
        <TombolAlat
          label="Salin detail"
          onClick={() => void salin()}
          disabled={!pilihan}
        >
          {tersalin ? <Check /> : <Clipboard />}
        </TombolAlat>
      </footer>
    </div>
  );
}
