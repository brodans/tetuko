import PetaAbsen from '../../components/peta';
import { Modal } from '../../components/ui/Modal';
import { ActionButton } from '../../components/ui/Surface';
import { type DataPresensi } from './usePresensi';

/** Memilih titik sementara di peta. */
export function PilihTitik({ data }: { data: DataPresensi }) {
  const {
    pilihOpen,
    setPilihOpen,
    setDrafPeta,
    drafPeta,
    setKoordinatSementara,
    setDialogAbsenOpen,
    titikPeta,
  } = data;
  return (
    <>
      {pilihOpen && (
        <Modal
          open
          onClose={() => {
            setPilihOpen(false);
            setDrafPeta(null);
          }}
          size="lg"
          flush
          title="Pilih Titik Absen"
          footer={
            <>
              <span className="modal-info tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {drafPeta
                  ? `${drafPeta.latitude.toFixed(6)}, ${drafPeta.longitude.toFixed(6)}`
                  : 'Pilih koordinat'}
              </span>
              <ActionButton
                variant="ghost"
                onClick={() => {
                  setPilihOpen(false);
                  setDrafPeta(null);
                }}
              >
                Batal
              </ActionButton>
              <ActionButton
                variant="primary"
                disabled={!drafPeta}
                onClick={() => {
                  if (!drafPeta) return;
                  setKoordinatSementara(drafPeta);
                  setDrafPeta(null);
                  setPilihOpen(false);
                  setDialogAbsenOpen(false);
                }}
              >
                Pakai Titik Ini
              </ActionButton>
            </>
          }
        >
          <div className="h-[min(60dvh,520px)]">
            <PetaAbsen
              titik={titikPeta}
              draggableId={drafPeta ? '__draf__' : null}
              onKlikPeta={(koordinat) => {
                setDrafPeta(koordinat);
                setDialogAbsenOpen(false);
              }}
              onGeser={(_id, koordinat) => setDrafPeta(koordinat)}
              fokus={drafPeta}
              className="h-full"
            />
          </div>
        </Modal>
      )}
    </>
  );
}
