/**
 * Aktivasi langganan (TETUKO).
 *
 * Mendukung dua bentuk pemanggilan:
 * - Bentuk TETUKO (lengkap): { username, orderId, paketId, paketLabel, nominal, durasi, satuan, metode, usernameLabel }
 * - Bentuk kompat (modal): { orderId, metode, nominal } -> username/label diambil dari sesi app
 */
import { apiUrl } from './apiBase';
import { catatPembayaran, loadLangganan } from './langgananFirestore';
import { loadAppAuthSession } from './appAuthSession';

export interface HasilAktivasiLangganan {
  ok: boolean;
  pesan: string;
  status?: string;
  masaAkhir?: string;
  tagihan?: any;
  langganan?: any;
}

export async function aktifkanLangganan(
  params: any,
): Promise<HasilAktivasiLangganan> {
  const session = loadAppAuthSession();
  const username = String(
    params?.username ||
      session?.user?.username ||
      (session?.role === 'admin' ? 'admin' : '') ||
      '',
  )
    .trim()
    .toLowerCase();
  const usernameLabel = String(
    params?.usernameLabel ||
      session?.user?.displayName ||
      session?.user?.username ||
      username ||
      '',
  ).trim();
  const orderId = String(params?.orderId || '').trim();
  const metode = (params?.metode || 'qris_midtrans') as
    'qris_midtrans' | 'qris' | 'transfer';
  const nominal = Number(params?.nominal || 0);
  const paketId = String(params?.paketId || 'manual');
  const paketLabel = String(params?.paketLabel || paketId || 'Paket');
  const durasi = Math.max(1, Number(params?.durasi || 30));
  const satuan = (
    ['hari', 'bulan', 'tahun'].includes(String(params?.satuan))
      ? params.satuan
      : 'hari'
  ) as 'hari' | 'bulan' | 'tahun';

  if (!username)
    return { ok: false, pesan: 'Sesi tidak valid. Muat ulang halaman.' };
  if (!orderId) return { ok: false, pesan: 'Order ID tidak valid.' };

  // Midtrans: wajib verifikasi server-side
  if (metode === 'qris_midtrans') {
    try {
      const res = await fetch(apiUrl('/api/billing-aktivasi'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          usernameLabel,
          orderId,
          paketId,
          paketLabel,
          nominal,
          durasi,
          satuan,
          metode,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          pesan:
            data?.pesan ||
            data?.error ||
            `Verifikasi pembayaran gagal (HTTP ${res.status}).`,
          status: data?.status,
          tagihan: data?.tagihan ?? null,
        };
      }
      return {
        ok: true,
        pesan: data?.pesan || 'Pembayaran terverifikasi. Langganan aktif.',
        status: data?.status,
        masaAkhir: data?.langganan?.masaAkhir || data?.masaAkhir,
        tagihan: data?.tagihan ?? null,
        langganan: data?.langganan ?? null,
      };
    } catch (err: any) {
      return {
        ok: false,
        pesan:
          err?.message || 'Gagal menghubungi server verifikasi pembayaran.',
      };
    }
  }

  // Manual (qris / transfer): catat langsung (batas jujur)
  try {
    const result = await catatPembayaran({
      username,
      usernameLabel,
      orderId,
      paketId,
      paketLabel,
      nominal,
      durasi,
      satuan,
      metode,
      sumber: 'manual',
    });
    const langganan = await loadLangganan(username);
    return {
      ok: true,
      pesan: 'Pembayaran dicatat. Langganan diperpanjang.',
      masaAkhir: result.masaAkhir,
      tagihan: { id: orderId, status: 'lunas', nominal } as any,
      langganan: (langganan || {
        username,
        masaAkhir: result.masaAkhir,
      }) as any,
    };
  } catch (err: any) {
    return { ok: false, pesan: err?.message || 'Gagal mencatat pembayaran.' };
  }
}
