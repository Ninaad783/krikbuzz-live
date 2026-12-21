import { api } from './api';
import { BallRecord } from './types';

let swRegistration: ServiceWorkerRegistration | null = null;

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js');
    return swRegistration;
  } catch {
    return null;
  }
}

export async function enableWicketNotifications(
  matchId: string,
  token?: string | null
): Promise<{ ok: boolean; reason?: string }> {
  if (!('Notification' in window)) {
    return { ok: false, reason: 'Browser does not support notifications' };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, reason: 'Notification permission denied' };
  }

  const reg = swRegistration || (await registerServiceWorker());
  if (reg && 'PushManager' in window) {
    try {
      const { publicKey } = await api.getVapidKey();
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
        }));
      await api.subscribePush(sub.toJSON(), matchId, token);
    } catch {
      // Fallback: local Service Worker notification on wicket WS event still works
    }
  }
  return { ok: true };
}

export async function showWicketAlert(ball: BallRecord, scoreText: string): Promise<void> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const title = `WICKET! ${ball.dismissedPlayer || ball.batter} OUT`;
  const options: NotificationOptions = {
    body: `${ball.wicketType.toUpperCase()} by ${ball.bowler} · ${scoreText}`,
    icon: '/icon.svg',
    tag: `wicket-${ball.seq}`,
  };
  try {
    const reg = swRegistration || (await navigator.serviceWorker?.getRegistration());
    if (reg) {
      await reg.showNotification(title, options);
      return;
    }
  } catch {
    // Fallback to Notification constructor
  }
  new Notification(title, options);
}
