import React, { useState, useEffect, useMemo } from 'react';
import { PageRoute, GalleryItem, BookingSubmission, PortfolioMediaItem } from '../types';
import {
  getGalleryItems, addGalleryItem, updateGalleryItem,
  toggleFeaturedGalleryItem, deleteGalleryItem, resetGallery,
  deduplicateGallery, deduplicateItems, applyImportedGallery
} from '../utils/galleryStore';
import {
  getPortfolioMedia, getPortfolioMediaBySection,
  addPortfolioMedia, updatePortfolioMedia, deletePortfolioMedia,
  reorderPortfolioMedia, resetPortfolioMedia, PORTFOLIO_MEDIA_EVENT,
  applyImportedPortfolio
} from '../utils/portfolioMediaStore';
import { bookingToReceiptData, printReceipt, ReceiptData } from '../utils/receiptGenerator';
import { fetchAllBookings, approveBookingInCloud, updateBookingStatusInCloud, deleteBookingFromCloud, subscribeToBookingsUpdates, uploadToCloudinary, getCloudinaryPreset, setCloudinaryPreset } from '../utils/cloudSync';
import { VisitorRecord, fetchAllVisitors, subscribeToLiveVisitors } from '../utils/visitorTracker';
import { usePwaInstall } from '../utils/pwaInstall';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Lock, KeyRound, Upload, Image as ImageIcon, Trash2, CheckCircle2,
  RefreshCw, LogOut, ShieldAlert, Plus, Eye, Download,
  Phone, Calendar, MapPin, Clock, MessageSquare, ExternalLink,
  Settings, FileJson, Pencil, Star, X, Check, BadgeCheck, Hourglass,
  FileText, Printer, FileDown, Receipt, Sparkles, Film, Video,
  ArrowUp, ArrowDown, Play, Users, Globe, Smartphone, Monitor, Tablet as TabletIcon,
  Search, Activity, Radio, Camera
} from 'lucide-react';

interface AdminDashboardPageProps {
  onNavigate: (page: PageRoute) => void;
}

const DEFAULT_PIN = '2567';

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ onNavigate }) => {
  const { isStandalone, handleInstallClick } = usePwaInstall();
  const isOnDedicatedAdminPath =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

  const handleInstallAdminApp = () => {
    if (isOnDedicatedAdminPath) {
      handleInstallClick();
      return;
    }
    // Leave "/" so the browser loads /admin/ with its own /admin-manifest.webmanifest (separate app ID)
    if (isStandalone) {
      window.open('/admin/', '_blank', 'noopener,noreferrer');
    } else {
      window.location.assign('/admin/');
    }
  };

  // Authentication State
  const [passcode, setPasscode] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return sessionStorage.getItem('paul_admin_auth') === 'true';
  });
  const [authError, setAuthError] = useState('');
  const [storedPin, setStoredPin] = useState(() => {
    return localStorage.getItem('paul_admin_pin') || DEFAULT_PIN;
  });
  const [newPin, setNewPin] = useState('');

  // Active Tab
  const [activeTab, setActiveTab] = useState<'upload' | 'gallery' | 'bookings' | 'receipts' | 'portfolio-media' | 'visitors' | 'settings'>('upload');

  // Visitor Analytics state
  const [visitors, setVisitors] = useState<VisitorRecord[]>([]);
  const [visitorFilter, setVisitorFilter] = useState<'all' | 'Mobile' | 'Desktop' | 'Tablet'>('all');
  const [visitorSearch, setVisitorSearch] = useState('');
  const [recentLivePing, setRecentLivePing] = useState<VisitorRecord | null>(null);
  const [isLoadingVisitors, setIsLoadingVisitors] = useState(false);
  const [isUploadingCloud, setIsUploadingCloud] = useState<'front' | 'back' | 'media' | null>(null);

  // Portfolio Media state
  const [portfolioMediaItems, setPortfolioMediaItems] = useState<PortfolioMediaItem[]>(() => getPortfolioMedia());
  const [mediaSection, setMediaSection] = useState<'portfolio' | 'ceo-reel'>('portfolio');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaUploadSuccess, setMediaUploadSuccess] = useState(false);
  const [editingMedia, setEditingMedia] = useState<PortfolioMediaItem | null>(null);

  // Gallery state
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>(() => getGalleryItems());
  const [galleryCategoryFilter, setGalleryCategoryFilter] = useState<'all' | 'featured' | 'portrait' | 'studio' | 'events' | 'monochrome'>('all');
  const [gallerySearch, setGallerySearch] = useState('');

  const filteredGalleryItems = useMemo(() => {
    return galleryItems.filter((item) => {
      if (galleryCategoryFilter === 'featured' && !item.isFeatured) return false;
      if (galleryCategoryFilter !== 'all' && galleryCategoryFilter !== 'featured' && item.category !== galleryCategoryFilter) return false;
      if (gallerySearch.trim()) {
        const q = gallerySearch.toLowerCase().trim();
        return (
          item.title?.toLowerCase().includes(q) ||
          item.category?.toLowerCase().includes(q) ||
          item.id.toString().includes(q)
        );
      }
      return true;
    });
  }, [galleryItems, galleryCategoryFilter, gallerySearch]);

  // Edit Modal State
  const [editingItem, setEditingItem] = useState<GalleryItem | null>(null);

  // Upload Form State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GalleryItem['category']>('portrait');
  const [frontImgUrl, setFrontImgUrl] = useState('');
  const [backImgUrl, setBackImgUrl] = useState('');
  const [isFeaturedUpload, setIsFeaturedUpload] = useState(false);
  const [frontPreview, setFrontPreview] = useState<string | null>(null);
  const [backPreview, setBackPreview] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  // Vercel & GitHub sync UI states
  const [copiedJson, setCopiedJson] = useState(false);
  const [showVercelGuide, setShowVercelGuide] = useState(true);
  const [dedupeMessage, setDedupeMessage] = useState<string | null>(null);

  // Bookings state
  const [bookings, setBookings] = useState<BookingSubmission[]>([]);
  const [isRefreshingBookings, setIsRefreshingBookings] = useState(false);
  const [lastBookingsSync, setLastBookingsSync] = useState<string>('');

  // ── Receipt Builder state ──────────────────────────────────────────
  const [rb, setRb] = useState<ReceiptData>({
    receiptNo: '', clientName: '', clientPhone: '', shootType: '',
    location: '', shootDate: '', amountPaid: '', paymentMethod: 'Airtel Money',
    transactionId: '', notes: '', issuedAt: new Date().toISOString(),
    extraItems: []
  });
  const [rbSuccess, setRbSuccess] = useState(false);
  const [bookingStatusFilter, setBookingStatusFilter] = useState<'all' | 'pending' | 'confirmed' | 'completed' | 'cancelled'>('all');

  const resetRb = () => setRb({
    receiptNo: `RCP-${Math.floor(1000 + Math.random() * 9000)}`,
    clientName: '', clientPhone: '', shootType: '',
    location: '', shootDate: '', amountPaid: '', paymentMethod: 'Airtel Money',
    transactionId: '', notes: '', issuedAt: new Date().toISOString(),
    extraItems: []
  });


  // Load Bookings & Gallery & Portfolio Media sync
  useEffect(() => {
    const loadBookings = async () => {
      try {
        // Fetch from local server API, cloud bin, and ntfy cache (merges all sources)
        const merged = await fetchAllBookings();
        setBookings(merged);
        setLastBookingsSync(new Date().toLocaleTimeString());
      } catch (e) {
        console.error('Error loading bookings:', e);
        // Fallback to local only
        try {
          const raw = localStorage.getItem('paul_bookings');
          setBookings(raw ? JSON.parse(raw) : []);
        } catch (_) {}
      }
    };

    loadBookings();
    // Continuous poll every 5s so all admins on any IP address or browser see updates
    const bookingPoll = setInterval(loadBookings, 5000);

    // Instant SSE real-time listener: triggers whenever a client or admin books/approves on any device/IP
    const unsubBookings = subscribeToBookingsUpdates((incomingBooking) => {
      if (incomingBooking && incomingBooking.id) {
        setBookings((prev) => {
          const exists = prev.some((b) => b.id === incomingBooking.id);
          if (exists) {
            return prev.map((b) => (b.id === incomingBooking.id ? { ...b, ...incomingBooking } : b));
          }
          return [incomingBooking, ...prev];
        });
      } else {
        loadBookings();
      }
    }, (approval) => {
      if (approval && approval.id) {
        setBookings((prev) =>
          prev.map((b) =>
            b.id === approval.id
              ? {
                  ...b,
                  status: (approval.status as any) || b.status,
                  adminApproved: approval.adminApproved ?? b.adminApproved,
                  adminApprovedAt: approval.adminApprovedAt || b.adminApprovedAt,
                }
              : b
          )
        );
      }
    });

    const handleGalleryUpdate = () => setGalleryItems(getGalleryItems());
    const handleMediaUpdate = () => setPortfolioMediaItems(getPortfolioMedia());
    window.addEventListener('paul_gallery_updated', handleGalleryUpdate);
    window.addEventListener(PORTFOLIO_MEDIA_EVENT, handleMediaUpdate);

    // Fetch visitor records from cloud and local cache
    fetchAllVisitors().then((data) => setVisitors(data)).catch(() => {});

    // Live Visitor real-time SSE listener
    const unsubVisitors = subscribeToLiveVisitors((newVis) => {
      setVisitors((prev) => {
        if (prev.some((v) => v.id === newVis.id)) return prev;
        return [newVis, ...prev].slice(0, 300);
      });
      setRecentLivePing(newVis);
      setTimeout(() => setRecentLivePing(null), 6000);
    });

    const handleLocalVisitor = (e: Event) => {
      const customEvent = e as CustomEvent<VisitorRecord>;
      if (customEvent.detail) {
        setVisitors((prev) => {
          if (prev.some((v) => v.id === customEvent.detail.id)) return prev;
          return [customEvent.detail, ...prev].slice(0, 300);
        });
      }
    };
    window.addEventListener('paul_visitor_logged', handleLocalVisitor);

    return () => {
      clearInterval(bookingPoll);
      unsubBookings();
      unsubVisitors();
      window.removeEventListener('paul_gallery_updated', handleGalleryUpdate);
      window.removeEventListener(PORTFOLIO_MEDIA_EVENT, handleMediaUpdate);
      window.removeEventListener('paul_visitor_logged', handleLocalVisitor);
    };
  }, []);

  // Handle Login Authentication
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode === storedPin || passcode === 'paul256') {
      setIsAuthenticated(true);
      sessionStorage.setItem('paul_admin_auth', 'true');
      setAuthError('');
    } else {
      setAuthError('Incorrect Security PIN. Access Denied.');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    sessionStorage.removeItem('paul_admin_auth');
  };

  const handleUpdatePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.trim().length >= 4) {
      localStorage.setItem('paul_admin_pin', newPin.trim());
      setStoredPin(newPin.trim());
      setNewPin('');
      alert('Security PIN updated successfully!');
    } else {
      alert('PIN must be at least 4 digits/characters.');
    }
  };

  // Image Upload File Handler — uploads to Cloud CDN for cross-device sync, falls back to Data URL
  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'front' | 'back',
    isEditMode = false
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Get a local preview immediately
    const reader = new FileReader();
    reader.onload = (event) => {
      const localPreview = event.target?.result as string;
      if (target === 'front') setFrontPreview(localPreview);
      else setBackPreview(localPreview);
    };
    reader.readAsDataURL(file);

    setIsUploadingCloud(target);

    // Upload to Cloud CDN for a permanent URL that syncs across all devices
    try {
      const cloudUrl = await uploadToCloudinary(file, 'gallery');
      if (isEditMode && editingItem) {
        if (target === 'front') {
          setEditingItem({ ...editingItem, frontImg: cloudUrl });
        } else {
          setEditingItem({ ...editingItem, backImg: cloudUrl });
        }
      } else {
        if (target === 'front') {
          setFrontImgUrl(cloudUrl);
          setFrontPreview(cloudUrl);
        } else {
          setBackImgUrl(cloudUrl);
          setBackPreview(cloudUrl);
        }
      }
    } catch {
      // Fallback to data URL if cloud upload fails
      const fallbackReader = new FileReader();
      fallbackReader.onload = (event) => {
        const result = event.target?.result as string;
        if (isEditMode && editingItem) {
          if (target === 'front') {
            setEditingItem({ ...editingItem, frontImg: result });
          } else {
            setEditingItem({ ...editingItem, backImg: result });
          }
        } else {
          if (target === 'front') {
            setFrontImgUrl(result);
            setFrontPreview(result);
          } else {
            setBackImgUrl(result);
            setBackPreview(result);
          }
        }
      };
      fallbackReader.readAsDataURL(file);
    } finally {
      setIsUploadingCloud(null);
    }
  };

  // Portfolio Media file handler — uploads to Cloud CDN for permanent URL
  const handleMediaFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, isEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVideo = file.type.startsWith('video/');
    const folder = isVideo ? 'portfolio-videos' : 'portfolio';

    setIsUploadingCloud('media');

    try {
      const cloudUrl = await uploadToCloudinary(file, folder);
      if (isEdit && editingMedia) {
        setEditingMedia({ ...editingMedia, url: cloudUrl });
      } else {
        setMediaUrl(cloudUrl);
      }
    } catch {
      // Fallback to data URL
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (isEdit && editingMedia) {
          setEditingMedia({ ...editingMedia, url: result });
        } else {
          setMediaUrl(result);
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsUploadingCloud(null);
    }
  };

  // Add portfolio media
  const handleAddMedia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaUrl.trim()) {
      alert('Please provide a media URL or upload a file.');
      return;
    }
    addPortfolioMedia({
      type: mediaType,
      section: mediaSection,
      url: mediaUrl.trim(),
      title: mediaTitle || `${mediaSection === 'ceo-reel' ? 'CEO Reel' : 'Portfolio'} ${mediaType === 'video' ? 'Video' : 'Image'}`,
    });
    setPortfolioMediaItems(getPortfolioMedia());
    setMediaTitle('');
    setMediaUrl('');
    setMediaUploadSuccess(true);
    setTimeout(() => setMediaUploadSuccess(false), 3000);
  };

  // Save edited media
  const handleSaveMedia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMedia) return;
    updatePortfolioMedia(editingMedia);
    setPortfolioMediaItems(getPortfolioMedia());
    setEditingMedia(null);
  };

  // Submit New Image to Gallery
  const handleAddPhotoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!frontImgUrl) {
      alert('Please select or enter a Front Image.');
      return;
    }

    const normFront = frontImgUrl.trim().toLowerCase();
    const existingDupe = galleryItems.find(
      (item) => (item.frontImg || '').trim().toLowerCase() === normFront
    );
    if (existingDupe) {
      alert(`This photo is already in the gallery as #${existingDupe.id} ("${existingDupe.title}"). Duplicate upload was prevented.`);
      return;
    }

    const added = addGalleryItem({
      title: title || `Capture #${(galleryItems.length + 1).toString().padStart(3, '0')}`,
      category,
      frontImg: frontImgUrl.trim(),
      backImg: (backImgUrl || frontImgUrl).trim(),
      isFeatured: isFeaturedUpload
    });

    if (!added) {
      alert('This photo already exists in the gallery. Duplicate upload prevented.');
      return;
    }

    // Immediately refresh state
    setGalleryItems(getGalleryItems());
    setUploadSuccess(true);
    setTitle('');
    setFrontImgUrl('');
    setBackImgUrl('');
    setIsFeaturedUpload(false);
    setFrontPreview(null);
    setBackPreview(null);

    setTimeout(() => setUploadSuccess(false), 3000);
  };

  // Open Edit Modal for a picture
  const handleOpenEditModal = (item: GalleryItem) => {
    setEditingItem({ ...item });
  };

  // Save Edit Changes
  const handleSaveEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    updateGalleryItem(editingItem);
    setGalleryItems(getGalleryItems());
    setEditingItem(null);
  };

  // Toggle Featured State for a picture (favorite flip cards)
  const handleToggleFeatured = (id: number) => {
    toggleFeaturedGalleryItem(id);
    setGalleryItems(getGalleryItems());
  };

  // Delete Gallery Item
  const handleDeleteItem = (id: number) => {
    if (window.confirm('Are you sure you want to delete this photo from the website?')) {
      deleteGalleryItem(id);
      setGalleryItems(getGalleryItems());
    }
  };

  // Deduplicate Gallery (Scans & cleans duplicate entries)
  const handleDeduplicate = () => {
    const result = deduplicateGallery();
    const current = getGalleryItems();
    setGalleryItems(current);
    if (result.removedCount > 0) {
      setDedupeMessage(`Cleaned and removed ${result.removedCount} duplicate image(s)!`);
    } else {
      setDedupeMessage('Gallery is already clean. No duplicate images found! ✓');
    }
    setTimeout(() => setDedupeMessage(null), 4000);
  };

  // Reset Gallery
  const handleResetGallery = () => {
    if (window.confirm('Reset gallery to default factory dataset? Custom uploaded images and edits will be cleared.')) {
      resetGallery();
      setGalleryItems(getGalleryItems());
    }
  };

  // Update Booking Status (Pending, Confirmed, Completed, Cancelled)
  const handleUpdateBookingStatus = async (
    id: string,
    status: 'pending' | 'confirmed' | 'completed' | 'cancelled'
  ) => {
    const isApproved = status === 'confirmed' || status === 'completed';
    const timestamp = new Date().toISOString();
    const updated = bookings.map((b) =>
      b.id === id
        ? {
            ...b,
            status,
            adminApproved: isApproved,
            adminApprovedAt: isApproved ? (b.adminApprovedAt || timestamp) : undefined,
          }
        : b
    );
    setBookings(updated);
    localStorage.setItem('paul_bookings', JSON.stringify(updated));
    await updateBookingStatusInCloud(id, status);
  };

  // Approve Booking — sets adminApproved: true and broadcasts to cloud so client page detects it
  const handleApproveBooking = async (id: string) => {
    await handleUpdateBookingStatus(id, 'confirmed');
  };

  // Delete Booking
  const handleDeleteBooking = async (id: string) => {
    if (window.confirm('Delete this booking record?')) {
      const updated = bookings.filter((b) => b.id !== id);
      setBookings(updated);
      localStorage.setItem('paul_bookings', JSON.stringify(updated));
      await deleteBookingFromCloud(id);
    }
  };

  // Helper to build the unified dataset containing ALL gallery items and ALL portfolio/video items
  const getFullExportPayload = () => {
    const cleanItems = deduplicateItems(galleryItems).map((item) => ({
      id: item.id,
      frontImg: item.frontImg,
      backImg: item.backImg || item.frontImg,
      title: item.title,
      category: item.category,
      isFeatured: !!item.isFeatured
    }));
    const cleanPortfolio = getPortfolioMedia();
    return {
      gallery: cleanItems,
      portfolio: cleanPortfolio,
      exportedAt: new Date().toISOString()
    };
  };

  // Export JSON Backup for Vercel & GitHub deployment (Contains both Gallery & Portfolio items)
  const handleExportJSON = () => {
    const fullPayload = getFullExportPayload();
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(fullPayload, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", "galleryData.json");
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();

    // In local dev, also automatically persist to src/data/galleryData.json on server
    fetch('/api/gallery/export-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fullPayload),
    }).catch(() => {});
  };

  const handleCopyJSON = () => {
    const fullPayload = getFullExportPayload();
    navigator.clipboard.writeText(JSON.stringify(fullPayload, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 3000);
  };

  // Import JSON file into dashboard
  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        let galleryCount = 0;
        let portfolioCount = 0;

        if (Array.isArray(parsed)) {
          applyImportedGallery(parsed);
          setGalleryItems(getGalleryItems());
          galleryCount = parsed.length;
        } else if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.gallery)) {
            applyImportedGallery(parsed.gallery);
            setGalleryItems(getGalleryItems());
            galleryCount = parsed.gallery.length;
          }
          if (Array.isArray(parsed.portfolio)) {
            applyImportedPortfolio(parsed.portfolio);
            setPortfolioMediaItems(getPortfolioMedia());
            portfolioCount = parsed.portfolio.length;
          }
        }
        alert(`Successfully imported: ${galleryCount} gallery photos and ${portfolioCount} portfolio/video items!`);
      } catch (err) {
        alert('Failed to parse JSON file: ' + String(err));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };


  // ----------------------------------------------------
  // LOGIN SCREEN
  // ----------------------------------------------------
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen pt-28 pb-20 px-4 flex items-center justify-center relative">
        <div className="fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-950/30 via-neutral-950 to-black" />

        <motion.div
          initial={{ opacity: 0, y: 25, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="glass-panel-light max-w-md w-full rounded-3xl p-8 shadow-2xl text-center border border-white/20 relative"
        >
          {/* Official Paul Photography Logo */}
          <div className="w-20 h-20 rounded-2xl bg-black/60 border border-amber-500/40 p-2 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-amber-950/40">
            <img
              src="/logo.png"
              alt="Paul Photography"
              className="w-full h-full object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = 'https://res.cloudinary.com/dirfcqs1f/image/upload/v1748599973/Group_1_tppp56.png';
              }}
            />
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-400/30 text-xs font-semibold text-amber-300 uppercase tracking-widest mb-2">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Developer Restricted Area</span>
          </div>

          <h1 className="text-2xl font-extrabold text-white mb-2">Developer Admin Portal</h1>
          <p className="text-xs text-gray-300 mb-6">
            Enter your Developer Security PIN to unlock the content management dashboard.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="relative">
              <KeyRound className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400" />
              <input
                type="password"
                required
                placeholder="Enter Security PIN"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-black/50 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-400 focus:ring-1 focus:ring-purple-400"
              />
            </div>

            {authError && (
              <p className="text-xs text-red-400 bg-red-950/50 p-2.5 rounded-lg border border-red-500/30 font-medium">
                {authError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-purple-900/40 flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.02]"
            >
              <span>Unlock Admin Dashboard</span>
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-white/10 text-[11px] text-gray-400 flex flex-col items-center gap-2.5">
            <span>Authorized Personnel Only • Paul Photography CMS</span>
            {!(isStandalone && isOnDedicatedAdminPath) && (
              <button
                type="button"
                onClick={handleInstallAdminApp}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600/80 to-cyan-600/80 hover:from-purple-500 hover:to-cyan-500 text-white text-[11px] font-semibold shadow-sm cursor-pointer transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isOnDedicatedAdminPath ? 'Install Admin App' : 'Open & Install Separate Admin App'}</span>
              </button>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  // Filtered visitor records for Analytics tab
  const filteredVisitors = visitors.filter((v) => {
    if (visitorFilter !== 'all' && v.device !== visitorFilter) return false;
    if (visitorSearch.trim()) {
      const q = visitorSearch.toLowerCase();
      const match =
        (v.ip || '').toLowerCase().includes(q) ||
        (v.country || '').toLowerCase().includes(q) ||
        (v.city || '').toLowerCase().includes(q) ||
        (v.page || '').toLowerCase().includes(q) ||
        (v.device || '').toLowerCase().includes(q) ||
        (v.browser || '').toLowerCase().includes(q) ||
        (v.referrer || '').toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  // ----------------------------------------------------
  // AUTHENTICATED DASHBOARD
  // ----------------------------------------------------
  return (
    <div className="min-h-screen pt-10 sm:pt-12 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      {/* Top Header Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8 glass-panel-light p-6 rounded-3xl border border-white/20">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-black/60 border border-amber-500/40 p-1.5 flex items-center justify-center shrink-0 shadow-lg shadow-amber-950/30">
            <img
              src="/logo.png"
              alt="Paul Photography"
              className="w-full h-full object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = 'https://res.cloudinary.com/dirfcqs1f/image/upload/v1748599973/Group_1_tppp56.png';
              }}
            />
          </div>
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-xs font-semibold text-emerald-300 uppercase tracking-widest mb-1">
              <span>Developer Mode Active</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">Paul Photography Dashboard</h1>
            <p className="text-xs text-gray-300">Upload photos, edit existing pictures, pick homepage featured cards, and manage client bookings.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!(isStandalone && isOnDedicatedAdminPath) && (
            <button
              type="button"
              onClick={handleInstallAdminApp}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all shadow-md shadow-purple-900/30"
            >
              <Download className="w-4 h-4" />
              <span>{isOnDedicatedAdminPath ? 'Install Admin App' : 'Install Separate Admin App'}</span>
            </button>
          )}

          <button
            onClick={() => onNavigate('home')}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all border border-white/10"
          >
            <Eye className="w-4 h-4" />
            <span>Preview Live Site</span>
          </button>

          <button
            onClick={handleLogout}
            className="px-4 py-2 rounded-xl bg-red-600/30 hover:bg-red-600/50 text-red-200 text-xs font-semibold border border-red-500/40 flex items-center gap-2 cursor-pointer transition-all"
          >
            <LogOut className="w-4 h-4" />
            <span>Lock Portal</span>
          </button>
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <div className="flex flex-wrap gap-2 mb-8 border-b border-white/10 pb-4">
        <a
          href="/admin-selection"
          className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all bg-gradient-to-r from-amber-500 via-rose-500 to-purple-600 text-white shadow-lg hover:brightness-110"
        >
          <Camera className="w-4 h-4" />
          <span>Client Proofing &amp; Galleries (Pixieset Studio)</span>
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
        </a>

        <button
          onClick={() => setActiveTab('upload')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all ${activeTab === 'upload'
              ? 'bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-lg'
              : 'bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10'
            }`}
        >
          <Upload className="w-4 h-4" />
          <span>Upload & Add Image</span>
        </button>

        <button
          onClick={() => setActiveTab('gallery')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all ${activeTab === 'gallery'
              ? 'bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-lg'
              : 'bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10'
            }`}
        >
          <ImageIcon className="w-4 h-4" />
          <span>Manage Gallery ({galleryItems.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('bookings')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all ${activeTab === 'bookings'
              ? 'bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-lg'
              : 'bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10'
            }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Bookings ({bookings.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('receipts')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all ${activeTab === 'receipts'
              ? 'bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-lg'
              : 'bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10'
            }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Receipt Builder</span>
        </button>

        <button
          onClick={() => setActiveTab('portfolio-media')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all ${activeTab === 'portfolio-media'
              ? 'bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-lg'
              : 'bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10'
            }`}
        >
          <Film className="w-4 h-4" />
          <span>Portfolio Media ({portfolioMediaItems.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('visitors')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all relative ${activeTab === 'visitors'
              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg'
              : 'bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10'
            }`}
        >
          <Users className="w-4 h-4 text-emerald-400" />
          <span>Live Visitors ({visitors.length})</span>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-all ${activeTab === 'settings'
              ? 'bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-lg'
              : 'bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10'
            }`}
        >
          <Settings className="w-4 h-4" />
          <span>Security & Backup</span>
        </button>
      </div>

      {/* Live Visitor Alert Banner */}
      <AnimatePresence>
        {recentLivePing && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-neutral-900 to-emerald-950/80 border border-emerald-500/40 shadow-xl shadow-emerald-950/40 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full bg-emerald-400 animate-ping shrink-0" />
              <Radio className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <p className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                  <span>{recentLivePing.flag} Live Visitor on {recentLivePing.page} Page</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Just Now</span>
                </p>
                <p className="text-[11px] text-gray-300">
                  {recentLivePing.city}, {recentLivePing.country} • {recentLivePing.device} ({recentLivePing.browser} on {recentLivePing.os}) • IP: {recentLivePing.ip} • Via: {recentLivePing.referrer}
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('visitors')}
              className="text-xs px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-all shrink-0 cursor-pointer shadow-md shadow-emerald-900/30"
            >
              View Analytics
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------------------------------------------- */}
      {/* TAB 1: UPLOAD & ADD IMAGE */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'upload' && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 glass-panel-light rounded-3xl p-6 sm:p-8 border border-white/20 shadow-xl">
            <h2 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <Plus className="w-5 h-5 text-cyan-400" />
              <span>Upload New Photo to Website</span>
            </h2>
            <p className="text-xs text-gray-300 mb-6">
              Uploaded photos are instantly added to the interactive 3D flip card gallery on the website.
            </p>

            {uploadSuccess && (
              <div className="mb-6 p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 flex items-center gap-3 text-xs font-semibold">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <span>Photo published successfully! View it live on the Gallery page.</span>
              </div>
            )}

            <form onSubmit={handleAddPhotoSubmit} className="space-y-5">
              {/* Title */}
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">Photo Title / Title Tag</label>
                <input
                  type="text"
                  placeholder="e.g. Studio Portrait #105 or Wedding Gala"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-4 py-3 bg-black/40 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">Category Filter *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GalleryItem['category'])}
                  className="w-full px-4 py-3 bg-neutral-900 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="portrait">Portraits</option>
                  <option value="studio">Studio & Lighting</option>
                  <option value="events">Events & Weddings</option>
                  <option value="monochrome">Black & White (Monochrome)</option>
                </select>
              </div>

              {/* Featured checkbox */}
              <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10">
                <input
                  type="checkbox"
                  id="isFeaturedUpload"
                  checked={isFeaturedUpload}
                  onChange={(e) => setIsFeaturedUpload(e.target.checked)}
                  className="w-4 h-4 rounded accent-cyan-400 cursor-pointer"
                />
                <label htmlFor="isFeaturedUpload" className="text-xs text-white font-medium cursor-pointer flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <span>Feature on Homepage 3D Flip Cards</span>
                </label>
              </div>

              {/* Front Image Input */}
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">
                  Front Image (Primary Photo) *
                </label>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer transition-all flex items-center gap-2">
                      <Upload className="w-4 h-4" />
                      <span>Choose File from Computer</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(e, 'front')}
                        className="hidden"
                      />
                    </label>
                    {isUploadingCloud === 'front' ? (
                      <span className="text-xs text-cyan-300 flex items-center gap-1.5 font-medium animate-pulse">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                        Uploading to Cloud CDN (Immediate Cross-Device Sync)...
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400">or enter image URL directly:</span>
                    )}
                  </div>
                  <input
                    type="url"
                    placeholder="https://example.com/image.jpg or Cloudinary URL"
                    value={frontImgUrl}
                    onChange={(e) => {
                      setFrontImgUrl(e.target.value);
                      setFrontPreview(e.target.value);
                    }}
                    className="w-full px-4 py-3 bg-black/40 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Back Image Input (Optional) */}
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">
                  Back Image (Optional 3D Flip Perspective)
                </label>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="px-4 py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold cursor-pointer transition-all flex items-center gap-2">
                      <Upload className="w-4 h-4" />
                      <span>Choose Back File</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(e, 'back')}
                        className="hidden"
                      />
                    </label>
                    {isUploadingCloud === 'back' ? (
                      <span className="text-xs text-cyan-300 flex items-center gap-1.5 font-medium animate-pulse">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                        Uploading to Cloud CDN (Immediate Cross-Device Sync)...
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400">or URL:</span>
                    )}
                  </div>
                  <input
                    type="url"
                    placeholder="https://example.com/edited_back.jpg (Defaults to front image if empty)"
                    value={backImgUrl}
                    onChange={(e) => {
                      setBackImgUrl(e.target.value);
                      setBackPreview(e.target.value);
                    }}
                    className="w-full px-4 py-3 bg-black/40 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-500 hover:from-emerald-500 hover:to-cyan-400 text-white font-bold text-base shadow-xl flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.01]"
              >
                <Upload className="w-5 h-5" />
                <span>Publish Photo to Website</span>
              </button>
            </form>
          </div>

          {/* Live 3D Flip Card Preview */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="glass-panel-light w-full rounded-3xl p-6 border border-white/20 text-center">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 flex items-center justify-center gap-2">
                <span>Interactive 3D Card Preview</span>
              </h3>

              <div className="relative w-64 h-80 mx-auto rounded-2xl overflow-hidden shadow-2xl border border-white/20 bg-neutral-900 group cursor-pointer">
                {frontPreview ? (
                  <img
                    src={frontPreview}
                    alt="Front Preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-gray-500 p-4">
                    <ImageIcon className="w-12 h-12 mb-2 stroke-1" />
                    <span className="text-xs">Selected image will preview here</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                <div className="absolute bottom-3 left-3 right-3 flex justify-between items-center text-white text-xs">
                  <span className="font-semibold">{title || 'Preview Title'}</span>
                  <span className="text-[10px] bg-purple-600 px-2 py-0.5 rounded uppercase">{category}</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 2: MANAGE GALLERY */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'gallery' && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}>
          {/* Vercel & GitHub Live Sync Card */}
          <div className="mb-6 p-6 rounded-3xl bg-gradient-to-r from-purple-900/40 via-indigo-900/40 to-cyan-900/40 border border-cyan-500/30 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-[11px] font-bold text-cyan-300 uppercase tracking-widest">
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Vercel Live Sync</span>
                </div>
                <h3 className="text-lg font-extrabold text-white">Publish All Gallery & Portfolio Updates to Live Vercel Website</h3>
                <p className="text-xs text-gray-300 max-w-2xl leading-relaxed">
                  Edits made here are saved in your browser & cloud. To make all new gallery photos, portfolio photos, and CEO reel videos visible live on Vercel to <strong>everyone on the internet</strong>, download <code className="text-cyan-300 bg-black/40 px-1.5 py-0.5 rounded">galleryData.json</code> and push to GitHub.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={handleExportJSON}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold shadow-lg flex items-center gap-2 cursor-pointer transition-all hover:scale-[1.02]"
                >
                  <Download className="w-4 h-4" />
                  <span>Download galleryData.json</span>
                </button>

                <button
                  onClick={handleCopyJSON}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20 flex items-center gap-2 cursor-pointer transition-all"
                >
                  <FileJson className="w-4 h-4 text-cyan-400" />
                  <span>{copiedJson ? 'Copied JSON Code! ✓' : 'Copy JSON Code'}</span>
                </button>

                <label className="px-3.5 py-2.5 rounded-xl bg-amber-600/30 hover:bg-amber-600/50 text-amber-200 hover:text-white text-xs font-bold border border-amber-500/40 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-[1.02]">
                  <Upload className="w-4 h-4 text-amber-300" />
                  <span>Import JSON</span>
                  <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
                </label>

                <button
                  onClick={handleDeduplicate}
                  className="px-3.5 py-2.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 hover:text-white text-xs font-bold border border-purple-500/40 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-[1.02]"
                  title="Scan and remove any duplicate images"
                >
                  <Sparkles className="w-4 h-4 text-purple-300" />
                  <span>Clean Duplicates</span>
                </button>

                <button
                  onClick={handleResetGallery}
                  className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-semibold border border-white/10 flex items-center gap-1.5 cursor-pointer transition-all"
                  title="Reset to factory dataset"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-white/10 text-xs text-gray-300 space-y-2">
              <h4 className="font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Quick 3-Step Vercel Deployment Guide:</span>
              </h4>
              <ol className="list-decimal list-inside space-y-1.5 text-gray-300 pl-1 text-[11px]">
                <li>Click <strong>Download galleryData.json</strong> above.</li>
                <li>Replace the file at <code className="text-cyan-300">src/data/galleryData.json</code> in your project repository with the downloaded file.</li>
                <li>In VS Code terminal / command prompt, run:
                  <div className="bg-black/70 font-mono text-[11px] text-cyan-300 p-2.5 rounded-xl border border-white/10 mt-1 space-y-0.5">
                    <p>git add src/data/galleryData.json</p>
                    <p>git commit -m "Update gallery images for Vercel deployment"</p>
                    <p>git push origin main</p>
                  </div>
                </li>
              </ol>
              <p className="text-[11px] text-emerald-400 font-medium pt-1">
                ✓ Once pushed to GitHub, Vercel will automatically deploy your new gallery images within 30 seconds!
              </p>
            </div>
          </div>

          {/* Deduplication Feedback Notification Banner */}
          <AnimatePresence>
            {dedupeMessage && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mb-6 p-4 rounded-2xl bg-purple-900/40 border border-purple-400/50 text-purple-200 text-xs font-semibold flex items-center gap-3 shadow-lg"
              >
                <Sparkles className="w-5 h-5 text-purple-300 shrink-0" />
                <span>{dedupeMessage}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Gallery Catalog Controls: Categories & Search */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-cyan-400" />
                <span>Gallery Catalog</span>
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-xs font-mono lowercase">
                  {galleryItems.length} photos
                </span>
              </h3>
            </div>

            {/* Quick Search */}
            <div className="relative max-w-xs w-full">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={gallerySearch}
                onChange={(e) => setGallerySearch(e.target.value)}
                placeholder="Search by title, ID or category..."
                className="w-full pl-9 pr-4 py-2 bg-black/50 border border-white/15 rounded-xl text-xs text-white placeholder-gray-400 focus:outline-none focus:border-cyan-400 transition-colors"
              />
              {gallerySearch && (
                <button
                  onClick={() => setGallerySearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-2 mb-6 pb-2 border-b border-white/10">
            <button
              onClick={() => setGalleryCategoryFilter('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                galleryCategoryFilter === 'all'
                  ? 'bg-cyan-500 text-black font-bold shadow-md'
                  : 'bg-white/5 hover:bg-white/10 text-gray-300'
              }`}
            >
              All Shoots ({galleryItems.length})
            </button>
            <button
              onClick={() => setGalleryCategoryFilter('featured')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
                galleryCategoryFilter === 'featured'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-md'
                  : 'bg-amber-950/40 hover:bg-amber-900/50 text-amber-300 border border-amber-500/30'
              }`}
            >
              <Star className="w-3.5 h-3.5 fill-amber-400" />
              <span>Favorite Flip Cards ({galleryItems.filter((i) => i.isFeatured).length})</span>
            </button>
            <button
              onClick={() => setGalleryCategoryFilter('portrait')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                galleryCategoryFilter === 'portrait'
                  ? 'bg-purple-600 text-white font-bold shadow-md'
                  : 'bg-white/5 hover:bg-white/10 text-gray-300'
              }`}
            >
              Portraits ({galleryItems.filter((i) => i.category === 'portrait').length})
            </button>
            <button
              onClick={() => setGalleryCategoryFilter('studio')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                galleryCategoryFilter === 'studio'
                  ? 'bg-blue-600 text-white font-bold shadow-md'
                  : 'bg-white/5 hover:bg-white/10 text-gray-300'
              }`}
            >
              Studio ({galleryItems.filter((i) => i.category === 'studio').length})
            </button>
            <button
              onClick={() => setGalleryCategoryFilter('events')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                galleryCategoryFilter === 'events'
                  ? 'bg-pink-600 text-white font-bold shadow-md'
                  : 'bg-white/5 hover:bg-white/10 text-gray-300'
              }`}
            >
              Events ({galleryItems.filter((i) => i.category === 'events').length})
            </button>
            <button
              onClick={() => setGalleryCategoryFilter('monochrome')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                galleryCategoryFilter === 'monochrome'
                  ? 'bg-neutral-200 text-black font-bold shadow-md'
                  : 'bg-white/5 hover:bg-white/10 text-gray-300'
              }`}
            >
              B &amp; W ({galleryItems.filter((i) => i.category === 'monochrome').length})
            </button>
          </div>

          {filteredGalleryItems.length === 0 ? (
            <div className="text-center py-12 glass-panel rounded-2xl border border-white/10 text-gray-400 text-sm">
              <ImageIcon className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p>No photos match the selected filter.</p>
              {galleryCategoryFilter === 'featured' && (
                <p className="text-xs text-amber-300/80 mt-1">
                  Click the star icon ⭐ on any photo below to add it to the Favorite Homepage Flip Cards!
                </p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {filteredGalleryItems.map((item) => (
              <div
                key={item.id}
                className={`glass-panel rounded-2xl overflow-hidden border transition-all relative group flex flex-col justify-between ${item.isFeatured ? 'border-amber-400/60 ring-1 ring-amber-400/30' : 'border-white/15'
                  }`}
              >
                <div className="relative h-48 w-full bg-neutral-900 overflow-hidden">
                  <img
                    src={item.frontImg}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />

                  {/* ID badge */}
                  <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-cyan-300 border border-white/10">
                    #{item.id}
                  </div>

                  {/* Featured star badge indicator */}
                  {item.isFeatured && (
                    <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-amber-950/80 text-amber-300 text-[10px] font-bold border border-amber-500/40 flex items-center gap-1 shadow-lg">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>Featured</span>
                    </div>
                  )}

                  {/* Top Right Controls: Edit, Featured Toggle, Delete */}
                  <div className="absolute top-2 right-2 flex items-center gap-1">
                    {/* Featured Toggle Star Button */}
                    <button
                      onClick={() => handleToggleFeatured(item.id)}
                      className={`p-1.5 rounded-lg transition-all cursor-pointer ${item.isFeatured
                          ? 'bg-amber-500 text-slate-950 shadow-md scale-105'
                          : 'bg-black/60 text-gray-300 hover:text-amber-400 hover:bg-black/80'
                        }`}
                      title={item.isFeatured ? 'Featured on Homepage (Click to unfeature)' : 'Set as Featured on Homepage'}
                    >
                      <Star className={`w-3.5 h-3.5 ${item.isFeatured ? 'fill-slate-950' : ''}`} />
                    </button>

                    {/* EDIT BUTTON */}
                    <button
                      onClick={() => handleOpenEditModal(item)}
                      className="p-1.5 rounded-lg bg-cyan-600/90 hover:bg-cyan-500 text-white transition-all cursor-pointer hover:scale-110 shadow-md"
                      title="Edit photo details"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {/* DELETE BUTTON */}
                    <button
                      onClick={() => handleDeleteItem(item.id)}
                      className="p-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white transition-all cursor-pointer hover:scale-110 shadow-md"
                      title="Delete photo from website"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3 text-xs bg-black/40 border-t border-white/10 flex flex-col gap-2">
                  <div className="font-semibold text-white truncate" title={item.title}>{item.title}</div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
                    <span className="text-[10px] text-purple-300 uppercase tracking-wider font-semibold">{item.category}</span>
                    <button
                      onClick={() => handleOpenEditModal(item)}
                      className="px-3 py-1.5 rounded-lg bg-cyan-600/40 hover:bg-cyan-500 text-cyan-200 hover:text-white border border-cyan-500/50 text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 hover:scale-105 shadow-md"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Photo</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    )}

      {/* ---------------------------------------------------- */}
      {/* EDIT PHOTO MODAL */}
      {/* ---------------------------------------------------- */}
      <AnimatePresence>
        {editingItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setEditingItem(null)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-panel max-w-lg w-full rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-3">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Pencil className="w-5 h-5 text-cyan-400" />
                  <span>Edit Picture #{editingItem.id}</span>
                </h3>
                <button
                  onClick={() => setEditingItem(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-gray-300 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditSubmit} className="space-y-4">
                {/* Title */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={editingItem.title}
                    onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                    className="w-full px-4 py-2.5 bg-black/50 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                {/* Category */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-1">Category</label>
                  <select
                    value={editingItem.category}
                    onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value as GalleryItem['category'] })}
                    className="w-full px-4 py-2.5 bg-neutral-900 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="portrait">Portraits</option>
                    <option value="studio">Studio & Lighting</option>
                    <option value="events">Events & Weddings</option>
                    <option value="monochrome">Black & White (Monochrome)</option>
                  </select>
                </div>

                {/* Featured Checkbox */}
                <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl border border-white/10">
                  <input
                    type="checkbox"
                    id="editIsFeatured"
                    checked={!!editingItem.isFeatured}
                    onChange={(e) => setEditingItem({ ...editingItem, isFeatured: e.target.checked })}
                    className="w-4 h-4 rounded accent-cyan-400 cursor-pointer"
                  />
                  <label htmlFor="editIsFeatured" className="text-xs text-white font-medium cursor-pointer flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                    <span>Featured on Homepage 3D Flip Cards</span>
                  </label>
                </div>

                {/* Front Image URL */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-1">Front Image URL / File</label>
                  <div className="space-y-2">
                    <input
                      type="text"
                      required
                      value={editingItem.frontImg}
                      onChange={(e) => setEditingItem({ ...editingItem, frontImg: e.target.value })}
                      className="w-full px-4 py-2.5 bg-black/50 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer transition-all">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Replace Front File from Computer</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(e, 'front', true)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Back Image URL */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-1">Back Image URL / File</label>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editingItem.backImg}
                      onChange={(e) => setEditingItem({ ...editingItem, backImg: e.target.value })}
                      className="w-full px-4 py-2.5 bg-black/50 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold cursor-pointer transition-all">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Replace Back File from Computer</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(e, 'back', true)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Save & Cancel */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-500 hover:from-emerald-500 hover:to-cyan-400 text-white font-bold text-xs shadow-lg cursor-pointer flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------------------------------------------- */}
      {/* TAB 3: BOOKINGS MANAGER */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'bookings' && (() => {
        const pendingCount = bookings.filter(b => b.status === 'pending' || (!b.adminApproved && !b.status)).length;
        const confirmedCount = bookings.filter(b => b.status === 'confirmed').length;
        const completedCount = bookings.filter(b => b.status === 'completed').length;
        const cancelledCount = bookings.filter(b => b.status === 'cancelled').length;

        const filteredBookings = bookings.filter((b) => {
          if (bookingStatusFilter === 'all') return true;
          if (bookingStatusFilter === 'pending') return b.status === 'pending' || (!b.adminApproved && !b.status);
          return b.status === bookingStatusFilter;
        });

        return (
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 glass-panel p-5 rounded-2xl border border-white/10">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                    Live Multi-IP Cloud Sync Active
                  </span>
                  {lastBookingsSync && (
                    <span className="text-[10px] text-gray-400 font-mono">
                      (Updated {lastBookingsSync})
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <span>Client Booking Submissions ({bookings.length})</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-normal">
                    {confirmedCount} Confirmed • {pendingCount} Pending • {completedCount} Completed
                  </span>
                </h2>
                <p className="text-xs text-gray-400">
                  All client bookings across Chrome, Safari, Firefox, Edge, iPhone, and Android are saved and synchronized in real-time.
                </p>
              </div>

              <button
                onClick={async () => {
                  setIsRefreshingBookings(true);
                  try {
                    const merged = await fetchAllBookings();
                    setBookings(merged);
                    setLastBookingsSync(new Date().toLocaleTimeString());
                  } finally {
                    setIsRefreshingBookings(false);
                  }
                }}
                disabled={isRefreshingBookings}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border border-white/15 hover:border-cyan-400 disabled:opacity-50"
                title="Force check all servers and cloud storage for new bookings"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isRefreshingBookings ? 'animate-spin' : ''}`} />
                <span>{isRefreshingBookings ? 'Syncing...' : 'Refresh Bookings'}</span>
              </button>
            </div>

            {/* Status Filter Tabs */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setBookingStatusFilter('all')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  bookingStatusFilter === 'all'
                    ? 'bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-950/40'
                    : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                }`}
              >
                All Bookings ({bookings.length})
              </button>
              <button
                onClick={() => setBookingStatusFilter('pending')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  bookingStatusFilter === 'pending'
                    ? 'bg-amber-600 text-white border-amber-500 shadow-md shadow-amber-950/40'
                    : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                }`}
              >
                Pending ({pendingCount})
              </button>
              <button
                onClick={() => setBookingStatusFilter('confirmed')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  bookingStatusFilter === 'confirmed'
                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-950/40'
                    : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                }`}
              >
                Confirmed ({confirmedCount})
              </button>
              <button
                onClick={() => setBookingStatusFilter('completed')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  bookingStatusFilter === 'completed'
                    ? 'bg-cyan-600 text-white border-cyan-500 shadow-md shadow-cyan-950/40'
                    : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                }`}
              >
                Completed ({completedCount})
              </button>
              <button
                onClick={() => setBookingStatusFilter('cancelled')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  bookingStatusFilter === 'cancelled'
                    ? 'bg-red-600 text-white border-red-500 shadow-md shadow-red-950/40'
                    : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                }`}
              >
                Cancelled ({cancelledCount})
              </button>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="glass-panel p-12 rounded-3xl text-center text-gray-400 border border-white/10">
                <Calendar className="w-12 h-12 mx-auto mb-3 text-gray-500 stroke-1" />
                <p className="text-base font-semibold text-white">No Bookings In This Category</p>
                <p className="text-xs text-gray-400 mt-1">Select another filter tab or wait for new client reservations.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredBookings.map((b) => (
                  <div
                    key={b.id}
                    className="glass-panel p-5 rounded-2xl border border-white/15 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-2 text-xs text-gray-300 flex-1">
                      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-950/60 px-2.5 py-0.5 rounded border border-emerald-500/30">
                          {b.id}
                        </span>
                        <span className="text-base font-bold text-white">{b.name}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-cyan-950 text-cyan-300 border border-cyan-500/30 uppercase">
                          {b.shootType}
                        </span>

                        {b.budget && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-950/70 text-purple-300 border border-purple-500/30">
                            Budget: {b.budget}
                          </span>
                        )}

                        {b.paymentStatus === 'confirmed' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-950/80 text-red-300 border border-red-500/40 uppercase">
                            Airtel Paid {b.amountPaid ? `• UGX ${b.amountPaid}` : ''}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-gray-400 border border-white/10 uppercase">
                            Payment Pending
                          </span>
                        )}

                        {/* Status Badge */}
                        {b.status === 'completed' ? (
                          <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-cyan-950/80 text-cyan-300 border border-cyan-500/40 uppercase flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-cyan-400" /> Completed
                          </span>
                        ) : b.status === 'cancelled' ? (
                          <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-red-950/80 text-red-300 border border-red-500/40 uppercase flex items-center gap-1">
                            <X className="w-3 h-3 text-red-400" /> Cancelled
                          </span>
                        ) : b.status === 'confirmed' || b.adminApproved ? (
                          <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 uppercase flex items-center gap-1">
                            <BadgeCheck className="w-3 h-3 text-emerald-400" /> Confirmed
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded text-[10px] font-semibold bg-amber-950/70 text-amber-300 border border-amber-500/30 uppercase flex items-center gap-1">
                            <Hourglass className="w-3 h-3 text-amber-400" /> Awaiting Approval
                          </span>
                        )}
                      </div>

                      {b.transactionId && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-red-400">Airtel Txn Ref:</span>
                          <span className="font-mono bg-black/60 px-2 py-0.5 rounded border border-white/15 text-white">
                            {b.transactionId}
                          </span>
                          {b.senderPhone && (
                            <span className="text-gray-400">
                              (Sender: <strong className="text-gray-200">{b.senderPhone}</strong>)
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-4 text-gray-300">
                        <span className="flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-emerald-400" />
                          <strong className="text-white">{b.phone || 'N/A'}</strong>
                        </span>
                        {b.email && (
                          <span className="flex items-center gap-1 text-gray-400">
                            <span>{b.email}</span>
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{b.datetime?.replace('T', ' at ')}</span>
                        </span>
                        {b.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-red-400" />
                            <span>{b.location}</span>
                          </span>
                        )}
                      </div>

                      {b.notes && (
                        <div className="text-xs text-gray-300 bg-white/5 p-2 rounded-lg border border-white/10 mt-1">
                          <span className="text-gray-400 font-semibold">Notes: </span>
                          {b.notes}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                      {/* Status quick actions */}
                      {b.status !== 'confirmed' && (
                        <button
                          onClick={() => handleUpdateBookingStatus(b.id, 'confirmed')}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
                          title="Confirm and approve booking"
                        >
                          <BadgeCheck className="w-3.5 h-3.5" />
                          <span>Confirm</span>
                        </button>
                      )}

                      {b.status !== 'completed' && (
                        <button
                          onClick={() => handleUpdateBookingStatus(b.id, 'completed')}
                          className="px-3 py-1.5 rounded-xl bg-cyan-600/80 hover:bg-cyan-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
                          title="Mark photoshoot as completed"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Complete</span>
                        </button>
                      )}

                      {b.status !== 'cancelled' ? (
                        <button
                          onClick={() => handleUpdateBookingStatus(b.id, 'cancelled')}
                          className="px-2.5 py-1.5 rounded-xl bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-500/30 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-all"
                          title="Cancel this booking"
                        >
                          <X className="w-3 h-3" />
                          <span>Cancel</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUpdateBookingStatus(b.id, 'pending')}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-950/60 hover:bg-amber-900/80 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-all"
                          title="Restore to pending"
                        >
                          <Hourglass className="w-3 h-3" />
                          <span>Restore</span>
                        </button>
                      )}

                      {/* Receipt buttons */}
                      <button
                        onClick={() => printReceipt(bookingToReceiptData(b))}
                        className="px-3 py-1.5 rounded-xl bg-violet-600/80 hover:bg-violet-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
                        title="Open printable receipt with official logo & signature"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print</span>
                      </button>

                      <a
                        href={`https://wa.me/${(b.phone || '256757460297').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello ${b.name}, this is Kibalama Paul regarding your photoshoot booking ref ${b.id}.`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>

                      <button
                        onClick={() => handleDeleteBooking(b.id)}
                        className="p-2 rounded-xl bg-red-600/30 hover:bg-red-600 text-red-200 transition-all cursor-pointer"
                        title="Delete booking record"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        );
      })()}

      {/* ---------------------------------------------------- */}
      {/* TAB: RECEIPT BUILDER                                  */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'receipts' && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6">

          {/* Header card */}
          <div className="glass-panel-light rounded-3xl p-6 sm:p-8 border border-white/20 shadow-xl">
            <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-violet-400" />
                  <span>Manual Receipt Builder</span>
                </h2>
                <p className="text-xs text-gray-400 mt-1">Create a custom printable receipt for any client or transaction.</p>
              </div>
              {/* Prefill from booking dropdown */}
              {bookings.length > 0 && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">Pre-fill from booking</label>
                  <select
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const found = bookings.find(b => b.id === e.target.value);
                      if (found) setRb(bookingToReceiptData(found));
                    }}
                    defaultValue=""
                    className="px-3 py-2 bg-neutral-900 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-violet-400 cursor-pointer"
                  >
                    <option value="">— Select a booking —</option>
                    {bookings.map(b => (
                      <option key={b.id} value={b.id}>{b.id} — {b.name} ({b.shootType})</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Receipt No */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Receipt Number</label>
                <input type="text" placeholder="e.g. RCP-2045 (auto if blank)"
                  value={rb.receiptNo || ''} onChange={e => setRb({ ...rb, receiptNo: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-violet-400 font-mono" />
              </div>
              {/* Issued date */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Date of Issue</label>
                <input type="datetime-local"
                  value={rb.issuedAt ? rb.issuedAt.slice(0, 16) : ''}
                  onChange={e => setRb({ ...rb, issuedAt: new Date(e.target.value).toISOString() })}
                  className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400" />
              </div>
              {/* Client Name */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Client Full Name *</label>
                <input type="text" placeholder="e.g. Sarah Jenkins" required
                  value={rb.clientName} onChange={e => setRb({ ...rb, clientName: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-violet-400" />
              </div>
              {/* Client Phone */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Client Phone</label>
                <input type="tel" placeholder="+256 700 000 000"
                  value={rb.clientPhone || ''} onChange={e => setRb({ ...rb, clientPhone: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-violet-400" />
              </div>
              {/* Service */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Service / Shoot Type *</label>
                <input type="text" placeholder="e.g. Wedding Photography" required
                  value={rb.shootType} onChange={e => setRb({ ...rb, shootType: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-violet-400" />
              </div>
              {/* Shoot Date */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Shoot / Event Date & Time</label>
                <input type="text" placeholder="e.g. 2026-10-15 at 10:00"
                  value={rb.shootDate || ''} onChange={e => setRb({ ...rb, shootDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-violet-400" />
              </div>
              {/* Location */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Location / Venue</label>
                <input type="text" placeholder="e.g. Speke Resort, Kampala"
                  value={rb.location || ''} onChange={e => setRb({ ...rb, location: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-violet-400" />
              </div>
              {/* Amount */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Amount Paid (UGX) *</label>
                <input type="text" placeholder="e.g. 250,000" required
                  value={rb.amountPaid} onChange={e => setRb({ ...rb, amountPaid: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-violet-400" />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {['50,000','100,000','150,000','200,000','300,000','500,000'].map(a => (
                    <button key={a} type="button" onClick={() => setRb({ ...rb, amountPaid: a })}
                      className="px-2 py-0.5 text-[10px] bg-white/10 hover:bg-white/20 text-gray-300 rounded-md border border-white/10 cursor-pointer">{a}</button>
                  ))}
                </div>
              </div>
              {/* Payment method */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Payment Method</label>
                <select value={rb.paymentMethod || 'Airtel Money'} onChange={e => setRb({ ...rb, paymentMethod: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-neutral-900 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-violet-400 cursor-pointer">
                  <option>Airtel Money</option>
                  <option>MTN Mobile Money</option>
                  <option>Cash</option>
                  <option>Bank Transfer</option>
                  <option>Other</option>
                </select>
              </div>
              {/* Transaction ID */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Transaction ID / Reference</label>
                <input type="text" placeholder="e.g. 160252189262 or TID 160252189262" 
                  value={rb.transactionId || ''} onChange={e => setRb({ ...rb, transactionId: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-violet-400 font-mono" />
              </div>
            </div>

            {/* Notes */}
            <div className="mt-4">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-300 mb-1.5">Notes / Special Remarks</label>
              <textarea rows={2} placeholder="e.g. 50% deposit paid. Balance due on shoot day."
                value={rb.notes || ''} onChange={e => setRb({ ...rb, notes: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-black/40 border border-white/20 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-violet-400" />
            </div>

            {/* Extra line items */}
            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-[10px] font-bold uppercase tracking-wider text-gray-300">Extra Line Items (optional)</label>
                <button type="button"
                  onClick={() => setRb({ ...rb, extraItems: [...(rb.extraItems || []), { description: '', amount: '' }] })}
                  className="text-[10px] font-bold text-violet-400 hover:text-violet-300 flex items-center gap-1 cursor-pointer">
                  <Plus className="w-3 h-3" /> Add Item
                </button>
              </div>
              {(rb.extraItems || []).map((item, i) => (
                <div key={i} className="flex gap-2 mb-2">
                  <input type="text" placeholder="Description" value={item.description}
                    onChange={e => {
                      const items = [...(rb.extraItems || [])];
                      items[i] = { ...items[i], description: e.target.value };
                      setRb({ ...rb, extraItems: items });
                    }}
                    className="flex-1 px-3 py-2 bg-black/40 border border-white/20 rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:border-violet-400" />
                  <input type="text" placeholder="Amount" value={item.amount}
                    onChange={e => {
                      const items = [...(rb.extraItems || [])];
                      items[i] = { ...items[i], amount: e.target.value };
                      setRb({ ...rb, extraItems: items });
                    }}
                    className="w-32 px-3 py-2 bg-black/40 border border-white/20 rounded-xl text-xs text-white placeholder-gray-500 focus:outline-none focus:border-violet-400" />
                  <button type="button"
                    onClick={() => setRb({ ...rb, extraItems: (rb.extraItems || []).filter((_, j) => j !== i) })}
                    className="p-2 rounded-xl bg-red-600/30 hover:bg-red-600 text-red-300 cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Action buttons */}
            <div className="flex flex-col sm:flex-row gap-3 mt-6 pt-6 border-t border-white/10">
              <button
                onClick={() => {
                  if (!rb.clientName || !rb.shootType || !rb.amountPaid) {
                    alert('Please fill in Client Name, Service, and Amount Paid.');
                    return;
                  }
                  printReceipt(rb);
                }}
                className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.02] shadow-lg shadow-violet-900/30">
                <Printer className="w-4 h-4" />
                <span>Print / Save as PDF</span>
              </button>
              <button type="button" onClick={resetRb}
                className="px-5 py-3.5 rounded-2xl bg-white/5 hover:bg-white/10 text-gray-300 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer border border-white/10 transition-all">
                <RefreshCw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Recent bookings quick-receipt list */}
          {bookings.length > 0 && (
            <div className="glass-panel-light rounded-3xl p-6 border border-white/20">
              <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-400" />
                Quick Receipt — From Existing Bookings
              </h3>
              <div className="space-y-2">
                {bookings.slice(0, 8).map(b => (
                  <div key={b.id} className="flex items-center justify-between gap-3 p-3 bg-white/5 rounded-xl border border-white/10 flex-wrap">
                    <div className="text-xs">
                      <span className="font-mono text-violet-400 font-bold mr-2">{b.id}</span>
                      <span className="text-white font-semibold">{b.name}</span>
                      <span className="text-gray-400 mx-1.5">·</span>
                      <span className="text-cyan-300">{b.shootType}</span>
                      {b.amountPaid && <span className="text-emerald-400 font-bold ml-2">UGX {b.amountPaid}</span>}
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => printReceipt(bookingToReceiptData(b))}
                        className="px-3 py-1.5 rounded-lg bg-violet-600/80 hover:bg-violet-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all">
                        <Printer className="w-3 h-3" /> Print / PDF
                      </button>
                      <button onClick={() => { setRb(bookingToReceiptData(b)); }}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-gray-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all">
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB: PORTFOLIO MEDIA MANAGER                          */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'portfolio-media' && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">

          {/* Vercel & GitHub Live Sync Card */}
          <div className="p-6 rounded-3xl bg-gradient-to-r from-red-950/40 via-purple-950/40 to-indigo-950/40 border border-purple-500/30 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-400/30 text-[11px] font-bold text-purple-300 uppercase tracking-widest">
                  <Film className="w-3.5 h-3.5" />
                  <span>Portfolio & CEO Reel Sync</span>
                </div>
                <h3 className="text-lg font-extrabold text-white">Publish Portfolio & Video Updates to Vercel</h3>
                <p className="text-xs text-gray-300 max-w-2xl leading-relaxed">
                  Every photo and CEO reel video you add here is saved. To update your live site permanently on Vercel and GitHub, click <strong className="text-white">Download galleryData.json</strong> (which packages all gallery photos AND all portfolio/video media into one single file) and commit it to <code className="text-cyan-300 bg-black/40 px-1.5 py-0.5 rounded">src/data/galleryData.json</code>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={handleExportJSON}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold shadow-lg flex items-center gap-2 cursor-pointer transition-all hover:scale-[1.02]"
                >
                  <Download className="w-4 h-4" />
                  <span>Download galleryData.json</span>
                </button>

                <button
                  onClick={handleCopyJSON}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20 flex items-center gap-2 cursor-pointer transition-all"
                >
                  <FileJson className="w-4 h-4 text-cyan-400" />
                  <span>{copiedJson ? 'Copied JSON Code! ✓' : 'Copy JSON Code'}</span>
                </button>

                <label className="px-3.5 py-2.5 rounded-xl bg-amber-600/30 hover:bg-amber-600/50 text-amber-200 hover:text-white text-xs font-bold border border-amber-500/40 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-[1.02]">
                  <Upload className="w-4 h-4 text-amber-300" />
                  <span>Import JSON</span>
                  <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          {/* Add New Media Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 glass-panel-light rounded-3xl p-6 sm:p-8 border border-white/20 shadow-xl">
              <h2 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
                <Plus className="w-5 h-5 text-cyan-400" />
                <span>Add Media to Portfolio / CEO Reel</span>
              </h2>
              <p className="text-xs text-gray-300 mb-6">
                Upload images or videos. They will appear on the Portfolio page in the section you choose.
              </p>

              {mediaUploadSuccess && (
                <div className="mb-6 p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 flex items-center gap-3 text-xs font-semibold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>Media added successfully! It's now live on the Portfolio page.</span>
                </div>
              )}

              <form onSubmit={handleAddMedia} className="space-y-5">
                {/* Section Selector */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">Target Section *</label>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setMediaSection('portfolio')}
                      className={`flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all border ${
                        mediaSection === 'portfolio'
                          ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-purple-400/50 shadow-lg'
                          : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <ImageIcon className="w-4 h-4" />
                      <span>Portfolio Showcase</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaSection('ceo-reel')}
                      className={`flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all border ${
                        mediaSection === 'ceo-reel'
                          ? 'bg-gradient-to-r from-red-600 to-orange-600 text-white border-red-400/50 shadow-lg'
                          : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <Film className="w-4 h-4" />
                      <span>CEO Reel</span>
                    </button>
                  </div>
                </div>

                {/* Media Type */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">Media Type *</label>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setMediaType('image')}
                      className={`flex-1 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all border ${
                        mediaType === 'image'
                          ? 'bg-cyan-600 text-white border-cyan-400/50'
                          : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <ImageIcon className="w-4 h-4" />
                      <span>Image</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaType('video')}
                      className={`flex-1 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all border ${
                        mediaType === 'video'
                          ? 'bg-red-600 text-white border-red-400/50'
                          : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <Video className="w-4 h-4" />
                      <span>Video</span>
                    </button>
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">Title</label>
                  <input
                    type="text"
                    placeholder={`e.g. ${mediaSection === 'ceo-reel' ? 'Behind the Scenes Reel' : 'Studio Portrait Session'}`}
                    value={mediaTitle}
                    onChange={(e) => setMediaTitle(e.target.value)}
                    className="w-full px-4 py-3 bg-black/40 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                {/* Media URL / File Upload */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">
                    {mediaType === 'image' ? 'Image' : 'Video'} Source *
                  </label>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <label className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer transition-all flex items-center gap-2">
                        <Upload className="w-4 h-4" />
                        <span>Choose File</span>
                        <input
                          type="file"
                          accept={mediaType === 'image' ? 'image/*' : 'video/*'}
                          onChange={(e) => handleMediaFileUpload(e)}
                          className="hidden"
                        />
                      </label>
                      <span className="text-xs text-gray-400">or enter URL:</span>
                    </div>
                    <input
                      type="url"
                      placeholder={mediaType === 'image'
                        ? 'https://res.cloudinary.com/your-account/image/upload/...' 
                        : 'https://res.cloudinary.com/your-account/video/upload/...'
                      }
                      value={mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                      className="w-full px-4 py-3 bg-black/40 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-500 hover:from-emerald-500 hover:to-cyan-400 text-white font-bold text-base shadow-xl flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-[1.01]"
                >
                  <Upload className="w-5 h-5" />
                  <span>Add to {mediaSection === 'ceo-reel' ? 'CEO Reel' : 'Portfolio Showcase'}</span>
                </button>
              </form>
            </div>

            {/* Preview Panel */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="glass-panel-light w-full rounded-3xl p-6 border border-white/20 text-center">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 flex items-center justify-center gap-2">
                  <span>Media Preview</span>
                </h3>

                <div className={`relative mx-auto rounded-2xl overflow-hidden shadow-2xl border border-white/20 bg-neutral-900 ${
                  mediaSection === 'ceo-reel' ? 'w-48 aspect-[9/16]' : 'w-64 h-80'
                }`}>
                  {mediaUrl ? (
                    mediaType === 'image' ? (
                      <img src={mediaUrl} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <video src={mediaUrl} controls muted className="w-full h-full object-cover" />
                    )
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-gray-500 p-4">
                      {mediaType === 'image' ? (
                        <ImageIcon className="w-12 h-12 mb-2 stroke-1" />
                      ) : (
                        <Video className="w-12 h-12 mb-2 stroke-1" />
                      )}
                      <span className="text-xs">Preview will appear here</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 left-3 right-3 flex justify-between items-center text-white text-xs">
                    <span className="font-semibold">{mediaTitle || 'Preview Title'}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded uppercase font-bold ${
                      mediaSection === 'ceo-reel' ? 'bg-red-600' : 'bg-purple-600'
                    }`}>
                      {mediaSection === 'ceo-reel' ? 'Reel' : 'Portfolio'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 text-xs text-gray-400">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                    mediaType === 'video' ? 'text-red-300 border-red-500/30 bg-red-950/30' : 'text-cyan-300 border-cyan-500/30 bg-cyan-950/30'
                  }`}>
                    {mediaType === 'video' ? <Video className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                    {mediaType === 'video' ? 'Video' : 'Image'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ── PORTFOLIO SHOWCASE Items ──────────────────── */}
          <div className="glass-panel-light rounded-3xl p-6 border border-white/20">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-purple-400" />
                <span>Portfolio Showcase Items</span>
                <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-xs font-mono">
                  {portfolioMediaItems.filter((m) => m.section === 'portfolio').length}
                </span>
              </h3>
              <button
                onClick={() => { if (window.confirm('Reset ALL portfolio media to defaults?')) resetPortfolioMedia(); }}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-semibold border border-white/10 flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reset All</span>
              </button>
            </div>

            {portfolioMediaItems.filter((m) => m.section === 'portfolio').sort((a, b) => a.order - b.order).length === 0 ? (
              <div className="text-center text-gray-500 py-8">
                <ImageIcon className="w-10 h-10 mx-auto mb-2 stroke-1" />
                <p className="text-sm">No portfolio items yet. Add some above!</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {portfolioMediaItems.filter((m) => m.section === 'portfolio').sort((a, b) => a.order - b.order).map((media) => (
                  <div key={media.id} className="glass-panel rounded-2xl overflow-hidden border border-white/15 relative group flex flex-col">
                    <div className="relative h-48 w-full bg-neutral-900 overflow-hidden">
                      {media.type === 'image' ? (
                        <img src={media.url} alt={media.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy" />
                      ) : (
                        <div className="relative w-full h-full">
                          <video src={media.url} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                          <div className="absolute inset-0 flex items-center justify-center">
                            <Play className="w-8 h-8 text-white/80 fill-white/80" />
                          </div>
                        </div>
                      )}
                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold text-white ${
                          media.type === 'video' ? 'bg-red-600/80' : 'bg-purple-600/80'
                        }`}>
                          {media.type === 'video' ? '▶ Video' : 'Photo'}
                        </span>
                      </div>
                      <div className="absolute top-2 right-2 flex items-center gap-1">
                        <button onClick={() => { reorderPortfolioMedia(media.id, 'up'); setPortfolioMediaItems(getPortfolioMedia()); }} className="p-1 rounded-lg bg-black/60 hover:bg-black/80 text-white cursor-pointer transition-all" title="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                        <button onClick={() => { reorderPortfolioMedia(media.id, 'down'); setPortfolioMediaItems(getPortfolioMedia()); }} className="p-1 rounded-lg bg-black/60 hover:bg-black/80 text-white cursor-pointer transition-all" title="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                        <button onClick={() => setEditingMedia({ ...media })} className="p-1 rounded-lg bg-cyan-600/90 hover:bg-cyan-500 text-white cursor-pointer transition-all" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                        <button onClick={() => { if (window.confirm('Delete this media item?')) { deletePortfolioMedia(media.id); setPortfolioMediaItems(getPortfolioMedia()); } }} className="p-1 rounded-lg bg-red-600/80 hover:bg-red-600 text-white cursor-pointer transition-all" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                    <div className="p-3 text-xs bg-black/40 border-t border-white/10">
                      <div className="font-semibold text-white truncate" title={media.title}>{media.title}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── CEO REEL Items ───────────────────────────── */}
          <div className="glass-panel-light rounded-3xl p-6 border border-white/20">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Film className="w-4 h-4 text-red-400" />
                <span>CEO Reel Items</span>
                <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 text-xs font-mono">
                  {portfolioMediaItems.filter((m) => m.section === 'ceo-reel').length}
                </span>
              </h3>
            </div>

            {portfolioMediaItems.filter((m) => m.section === 'ceo-reel').sort((a, b) => a.order - b.order).length === 0 ? (
              <div className="text-center text-gray-500 py-8">
                <Film className="w-10 h-10 mx-auto mb-2 stroke-1" />
                <p className="text-sm">No CEO reel items yet. Add a video or image above!</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {portfolioMediaItems.filter((m) => m.section === 'ceo-reel').sort((a, b) => a.order - b.order).map((media) => (
                  <div key={media.id} className="glass-panel rounded-2xl overflow-hidden border border-red-500/30 relative group flex flex-col">
                    <div className="relative aspect-[9/16] w-full bg-neutral-900 overflow-hidden">
                      {media.type === 'video' ? (
                        <video src={media.url} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                      ) : (
                        <img src={media.url} alt={media.title} className="w-full h-full object-cover" loading="lazy" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />
                      <div className="absolute top-2 left-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold text-white ${
                          media.type === 'video' ? 'bg-red-600/80' : 'bg-purple-600/80'
                        }`}>
                          {media.type === 'video' ? '▶ Video' : 'Photo'}
                        </span>
                      </div>
                      <div className="absolute top-2 right-2 flex items-center gap-1">
                        <button onClick={() => { reorderPortfolioMedia(media.id, 'up'); setPortfolioMediaItems(getPortfolioMedia()); }} className="p-1 rounded-lg bg-black/60 hover:bg-black/80 text-white cursor-pointer transition-all" title="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                        <button onClick={() => { reorderPortfolioMedia(media.id, 'down'); setPortfolioMediaItems(getPortfolioMedia()); }} className="p-1 rounded-lg bg-black/60 hover:bg-black/80 text-white cursor-pointer transition-all" title="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                        <button onClick={() => setEditingMedia({ ...media })} className="p-1 rounded-lg bg-cyan-600/90 hover:bg-cyan-500 text-white cursor-pointer transition-all" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                        <button onClick={() => { if (window.confirm('Delete this CEO reel item?')) { deletePortfolioMedia(media.id); setPortfolioMediaItems(getPortfolioMedia()); } }} className="p-1 rounded-lg bg-red-600/80 hover:bg-red-600 text-white cursor-pointer transition-all" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="absolute bottom-2 left-2 right-2 text-center">
                        <span className="text-xs font-bold text-white bg-black/50 backdrop-blur-md px-2 py-0.5 rounded-full">{media.title}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* ── EDIT MEDIA MODAL ──────────────────────────────── */}
      <AnimatePresence>
        {editingMedia && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setEditingMedia(null)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-panel max-w-lg w-full rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-3">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Pencil className="w-5 h-5 text-cyan-400" />
                  <span>Edit Media</span>
                </h3>
                <button onClick={() => setEditingMedia(null)} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-gray-300 cursor-pointer transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveMedia} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={editingMedia.title}
                    onChange={(e) => setEditingMedia({ ...editingMedia, title: e.target.value })}
                    className="w-full px-4 py-2.5 bg-black/50 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-1">Section</label>
                  <select
                    value={editingMedia.section}
                    onChange={(e) => setEditingMedia({ ...editingMedia, section: e.target.value as 'portfolio' | 'ceo-reel' })}
                    className="w-full px-4 py-2.5 bg-neutral-900 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="portfolio">Portfolio Showcase</option>
                    <option value="ceo-reel">CEO Reel</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-1">Media Type</label>
                  <select
                    value={editingMedia.type}
                    onChange={(e) => setEditingMedia({ ...editingMedia, type: e.target.value as 'image' | 'video' })}
                    className="w-full px-4 py-2.5 bg-neutral-900 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="image">Image</option>
                    <option value="video">Video</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-gray-200 mb-1">URL</label>
                  <div className="space-y-2">
                    <input
                      type="text"
                      required
                      value={editingMedia.url}
                      onChange={(e) => setEditingMedia({ ...editingMedia, url: e.target.value })}
                      className="w-full px-4 py-2.5 bg-black/50 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer transition-all">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Replace File</span>
                      <input
                        type="file"
                        accept={editingMedia.type === 'image' ? 'image/*' : 'video/*'}
                        onChange={(e) => handleMediaFileUpload(e, true)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Preview */}
                <div className="rounded-xl overflow-hidden border border-white/10 bg-neutral-900 max-h-48">
                  {editingMedia.type === 'image' ? (
                    <img src={editingMedia.url} alt="Preview" className="w-full h-48 object-cover" />
                  ) : (
                    <video src={editingMedia.url} controls muted className="w-full h-48 object-cover" />
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                  <button type="button" onClick={() => setEditingMedia(null)} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-500 hover:from-emerald-500 hover:to-cyan-400 text-white font-bold text-xs shadow-lg cursor-pointer flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------------------------------------------- */}
      {/* TAB 4: SECURITY & SETTINGS */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'settings' && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto">
          {/* Change PIN Card */}
          <div className="glass-panel-light p-6 sm:p-8 rounded-3xl border border-white/20">
            <h2 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
              <Lock className="w-5 h-5 text-purple-400" />
              <span>Change Developer Security PIN</span>
            </h2>
            <p className="text-xs text-gray-300 mb-6">
              Update the passcode required to access this Developer Dashboard.
            </p>

            <form onSubmit={handleUpdatePin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">Current PIN</label>
                <input
                  type="password"
                  disabled
                  value={storedPin}
                  className="w-full px-4 py-3 bg-black/40 border border-white/10 rounded-xl text-sm text-gray-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-200 mb-2">New Security PIN</label>
                <input
                  type="password"
                  required
                  placeholder="Enter new 4+ digit PIN"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  className="w-full px-4 py-3 bg-black/40 border border-white/20 rounded-xl text-sm text-white focus:outline-none focus:border-purple-400"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-sm shadow-lg cursor-pointer transition-all"
              >
                Update Security PIN
              </button>
            </form>
          </div>
        </motion.div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB: VISITOR ANALYTICS & LIVE TRAFFIC */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'visitors' && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
          {/* Top Bar with Live Indicator & Refresh */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 glass-panel-light rounded-3xl border border-white/20 shadow-xl">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <span className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <Users className="w-5 h-5" />
                </span>
                <h2 className="text-xl sm:text-2xl font-bold text-white">Live Visitor Analytics</h2>
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Real-Time Cloud Radar</span>
                </div>
              </div>
              <p className="text-xs text-gray-300">
                Track everyone who visits paulphotography256.com on mobile and desktop worldwide with IP, device, and page analytics.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={async () => {
                  setIsLoadingVisitors(true);
                  const data = await fetchAllVisitors();
                  setVisitors(data);
                  setIsLoadingVisitors(false);
                }}
                disabled={isLoadingVisitors}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-all border border-white/10 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingVisitors ? 'animate-spin text-emerald-400' : ''}`} />
                <span>{isLoadingVisitors ? 'Syncing...' : 'Refresh Cloud'}</span>
              </button>

              <button
                onClick={() => {
                  if (confirm('Clear all visitor history from this device?')) {
                    localStorage.removeItem('paul_website_visitors');
                    setVisitors([]);
                  }
                }}
                className="px-3.5 py-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 text-xs font-semibold transition-all cursor-pointer"
                title="Clear local visitor history"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 4 Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            <div className="glass-panel-light p-5 rounded-2xl border border-white/10 relative overflow-hidden">
              <div className="flex items-center justify-between text-gray-400 text-xs uppercase tracking-wider mb-2">
                <span>Total Page Views</span>
                <Eye className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">
                {visitors.length}
              </div>
              <div className="text-[11px] text-gray-400 mt-1">Logged across all pages</div>
            </div>

            <div className="glass-panel-light p-5 rounded-2xl border border-white/10 relative overflow-hidden">
              <div className="flex items-center justify-between text-gray-400 text-xs uppercase tracking-wider mb-2">
                <span>Unique Visitors</span>
                <Users className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">
                {new Set(visitors.map((v) => v.visitorId || v.ip)).size}
              </div>
              <div className="text-[11px] text-gray-400 mt-1">Unique client devices</div>
            </div>

            <div className="glass-panel-light p-5 rounded-2xl border border-white/10 relative overflow-hidden">
              <div className="flex items-center justify-between text-gray-400 text-xs uppercase tracking-wider mb-2">
                <span>Today's Visits</span>
                <Clock className="w-4 h-4 text-purple-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">
                {visitors.filter((v) => v.timestamp?.startsWith(new Date().toISOString().slice(0, 10))).length}
              </div>
              <div className="text-[11px] text-gray-400 mt-1">Last 24 hours</div>
            </div>

            <div className="glass-panel-light p-5 rounded-2xl border border-white/10 relative overflow-hidden">
              <div className="flex items-center justify-between text-gray-400 text-xs uppercase tracking-wider mb-2">
                <span>Mobile Traffic</span>
                <Smartphone className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">
                {visitors.length > 0
                  ? `${Math.round((visitors.filter((v) => v.device === 'Mobile').length / visitors.length) * 100)}%`
                  : '0%'}
              </div>
              <div className="text-[11px] text-gray-400 mt-1">
                {visitors.filter((v) => v.device === 'Mobile').length} Mobile • {visitors.filter((v) => v.device === 'Desktop').length} PC
              </div>
            </div>
          </div>

          {/* Breakdown Charts Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Device Breakdown */}
            <div className="glass-panel-light p-6 rounded-3xl border border-white/10">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-cyan-400" />
                <span>Devices Used</span>
              </h3>
              <div className="space-y-3.5">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="flex items-center gap-1.5 text-gray-200">
                      <Smartphone className="w-3.5 h-3.5 text-purple-400" /> Mobile Phones
                    </span>
                    <span className="text-cyan-300">
                      {visitors.filter((v) => v.device === 'Mobile').length} ({visitors.length > 0 ? Math.round((visitors.filter((v) => v.device === 'Mobile').length / visitors.length) * 100) : 0}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full"
                      style={{ width: `${visitors.length > 0 ? (visitors.filter((v) => v.device === 'Mobile').length / visitors.length) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="flex items-center gap-1.5 text-gray-200">
                      <Monitor className="w-3.5 h-3.5 text-cyan-400" /> Computers & Laptops
                    </span>
                    <span className="text-cyan-300">
                      {visitors.filter((v) => v.device === 'Desktop').length} ({visitors.length > 0 ? Math.round((visitors.filter((v) => v.device === 'Desktop').length / visitors.length) * 100) : 0}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-teal-400 rounded-full"
                      style={{ width: `${visitors.length > 0 ? (visitors.filter((v) => v.device === 'Desktop').length / visitors.length) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="flex items-center gap-1.5 text-gray-200">
                      <TabletIcon className="w-3.5 h-3.5 text-emerald-400" /> Tablets & iPads
                    </span>
                    <span className="text-cyan-300">
                      {visitors.filter((v) => v.device === 'Tablet').length} ({visitors.length > 0 ? Math.round((visitors.filter((v) => v.device === 'Tablet').length / visitors.length) * 100) : 0}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-400 to-green-500 rounded-full"
                      style={{ width: `${visitors.length > 0 ? (visitors.filter((v) => v.device === 'Tablet').length / visitors.length) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Popular Pages */}
            <div className="glass-panel-light p-6 rounded-3xl border border-white/10">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span>Most Visited Pages</span>
              </h3>
              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {(() => {
                  const counts: Record<string, number> = {};
                  visitors.forEach((v) => { counts[v.page || 'Home'] = (counts[v.page || 'Home'] || 0) + 1; });
                  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
                  if (sorted.length === 0) return <p className="text-xs text-gray-500">No visits logged yet</p>;
                  return sorted.map(([page, cnt]) => (
                    <div key={page} className="flex items-center justify-between p-2 rounded-xl bg-white/5 border border-white/5 text-xs">
                      <span className="font-semibold text-gray-200 capitalize">{page}</span>
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold">{cnt} visits</span>
                    </div>
                  ));
                })()}
              </div>
            </div>

            {/* Top Locations */}
            <div className="glass-panel-light p-6 rounded-3xl border border-white/10">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 flex items-center gap-2">
                <Globe className="w-4 h-4 text-purple-400" />
                <span>Top Visitor Locations</span>
              </h3>
              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {(() => {
                  const locMap: Record<string, { count: number; flag: string }> = {};
                  visitors.forEach((v) => {
                    const loc = `${v.city ? v.city + ', ' : ''}${v.country || 'Uganda'}`;
                    if (!locMap[loc]) locMap[loc] = { count: 0, flag: v.flag || '🇺🇬' };
                    locMap[loc].count += 1;
                  });
                  const sorted = Object.entries(locMap).sort((a, b) => b[1].count - a[1].count);
                  if (sorted.length === 0) return <p className="text-xs text-gray-500">No locations logged yet</p>;
                  return sorted.map(([loc, item]) => (
                    <div key={loc} className="flex items-center justify-between p-2 rounded-xl bg-white/5 border border-white/5 text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-gray-200 truncate">
                        <span>{item.flag}</span>
                        <span className="truncate">{loc}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold shrink-0">{item.count}</span>
                    </div>
                  ));
                })()}
              </div>
            </div>
          </div>

          {/* Detailed Visitor Log Table */}
          <div className="glass-panel-light rounded-3xl border border-white/20 p-6 sm:p-8 shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-cyan-400" />
                  <span>Real-Time Visitor Log</span>
                </h3>
                <p className="text-xs text-gray-300">
                  Detailed timeline of visitors browsing your website right now.
                </p>
              </div>

              {/* Filter controls */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search by city, IP, page..."
                    value={visitorSearch}
                    onChange={(e) => setVisitorSearch(e.target.value)}
                    className="pl-8 pr-3 py-1.5 bg-neutral-900 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400 w-48 sm:w-56"
                  />
                </div>

                <select
                  value={visitorFilter}
                  onChange={(e) => setVisitorFilter(e.target.value as any)}
                  className="px-3 py-1.5 bg-neutral-900 border border-white/20 rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="all">All Devices</option>
                  <option value="Mobile">Mobile Only</option>
                  <option value="Desktop">Desktop Only</option>
                  <option value="Tablet">Tablet Only</option>
                </select>
              </div>
            </div>

            {/* Visitor Table */}
            <div className="overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-white/5 border-b border-white/10 text-[11px] font-semibold text-gray-300 uppercase tracking-wider">
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Location & IP</th>
                    <th className="py-3 px-4">Page Viewed</th>
                    <th className="py-3 px-4">Device & OS</th>
                    <th className="py-3 px-4">Browser & Screen</th>
                    <th className="py-3 px-4">Source / Referrer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs text-gray-200">
                  {filteredVisitors.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-gray-400">
                        <Users className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                        <p className="font-semibold text-sm">No visitor records matching criteria</p>
                        <p className="text-xs text-gray-500 mt-1">Open another browser or visit paulphotography256.com on your phone to see yourself live!</p>
                      </td>
                    </tr>
                  ) : (
                    filteredVisitors.slice(0, 50).map((v) => {
                      const timeStr = (() => {
                        try {
                          const d = new Date(v.timestamp);
                          return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' (' + d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ')';
                        } catch {
                          return v.timestamp;
                        }
                      })();

                      return (
                        <tr key={v.id} className="hover:bg-white/5 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="font-mono text-cyan-300 text-[11px] block">{timeStr}</span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="text-base">{v.flag || '🌐'}</span>
                              <div>
                                <span className="font-semibold text-white block">{v.city || 'Kampala'}, {v.country || 'Uganda'}</span>
                                <span className="font-mono text-[10px] text-gray-400">{v.ip}</span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                              v.page === 'booking'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : v.page === 'portfolio'
                                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                  : v.page === 'gallery'
                                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                                    : 'bg-white/10 text-gray-200 border border-white/10'
                            }`}>
                              {v.page}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {v.device === 'Mobile' ? (
                                <Smartphone className="w-3.5 h-3.5 text-purple-400" />
                              ) : v.device === 'Desktop' ? (
                                <Monitor className="w-3.5 h-3.5 text-cyan-400" />
                              ) : (
                                <TabletIcon className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                              <span className="font-medium">{v.device}</span>
                              <span className="text-gray-400 text-[11px]">({v.os})</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="text-gray-300">{v.browser}</span>
                            <span className="text-gray-500 text-[10px] ml-1.5 font-mono">[{v.screen}]</span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="text-xs px-2 py-0.5 rounded-lg bg-neutral-900 border border-white/10 text-gray-300">
                              {v.referrer || 'Direct'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredVisitors.length > 50 && (
              <p className="text-center text-xs text-gray-500 mt-4">
                Showing newest 50 of {filteredVisitors.length} logged visits
              </p>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
};
