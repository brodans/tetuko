import { AlertCircle, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

function formatTanggal(raw: string): string {
  if (!raw || raw === '—') return raw;
  const bersih = raw.trim();
  const isoM = bersih.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoM)
    return `${isoM[3].padStart(2, '0')}/${isoM[2].padStart(2, '0')}/${isoM[1]}`;
  const dmyM = bersih.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyM)
    return `${dmyM[1].padStart(2, '0')}/${dmyM[2].padStart(2, '0')}/${dmyM[3]}`;
  return bersih;
}
function pisahWaktu(raw: string): { tanggal: string; jam: string } {
  if (!raw || !raw.trim() || raw.trim() === '—')
    return { tanggal: '—', jam: '' };
  const bersih = raw.trim();
  if (bersih.includes('T')) {
    const [tglPart, jamPart] = bersih.split('T');
    return {
      tanggal: formatTanggal(tglPart),
      jam: jamPart.replace(/\.\d+Z?$/, ''),
    };
  }
  const spaceIdx = bersih.search(/\s+/);
  if (spaceIdx > 0) {
    const tglPart = bersih.slice(0, spaceIdx).trim();
    const jamPart = bersih.slice(spaceIdx).trim();
    if (/^\d{1,2}:\d{2}/.test(jamPart))
      return { tanggal: formatTanggal(tglPart), jam: jamPart };
    const bagian = bersih.split(/\s+/);
    const jamKandidat = bagian[bagian.length - 1];
    if (/^\d{1,2}:\d{2}/.test(jamKandidat))
      return {
        tanggal: formatTanggal(bagian.slice(0, -1).join(' ')),
        jam: jamKandidat,
      };
    return { tanggal: formatTanggal(bersih), jam: '' };
  }
  return { tanggal: formatTanggal(bersih), jam: '' };
}
export function CellWaktu({ nilai }: { nilai: string }) {
  const { tanggal, jam } = pisahWaktu(nilai);
  if (tanggal === '—' && !jam)
    return (
      <span className="text-slate-400 dark:text-slate-500 text-xs">—</span>
    );
  return (
    <div>
      <div className="tabular-nums text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
        {tanggal}
      </div>
      {jam && (
        <div className="tabular-nums text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap">
          {jam}
        </div>
      )}
    </div>
  );
}
export function Lencana({
  nilai,
  ya = 'Disetujui',
  tidak = 'Ditolak',
}: {
  nilai: boolean | null;
  ya?: string;
  tidak?: string;
}) {
  if (nilai === true)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
        <Check className="w-3 h-3" />
        {ya}
      </span>
    );
  if (nilai === false)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-900/30 dark:text-rose-400">
        <X className="w-3 h-3" />
        {tidak}
      </span>
    );
  return <span className="text-slate-400 dark:text-slate-500 text-xs">—</span>;
}
export function Pesan({
  tipe,
  children,
}: {
  tipe: 'info' | 'error' | 'sukses';
  children: React.ReactNode;
}) {
  const kelas = {
    info: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-800/40',
    error:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800/40',
    sukses:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/40',
  }[tipe];
  return (
    <div
      className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${kelas}`}
    >
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
export function SkeletonBaris({ cols = 6 }: { cols?: number }) {
  return (
    <tr className="animate-pulse">
      {[...Array(cols)].map((_, i) => (
        <td key={i} className="px-3 py-2.5">
          <div
            className="h-3.5 rounded bg-slate-200 dark:bg-slate-700"
            style={{ width: `${55 + ((i * 13) % 40)}%` }}
          />
        </td>
      ))}
    </tr>
  );
}

export function Peta({
  lat,
  lng,
  judul,
}: {
  lat: number;
  lng: number;
  judul?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<ReturnType<typeof L.map> | null>(null);
  const markerRef = useRef<ReturnType<typeof L.circleMarker> | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const map = L.map(el, { zoomControl: true }).setView([lat, lng], 17);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);
    const marker = L.circleMarker([lat, lng], {
      radius: 9,
      color: '#4f46e5',
      weight: 3,
      fillColor: '#4f46e5',
      fillOpacity: 0.5,
    })
      .addTo(map)
      .bindPopup(judul || 'Lokasi presensi')
      .openPopup();
    mapRef.current = map;
    markerRef.current = marker;
    let rafId: number;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => map.invalidateSize());
    });
    ro.observe(el);
    const t = setTimeout(() => map.invalidateSize(), 50);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(rafId);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dependensi dipertahankan agar perilaku tidak berubah
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    marker
      .setLatLng([lat, lng])
      .bindPopup(judul || 'Lokasi presensi')
      .openPopup();
    map.setView([lat, lng], map.getZoom(), { animate: false });
  }, [lat, lng, judul]);
  return (
    <div
      ref={ref}
      className="aspect-square w-full rounded-b-2xl overflow-hidden"
    />
  );
}

export function Paginasi({
  halaman,
  totalHalaman,
  onPilih,
  disabled,
}: {
  halaman: number;
  totalHalaman: number;
  onPilih: (h: number) => void;
  disabled?: boolean;
}) {
  if (!totalHalaman || totalHalaman <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-3 mt-4">
      <button
        type="button"
        onClick={() => onPilih(halaman - 1)}
        disabled={disabled || halaman <= 1}
        className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
      >
        <ChevronLeft className="w-4 h-4" />
        Sebelumnya
      </button>
      <span className="text-sm text-slate-500 dark:text-slate-400">
        {halaman} / {totalHalaman}
      </span>
      <button
        type="button"
        onClick={() => onPilih(halaman + 1)}
        disabled={disabled || halaman >= totalHalaman}
        className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
      >
        Berikutnya
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}

export function Tabel({
  kolom,
  children,
  lebar,
}: {
  kolom: string[];
  children: React.ReactNode;
  lebar?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
      <table className={`text-sm ${lebar || 'w-full'}`}>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50">
            {kolom.map((k) => (
              <th
                key={k}
                className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-400 dark:text-slate-500 whitespace-nowrap"
              >
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
          {children}
        </tbody>
      </table>
    </div>
  );
}
