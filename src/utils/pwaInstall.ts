import { useEffect, useState, useCallback } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type DevicePlatform = 'ios' | 'android' | 'desktop';

export interface PlatformInfo {
  platform: DevicePlatform;
  isStandalone: boolean;
  isIosSafari: boolean;
  isIosInAppOrOther: boolean;
}

const OPEN_INSTALL_MODAL_EVENT = 'pp_open_install_modal';
const INSTALL_STATE_CHANGED_EVENT = 'pp_install_state_changed';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let listenersInitialized = false;

export function detectPlatform(): PlatformInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      platform: 'desktop',
      isStandalone: false,
      isIosSafari: false,
      isIosInAppOrOther: false,
    };
  }

  const ua = navigator.userAgent || '';
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone);

  const isIosOtherBrowser =
    isIos && /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Instagram|FBAN|FBAV|WhatsApp|Snapchat/i.test(ua);
  const isIosSafari = isIos && !isIosOtherBrowser && /Safari/i.test(ua);

  return {
    platform: isIos ? 'ios' : isAndroid ? 'android' : 'desktop',
    isStandalone,
    isIosSafari,
    isIosInAppOrOther: isIos && !isIosSafari,
  };
}

export function initPwaSupport(): void {
  if (typeof window === 'undefined' || listenersInitialized) return;
  listenersInitialized = true;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new CustomEvent(INSTALL_STATE_CHANGED_EVENT));
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    window.dispatchEvent(new CustomEvent(INSTALL_STATE_CHANGED_EVENT));
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
        console.warn('Service worker registration notice:', err);
      });
    });
  }
}

export function openInstallModal(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_INSTALL_MODAL_EVENT));
}

export function usePwaInstall() {
  const [platformInfo, setPlatformInfo] = useState<PlatformInfo>(() => detectPlatform());
  const [canPromptNatively, setCanPromptNatively] = useState<boolean>(() => Boolean(deferredPrompt));
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    initPwaSupport();

    const syncState = () => {
      setPlatformInfo(detectPlatform());
      setCanPromptNatively(Boolean(deferredPrompt));
    };

    const handleOpenModal = () => setIsModalOpen(true);

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    mediaQuery?.addEventListener?.('change', syncState);
    window.addEventListener(INSTALL_STATE_CHANGED_EVENT, syncState);
    window.addEventListener(OPEN_INSTALL_MODAL_EVENT, handleOpenModal);

    syncState();

    return () => {
      mediaQuery?.removeEventListener?.('change', syncState);
      window.removeEventListener(INSTALL_STATE_CHANGED_EVENT, syncState);
      window.removeEventListener(OPEN_INSTALL_MODAL_EVENT, handleOpenModal);
    };
  }, []);

  const triggerNativeInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        deferredPrompt = null;
        setCanPromptNatively(false);
        setPlatformInfo(detectPlatform());
        setIsModalOpen(false);
      }
      return choice.outcome;
    } catch {
      return 'unavailable';
    }
  }, []);

  const handleInstallClick = useCallback(async () => {
    if (deferredPrompt) {
      const outcome = await triggerNativeInstall();
      if (outcome !== 'unavailable') return;
    }
    openInstallModal();
  }, [triggerNativeInstall]);

  return {
    ...platformInfo,
    canPromptNatively,
    isModalOpen,
    setIsModalOpen,
    triggerNativeInstall,
    handleInstallClick,
  };
}
