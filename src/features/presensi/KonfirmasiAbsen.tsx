import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { ActionButton, Alert } from '../../components/ui/Surface';
import { getNowWIBTime } from '../../lib/dateFormatter';
import { TIPE_IJIN_LABEL } from '../../lib/presensiContract';
import { labelCheckType } from '../../lib/viewModels';
import { ConfirmRow } from './ConfirmRow';
import { type DataPresensi } from './usePresensi';

/** Ringkasan sebelum absen dikirim. */
export function KonfirmasiAbsen({ data }: { data: DataPresensi }) {
  const {
    dialogAbsenOpen,
    setDialogAbsenOpen,
    checkType,
    submitting,
    submitAbsen,
    errorAbsen,
    selectedWorkCode,
    titikPakai,
    koordinat,
    geofence,
    isWfh,
    kirimIjin,
    typeIjin,
  } = data;
  return (
    <>
      {dialogAbsenOpen && (
        <Modal
          open
          onClose={() => setDialogAbsenOpen(false)}
          size="md"
          title={`Konfirmasi ${labelCheckType(String(checkType))}`}
          icon={<ShieldCheck className="w-5 h-5 text-blue-500" />}
          footer={
            <div className="flex justify-end gap-2">
              <ActionButton
                variant="ghost"
                onClick={() => setDialogAbsenOpen(false)}
                icon={<XCircle className="w-4 h-4" />}
              >
                Batal
              </ActionButton>
              <ActionButton
                loading={submitting}
                className="flex-1 min-w-0"
                onClick={() => void submitAbsen()}
                icon={<CheckCircle2 className="w-4 h-4" />}
              >
                Absen
              </ActionButton>
            </div>
          }
        >
          <div className="space-y-4">
            {errorAbsen && <Alert tone="rose">{errorAbsen}</Alert>}

            <div className="space-y-2 text-sm">
              <ConfirmRow
                label="Waktu"
                value={`${getNowWIBTime().slice(0, 8)} WIB`}
              />
              <ConfirmRow
                label="Work Code"
                value={selectedWorkCode?.nama ?? '-'}
              />
              <ConfirmRow
                label="Tipe"
                value={labelCheckType(String(checkType))}
              />
              <ConfirmRow label="Titik Absen" value={titikPakai?.nama ?? '-'} />
              <ConfirmRow
                label="Koordinat"
                value={
                  koordinat
                    ? `${koordinat.latitude.toFixed(6)}, ${koordinat.longitude.toFixed(6)}`
                    : '-'
                }
              />
              <ConfirmRow
                label="Jarak ke Titik Server"
                value={
                  geofence.distance !== null
                    ? `${Math.round(geofence.distance).toLocaleString('id-ID')} m`
                    : '-'
                }
              />
              <ConfirmRow label="WFH" value={isWfh ? 'Ya' : 'Tidak'} />
              {kirimIjin && (
                <ConfirmRow
                  label="Izin"
                  value={TIPE_IJIN_LABEL[typeIjin] ?? typeIjin}
                />
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
