import { ConfirmDialog } from '../components/ui/Modal';
import { Alert } from '../components/ui/Surface';
import { KartuPeta } from '../features/lokasi/KartuPeta';
import { TitikServer } from '../features/lokasi/TitikServer';
import { TitikTersimpan } from '../features/lokasi/TitikTersimpan';
import { useLokasiAbsen } from '../features/lokasi/useLokasiAbsen';

/**
 * Halaman Lokasi Absen.
 *
 * Peta Leaflet terpusat pada titik kantor yang terdaftar di server
 * (`getlokasiabsen`). Menambah titik langsung dari peta: klik lokasi,
 * geser penandanya, lalu simpan. Titik yang ditandai "Pakai" menjadi
 * koordinat `last_latlong` yang dikirim ke `absen` dan `cekabsen`.
 *
 * Server tidak menyediakan endpoint untuk menambah atau memindahkan titik,
 * jadi titik yang dibuat di sini tersimpan di peramban saja. Yang
 * menentukan geofence tetap titik milik server.
 */
export default function LokasiAbsen() {
  const data = useLokasiAbsen();
  const {
    error,
    konfirmasiBersihkan,
    milikSaya,
    bersihkan,
    setKonfirmasiBersihkan,
  } = data;

  return (
    <div className="space-y-6">
      {error && <Alert tone="rose">{error}</Alert>}

      {/* ── Peta ─────────────────────────────────────────────────── */}
      <KartuPeta data={data} />

      {/* ── Titik milik pengguna ─────────────────────────────────── */}
      <TitikTersimpan data={data} />

      {/* ── Titik dari server ────────────────────────────────────── */}
      <TitikServer data={data} />

      <ConfirmDialog
        open={konfirmasiBersihkan}
        tone="danger"
        title="Hapus semua titik tersimpan?"
        message={`${milikSaya.length} titik yang tersimpan di perangkat ini akan dihapus. Titik kantor dari server tidak tersentuh. Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Ya, Hapus Semua"
        cancelLabel="Batal"
        onConfirm={bersihkan}
        onCancel={() => setKonfirmasiBersihkan(false)}
      />
    </div>
  );
}
