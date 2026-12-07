import React, { useState, useEffect } from 'react';
import { PageRoute } from '../types';
import { Camera, Calendar, Phone, Image, User, Menu, X, MessageSquare, Tag, Sun, Moon, Download } from 'lucide-react';
import { usePwaInstall } from '../utils/pwaInstall';

interface NavbarProps {
  currentPage: PageRoute;
  onNavigate: (page: PageRoute) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigate,
  theme,
  onToggleTheme
}) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isStandalone, handleInstallClick } = usePwaInstall();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navItems: { page: PageRoute; label: string; icon: React.ReactNode }[] = [
    { page: 'home',      label: 'Home',             icon: <Camera className="w-4 h-4" /> },
    { page: 'gallery',   label: 'Photos by Paul',   icon: <Image className="w-4 h-4" /> },
    { page: 'portfolio', label: 'Portfolio (CEO)',  icon: <User className="w-4 h-4" /> },
    { page: 'packages',  label: 'Packages & Pricing', icon: <Tag className="w-4 h-4" /> },
    { page: 'booking',   label: 'Book Shoot',       icon: <Calendar className="w-4 h-4" /> },
    { page: 'contact',   label: 'Contact',          icon: <Phone className="w-4 h-4" /> },
  ];

  const handleNavClick = (page: PageRoute) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const isLight = theme === 'light';

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 safe-header-pad ${
        isScrolled
          ? 'backdrop-blur-md border-b shadow-lg safe-header-top-scrolled'
          : 'backdrop-blur-sm safe-header-top-default'
      } ${isLight
        ? isScrolled
          ? 'bg-white/90 border-black/8 shadow-black/10'
          : 'bg-white/70 border-transparent'
        : isScrolled
          ? 'bg-black/60 border-white/10 shadow-black/40'
          : 'bg-black/25 border-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-1 sm:px-4 lg:px-6 flex items-center justify-between gap-2">

        {/* Brand */}
        <button
          onClick={() => handleNavClick('home')}
          className="flex items-center gap-2 sm:gap-3 group text-left focus:outline-none cursor-pointer min-w-0"
        >
          <div className="relative h-9 w-9 sm:h-11 sm:w-11 shrink-0 rounded-xl overflow-hidden p-1 bg-black/60 border border-amber-500/30 group-hover:border-amber-400 group-hover:scale-105 transition-all duration-300 shadow-md shadow-amber-950/20">
            <img
              src="/logo.png"
              alt="Paul Photography"
              className="w-full h-full object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = 'https://res.cloudinary.com/dirfcqs1f/image/upload/v1748599973/Group_1_tppp56.png';
              }}
            />
          </div>
          <div className="min-w-0">
            <span className={`block truncate text-xs sm:text-base font-bold tracking-wide sm:tracking-wider transition-colors ${isLight ? 'text-gray-900 group-hover:text-purple-700' : 'text-white group-hover:text-cyan-300'}`}>
              PAUL PHOTOGRAPHY
            </span>
            <span className={`block truncate text-[9px] sm:text-[10px] tracking-wider sm:tracking-widest font-light uppercase ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
              Moments Preserved
            </span>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1 xl:gap-2">
          {navItems.map((item) => {
            const isActive = currentPage === item.page;
            return (
              <button
                key={item.page}
                onClick={() => handleNavClick(item.page)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-purple-600/90 to-cyan-600/90 text-white shadow-md shadow-purple-900/30 font-semibold'
                    : isLight
                      ? 'text-gray-700 hover:text-gray-900 hover:bg-black/6'
                      : 'text-gray-200 hover:text-white hover:bg-white/10'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right controls: Install App + WhatsApp + Theme toggle */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          {!isStandalone && (
            <button
              type="button"
              onClick={handleInstallClick}
              title="Install Paul Photography app on iOS or Android"
              className="install-app-cta flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold tracking-wider bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white shadow-md shadow-purple-900/30 transition-all hover:scale-105 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
          )}

          <a
            href="https://wa.me/256757460297"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider bg-emerald-600/90 hover:bg-emerald-500 text-white shadow-md shadow-emerald-900/30 transition-all hover:scale-105 whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden xl:inline">WhatsApp</span>
          </a>

          {/* Theme Toggle */}
          <button
            onClick={onToggleTheme}
            aria-label={`Switch to ${isLight ? 'dark' : 'light'} mode`}
            title={`Switch to ${isLight ? 'dark' : 'light'} mode`}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border whitespace-nowrap ${
              isLight
                ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                : 'bg-white/10 border-white/20 text-gray-200 hover:bg-white/20'
            }`}
          >
            {isLight
              ? <><Moon className="w-4 h-4" /><span>Dark</span></>
              : <><Sun className="w-4 h-4 text-yellow-300" /><span>Light</span></>
            }
          </button>
        </div>

        {/* Mobile & Tablet controls (fits 375px iPhone 11 Pro cleanly) */}
        <div className="flex lg:hidden items-center gap-1.5 shrink-0">
          {!isStandalone && (
            <button
              type="button"
              onClick={handleInstallClick}
              aria-label="Install App"
              title="Install App on iOS or Android"
              className="install-app-cta flex items-center gap-1 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg bg-gradient-to-r from-purple-600 to-cyan-600 text-white text-[11px] sm:text-xs font-semibold cursor-pointer shadow-sm whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>App</span>
            </button>
          )}

          {/* Theme toggle (mobile/tablet) */}
          <button
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className={`p-1.5 sm:p-2 rounded-lg text-sm transition-all cursor-pointer ${
              isLight
                ? 'bg-amber-100 text-amber-700'
                : 'bg-white/10 text-yellow-300'
            }`}
          >
            {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <a
            href="https://wa.me/256757460297"
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 sm:p-2 rounded-lg bg-emerald-600/80 text-white text-xs"
            aria-label="WhatsApp"
          >
            <MessageSquare className="w-4 h-4" />
          </a>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className={`p-1.5 sm:p-2 rounded-xl focus:outline-none cursor-pointer transition-all ${
              isLight ? 'bg-black/8 text-gray-800 hover:bg-black/12' : 'bg-white/10 text-white hover:bg-white/20'
            }`}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5 sm:w-6 sm:h-6" /> : <Menu className="w-5 h-5 sm:w-6 sm:h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Menu */}
      {mobileMenuOpen && (
        <div className={`lg:hidden backdrop-blur-xl border-b px-4 pt-3 max-h-[calc(100dvh-4.5rem)] overflow-y-auto pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] ${
          isLight
            ? 'bg-white/97 border-black/8'
            : 'bg-neutral-950/95 border-white/10'
        }`}>
          <div className="flex flex-col gap-2">
            {navItems.map((item) => {
              const isActive = currentPage === item.page;
              return (
                <button
                  key={item.page}
                  onClick={() => handleNavClick(item.page)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-left text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-purple-600 text-white font-semibold'
                      : isLight
                        ? 'text-gray-700 hover:text-gray-900 hover:bg-black/6'
                        : 'text-gray-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
            {!isStandalone && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleInstallClick();
                }}
                className="install-app-cta flex items-center justify-center gap-2 mt-2 px-4 py-3 rounded-xl text-sm font-semibold bg-gradient-to-r from-purple-600 to-cyan-600 text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Install App (iOS &amp; Android)</span>
              </button>
            )}
            <a
              href="https://wa.me/256757460297"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 mt-2 px-4 py-3 rounded-xl text-sm font-semibold bg-emerald-600 text-white"
            >
              <MessageSquare className="w-4 h-4" />
              <span>WhatsApp Direct (+256 757460297)</span>
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
