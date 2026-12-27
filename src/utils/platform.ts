import type { DeviceFormFactor, DevicePlatform, PeerPresence } from '../types';

export const PLATFORM_LABELS: Record<DevicePlatform, string> = {
  android: 'اندروید',
  windows: 'ویندوز',
  macos: 'مک',
  linux: 'لینوکس',
  ios: 'آیفون / آیپد',
  web: 'مرورگر وب',
};

export interface LocalPlatformInfo {
  platform: DevicePlatform;
  formFactor: DeviceFormFactor;
  label: string;
}

export function detectLocalPlatform(): LocalPlatformInfo {
  if (typeof navigator === 'undefined') {
    return { platform: 'web', formFactor: 'desktop', label: 'مرورگر وب' };
  }

  const ua = navigator.userAgent.toLowerCase();
  const uaDataPlatform = (
    navigator as Navigator & { userAgentData?: { platform?: string; mobile?: boolean } }
  ).userAgentData;
  const plat = (uaDataPlatform?.platform || navigator.platform || '').toLowerCase();

  if (ua.includes('android')) {
    return { platform: 'android', formFactor: 'mobile', label: 'اندروید' };
  }
  if (/iphone|ipad|ipod/.test(ua)) {
    return { platform: 'ios', formFactor: 'mobile', label: 'آیفون / آیپد' };
  }
  if (plat.includes('win') || ua.includes('windows')) {
    return { platform: 'windows', formFactor: 'desktop', label: 'ویندوز' };
  }
  if (plat.includes('mac') || ua.includes('macintosh')) {
    return { platform: 'macos', formFactor: 'desktop', label: 'مک' };
  }
  if (plat.includes('linux') || ua.includes('linux')) {
    return { platform: 'linux', formFactor: 'desktop', label: 'لینوکس' };
  }
  return {
    platform: 'web',
    formFactor: uaDataPlatform?.mobile ? 'mobile' : 'desktop',
    label: 'مرورگر وب',
  };
}

export type BridgeModeId =
  | 'android_to_android'
  | 'windows_to_windows'
  | 'android_to_windows'
  | 'windows_to_android';

export function resolveBridgeSummary(peers: PeerPresence[]): {
  label: string;
  controllerPlatform: DevicePlatform | null;
  hostPlatform: DevicePlatform | null;
  isAndroidHost: boolean;
} {
  const controller = peers.find((p) => p.role === 'controller');
  const host = peers.find((p) => p.role === 'host');
  if (!controller || !host) {
    return {
      label: '',
      controllerPlatform: controller?.platform ?? null,
      hostPlatform: host?.platform ?? null,
      isAndroidHost: host?.platform === 'android',
    };
  }
  const cLabel = PLATFORM_LABELS[controller.platform || 'web'];
  const hLabel = PLATFORM_LABELS[host.platform || 'web'];
  return {
    label: `${cLabel} ← ${hLabel}`,
    controllerPlatform: controller.platform ?? 'web',
    hostPlatform: host.platform ?? 'web',
    isAndroidHost: host.platform === 'android',
  };
}
