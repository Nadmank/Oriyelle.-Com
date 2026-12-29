import {useCallback, useEffect, useState} from 'react';

export type ClientPushRole = 'customer' | 'seller' | 'admin';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getPushServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) {
    throw new Error('এই ব্রাউজারে সার্ভিস ওয়ার্কার সাপোর্ট নেই।');
  }

  let reg = await navigator.serviceWorker.getRegistration('/');
  if (!reg) {
    reg = await navigator.serviceWorker.register('/sw-push.js', {scope: '/'});
  }

  if (reg.installing) {
    await new Promise<void>((resolve) => {
      const sw = reg!.installing!;
      const onStateChange = () => {
        if (sw.state === 'activated' || sw.state === 'redundant') {
          sw.removeEventListener('statechange', onStateChange);
          resolve();
        }
      };
      sw.addEventListener('statechange', onStateChange);
      window.setTimeout(resolve, 4000);
    });
  }

  const readyReg = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<ServiceWorkerRegistration>((resolve) =>
      window.setTimeout(() => resolve(reg!), 4000),
    ),
  ]);
  return readyReg || reg;
}

function isIosSafariNotStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as {standalone?: boolean}).standalone === true;
  return isIos && !isStandalone;
}

export function usePushNotifications(options: {
  role: ClientPushRole;
  enabled?: boolean;
}) {
  const {role, enabled = true} = options;
  const supported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;

  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'default',
  );
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const needsIosInstall = isIosSafariNotStandalone();

  const syncExistingSubscription = useCallback(async () => {
    if (!supported || !enabled) return;
    if (Notification.permission !== 'granted') {
      setSubscribed(false);
      return;
    }
    try {
      const reg = await getPushServiceWorkerRegistration();
      const existing = await reg.pushManager.getSubscription();
      if (!existing) {
        setSubscribed(false);
        return;
      }
      const subJson = existing.toJSON();
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'OriyellePortal',
        },
        body: JSON.stringify({role, subscription: subJson}),
      });
      if (res.ok) {
        setSubscribed(true);
      }
    } catch {
      // Keep quiet on background sync
    }
  }, [supported, enabled, role]);

  useEffect(() => {
    if (supported) {
      setPermission(Notification.permission);
      if (enabled && Notification.permission === 'granted') {
        void syncExistingSubscription();
      }
    }
  }, [supported, enabled, syncExistingSubscription]);

  const enablePush = useCallback(async (): Promise<boolean> => {
    setError(null);
    setNotice(null);

    if (isIosSafariNotStandalone()) {
      setError(
        'iPhone-এ নোটিফিকেশন পেতে আগে Safari-র Share বাটন থেকে "Add to Home Screen" করে অ্যাপটি ইনস্টল করুন।',
      );
      return false;
    }

    if (!supported) {
      setError('এই ব্রাউজার বা ডিভাইসে ফোনের পুশ নোটিফিকেশন সাপোর্ট করে না।');
      return false;
    }

    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        setError(
          perm === 'denied'
            ? 'ব্রাউজার সেটিংস থেকে নোটিফিকেশন ব্লক করা আছে। সাইট সেটিংসে Allow করুন।'
            : 'নোটিফিকেশন অনুমতি দেওয়া হয়নি।',
        );
        return false;
      }

      const keyRes = await fetch('/api/push/public-key', {
        credentials: 'include',
      });
      const keyData = (await keyRes.json().catch(() => ({}))) as {
        publicKey?: string;
        error?: string;
      };
      if (!keyRes.ok || !keyData.publicKey) {
        throw new Error(keyData.error || 'পুশ কী পাওয়া যায়নি।');
      }

      const reg = await getPushServiceWorkerRegistration();
      const existing = await reg.pushManager.getSubscription();
      const appServerKey = urlBase64ToUint8Array(keyData.publicKey);

      let sub = existing;
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey as unknown as BufferSource,
        });
      }

      const saveRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'OriyellePortal',
        },
        body: JSON.stringify({role, subscription: sub.toJSON()}),
      });
      const saveData = (await saveRes.json().catch(() => ({}))) as {
        subscribed?: boolean;
        error?: string;
      };
      if (!saveRes.ok) {
        throw new Error(saveData.error || 'নোটিফিকেশন চালু করা যায়নি।');
      }

      setSubscribed(true);
      setNotice('ফোনের পুশ নোটিফিকেশন চালু হয়েছে!');
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'নোটিফিকেশন চালু করা যায়নি।',
      );
      return false;
    } finally {
      setBusy(false);
    }
  }, [supported, role]);

  const disablePush = useCallback(async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const existing = reg ? await reg.pushManager.getSubscription() : null;
      const endpoint = existing?.endpoint || '';
      if (endpoint) {
        await fetch('/api/push/unsubscribe', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'OriyellePortal',
          },
          body: JSON.stringify({role, endpoint}),
        });
      }
      setSubscribed(false);
      setNotice('এই ডিভাইস থেকে পুশ নোটিফিকেশন বন্ধ করা হয়েছে।');
    } catch {
      setError('নোটিফিকেশন বন্ধ করতে সমস্যা হয়েছে।');
    } finally {
      setBusy(false);
    }
  }, [role]);

  const sendTestPush = useCallback(async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/push/test', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'OriyellePortal',
        },
        body: JSON.stringify({role}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        sent?: number;
        total?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'টেস্ট নোটিফিকেশন পাঠানো যায়নি।');
      }
      if (!data.total) {
        setError('কোনো সক্রিয় ডিভাইস পাওয়া যায়নি। আগে নোটিফিকেশন চালু করুন।');
      } else if (data.sent && data.sent > 0) {
        setNotice(`টেস্ট নোটিফিকেশন পাঠানো হয়েছে (${data.sent}টি ডিভাইস)।`);
      } else {
        setError('নোটিফিকেশন ডেলিভার করা যায়নি। আবার চালু করে চেষ্টা করুন।');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'টেস্ট নোটিফিকেশন পাঠানো যায়নি।',
      );
    } finally {
      setBusy(false);
    }
  }, [role]);

  return {
    supported,
    permission,
    subscribed,
    busy,
    error,
    notice,
    needsIosInstall,
    enablePush,
    disablePush,
    sendTestPush,
  };
}
