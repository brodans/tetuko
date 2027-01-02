import { type TrayNavigateTarget } from '../lib/nativeTray';
import { SERVER_PROFILES, type ServerProfileId } from '../lib/serverProfiles';
import { defaultPageForProfile } from '../lib/routes';

export function trayTargetToProfile(
  target: TrayNavigateTarget,
): ServerProfileId | null {
  if (target === 'preset') return null;
  if (target === 'absen:jatim') return 'jatim';
  if (target === 'absen:madiun') return 'madiun';
  return null;
}
export function trayTargetToPageId(
  target: TrayNavigateTarget,
  profileId?: ServerProfileId | null,
): string {
  if (target === 'preset') return 'preset';
  if (target === 'absen:jatim' || target === 'absen:madiun')
    return 'tabPresensi';
  if (profileId)
    return defaultPageForProfile(
      profileId,
      SERVER_PROFILES.find((p) => p.id === profileId)?.mode || 'bkd-rpc',
    );
  return 'tabBeranda';
}
export const PENDING_TRAY_TARGET_KEY = 'tetuko_pending_tray_target';
