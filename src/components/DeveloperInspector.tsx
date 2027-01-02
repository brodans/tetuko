import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Code2 } from 'lucide-react';
import { PanelInspector } from '../features/inspector/PanelInspector';
import { useTrafik } from '../features/inspector/useTrafik';
import { useBackButton } from '../hooks/useBackButton';
import { useMediaQuery } from '../hooks/useMediaQuery';

const LEBAR_MIN = 420;
const LEBAR_MAKS = 680;

const batasiLebar = (lebar: number): number =>
  Math.round(
    Math.min(
      Math.max(lebar, LEBAR_MIN),
      LEBAR_MAKS,
      Math.max(LEBAR_MIN, window.innerWidth * 0.5),
    ),
  );

/** Panel kanan di desktop; tebal tepinya bisa diseret. */
function InspectorDesktop({
  trafik,
  onTutup,
}: {
  trafik: ReturnType<typeof useTrafik>;
  onTutup: () => void;
}) {
  const [lebar, setLebar] = useState(() =>
    batasiLebar(window.innerWidth * 0.32),
  );

  useEffect(() => {
    const sesuaikan = () => setLebar(batasiLebar);
    window.addEventListener('resize', sesuaikan);
    return () => window.removeEventListener('resize', sesuaikan);
  }, []);

  // Modal dan kalender memakai lebar ini supaya tetap di tengah area halaman.
  useEffect(() => {
    const gaya = document.documentElement.style;
    gaya.setProperty('--dev-panel-right-offset', `${lebar + 12}px`);
    return () => void gaya.removeProperty('--dev-panel-right-offset');
  }, [lebar]);

  return (
    <aside
      aria-label="Developer Inspector"
      className="relative z-30 shrink-0 py-3 pr-3"
      style={{ width: lebar + 12 }}
    >
      <div className="h-full overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-[0_18px_44px_-24px_rgba(15,23,42,0.35)] dark:border-slate-700 dark:bg-slate-900">
        <PanelInspector trafik={trafik} sempit={false} onTutup={onTutup} />
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Ubah lebar inspector"
        className="absolute inset-y-6 -left-1 w-2.5 cursor-col-resize touch-none rounded-full hover:bg-blue-500/20"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            setLebar(batasiLebar(window.innerWidth - e.clientX - 12));
        }}
      />
    </aside>
  );
}

/** Tombol kecil di tepi layar yang membuka lembar bawah. */
function InspectorPonsel({ trafik }: { trafik: ReturnType<typeof useTrafik> }) {
  const [buka, setBuka] = useState(false);
  const [y, setY] = useState(() => Math.round(window.innerHeight * 0.6));
  const seret = useRef({ dari: 0, awal: 0, bergeser: false });

  useBackButton(buka, () => {
    setBuka(false);
    return true;
  });

  const geser = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const jarak = e.clientY - seret.current.dari;
    if (Math.abs(jarak) > 5) seret.current.bergeser = true;
    // Selalu di antara bilah atas dan navigasi sistem.
    setY(
      Math.min(
        Math.max(seret.current.awal + jarak, 96),
        window.innerHeight - 120,
      ),
    );
  };

  if (!buka)
    return (
      <button
        type="button"
        aria-label="Buka Developer Inspector"
        style={{ top: y }}
        className="fixed right-2 z-[60] grid h-11 w-11 touch-none place-items-center rounded-2xl border border-slate-200 bg-white text-blue-600 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          seret.current = { dari: e.clientY, awal: y, bergeser: false };
        }}
        onPointerMove={geser}
        onClick={() => {
          if (!seret.current.bergeser) setBuka(true);
        }}
      >
        <Code2 className="h-5 w-5" />
        {trafik.jumlahGagal > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-rose-500 px-1 text-center text-[11px] font-bold leading-5 text-white">
            {trafik.jumlahGagal}
          </span>
        )}
      </button>
    );

  return (
    <>
      <button
        type="button"
        aria-label="Tutup Developer Inspector"
        className="fixed inset-0 z-[60] bg-slate-950/45"
        onClick={() => setBuka(false)}
      />
      <aside
        aria-label="Developer Inspector"
        className="fixed inset-x-2 z-[61] h-[62dvh] max-h-[560px] overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:left-auto sm:w-[440px]"
        style={{ bottom: 'calc(var(--poni-bawah, 0px) + 8px)' }}
      >
        <PanelInspector trafik={trafik} sempit onTutup={() => setBuka(false)} />
      </aside>
    </>
  );
}

export default function DeveloperInspector({
  enabled,
  onClose,
}: {
  enabled: boolean;
  onClose: () => void;
}) {
  const trafik = useTrafik(enabled);
  const desktop = useMediaQuery('(min-width: 1024px)');
  if (!enabled) return null;
  return desktop ? (
    <InspectorDesktop trafik={trafik} onTutup={onClose} />
  ) : (
    <InspectorPonsel trafik={trafik} />
  );
}
