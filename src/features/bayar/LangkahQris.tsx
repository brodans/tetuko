import { Download, Maximize2 } from 'lucide-react';
import { Suspense } from 'react';
import { KartuQris, KartuQrisSkeleton } from './KartuQris';
import { Nominal } from './RingkasanPaket';
import { TombolKonfirmasiWa } from './TombolKonfirmasiWa';
import { type DataBayar } from './usePembayaran';

/** Langkah 3: pindai QRIS. */
export function LangkahQris({ data }: { data: DataBayar }) {
  const {
    langkah,
    terpilih,
    ringkasan,
    setPerbesar,
    qrDataUrl,
    lebarKartu,
    qrTeks,
    setQrDataUrl,
    unduh,
    urlWa,
    bekerja,
    konfirmasiManual,
  } = data;
  return (
    <>
      {langkah === 'qris' && (
        <div className="space-y-3.5">
          <Nominal
            besar={terpilih?.harga ?? 0}
            username={ringkasan?.username ?? ''}
          />

          {/* Kartu bisa diklik untuk memperbesar — pemindai di HP
                  sering struggled dengan QR yang tampil kecil. */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setPerbesar(true)}
              disabled={!qrDataUrl}
              className="group relative rounded-[20px] transition-transform duration-200 hover:scale-[1.01] disabled:cursor-default"
              aria-label="Perbesar kode QR"
            >
              <Suspense fallback={<KartuQrisSkeleton lebar={lebarKartu} />}>
                <KartuQris
                  qrisString={qrTeks}
                  lebar={lebarKartu}
                  onSiap={setQrDataUrl}
                />
              </Suspense>
              {qrDataUrl && (
                <span className="absolute inset-0 flex items-center justify-center rounded-[20px] bg-slate-900/0 group-hover:bg-slate-900/40 transition-colors duration-200">
                  <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 text-[11px] font-bold text-slate-800 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    <Maximize2 className="w-3.5 h-3.5" />
                    Perbesar
                  </span>
                </span>
              )}
            </button>
          </div>

          {/*
                Hanya "Unduh". Tombol "Salin QR" dihapus: menyalin string
                QRIS tidak berguna bagi siapa pun — memindai QR butuh
                gambarnya, bukan teks TLV-nya — dan hanya menambah satu
                tombol yang bisa dikira sudah menyelesaikan pembayaran.
              */}
          <button
            type="button"
            onClick={unduh}
            disabled={!qrDataUrl}
            className="w-full py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            Unduh QR (PNG)
          </button>

          <TombolKonfirmasiWa
            url={urlWa}
            bekerja={bekerja}
            onKonfirmasi={() => void konfirmasiManual('qris')}
          />
        </div>
      )}
    </>
  );
}
