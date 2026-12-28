import {useEffect, useState} from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

interface PWAInstallState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
  isInAppBrowser: boolean;
}

type Listener = (state: PWAInstallState) => void;

const listeners = new Set<Listener>();
let initialized = false;

let state: PWAInstallState = {
  deferredPrompt: null,
  isInstalled: false,
  isIOS: false,
  isInAppBrowser: false,
};

function notifyListeners() {
  for (const listener of listeners) {
    listener(state);
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as {standalone?: boolean}).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
}

function detectInAppBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return /FBAN|FBAV|FB_IAB|Messenger|Instagram|WhatsApp|Line\/|Twitter|Snapchat/i.test(
    ua,
  );
}

export function initPWAInstallListener(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  state = {
    ...state,
    isInstalled: detectStandalone(),
    isIOS: detectIOS(),
    isInAppBrowser: detectInAppBrowser(),
  };

  const handleBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    state = {
      ...state,
      deferredPrompt: e as BeforeInstallPromptEvent,
    };
    notifyListeners();
  };

  const handleAppInstalled = () => {
    state = {
      ...state,
      isInstalled: true,
      deferredPrompt: null,
    };
    notifyListeners();
  };

  const mediaQuery = window.matchMedia('(display-mode: standalone)');
  const handleDisplayModeChange = (e: MediaQueryListEvent) => {
    if (e.matches) {
      state = {
        ...state,
        isInstalled: true,
        deferredPrompt: null,
      };
      notifyListeners();
    }
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', handleDisplayModeChange);
  }
}

initPWAInstallListener();

export function usePWAInstall() {
  const [snapshot, setSnapshot] = useState<PWAInstallState>(() => {
    initPWAInstallListener();
    return state;
  });

  useEffect(() => {
    initPWAInstallListener();
    setSnapshot(state);
    const listener: Listener = (next) => setSnapshot(next);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const promptEvent = state.deferredPrompt;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const {outcome} = await promptEvent.userChoice;
      // Chromium only allows using a captured BeforeInstallPromptEvent once.
      state = {
        ...state,
        deferredPrompt: null,
        isInstalled: outcome === 'accepted' ? true : state.isInstalled,
      };
      notifyListeners();
      return outcome === 'accepted';
    } catch {
      state = {
        ...state,
        deferredPrompt: null,
      };
      notifyListeners();
      return false;
    }
  };

  return {
    isInstallable: !!snapshot.deferredPrompt,
    isInstalled: snapshot.isInstalled,
    isIOS: snapshot.isIOS,
    isInAppBrowser: snapshot.isInAppBrowser,
    install,
  };
}
