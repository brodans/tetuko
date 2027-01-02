import { useEffect, useRef, useState } from 'react';
import { Loader2, Minus, Plus } from 'lucide-react';
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import { Pesan } from './bagian';

const ZOOM = [1, 1.5, 2, 3];
/** Layar rapat tidak butuh lebih dari ini; kanvas yang lebih besar menghabiskan memori ponsel. */
const RASIO_MAKS = 2;

/**
 * Satu halaman. Digambar saat mendekati layar dan dilepas lagi saat jauh, supaya dokumen panjang
 * tidak menumpuk kanvas.
 */
function HalamanPdf({
  dokumen,
  nomor,
  lebar,
}: {
  dokumen: PDFDocumentProxy;
  nomor: number;
  lebar: number;
}) {
  const wadah = useRef<HTMLDivElement>(null);
  const [dekat, setDekat] = useState(false);
  // Sebelum ukurannya diketahui, anggap kertas A4 tegak.
  const [rasio, setRasio] = useState(297 / 210);

  useEffect(() => {
    const el = wadah.current;
    if (!el) return;
    const pengamat = new IntersectionObserver(
      ([isi]) => setDekat(isi.isIntersecting),
      { rootMargin: '600px 0px' },
    );
    pengamat.observe(el);
    return () => pengamat.disconnect();
  }, []);

  useEffect(() => {
    if (!dekat || lebar <= 0) return;
    let batal: (() => void) | undefined;
    let selesai = false;
    void (async () => {
      const halaman = await dokumen.getPage(nomor);
      if (selesai) return;
      const asli = halaman.getViewport({ scale: 1 });
      setRasio(asli.height / asli.width);
      const kepadatan = Math.min(window.devicePixelRatio || 1, RASIO_MAKS);
      const viewport = halaman.getViewport({
        scale: (lebar / asli.width) * kepadatan,
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = 'block h-full w-full';
      const tugas = halaman.render({ canvas, viewport });
      batal = () => tugas.cancel();
      await tugas.promise;
      if (!selesai) wadah.current?.replaceChildren(canvas);
    })().catch((err: { name?: string }) => {
      if (err?.name !== 'RenderingCancelledException')
        console.warn('[pdf] Halaman gagal digambar:', nomor, err);
    });
    const el = wadah.current;
    return () => {
      selesai = true;
      batal?.();
      el?.replaceChildren();
    };
  }, [dokumen, nomor, lebar, dekat]);

  return (
    <div
      ref={wadah}
      role="img"
      aria-label={`Halaman ${nomor}`}
      className="mx-auto overflow-hidden rounded-lg bg-white shadow-md"
      style={{ width: lebar, height: lebar * rasio }}
    />
  );
}

/** Penampil PDF di dalam aplikasi, karena WebView Android tidak bisa membuka PDF sendiri. */
export function PenampilPdf({ url }: { url: string }) {
  const wadah = useRef<HTMLDivElement>(null);
  const [dokumen, setDokumen] = useState<PDFDocumentProxy | null>(null);
  const [galat, setGalat] = useState(false);
  const [lebar, setLebar] = useState(0);
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    let tugas: PDFDocumentLoadingTask | undefined;
    let batal = false;
    setDokumen(null);
    setGalat(false);
    void (async () => {
      const [pdfjs, worker, data] = await Promise.all([
        import('pdfjs-dist/legacy/build/pdf.mjs'),
        import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
        fetch(url).then((r) => r.arrayBuffer()),
      ]);
      if (batal) return;
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      tugas = pdfjs.getDocument({ data });
      const hasil = await tugas.promise;
      if (!batal) setDokumen(hasil);
    })().catch((err) => {
      console.warn('[pdf] Dokumen gagal dibuka:', err);
      if (!batal) setGalat(true);
    });
    return () => {
      batal = true;
      void tugas?.destroy();
    };
  }, [url]);

  useEffect(() => {
    const el = wadah.current;
    if (!el) return;
    const ukur = () => setLebar(Math.min(el.clientWidth - 24, 900));
    ukur();
    const pengamat = new ResizeObserver(ukur);
    pengamat.observe(el);
    return () => pengamat.disconnect();
  }, []);

  const tombol =
    'grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800';
  return (
    <div className="relative h-[68dvh] bg-slate-200/70 dark:bg-slate-950">
      <div
        ref={wadah}
        className="custom-scrollbar h-full overflow-auto overscroll-contain"
      >
        {galat ? (
          <div className="p-4">
            <Pesan tipe="error">PDF ini tidak bisa dibuka.</Pesan>
          </div>
        ) : !dokumen ? (
          <div className="grid h-full place-items-center">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600 dark:text-blue-400" />
          </div>
        ) : (
          <div className="w-max min-w-full space-y-3 p-3 pb-16">
            {Array.from({ length: dokumen.numPages }, (_, n) => (
              <HalamanPdf
                key={n}
                dokumen={dokumen}
                nomor={n + 1}
                lebar={lebar * ZOOM[zoom]}
              />
            ))}
          </div>
        )}
      </div>
      {dokumen && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center rounded-2xl border border-slate-200 bg-white p-1 text-xs font-bold tabular-nums text-slate-700 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
          <button
            type="button"
            className={tombol}
            aria-label="Perkecil"
            disabled={zoom === 0}
            onClick={() => setZoom((z) => z - 1)}
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-24 text-center">
            {ZOOM[zoom] * 100}% · {dokumen.numPages} hal
          </span>
          <button
            type="button"
            className={tombol}
            aria-label="Perbesar"
            disabled={zoom === ZOOM.length - 1}
            onClick={() => setZoom((z) => z + 1)}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
