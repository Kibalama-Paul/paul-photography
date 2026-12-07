import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePwaInstall } from '../utils/pwaInstall';

export const InstallAppModal: React.FC = () => {
  const {
    platform,
    isStandalone,
    isIosInAppOrOther,
    canPromptNatively,
    isModalOpen,
    setIsModalOpen,
    triggerNativeInstall,
  } = usePwaInstall();

  const [selectedTab, setSelectedTab] = useState<'desktop' | 'ios' | 'android'>(
    platform === 'desktop' ? 'desktop' : platform === 'ios' ? 'ios' : 'android'
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isAdminRoute =
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/admin');

  useEffect(() => {
    if (isModalOpen) {
      setSelectedTab(platform === 'desktop' ? 'desktop' : platform === 'ios' ? 'ios' : 'android');
    }
  }, [isModalOpen, platform]);

  const handleCopyUrl = async () => {
    try {
      const targetUrl = isAdminRoute
        ? `${window.location.origin}/admin/`
        : window.location.origin;
      await navigator.clipboard.writeText(targetUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <AnimatePresence>
      {isModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 pt-[calc(env(safe-area-inset-top,0px)+1rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] backdrop-blur-md"
          onClick={() => setIsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-app-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-white/15 bg-neutral-950 p-5 sm:p-6 text-white shadow-2xl"
          >
            {/* Close button */}
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              aria-label="Close install instructions"
              className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-gray-300 transition-colors hover:bg-white/20 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            {/* App identity header */}
            <div className="flex items-center gap-4 pr-8">
              <div className="h-14 w-14 shrink-0 drop-shadow-lg">
                <img
                  src={isAdminRoute ? '/icons/admin-icon-192.png' : '/icons/icon-192.png'}
                  alt={isAdminRoute ? 'Paul Admin App Icon' : 'Paul Photography App Icon'}
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <h2 id="install-app-modal-title" className="text-lg font-bold text-white">
                  {isAdminRoute ? 'Install Paul Admin' : 'Install Paul Photography'}
                </h2>
                <p className="text-xs text-gray-400">
                  {isAdminRoute
                    ? 'Add the Admin Dashboard to your Mac Dock or Home Screen'
                    : 'Add to your Home Screen for instant, full-screen access'}
                </p>
              </div>
            </div>

            {isStandalone && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>You are already viewing Paul Photography as an installed app.</span>
              </div>
            )}

            {/* Native one-tap install button when browser supports it */}
            {canPromptNatively && (
              <button
                type="button"
                onClick={() => triggerNativeInstall()}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-purple-900/40 transition-all hover:from-purple-500 hover:to-cyan-400 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Install App on This Device</span>
              </button>
            )}

            {/* Platform Switcher Tabs */}
            <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-xl bg-white/5 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setSelectedTab('desktop')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                  selectedTab === 'desktop'
                    ? 'bg-white text-neutral-950 shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>Mac / PC</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedTab('ios')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                  selectedTab === 'ios'
                    ? 'bg-white text-neutral-950 shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>iPhone / iPad</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedTab('android')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                  selectedTab === 'android'
                    ? 'bg-white text-neutral-950 shadow-sm'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Android</span>
              </button>
            </div>

            {/* Instructions Content */}
            {selectedTab === 'desktop' ? (
              <div className="mt-4 space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-gray-200">
                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-600/30 font-bold text-purple-200 border border-purple-500/40">
                    1
                  </span>
                  <div className="pt-0.5">
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <span>Open Chrome / Edge menu</span>
                      <MoreVertical className="h-3.5 w-3.5 text-cyan-400" />
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      Click the three dots in the top-right corner of Chrome while viewing{' '}
                      <span className="text-gray-200 font-mono">{isAdminRoute ? '/admin/' : 'this page'}</span>.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-600/30 font-bold text-purple-200 border border-purple-500/40">
                    2
                  </span>
                  <div className="pt-0.5">
                    <p className="font-semibold text-white">
                      Cast, save, and share &rarr; Install page as app&hellip;
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      Or in Safari on Mac, choose <strong className="text-gray-200">File &rarr; Add to Dock&hellip;</strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-600/30 font-bold text-purple-200 border border-purple-500/40">
                    3
                  </span>
                  <div className="pt-0.5">
                    <p className="font-semibold text-white">
                      Confirm &ldquo;Install&rdquo;
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      {isAdminRoute
                        ? 'Paul Photography Admin will appear in your Mac Dock & Chrome Apps alongside Paul Photography.'
                        : 'Paul Photography will appear in your Mac Dock & Chrome Apps.'}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-gray-400 truncate">
                    {isAdminRoute ? 'Admin URL ready to copy' : 'Site URL ready to copy'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer shrink-0"
                  >
                    {copiedUrl ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>
              </div>
            ) : selectedTab === 'ios' ? (
              <div className="mt-4 space-y-3">
                {isIosInAppOrOther && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <p className="font-semibold">Open in Safari to install on iOS</p>
                    <p className="mt-1 text-[11px] text-amber-200/80">
                      Apple requires Safari to add apps to your Home Screen. Copy this link and open it in Safari:
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30 cursor-pointer"
                    >
                      {copiedUrl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedUrl ? 'Link Copied' : 'Copy Link for Safari'}</span>
                    </button>
                  </div>
                )}

                <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-gray-200">
                  <div className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-600/30 font-bold text-purple-200 border border-purple-500/40">
                      1
                    </span>
                    <div className="pt-0.5">
                      <p className="font-semibold text-white flex items-center gap-1.5">
                        <span>Tap the Share button in Safari</span>
                        <Share className="h-3.5 w-3.5 text-cyan-400" />
                      </p>
                      <p className="mt-0.5 text-[11px] text-gray-400">
                        Located at the bottom bar on iPhone or top bar on iPad.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-600/30 font-bold text-purple-200 border border-purple-500/40">
                      2
                    </span>
                    <div className="pt-0.5">
                      <p className="font-semibold text-white flex items-center gap-1.5">
                        <span>Scroll down &amp; tap &ldquo;Add to Home Screen&rdquo;</span>
                        <PlusSquare className="h-3.5 w-3.5 text-cyan-400" />
                      </p>
                      <p className="mt-0.5 text-[11px] text-gray-400">
                        You may need to scroll down past the first row of options.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-purple-600/30 font-bold text-purple-200 border border-purple-500/40">
                      3
                    </span>
                    <div className="pt-0.5">
                      <p className="font-semibold text-white">Tap &ldquo;Add&rdquo; in the top right</p>
                      <p className="mt-0.5 text-[11px] text-gray-400">
                        Paul Photography will appear as an app icon on your iPhone/iPad.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-gray-200">
                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-600/30 font-bold text-cyan-200 border border-cyan-500/40">
                    1
                  </span>
                  <div className="pt-0.5">
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <span>Open your browser menu</span>
                      <MoreVertical className="h-3.5 w-3.5 text-cyan-400" />
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      Tap the three-dot menu in the top-right corner of Chrome, Edge, or Samsung Internet.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-600/30 font-bold text-cyan-200 border border-cyan-500/40">
                    2
                  </span>
                  <div className="pt-0.5">
                    <p className="font-semibold text-white flex items-center gap-1.5">
                      <span>Tap &ldquo;Install app&rdquo; or &ldquo;Add to Home screen&rdquo;</span>
                      <Download className="h-3.5 w-3.5 text-cyan-400" />
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      Wait a few seconds for the install option if it has not appeared yet.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-600/30 font-bold text-cyan-200 border border-cyan-500/40">
                    3
                  </span>
                  <div className="pt-0.5">
                    <p className="font-semibold text-white">Confirm &ldquo;Install&rdquo;</p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      The app installs to your Android home screen and app drawer.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-gray-200 hover:bg-white/20 cursor-pointer"
              >
                Got it
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
