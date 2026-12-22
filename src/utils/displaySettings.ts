export type AppThemeMode = 'night' | 'day';
export type DeviceDisplayMode = 'auto' | 'mobile-lite' | 'tablet' | 'desktop';
export type ResolvedDeviceMode = 'mobile-lite' | 'tablet' | 'desktop';

export interface DisplaySettings {
  theme: AppThemeMode;
  deviceMode: DeviceDisplayMode;
}

export const DISPLAY_SETTINGS_STORAGE_KEY = 'bkwa_display_settings_v1';
export const DISPLAY_SETTINGS_EVENT = 'bkwa-display-settings-updated';

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  theme: 'night',
  deviceMode: 'auto',
};

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  try {
    const ua = navigator.userAgent || '';
    const isClassicIOS = /iPhone|iPad|iPod/i.test(ua);
    const isIPadOS = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
    return isClassicIOS || isIPadOS;
  } catch {
    return false;
  }
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  try {
    return /Android/i.test(navigator.userAgent || '');
  } catch {
    return false;
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const mediaStandalone =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone =
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    return Boolean(mediaStandalone || iosStandalone);
  } catch {
    return false;
  }
}

export function detectDeviceSummary(): {
  label: string;
  recommendedMode: ResolvedDeviceMode;
  isIOS: boolean;
  isAndroid: boolean;
} {
  const ios = isIOSDevice();
  const android = isAndroidDevice();
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;

  if (ios && width < 768) {
    return { label: 'iPhone (iOS Safari)', recommendedMode: 'mobile-lite', isIOS: true, isAndroid: false };
  }
  if (ios) {
    return { label: 'iPad (iPadOS Safari)', recommendedMode: 'tablet', isIOS: true, isAndroid: false };
  }
  if (android && width < 768) {
    return { label: 'HP Android', recommendedMode: 'mobile-lite', isIOS: false, isAndroid: true };
  }
  if (android) {
    return { label: 'Tablet Android', recommendedMode: 'tablet', isIOS: false, isAndroid: true };
  }
  if (width < 768) {
    return { label: 'Smartphone / Layar Kecil', recommendedMode: 'mobile-lite', isIOS: ios, isAndroid: android };
  }
  if (width < 1180) {
    return { label: 'Tablet / Layar Sedang', recommendedMode: 'tablet', isIOS: ios, isAndroid: android };
  }
  return { label: 'Desktop / Laptop', recommendedMode: 'desktop', isIOS: ios, isAndroid: android };
}

export function resolveEffectiveDeviceMode(deviceMode: DeviceDisplayMode): ResolvedDeviceMode {
  if (deviceMode !== 'auto') return deviceMode;
  return detectDeviceSummary().recommendedMode;
}

export function getDisplaySettings(): DisplaySettings {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_DISPLAY_SETTINGS;
    const raw = localStorage.getItem(DISPLAY_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_DISPLAY_SETTINGS;
    const parsed = JSON.parse(raw);
    const theme: AppThemeMode = parsed?.theme === 'day' ? 'day' : 'night';
    const validModes: DeviceDisplayMode[] = ['auto', 'mobile-lite', 'tablet', 'desktop'];
    const deviceMode: DeviceDisplayMode = validModes.includes(parsed?.deviceMode)
      ? parsed.deviceMode
      : 'auto';
    return { theme, deviceMode };
  } catch {
    return DEFAULT_DISPLAY_SETTINGS;
  }
}

export function applyDisplaySettingsToDom(settings: DisplaySettings): ResolvedDeviceMode {
  const effectiveMode = resolveEffectiveDeviceMode(settings.deviceMode);
  try {
    const root = document.documentElement;
    if (settings.theme === 'night') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-theme', settings.theme);
    root.setAttribute('data-device-mode', effectiveMode);
    root.setAttribute('data-device-pref', settings.deviceMode);

    if (isIOSDevice()) {
      root.setAttribute('data-ios', 'true');
    } else {
      root.removeAttribute('data-ios');
    }

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', settings.theme === 'day' ? '#fafaf9' : '#0c0a09');
    }
  } catch {
    // Abaikan jika DOM belum siap
  }
  return effectiveMode;
}

export function saveDisplaySettings(next: DisplaySettings): ResolvedDeviceMode {
  try {
    localStorage.setItem(DISPLAY_SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('Tidak dapat menyimpan pengaturan tampilan ke localStorage:', err);
  }
  const effectiveMode = applyDisplaySettingsToDom(next);
  try {
    window.dispatchEvent(new CustomEvent(DISPLAY_SETTINGS_EVENT, { detail: { ...next, effectiveMode } }));
  } catch {
    // Ignore on restricted environments
  }
  return effectiveMode;
}
