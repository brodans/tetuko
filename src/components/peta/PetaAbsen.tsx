/** Peta titik absen: penanda, radius, geser, dan ketuk untuk menambah titik. */
import { useEffect, useRef, useState } from 'react';
import {
  AttributionControl,
  LngLatBounds,
  Map as Peta,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Loader2, WifiOff } from 'lucide-react';
import useTemaGelap from '../../hooks/useTemaGelap';
import { alamatGaya, sesuaikanGaya } from './gaya';
import { lingkaran, zoomUntukRadius, type Koordinat } from './geometri';
import type { PetaAbsenProps, TitikPeta } from './tipe';
import './peta.css';

// Tanpa ini MapLibre mencari pekerjanya di sebelah berkas hasil build, yang tidak pernah ada di sana.
setWorkerUrl(workerUrl);

const JAWA_TIMUR: [number, number] = [112.7, -7.5];
const SUMBER_RADIUS = 'tetuko-radius';

const warnaTitik = (t: TitikPeta): string =>
  t.posisiDevices
    ? '#e11d48'
    : t.aktif
      ? '#2354b8'
      : t.dariServer
        ? '#059669'
        : '#b7791f';

const di = (t: Koordinat): [number, number] => [t.longitude, t.latitude];

/** Dirakit dengan textContent, supaya nama lokasi tidak pernah dibaca sebagai HTML. */
function elemenPenanda(t: TitikPeta): HTMLElement {
  const akar = document.createElement('div');
  akar.tabIndex = 0;
  akar.setAttribute('role', 'button');
  akar.setAttribute('aria-label', t.nama);
  if (t.posisiDevices) {
    akar.className = 'peta-saya';
    return akar;
  }
  akar.className = `peta-penanda${t.aktif ? ' aktif' : ''}`;
  akar.innerHTML = `<svg width="32" height="42" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 43s15-16.4 15-27A15 15 0 1 0 2 16c0 10.6 15 27 15 27Z" fill="${warnaTitik(t)}" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16" r="5.5" fill="#fff"/></svg>`;
  return akar;
}

function isiPopup(t: TitikPeta): HTMLElement {
  const akar = document.createElement('div');
  const baris = (tag: string, teks: string, kelas = '') => {
    const el = document.createElement(tag);
    el.textContent = teks;
    el.className = kelas;
    akar.append(el);
  };
  baris('strong', t.nama);
  if (t.radius > 0) baris('span', `Radius ${t.radius} m`);
  if (t.jarak != null)
    baris(
      'span',
      `${Math.round(t.jarak).toLocaleString('id-ID')} m dari Anda`,
      t.dalamRadius ? 'dalam' : 'luar',
    );
  baris('code', `${t.latitude.toFixed(6)}, ${t.longitude.toFixed(6)}`);
  return akar;
}

const radiusGeoJson = (titik: TitikPeta[]) => ({
  type: 'FeatureCollection' as const,
  features: titik
    .filter((t) => t.radius > 0)
    .map((t) => ({
      type: 'Feature' as const,
      properties: { warna: warnaTitik(t) },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [lingkaran(t, t.radius)],
      },
    })),
});

export default function PetaAbsen({
  titik,
  draggableId,
  onGeser,
  onKlikPeta,
  onPilih,
  fokus,
  className = '',
}: PetaAbsenProps) {
  const kotak = useRef<HTMLDivElement>(null);
  const petaRef = useRef<Peta | null>(null);
  const penanda = useRef(new Map<string, Marker>());
  const titikRef = useRef(titik);
  titikRef.current = titik;
  const aksi = useRef({ onGeser, onKlikPeta, onPilih });
  aksi.current = { onGeser, onKlikPeta, onPilih };
  const gelap = useTemaGelap();
  const gayaTampil = useRef(gelap);
  const [gagal, setGagal] = useState(false);
  const [memuat, setMemuat] = useState(true);

  useEffect(() => {
    let peta: Peta;
    try {
      peta = new Peta({
        container: kotak.current!,
        style: alamatGaya(gayaTampil.current),
        center: JAWA_TIMUR,
        zoom: 7.5,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        fadeDuration: 150,
      });
    } catch (e) {
      // Perangkat tanpa WebGL tetap bisa memakai daftar titik.
      console.warn('[peta]', e);
      setGagal(true);
      return;
    }
    peta.once('idle', () => setMemuat(false));
    peta.touchZoomRotate.disableRotation();
    peta.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    peta.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    peta.on('click', (e) =>
      aksi.current.onKlikPeta?.({
        latitude: e.lngLat.lat,
        longitude: e.lngLat.lng,
      }),
    );
    peta.on('style.load', () => {
      setGagal(false);
      sesuaikanGaya(peta, gayaTampil.current);
      // Mengganti gaya menghapus semua sumber, jadi radius dipasang ulang.
      peta.addSource(SUMBER_RADIUS, {
        type: 'geojson',
        data: radiusGeoJson(titikRef.current),
      });
      peta.addLayer({
        id: `${SUMBER_RADIUS}-isi`,
        type: 'fill',
        source: SUMBER_RADIUS,
        paint: { 'fill-color': ['get', 'warna'], 'fill-opacity': 0.14 },
      });
      peta.addLayer({
        id: `${SUMBER_RADIUS}-garis`,
        type: 'line',
        source: SUMBER_RADIUS,
        paint: {
          'line-color': ['get', 'warna'],
          'line-width': 1.5,
          'line-opacity': 0.8,
        },
      });
    });
    peta.on('error', (e) => {
      console.warn('[peta]', e.error?.message);
      if (!peta.getStyle()) setGagal(true);
    });
    petaRef.current = peta;
    const pengamat = new ResizeObserver(() => peta.resize());
    pengamat.observe(kotak.current!);
    return () => {
      pengamat.disconnect();
      petaRef.current = null;
      peta.remove();
    };
  }, []);

  useEffect(() => {
    if (gayaTampil.current === gelap) return;
    gayaTampil.current = gelap;
    petaRef.current?.setStyle(alamatGaya(gelap));
  }, [gelap]);

  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;
    const daftar = penanda.current;
    for (const t of titik) {
      const elemen = elemenPenanda(t);
      const geser = t.id === draggableId;
      const marker = new Marker({
        element: elemen,
        anchor: t.posisiDevices ? 'center' : 'bottom',
        draggable: geser,
      })
        .setLngLat(di(t))
        .setPopup(
          new Popup({
            offset: t.posisiDevices ? 14 : 40,
            closeButton: false,
            maxWidth: '260px',
          }).setDOMContent(isiPopup(t)),
        )
        .addTo(peta);
      elemen.addEventListener('click', () => aksi.current.onPilih?.(t.id));
      if (geser)
        marker.on('dragend', () => {
          const { lat, lng } = marker.getLngLat();
          aksi.current.onGeser?.(t.id, { latitude: lat, longitude: lng });
        });
      daftar.set(t.id, marker);
    }
    peta.getSource<GeoJSONSource>(SUMBER_RADIUS)?.setData(radiusGeoJson(titik));
    return () => {
      daftar.forEach((m) => m.remove());
      daftar.clear();
    };
  }, [titik, draggableId]);

  const sasaran = fokus?.id ? titik.find((t) => t.id === fokus.id) : undefined;
  const latitude = fokus?.latitude ?? sasaran?.latitude;
  const longitude = fokus?.longitude ?? sasaran?.longitude;
  const radius = sasaran?.radius;
  const kunciTitik = titik.map((t) => t.id).join('\0');

  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;
    if (latitude != null && longitude != null) {
      peta.easeTo({
        center: [longitude, latitude],
        zoom: zoomUntukRadius(radius),
        duration: 600,
      });
      return;
    }
    // Tanpa fokus khusus, semua titik terlihat sekaligus.
    const semua = titikRef.current;
    if (!semua.length) return;
    peta.fitBounds(
      semua.reduce((b, t) => b.extend(di(t)), new LngLatBounds()),
      { maxZoom: 16, padding: 56, duration: 500 },
    );
  }, [latitude, longitude, radius, kunciTitik]);

  return (
    <div className={`peta ${className}`}>
      <div
        ref={kotak}
        role="application"
        aria-label="Peta titik absen"
        className="h-full w-full"
      />
      {memuat && !gagal && (
        <p role="status" className="peta-memuat">
          <Loader2 className="h-4 w-4 animate-spin" /> Memuat peta
        </p>
      )}
      {gagal && (
        <div className="absolute inset-0 grid place-items-center bg-white/95 p-6 text-center dark:bg-slate-800/95">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            <WifiOff className="mx-auto mb-2 h-7 w-7" />
            Peta belum bisa dimuat. Periksa koneksi internet.
          </p>
        </div>
      )}
    </div>
  );
}
