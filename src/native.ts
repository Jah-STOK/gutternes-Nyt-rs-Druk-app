import { Capacitor } from '@capacitor/core';

/** True inside the iPhone/Android app, false in a normal browser. */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform();
export const nativePlatform = (): string => Capacitor.getPlatform();

/** Short tap feedback. Real haptics in the app (also on iPhone, where the browser has none); vibrate() elsewhere. */
export function nativeTap(kind: 'light' | 'medium' | 'heavy' = 'light'): boolean {
  if (!isNativeApp()) return false;
  void import('@capacitor/haptics').then(({ Haptics, ImpactStyle }) =>
    Haptics.impact({ style: kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light }),
  ).catch(() => undefined);
  return true;
}

/** App-only setup: dark status bar over the purple background, hide the splash, and Android's back button
 *  sends the app to the background (so you stay in the room for 10 minutes) instead of closing it. */
export async function initNative(): Promise<void> {
  if (!isNativeApp()) return;
  document.documentElement.classList.add('native-app');
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Dark });
    if (nativePlatform() === 'android') await StatusBar.setOverlaysWebView({ overlay: true });
  } catch { /* plugin missing on this platform */ }
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide({ fadeOutDuration: 250 });
  } catch { /* ignore */ }
  try {
    const { App } = await import('@capacitor/app');
    await App.addListener('backButton', () => { void App.minimizeApp(); });
  } catch { /* ignore */ }
}
