/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RouteLoadBoundary, RouteLoading, lazyWithRetry } from './components/common/RouteLoadBoundary';
import React, { useState, useEffect, useLayoutEffect, useCallback } from 'react';
import { NavigationTab, ChildProfile, ChildAyahProgress, UserAccount, MemorizationBlock, BroadcastAnnouncement } from './types';
import { getVerifiedAccountTier } from './services/accountAccess';
import { StorageService } from './services/storageService';
import { Header } from './components/common/Header';
import { BottomNavigation } from './components/common/BottomNavigation';
import type { AlQuranSubmodule } from './components/alQuran/AlQuranHub';
import { CompanionService } from './services/companionService';
import { GlobalAudioManager } from './services/audioService';
import { getBlocksForSurah } from './data/blocksData';
import { SURAHS_METADATA } from './data/surahsMetadata';
import { FloatingSocialShareDock } from './components/common/FloatingSocialShareDock';
import type { SharePayload } from './components/common/ShareModal';
import { NotificationService, ReminderSchedule } from './services/notificationService';
import { isAdminRoute } from './services/adminAccess';
import { Share2, X } from 'lucide-react';
import { useAppAuth } from './components/auth/ClerkAuthContext';
import { ClerkAccountBridge } from './components/auth/ClerkAccountBridge';
import { AndroidInstallPrompt } from './components/common/AndroidInstallPrompt';
import { useShareVisibility } from './hooks/useShareVisibility';
import { QuietActionButton } from './components/common/QuietActionButton';

const BerandaHome = lazyWithRetry(() => import('./components/beranda/BerandaHome').then((module) => ({ default: module.BerandaHome })));
const TahfizHome = lazyWithRetry(() => import('./components/tahfiz/TahfizHome').then((module) => ({ default: module.TahfizHome })));
const DengarModule = lazyWithRetry(() => import('./components/tahfiz/DengarModule').then((module) => ({ default: module.DengarModule })));
const LatihanMenu = lazyWithRetry(() => import('./components/tahfiz/LatihanMenu').then((module) => ({ default: module.LatihanMenu })));
const ZiadahModule = lazyWithRetry(() => import('./components/tahfiz/ZiadahModule').then((module) => ({ default: module.ZiadahModule })));
const ZiadahPlayer = lazyWithRetry(() => import('./components/tahfiz/ZiadahPlayer').then((module) => ({ default: module.ZiadahPlayer })));
const MurojaahModule = lazyWithRetry(() => import('./components/tahfiz/MurojaahModule').then((module) => ({ default: module.MurojaahModule })));
const HafalanModule = lazyWithRetry(() => import('./components/tahfiz/HafalanModule').then((module) => ({ default: module.HafalanModule })));
const AlQuranHub = lazyWithRetry(() => import('./components/alQuran/AlQuranHub').then((module) => ({ default: module.AlQuranHub })));
const IqraModule = lazyWithRetry(() => import('./components/alQuran/IqraModule').then((module) => ({ default: module.IqraModule })));
const TajwidModule = lazyWithRetry(() => import('./components/alQuran/TajwidModule').then((module) => ({ default: module.TajwidModule })));
const TilawahModule = lazyWithRetry(() => import('./components/alQuran/TilawahModule').then((module) => ({ default: module.TilawahModule })));
const BahasaQuranModule = lazyWithRetry(() => import('./components/alQuran/BahasaQuranModule').then((module) => ({ default: module.BahasaQuranModule })));
const TafsirModule = lazyWithRetry(() => import('./components/alQuran/TafsirModule').then((module) => ({ default: module.TafsirModule })));
const AsbabNuzulModule = lazyWithRetry(() => import('./components/alQuran/AsbabNuzulModule').then((module) => ({ default: module.AsbabNuzulModule })));
const GameHub = lazyWithRetry(() => import('./components/game/GameHub').then((module) => ({ default: module.GameHub })));
const AkunHome = lazyWithRetry(() => import('./components/akun/AkunHome').then((module) => ({ default: module.AkunHome })));
const PusatIbadahDoaModal = lazyWithRetry(() => import('./components/ibadah/PusatIbadahDoaModal').then((module) => ({ default: module.PusatIbadahDoaModal })));
const AdminDashboard = lazyWithRetry(() => import('./components/admin/AdminDashboard').then((module) => ({ default: module.AdminDashboard })));
const TeacherDashboard = lazyWithRetry(() => import('./components/teacher/TeacherDashboard').then((module) => ({ default: module.TeacherDashboard })));
const BroadcastNoticeModal = lazyWithRetry(() => import('./components/broadcast/BroadcastNoticeModal').then((module) => ({ default: module.BroadcastNoticeModal })));
const SantriProgressCalendarModal = lazyWithRetry(() => import('./components/calendar/SantriProgressCalendarModal').then((module) => ({ default: module.SantriProgressCalendarModal })));
const ChildProfileModal = lazyWithRetry(() => import('./components/akun/ChildProfileModal').then((module) => ({ default: module.ChildProfileModal })));
const QuickChildSwitcherModal = lazyWithRetry(() => import('./components/akun/QuickChildSwitcherModal').then((module) => ({ default: module.QuickChildSwitcherModal })));
const AuthModal = lazyWithRetry(() => import('./components/auth/AuthModal').then((module) => ({ default: module.AuthModal })));
const ProVsFreeModal = lazyWithRetry(() => import('./components/subscription/ProVsFreeModal').then((module) => ({ default: module.ProVsFreeModal })));
const PaymentCheckoutModal = lazyWithRetry(() => import('./components/subscription/PaymentCheckoutModal').then((module) => ({ default: module.PaymentCheckoutModal })));
const AiTokenTopupModal = lazyWithRetry(() => import('./components/subscription/AiTokenTopupModal').then((module) => ({ default: module.AiTokenTopupModal })));
const StarShopModal = lazyWithRetry(() => import('./components/subscription/StarShopModal').then((module) => ({ default: module.StarShopModal })));
const ShareModal = lazyWithRetry(() => import('./components/common/ShareModal').then((module) => ({ default: module.ShareModal })));

const MilestoneCelebrationModal = lazyWithRetry(() => import('./components/companion/MilestoneCelebrationModal').then((module) => ({ default: module.MilestoneCelebrationModal })));

type NavigationRoute = {
  tab: NavigationTab;
  subView?: string;
};

function readNavigationRoute(): NavigationRoute {
  if (typeof window === 'undefined') return { tab: 'beranda' };
  const raw = window.location.hash.toLowerCase().replace(/^#\/?/, '');
  const [section, subView] = raw.split('/');
  const tabs: NavigationTab[] = ['beranda', 'tahfiz', 'alquran', 'ibadah', 'game', 'akun'];
  if (!tabs.includes(section as NavigationTab)) return { tab: 'beranda' };
  return { tab: section as NavigationTab, subView: subView || undefined };
}

function routeHashFor(tab: NavigationTab, subView?: string | null): string {
  return `#/${tab}${subView ? `/${subView}` : ''}`;
}

export default function App() {
  // Navigation Tabs
  const initialRoute = readNavigationRoute();
  const [activeTab, setActiveTab] = useState<NavigationTab>(initialRoute.tab);
  const [parentDashboardRequest, setParentDashboardRequest] = useState(0);

  // Tahfiz Sub-State: 'home' | 'dengar' | 'latihan_menu' | 'ziadah_config' | 'ziadah_player' | 'murojaah' | 'hafalan'
  const [tahfizSubView, setTahfizSubView] = useState<string>(initialRoute.tab === 'tahfiz' ? initialRoute.subView || 'home' : 'home');
  const [reviewTargetAyah, setReviewTargetAyah] = useState<number | undefined>();

  // Al-Quran Submodule
  const [alQuranSubView, setAlQuranSubView] = useState<AlQuranSubmodule>(initialRoute.tab === 'alquran' ? (initialRoute.subView as AlQuranSubmodule || null) : null);
  const [tilawahTarget, setTilawahTarget] = useState<{ surahNumber: number; ayahNumber: number; mode: 'correction' } | null>(null);
  const [hafalanTarget, setHafalanTarget] = useState<{ surahNumber: number; ayahNumber?: number; mode?: 'follow_along' | 'search' | 'detection' | 'correction' | 'test' } | null>(null);

  // Sub-tab for Game / World Map ('map' | 'games' | 'room' | 'collection' | 'leaderboard')
  const [gameSubTab, setGameSubTab] = useState<'map' | 'games' | 'room' | 'collection' | 'leaderboard'>('map');

  // Active User & Child Profile State
  const [userAccount, setUserAccount] = useState<UserAccount>(() => StorageService.getUserAccount());
  const [childrenList, setChildrenList] = useState<ChildProfile[]>(() => StorageService.getChildren());
  const [activeChild, setActiveChild] = useState<ChildProfile>(() => StorageService.getActiveChild());
  useEffect(() => {
    const refresh = () => {
      setActiveChild(StorageService.getActiveChild());
      setChildrenList(StorageService.getChildren());
    };
    window.addEventListener('cahaya:points-updated', refresh);
    return () => window.removeEventListener('cahaya:points-updated', refresh);
  }, []);
  const { isSignedIn, userId: clerkUserId } = useAppAuth();
  const accountTier = getVerifiedAccountTier(isSignedIn, clerkUserId, userAccount);
  const presentationAccount = React.useMemo<UserAccount>(() => accountTier === 'pro' ? userAccount : {
    ...userAccount,
    planTier: accountTier === 'guest' ? 'free' : accountTier,
    entitlement: accountTier,
    serverTier: accountTier === 'free' ? 'free' : undefined,
    isRegistered: accountTier !== 'guest',
  }, [accountTier, userAccount]);

  useEffect(() => {
    StorageService.runAutoCleanupRecordings();
  }, []);

  const handleAccountSynced = useCallback((account: UserAccount) => {
    setUserAccount(account);
    setChildrenList(StorageService.getChildren());
    setActiveChild(StorageService.getActiveChild());
  }, []);

  // ClerkAccountBridge can finish its first sync before a sibling App effect
  // receives the custom event. Retry the local projection briefly so the UI
  // cannot remain in Guest mode after a successful Clerk session.
  useEffect(() => {
    if (!isSignedIn) return;
    const refreshAccountProjection = () => {
      const account = StorageService.getUserAccount();
      if (!account.isRegistered) return;
      setUserAccount(account);
      setChildrenList(StorageService.getChildren());
      setActiveChild(StorageService.getActiveChild());
    };
    const timers = [0, 250, 800, 1600].map((delay) => window.setTimeout(refreshAccountProjection, delay));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [isSignedIn]);

  useEffect(() => {
    const referralCode = StorageService.captureReferralFromLocation();
    if (!referralCode) return;

    const visitorKey = 'cahaya_affiliate_visitor_id';
    const visitorId = localStorage.getItem(visitorKey) || crypto.randomUUID();
    localStorage.setItem(visitorKey, visitorId);
    void fetch('/api/affiliate/click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: referralCode,
        visitorId,
        landingPath: window.location.pathname,
      }),
    }).catch(() => {
      // Local attribution remains available when the API is temporarily offline.
    });
  }, []);

  // Every authenticated account must create its first learner profile before
  // using the workspace. Registration sets the flag, while ordinary email or
  // Google login is covered by the data check below as well.
  useEffect(() => {
    const hasRealChild = childrenList.some((child) => child.id !== 'guest-child');
    if (!isSignedIn || !userAccount.isRegistered || hasRealChild) return;
    const timer = window.setTimeout(() => {
      sessionStorage.removeItem('cahaya_needs_profile_setup');
      setShowAddChildModal(true);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [childrenList, isSignedIn, userAccount.isRegistered]);

  // Child-specific Progress State
  const [blockProgressList, setBlockProgressList] = useState(() =>
    StorageService.getBlockProgress(activeChild.id)
  );
  const [ayahProgressList, setAyahProgressList] = useState(() =>
    StorageService.getAyahProgress(activeChild.id)
  );
  const [lastSession, setLastSession] = useState(() =>
    StorageService.getLastSession(activeChild.id)
  );

  // Ziadah Player Active Session Config
  const [activePracticeConfig, setActivePracticeConfig] = useState<{
    surahNumber: number;
    selectedBlocks: MemorizationBlock[];
    ayahRepeats: number;
    blockRepeats: number;
  } | null>(null);

  // Child Switcher & Creation Modals
  const [showQuickChildSwitcher, setShowQuickChildSwitcher] = useState<boolean>(false);
  const [showAddChildModal, setShowAddChildModal] = useState<boolean>(false);
  const [showStarShopModal, setShowStarShopModal] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'switch'>('register');
  // Native Google sign-in never reloads the page, so the modal must close as soon
  // as a previously signed-out session becomes signed in.
  const wasSignedInRef = React.useRef(isSignedIn);
  useEffect(() => {
    const wasSignedIn = wasSignedInRef.current;
    wasSignedInRef.current = isSignedIn;
    if (!wasSignedIn && isSignedIn && showAuthModal) setShowAuthModal(false);
  }, [isSignedIn, showAuthModal]);
  useEffect(() => {
    const handleOpenAuth = (event: Event) => {
      const mode = (event as CustomEvent<{ mode?: 'login' | 'register' | 'switch' }>).detail?.mode || 'login';
      setAuthModalMode(mode);
      setShowAuthModal(true);
    };
    window.addEventListener('cahaya:open-auth-modal', handleOpenAuth);
    return () => window.removeEventListener('cahaya:open-auth-modal', handleOpenAuth);
  }, []);
  const [showPlanModal, setShowPlanModal] = useState<boolean>(false);
  const [showCheckoutModal, setShowCheckoutModal] = useState<boolean>(false);
  const [showAiTokenModal, setShowAiTokenModal] = useState<boolean>(false);
  const [checkoutPlanId, setCheckoutPlanId] = useState<string>('1_year');
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);
  const [showShareModal, setShowShareModal] = useState<boolean>(false);
  const [hideShareQuickAction, setHideShareQuickAction] = useShareVisibility();

  const hideDashboardShareAction = useCallback(() => {
    setHideShareQuickAction(true);
    setShowShareModal(false);
  }, [setHideShareQuickAction]);

  const showDashboardShareAction = useCallback(() => {
    setHideShareQuickAction(false);
  }, [setHideShareQuickAction]);
  const [ibadahInitialTab, setIbadahInitialTab] = useState<'jadwal' | 'adab' | 'doa' | 'tasbih' | 'notifikasi'>('jadwal');
  const [activeInAppReminder, setActiveInAppReminder] = useState<ReminderSchedule | null>(null);
  const [activeBroadcastNotice, setActiveBroadcastNotice] = useState<BroadcastAnnouncement | null>(null);
  const [unreadBroadcasts, setUnreadBroadcasts] = useState<BroadcastAnnouncement[]>([]);
  const [showAdminPortal, setShowAdminPortal] = useState<boolean>(() => {
    return isAdminRoute();
  });
  const [showTeacherPortal, setShowTeacherPortal] = useState<boolean>(() => {
    return typeof window !== 'undefined' && ['#/guru', '#teacher'].includes(window.location.hash.toLowerCase());
  });
  const [showCalendarModal, setShowCalendarModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const h = window.location.hash.toLowerCase();
      const q = window.location.search.toLowerCase();
      return h === '#/calendar' || h === '#calendar' || q.includes('tab=calendar');
    }
    return false;
  });

  const hasRegisteredChild = isSignedIn && childrenList.some((child) => child.id !== 'guest-child');

  // Published announcements are served by Neon so every device receives the
  // same production content. localStorage is used only for this browser's
  // dismissed/read marker, never as the source of the announcement itself.
  useEffect(() => {
    let cancelled = false;
    const loadBroadcasts = () => {
      void fetch('/api/broadcasts')
        .then(async (response) => {
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(payload.error || 'Broadcast unavailable');
          let readIds: string[] = [];
          try {
            const parsed = JSON.parse(localStorage.getItem('cahaya_tahfiz_read_broadcast_ids') || '[]');
            if (Array.isArray(parsed)) readIds = parsed.filter((id): id is string => typeof id === 'string');
          } catch { /* Read markers are optional; blocked storage must not hide announcements. */ }
          const broadcasts: BroadcastAnnouncement[] = (payload.broadcasts || []).map((item: any) => ({
            id: item.id,
            title: item.title,
            category: item.category,
            audience: item.audience,
            content: item.content,
            badge: item.badge || undefined,
            priority: item.priority || 'normal',
            mediaType: item.media_type || 'none',
            mediaUrl: item.media_url || undefined,
            mediaCaption: item.media_caption || undefined,
            actionLabel: item.action_label || undefined,
            actionTarget: item.action_target || undefined,
            isPushNotification: Boolean(item.is_push_notification),
            createdAt: item.created_at,
            sentAt: item.sent_at || undefined,
            status: item.status,
            impressionsCount: 0,
            clicksCount: 0,
            authorAdmin: item.author_admin || 'Admin',
          }));
          const visible = broadcasts.filter((item) => {
            if (readIds.includes(item.id)) return false;
            const audience = item.audience || 'all';
            if (audience === 'all') return true;
            if (audience === 'free_users') return accountTier === 'free';
            if (audience === 'pro_users') return accountTier === 'pro';
            if (audience === 'wali_santri' || audience === 'santri_aktif') return hasRegisteredChild;
            return true;
          });
          if (!cancelled) setUnreadBroadcasts(visible);
        })
        .catch(() => {
          // An unavailable notification feed must not block the application.
        });
    };
    loadBroadcasts();
    const refresh = () => { if (document.visibilityState !== 'hidden') loadBroadcasts(); };
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [accountTier, hasRegisteredChild]);
  const [calendarInitialTab, setCalendarInitialTab] = useState<'smart_goal' | 'rekap' | 'adab' | 'target' | 'ujian'>('smart_goal');
  const [calendarOpenWizard, setCalendarOpenWizard] = useState<boolean>(false);

  const handleOpenCalendar = (
    tab: 'smart_goal' | 'rekap' | 'adab' | 'target' | 'ujian' = 'smart_goal',
    openWizard: boolean = false
  ) => {
    setCalendarInitialTab(tab);
    setCalendarOpenWizard(openWizard);
    setShowCalendarModal(true);
  };

  useEffect(() => {
    const handleUrlRoute = () => {
      const h = window.location.hash.toLowerCase();
      const q = window.location.search.toLowerCase();
      const route = readNavigationRoute();
      if (route.tab === 'tahfiz') {
        setActiveTab('tahfiz');
        setTahfizSubView(route.subView || 'home');
      } else if (route.tab === 'alquran') {
        setActiveTab('alquran');
        setAlQuranSubView((route.subView as AlQuranSubmodule) || null);
      } else if (route.tab !== 'beranda') {
        setActiveTab(route.tab);
      } else if (h === '#/beranda' || h === '#beranda') {
        setActiveTab('beranda');
      }
      if (isAdminRoute()) {
        setShowAdminPortal(true);
      }
      if (['#/guru', '#teacher'].includes(h)) {
        setShowTeacherPortal(true);
      }
      if (h === '#/calendar' || h === '#calendar' || q.includes('tab=calendar')) {
        setShowCalendarModal(true);
      }
    };
    handleUrlRoute();
    window.addEventListener('hashchange', handleUrlRoute);
    window.addEventListener('popstate', handleUrlRoute);
    return () => {
      window.removeEventListener('hashchange', handleUrlRoute);
      window.removeEventListener('popstate', handleUrlRoute);
    };
  }, []);

  // Keep the visible learning location shareable and restorable after refresh.
  // Admin, teacher, calendar, and payment overlays retain their own routes.
  useEffect(() => {
    if (showAdminPortal || showTeacherPortal || showCalendarModal) return;
    const nextHash = routeHashFor(
      activeTab,
      activeTab === 'tahfiz' && tahfizSubView !== 'home'
        ? tahfizSubView
        : activeTab === 'alquran' ? alQuranSubView : null
    );
    if (window.location.hash.toLowerCase() !== nextHash.toLowerCase()) {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  }, [activeTab, tahfizSubView, alQuranSubView, showAdminPortal, showTeacherPortal, showCalendarModal]);

  const handleOpenIbadah = (tab?: 'jadwal' | 'adab' | 'doa' | 'tasbih' | 'notifikasi') => {
    GlobalAudioManager.stopAll();
    setIbadahInitialTab(tab || 'jadwal');
    setActiveTab('ibadah');
  };

  useEffect(() => {
    const unsubscribe = NotificationService.onInAppNotification((reminder) => {
      setActiveInAppReminder(reminder);
    });
    return () => unsubscribe();
  }, []);

  const [companion, setCompanion] = useState(() =>
    CompanionService.getCompanionData(activeChild.id)
  );

  // Stateful pet reaction: Daily login triggers morning greeting & vitals adjustment
  useEffect(() => {
    if (activeChild?.id) {
      const { companion: updatedComp } = CompanionService.onChildDailyLogin(activeChild.id);
      setCompanion(updatedComp);
    }
  }, [activeChild?.id]);

  // Keep the PRO parental daily study-time budget backed by local usage data.
  // The timer is deliberately paused while the account/settings screen is open.
  useEffect(() => {
    if (!activeChild?.id || accountTier !== 'pro') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && activeTab !== 'akun') {
        StorageService.addDailyStudyMinute(activeChild.id);
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [activeChild?.id, activeTab, accountTier]);
  const [achievementCelebration, setAchievementCelebration] = useState<{
    isOpen: boolean;
    title: string;
    desc: string;
    icon: string;
    bonusStars: number;
    bonusXp: number;
  } | null>(null);

  useEffect(() => {
    const handleAchievementUnlocked = (e: any) => {
      if (!activeChild?.id || e.detail?.childId !== activeChild.id) return;
      const list = e.detail?.achievements;
      if (list && list.length > 0) {
        const ach = list[0];
        setAchievementCelebration({
          isOpen: true,
          title: ach.title,
          desc: ach.description,
          icon: ach.icon || '🏆',
          bonusStars: 0,
          bonusXp: 0,
        });
        refreshChildData(activeChild.id);
      }
    };
    window.addEventListener('cahaya_achievement_unlocked', handleAchievementUnlocked);
    return () => window.removeEventListener('cahaya_achievement_unlocked', handleAchievementUnlocked);
  }, [activeChild?.id]);

  // Emotive Expression: Thoughtful when exploring Al-Qur'an modules
  useEffect(() => {
    if (activeTab === 'alquran' && activeChild?.id) {
      const updated = CompanionService.onBrowsingQuran(
        activeChild.id,
        alQuranSubView || 'alquran'
      );
      setCompanion(updated);
    }
  }, [activeTab, alQuranSubView, activeChild?.id]);

  // Emotive Expression: Pet falls asleep peacefully when the app is idle for a long time
  useEffect(() => {
    if (!activeChild?.id) return;
    let timer: NodeJS.Timeout;

    const resetIdleTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const updated = CompanionService.onAppIdle(activeChild.id);
        setCompanion({ ...updated });
      }, 70000); // 70 seconds idle
    };

    const handleUserActivity = () => {
      resetIdleTimer();
    };

    window.addEventListener('mousemove', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
    window.addEventListener('touchstart', handleUserActivity, { passive: true });
    window.addEventListener('click', handleUserActivity, { passive: true });

    resetIdleTimer();

    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('touchstart', handleUserActivity);
      window.removeEventListener('click', handleUserActivity);
    };
  }, [activeChild?.id]);

  // Global Audio Isolation: Stop all active audio streams across all modules whenever navigation changes.
  // useLayoutEffect runs synchronously before browser paint to prevent any overlapping audio or lingering UI states.
  useLayoutEffect(() => {
    GlobalAudioManager.stopAll();
    const main = document.querySelector('main');
    if (main) { main.scrollTop = 0; main.scrollLeft = 0; }
    return () => {
      GlobalAudioManager.stopAll();
    };
  }, [activeTab, tahfizSubView, alQuranSubView]);

  // Unified Safe Navigation Controllers
  const navigateToTab = (tab: NavigationTab) => {
    GlobalAudioManager.stopAll();
    setActiveTab(tab);
    if (tab === 'tahfiz') {
      setTahfizSubView('home');
    } else if (tab === 'alquran') {
      setAlQuranSubView(null);
    }
  };

  const navigateTahfiz = (subView: string) => {
    GlobalAudioManager.stopAll();
    setReviewTargetAyah(undefined);
    if (subView !== 'hafalan') setHafalanTarget(null);
    setTahfizSubView(subView);
  };

  const [tafsirTarget, setTafsirTarget] = useState<{ surahNumber?: number; ayahNumber?: number } | null>(null);

  const handleOpenTafsir = (surahNumber?: number, ayahNumber?: number) => {
    GlobalAudioManager.stopAll();
    setActiveTab('alquran');
    setTafsirTarget(surahNumber ? { surahNumber, ayahNumber } : null);
    setAlQuranSubView('tafsir');
  };

  const navigateAlQuran = (subView: AlQuranSubmodule) => {
    GlobalAudioManager.stopAll();
    if (subView !== 'tilawah') setTilawahTarget(null);
    if (subView !== 'tafsir') {
      setTafsirTarget(null);
    }
    setAlQuranSubView(subView);
  };

  const navigateGame = (subTab: 'map' | 'games' | 'room' | 'collection' | 'leaderboard' = 'map') => {
    GlobalAudioManager.stopAll();
    setActiveTab('game');
    setGameSubTab(subTab);
  };

  // Sync state whenever active child changes
  const refreshChildData = (childId: string) => {
    const updatedChild = StorageService.getActiveChild();
    setActiveChild(updatedChild);
    setBlockProgressList(StorageService.getBlockProgress(childId));
    setAyahProgressList(StorageService.getAyahProgress(childId));
    setLastSession(StorageService.getLastSession(childId));
    setCompanion(CompanionService.getCompanionData(childId));
  };

  const handleSwitchChild = (childId: string) => {
    GlobalAudioManager.stopAll();
    StorageService.setActiveChildId(childId);
    setChildrenList(StorageService.getChildren());
    refreshChildData(childId);
  };

  const handleDeleteChild = (childId: string) => {
    GlobalAudioManager.stopAll();
    StorageService.deleteChild(childId);
    const updated = StorageService.getChildren();
    setChildrenList(updated);
    const active = StorageService.getActiveChild();
    setActiveChild(active);
    refreshChildData(active.id);
  };

  const isPro = accountTier === 'pro';

  const handleNavigateToModule = (actionType: string) => {
    GlobalAudioManager.stopAll();
    if (actionType === 'dengar') {
      setActiveTab('tahfiz');
      navigateTahfiz('dengar');
    } else if (actionType === 'ziadah') {
      setActiveTab('tahfiz');
      navigateTahfiz('ziadah_config');
    } else if (actionType === 'murojaah') {
      setActiveTab('tahfiz');
      navigateTahfiz('murojaah');
    } else if (actionType === 'hafalan') {
      setActiveTab('tahfiz');
      navigateTahfiz('hafalan');
    } else if (actionType === 'tilawah') {
      setActiveTab('alquran');
      navigateAlQuran('tilawah');
    } else if (actionType === 'iqra') {
      setActiveTab('alquran');
      navigateAlQuran('iqra');
    } else if (actionType === 'tajwid') {
      setActiveTab('alquran');
      navigateAlQuran('tajwid');
    } else if (actionType === 'vocab' || actionType === 'bahasa') {
      setActiveTab('alquran');
      navigateAlQuran('bahasa');
    } else if (actionType === 'tafsir') {
      setActiveTab('alquran');
      navigateAlQuran('tafsir');
    } else if (actionType === 'asbab') {
      setActiveTab('alquran');
      navigateAlQuran('asbab');
    } else if (actionType === 'game') {
      navigateGame('games');
    } else if (actionType === 'room') {
      navigateGame('room');
    } else if (actionType === 'map') {
      navigateGame('map');
    } else if (actionType === 'leaderboard') {
      navigateGame('leaderboard');
    }
  };

  // Resume last learning session directly
  const handleResumeLastSession = () => {
    GlobalAudioManager.stopAll();
    setActiveTab('tahfiz');
    if (lastSession.mode === 'dengar') {
      navigateTahfiz('dengar');
    } else if (lastSession.mode === 'hafalan') {
      navigateTahfiz('hafalan');
    } else {
      // Find matching block for instantaneous seamless practice
      const allBlocks = getBlocksForSurah(lastSession.surahNumber, 114);
      const targetBlock = allBlocks.find((b) => b.blockNumber === lastSession.blockNumber) || allBlocks[0];
      if (targetBlock) {
        setActivePracticeConfig({
          surahNumber: lastSession.surahNumber,
          selectedBlocks: [targetBlock],
          ayahRepeats: 3,
          blockRepeats: 3,
        });
        navigateTahfiz('ziadah_player');
      } else {
        navigateTahfiz('ziadah_config');
      }
    }
  };

  const handleStartPractice = (config: {
    surahNumber: number;
    selectedBlocks: MemorizationBlock[];
    ayahRepeats: number;
    blockRepeats: number;
  }) => {
    GlobalAudioManager.stopAll();
    setActivePracticeConfig(config);
    navigateTahfiz('ziadah_player');
  };

  const handleMarkBlocksMemorized = (surahNumber: number, blockNumbers: number[]) => {
    blockNumbers.forEach((num) => {
      StorageService.setBlockState(activeChild.id, surahNumber, num, 'MEMORIZED');
      StorageService.incrementBlockRepeat(activeChild.id, surahNumber, num);
    });
    refreshChildData(activeChild.id);
  };

  // Determine Back Button action & Header titles
  let headerTitle = 'Cahaya Tahfidz';
  let headerSubtitle = 'Belajar & Hafalan';
  let onBackHandler: (() => void) | undefined = undefined;

  if (activeTab === 'tahfiz') {
    if (tahfizSubView === 'dengar') {
      headerTitle = 'Dengar Murottal';
      headerSubtitle = 'Langkah 1: Kenali Nada';
      onBackHandler = () => navigateTahfiz('home');
    } else if (tahfizSubView === 'latihan_menu') {
      headerTitle = 'Pilih Mode Latihan';
      headerSubtitle = 'Langkah 2: Latihan Bertahap';
      onBackHandler = () => navigateTahfiz('home');
    } else if (tahfizSubView === 'ziadah_config') {
      headerTitle = 'Ziyadah — Hafalan Baru';
      headerSubtitle = 'Atur Blok & Pengulangan';
      onBackHandler = () => navigateTahfiz('latihan_menu');
    } else if (tahfizSubView === 'ziadah_player') {
      headerTitle = 'Latihan Hafalan';
      headerSubtitle = 'Fokus Melafalkan';
      onBackHandler = () => navigateTahfiz('ziadah_config');
    } else if (tahfizSubView === 'murojaah') {
      headerTitle = 'Murojaah';
      headerSubtitle = 'Teks Dibuka Bertahap';
      onBackHandler = () => navigateTahfiz('latihan_menu');
    } else if (tahfizSubView === 'hafalan') {
      headerTitle = 'Uji Hafalan / Setoran';
      headerSubtitle = 'Langkah 3: Uji Mandiri Tanpa Teks';
      onBackHandler = () => navigateTahfiz('home');
    }
  } else if (activeTab === 'alquran' && alQuranSubView !== null) {
    if (alQuranSubView === 'iqra') {
      headerTitle = "Iqra' Anak";
      headerSubtitle = 'Mengenal Huruf & Harakat';
    } else if (alQuranSubView === 'tajwid') {
      headerTitle = 'Belajar Tajwid';
      headerSubtitle = 'Hukum Bacaan Tartil';
    } else if (alQuranSubView === 'tilawah') {
      headerTitle = 'Tilawah Mushaf';
      headerSubtitle = '114 Surah Lengkap';
    } else if (alQuranSubView === 'bahasa') {
      headerTitle = "Bahasa Al-Qur'an";
      headerSubtitle = 'Arti Kata demi Kata';
    } else if (alQuranSubView === 'tafsir') {
      headerTitle = 'Tafsir Kemenag';
      headerSubtitle = 'Pahami Makna Ayat';
    } else if (alQuranSubView === 'asbab') {
      headerTitle = 'Asbabun Nuzul';
      headerSubtitle = 'Kisah di Balik Surah';
    }
    onBackHandler = () => navigateAlQuran(null);
  } else if (activeTab === 'ibadah') {
    headerTitle = 'Pusat Ibadah, Adab & Doa';
    headerSubtitle = 'Jadwal Sholat, Daily Task Adab, Doa & Tasbih';
  } else if (activeTab === 'game') {
    headerTitle = 'Peta Dunia & Petualangan';
    headerSubtitle = 'Sahabat, Dunia & Game';
  } else if (activeTab === 'akun') {
    headerTitle = 'Pusat Akun & Sistem';
    headerSubtitle = 'Profil Santri, Orang Tua & Pengaturan';
  }

  const reviewAyahs = ayahProgressList.filter((a) => a.needsReview);
  const weakAyahsCount = reviewAyahs.length;

  const openReviewAyah = (target: ChildAyahProgress) => {
    const surah = SURAHS_METADATA.find((item) => item.number === target.surahNumber);
    if (!surah) return;
    const block = getBlocksForSurah(surah.number, surah.ayahCount).find((item) => target.ayahNumber >= item.startAyah && target.ayahNumber <= item.endAyah);
    setLastSession((previous: any) => ({ ...previous, surahNumber: surah.number, surahName: surah.nameLatin, blockNumber: block?.blockNumber || 1, startAyah: block?.startAyah || target.ayahNumber, endAyah: block?.endAyah || target.ayahNumber }));
    navigateTahfiz('murojaah');
    setReviewTargetAyah(target.ayahNumber);
  };

  return (
    <div className="min-h-dvh w-full min-w-0 bg-[#D8EDF8] flex justify-center text-[#292742]">
      <ClerkAccountBridge onAccountSynced={handleAccountSynced} />
      <AndroidInstallPrompt />
      {/* Responsive Container Shell (Adaptive phone canvas on mobile, expansive rich web layout on tablet & desktop) */}
      <div className="w-full min-w-0 max-w-md md:max-w-4xl lg:max-w-6xl xl:max-w-7xl min-h-screen h-dvh max-h-dvh bg-[#EEF8FF] shadow-2xl relative border-x border-[#C9E1ED]/50 flex flex-col">
        {/* Top Header with Responsive Desktop Navbar */}
        <Header
          title={headerTitle}
          subtitle={headerSubtitle}
          onBack={onBackHandler}
          activeChild={activeChild}
          childrenList={childrenList}
          onSwitchChild={handleSwitchChild}
          onOpenAddChild={() => {
            // Guests need a Google account before a learner profile can be saved.
            if (!isSignedIn || !userAccount.isRegistered) {
              setAuthModalMode('register');
              setShowAuthModal(true);
              return;
            }
            setShowAddChildModal(true);
          }}
          userAccount={presentationAccount}
          onOpenAuth={(mode) => {
            setAuthModalMode(mode);
            setShowAuthModal(true);
          }}
          onOpenPlanModal={() => setShowPlanModal(true)}
          onOpenParentDashboard={() => {
            setParentDashboardRequest(value => value + 1);
            navigateToTab('akun');
          }}
          onOpenTeacherDashboard={() => setShowTeacherPortal(true)}
          onOpenAiTokens={() => setShowAiTokenModal(true)}
          activeTab={activeTab}
          onTabChange={navigateToTab}
          murojaahDueCount={weakAyahsCount}
          onOpenIbadahModal={handleOpenIbadah}
          onOpenStarShop={() => setShowStarShopModal(true)}
          onAccountUpdated={(acc) => setUserAccount(acc)}
          onOpenCalendar={() => setShowCalendarModal(true)}
        />

        {/* Mode Tamu (Guest) Info Banner with 1-Tap Registration */}
        {accountTier === 'guest' && (
          <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white px-3.5 sm:px-5 py-2 flex items-center justify-between text-xs font-bold shadow-xs border-b border-amber-600/30">
            <div className="flex items-center gap-2 truncate">
              <span className="text-sm shrink-0">✨</span>
              <span className="truncate sm:hidden">Mode Tamu · Coba belajar</span>
              <span className="hidden truncate sm:inline">
                <strong className="underline decoration-amber-200">Mode Tamu:</strong> Coba langsung fitur dasar! Daftar gratis via Gmail / WhatsApp untuk simpan hafalan & buka 22 Surah Juz 30 serta Iqra 1 penuh.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-2">
              <button
                onClick={() => {
                  setAuthModalMode('register');
                  setShowAuthModal(true);
                }}
                className="min-h-11 px-3 py-1 rounded-xl bg-white text-orange-950 font-black text-xs hover:bg-orange-50 active:scale-95 shadow-2xs transition-all cursor-pointer whitespace-nowrap"
              >
                Daftar Gratis
              </button>
            </div>
          </div>
        )}

        {/* In-App Browser Reminder Banner */}
        {activeInAppReminder && (
          <div role="status" aria-live="polite" className="mx-3 sm:mx-4 mt-2 mb-1 p-3 bg-gradient-to-r from-[#164C68] via-teal-800 to-emerald-800 text-white rounded-2xl shadow-xl border border-emerald-400/80 animate-in slide-in-from-top duration-300">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/20 text-lg flex items-center justify-center shrink-0">
                  🔔
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-[11px] sm:text-sm font-black font-heading text-amber-300 leading-snug">
                      {activeInAppReminder.title}
                    </h4>
                    <span className="text-[9px] font-black px-1.5 py-0.2 rounded-md bg-emerald-400 text-slate-950">
                      {activeInAppReminder.kind === 'sholat' ? 'PERSIAPAN SALAT' : 'WAKTU MUROJAAH'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-100 mt-0.5 line-clamp-2">
                    {activeInAppReminder.body}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setActiveInAppReminder(null)}
                className="min-w-11 min-h-11 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                title="Tutup Notifikasi"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-white/10">
              <button
                onClick={() => {
                  const isPrayer = activeInAppReminder.kind === 'sholat';
                  setActiveInAppReminder(null);
                  if (isPrayer) handleOpenIbadah('jadwal');
                  else {
                    setActiveTab('tahfiz');
                    navigateTahfiz('murojaah');
                  }
                }}
                className="min-h-11 py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-xs cursor-pointer"
              >
                {activeInAppReminder.kind === 'sholat' ? 'Lihat Jadwal Salat →' : 'Buka Murojaah Sekarang →'}
              </button>
            </div>
          </div>
        )}

        {/* Active Broadcast Announcement & Daily Push Banner */}
        {unreadBroadcasts.length > 0 && !activeInAppReminder && (
          <div className="mx-4 mt-2 mb-1 p-3 bg-linear-to-r from-amber-500 via-amber-400 to-amber-300 text-slate-950 rounded-2xl shadow-md border border-amber-300 flex items-center justify-between gap-3 animate-in slide-in-from-top duration-300">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <span className="w-8 h-8 rounded-xl bg-slate-950 text-amber-400 flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                📢
              </span>
              <div className="overflow-hidden">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-slate-950 text-amber-300 uppercase">
                    {unreadBroadcasts[0].badge || 'Pengumuman'}
                  </span>
                  <span className="text-xs font-black truncate">
                    {unreadBroadcasts[0].title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-900 font-medium truncate hidden sm:block">
                  {unreadBroadcasts[0].content}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  const notice = unreadBroadcasts[0];
                  if (!notice) return;
                  setActiveBroadcastNotice(notice);
                  StorageService.markBroadcastAsRead(notice.id);
                  setUnreadBroadcasts((items) => items.filter((item) => item.id !== notice.id));
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-950 text-white font-black text-xs hover:bg-slate-900 active:scale-95 transition-all cursor-pointer whitespace-nowrap shadow-xs"
              >
                Lihat Detail
              </button>
              <button
                onClick={() => {
                  const notice = unreadBroadcasts[0];
                  if (!notice) return;
                  StorageService.markBroadcastAsRead(notice.id);
                  setUnreadBroadcasts((items) => items.filter((item) => item.id !== notice.id));
                }}
                className="p-1 rounded-lg hover:bg-black/10 text-slate-900 cursor-pointer"
                title="Tutup"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Content Container */}
        <main className={`${activeTab === 'tahfiz' || activeTab === 'alquran' ? 'learning-touch-targets ' : ''}min-h-0 flex-1 px-4 sm:px-6 pt-3 pb-[calc(6.5rem+env(safe-area-inset-bottom))] xl:pb-8 overflow-y-auto`}>
          {activeTab === 'akun' && !hideShareQuickAction && (
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSharePayload({
                    title: "Cahaya Tahfidz - Belajar & Hafalan Al-Qur'an Anak Berbasis AI",
                    text: "Dampingi anak belajar dan menghafal Al-Qur'an bersama Cahaya Tahfidz.",
                    url: window.location.href,
                    category: 'Aplikasi Edukasi Tahfiz',
                  });
                  setShowShareModal(true);
                }}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#C9E1ED] bg-white p-2.5 text-[#164C68] shadow-xs hover:border-cyan-200 hover:text-[#08B9EF] transition-colors"
                aria-label="Bagikan halaman ini"
                title="Bagikan halaman ini"
              >
                <Share2 size={18} aria-hidden="true" />
              </button>
            </div>
          )}
          {activeTab === 'akun' && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C9E1ED] bg-white p-3">
              <div className="min-w-0 flex-1 basis-40">
                <p className="text-sm font-bold text-[#164C68]">Tombol Bagikan</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{hideShareQuickAction ? 'Disembunyikan di semua menu dan kartu.' : 'Ditampilkan pada kartu dan menu Akun.'}</p>
              </div>
              <QuietActionButton onClick={hideShareQuickAction ? showDashboardShareAction : hideDashboardShareAction}>
                {hideShareQuickAction ? 'Tampilkan tombol Bagikan' : 'Sembunyikan tombol Bagikan'}
              </QuietActionButton>
            </div>
          )}
          <RouteLoadBoundary key={`${activeTab}:${tahfizSubView}:${alQuranSubView}`} resetKey={`${activeTab}:${tahfizSubView}:${alQuranSubView}`}><React.Suspense fallback={<RouteLoading />}>
          {/* TAB 1: BERANDA */}
          {activeTab === 'beranda' && (
            <BerandaHome
              child={activeChild}
              companion={companion}
              lastSession={lastSession}
              blockProgressList={blockProgressList}
              ayahProgressList={ayahProgressList}
              onNavigateToTahfizStep={(step) => {
                setActiveTab('tahfiz');
                navigateTahfiz(step === 'latihan' ? 'latihan_menu' : step);
              }}
              onResumeLastSession={handleResumeLastSession}
              onOpenMurojaahDue={() => {
                const dueBlocks = StorageService.getDueBlocksForChild(activeChild.id);
                if (dueBlocks.length > 0) {
                  setLastSession((prev: any) => ({
                    ...prev,
                    surahNumber: dueBlocks[0].surahNumber,
                    blockNumber: dueBlocks[0].blockNumber,
                  }));
                }
                setActiveTab('tahfiz');
                navigateTahfiz('murojaah');
              }}
              onOpenRoom={() => navigateGame('room')}
              onOpenWorldMap={() => navigateGame('map')}
              onRefreshCompanion={() => refreshChildData(activeChild.id)}
              onNavigateToModule={handleNavigateToModule}
              userAccount={presentationAccount}
              onOpenAuth={(mode) => {
                setAuthModalMode(mode);
                setShowAuthModal(true);
              }}
              onOpenPlanModal={() => setShowPlanModal(true)}
              onOpenIbadahModal={handleOpenIbadah}
              onOpenStarShop={() => setShowStarShopModal(true)}
              onOpenCalendar={() => handleOpenCalendar('smart_goal')}
              onOpenSmartGoalWizard={() => handleOpenCalendar('smart_goal', true)}
            />
          )}

          {/* TAB 2: TAHFIZ (3-STEP MEMORIZATION WORKFLOW) */}
          {activeTab === 'tahfiz' && (
            <>
              {tahfizSubView === 'home' && (
                <TahfizHome
                  activeChild={activeChild}
                  lastSession={lastSession}
                  reviewAyahs={reviewAyahs}
                  onOpenReview={openReviewAyah}
                  onSelectStep={(step) => {
                    navigateTahfiz(step === 'latihan' ? 'latihan_menu' : step);
                  }}
                  onResumeLastSession={handleResumeLastSession}
                  onOpenCalendar={() => handleOpenCalendar('smart_goal')}
                  onOpenSmartGoalWizard={() => handleOpenCalendar('smart_goal', true)}
                  onStartPortion={(surahNum: number) => {
                    setLastSession((prev: any) => ({
                      ...prev,
                      surahNumber: surahNum,
                      surahName:
                        SURAHS_METADATA.find((s: any) => s.number === surahNum)?.nameLatin || prev.surahName,
                      blockNumber: 1,
                      startAyah: 1,
                      endAyah: 7,
                    }));
                    navigateTahfiz('ziadah_config');
                  }}
                />
              )}

              {tahfizSubView === 'dengar' && (
                <DengarModule
                  initialSurahNumber={lastSession.surahNumber}
                  initialBlockNumber={lastSession.blockNumber}
                  accountTier={accountTier}
                  onOpenRegisterModal={() => {
                    setAuthModalMode('register');
                    setShowAuthModal(true);
                  }}
                  onOpenPlanModal={() => setShowPlanModal(true)}
                  onProceedToLatihan={(surahNum, blockNum) => {
                    navigateTahfiz('ziadah_config');
                  }}
                  onBack={() => navigateTahfiz('home')}
                />
              )}

              {tahfizSubView === 'latihan_menu' && (
                <LatihanMenu
                  onSelectZiadah={() => navigateTahfiz('ziadah_config')}
                  onSelectMurojaah={() => navigateTahfiz('murojaah')}
                  lastSession={lastSession}
                  learningBlocksCount={blockProgressList.filter((b) => b.state === 'LEARNING').length}
                  memorizedBlocksCount={blockProgressList.filter((b) => b.state === 'MEMORIZED').length}
                  onResumeLastPractice={() => navigateTahfiz('ziadah_config')}
                />
              )}

              {tahfizSubView === 'ziadah_config' && (
                <ZiadahModule
                  childId={activeChild.id}
                  accountTier={accountTier}
                  blockProgressList={blockProgressList}
                  onStartPractice={handleStartPractice}
                  onMarkBlocksMemorized={handleMarkBlocksMemorized}
                  onOpenRegisterModal={() => {
                    setAuthModalMode('register');
                    setShowAuthModal(true);
                  }}
                  onOpenPlanModal={() => setShowPlanModal(true)}
                  onBack={() => navigateTahfiz('latihan_menu')}
                />
              )}

              {tahfizSubView === 'ziadah_player' && activePracticeConfig && (
                <ZiadahPlayer
                  childId={activeChild.id}
                  surahNumber={activePracticeConfig.surahNumber}
                  selectedBlocks={activePracticeConfig.selectedBlocks}
                  ayahRepeats={activePracticeConfig.ayahRepeats}
                  blockRepeats={activePracticeConfig.blockRepeats}
                  onFinishSession={() => {
                    refreshChildData(activeChild.id);
                    navigateTahfiz('home');
                  }}
                  onBack={() => navigateTahfiz('ziadah_config')}
                />
              )}

              {tahfizSubView === 'murojaah' && (
                <MurojaahModule
                  key={`${activeChild.id}-${lastSession.surahNumber}-${reviewTargetAyah || 'default'}`}
                  childId={activeChild.id}
                  accountTier={accountTier}
                  initialSurahNumber={lastSession.surahNumber}
                  initialBlockNumber={lastSession.blockNumber}
                  initialAyahNumber={reviewTargetAyah}
                  onOpenRegisterModal={() => {
                    setAuthModalMode('register');
                    setShowAuthModal(true);
                  }}
                  onOpenPlanModal={() => setShowPlanModal(true)}
                  onFinishMurojaah={() => {
                    refreshChildData(activeChild.id);
                    navigateTahfiz('home');
                  }}
                  onBack={() => navigateTahfiz('latihan_menu')}
                />
              )}

              {tahfizSubView === 'hafalan' && (
                <HafalanModule
                  key={`${activeChild.id}-${hafalanTarget?.surahNumber || lastSession.surahNumber}-${hafalanTarget?.ayahNumber || lastSession.startAyah || 1}-${hafalanTarget?.mode || ''}`}
                  childId={activeChild.id}
                  initialSurahNumber={hafalanTarget?.surahNumber || lastSession.surahNumber}
                  initialAyahNumber={hafalanTarget?.ayahNumber || lastSession.startAyah}
                  initialCoachMode={hafalanTarget?.mode}
                  userAccount={presentationAccount}
                  onFinishHafalan={() => {
                    refreshChildData(activeChild.id);
                    navigateTahfiz('home');
                  }}
                  onMurojaahWeakAyahs={(surahNum, weakNums) => {
                    const firstAyah = weakNums[0] || 1;
                    const meta = SURAHS_METADATA.find((s) => s.number === surahNum);
                    const blocks = meta ? getBlocksForSurah(meta.number, meta.ayahCount) : [];
                    const matchBlock = blocks.find((b) => firstAyah >= b.startAyah && firstAyah <= b.endAyah);
                    const blockNumber = matchBlock?.blockNumber || 1;
                    const surahName = meta?.nameLatin || `Surah ${surahNum}`;
                    const targetSession = {
                      ...StorageService.getLastSession(activeChild.id),
                      surahNumber: surahNum,
                      surahName,
                      blockNumber,
                      startAyah: firstAyah,
                      endAyah: firstAyah,
                      mode: 'murojaah',
                      timestamp: new Date().toISOString(),
                    };
                    StorageService.setLastSession(activeChild.id, targetSession);
                    setLastSession(targetSession);
                    refreshChildData(activeChild.id);
                    setReviewTargetAyah(firstAyah);
                    navigateTahfiz('murojaah');
                  }}
                  onBack={() => navigateTahfiz('home')}
                  onOpenPlanModal={() => setShowPlanModal(true)}
                  onOpenRegisterModal={() => {
                    setAuthModalMode('register');
                    setShowAuthModal(true);
                  }}
                />
              )}
            </>
          )}

          {/* TAB 3: AL-QUR'AN LEARNING HUB */}
          {activeTab === 'alquran' && (
            <>
              {alQuranSubView === null && (
                <AlQuranHub
                  onSelectSubmodule={(mod) => navigateAlQuran(mod)}
                  iqraProgressCount={StorageService.getCompletedIqra(activeChild.id).length}
                  tajwidProgressCount={StorageService.getCompletedTajwid(activeChild.id).length}
                  vocabCount={StorageService.getMasteredVocab(activeChild.id).length}
                  storiesCount={StorageService.getCompletedStories(activeChild.id).length}
                />
              )}
              {alQuranSubView === 'iqra' && (
                <IqraModule
                  childId={activeChild.id}
                  onBack={() => navigateAlQuran(null)}
                  userAccount={presentationAccount}
                  onOpenUpgradeModal={() => setShowPlanModal(true)}
                  onOpenRegisterModal={() => {
                    setAuthModalMode('register');
                    setShowAuthModal(true);
                  }}
                />
              )}
              {alQuranSubView === 'tajwid' && (
                <TajwidModule childId={activeChild.id} accountTier={accountTier} onBack={() => navigateAlQuran(null)} />
              )}
              {alQuranSubView === 'tilawah' && (
                <TilawahModule
                  childId={activeChild.id}
                  initialSurahNumber={tilawahTarget?.surahNumber}
                  initialAyahNumber={tilawahTarget?.ayahNumber}
                  initialCoachMode={tilawahTarget?.mode}
                  accountTier={accountTier}
                  onOpenLoginModal={() => {
                    setAuthModalMode('login');
                    setShowAuthModal(true);
                  }}
                  onOpenPlanModal={() => setShowPlanModal(true)}
                  onOpenHafalan={(surahNum, ayahNum, mode) => {
                    GlobalAudioManager.stopAll();
                    if (surahNum) {
                      setHafalanTarget({ surahNumber: surahNum, ayahNumber: ayahNum, mode: mode || 'correction' });
                    }
                    setActiveTab('tahfiz');
                    navigateTahfiz('hafalan');
                  }}
                  onBack={() => navigateAlQuran(null)}
                  onOpenTafsir={(surah, ayah) => handleOpenTafsir(surah, ayah)}
                />
              )}
              {alQuranSubView === 'bahasa' && (
                <BahasaQuranModule
                  childId={activeChild.id}
                  accountTier={accountTier}
                  onOpenRegisterModal={() => {
                    setAuthModalMode('register');
                    setShowAuthModal(true);
                  }}
                  onOpenPlanModal={() => setShowPlanModal(true)}
                  onBack={() => navigateAlQuran(null)}
                  onOpenTafsir={(surah, ayah) => handleOpenTafsir(surah, ayah)}
                />
              )}
              {alQuranSubView === 'tafsir' && (
                <TafsirModule
                  key={`${tafsirTarget?.surahNumber ?? 'directory'}-${tafsirTarget?.ayahNumber ?? 'first'}`}
                  childId={activeChild.id}
                  onBack={() => {
                    setTafsirTarget(null);
                    navigateAlQuran(null);
                  }}
                  initialSurahNumber={tafsirTarget?.surahNumber}
                  initialAyahNumber={tafsirTarget?.ayahNumber}
                  accountTier={accountTier}
                  onOpenRegisterModal={() => {
                    setAuthModalMode('register');
                    setShowAuthModal(true);
                  }}
                  onOpenPlanModal={() => setShowPlanModal(true)}
                />
              )}
              {alQuranSubView === 'asbab' && (
                <AsbabNuzulModule childId={activeChild.id} accountTier={accountTier} onBack={() => navigateAlQuran(null)} />
              )}
            </>
          )}

          {/* TAB 4: PUSAT IBADAH, ADAB & DOA SANTRI (FITUR UTAMA) */}
          {activeTab === 'ibadah' && (
            <PusatIbadahDoaModal
              isOpen={true}
              isFullPage={true}
              activeChild={activeChild}
              initialTab={ibadahInitialTab}
              onClose={() => navigateToTab('beranda')}
              onTasksUpdated={() => refreshChildData(activeChild.id)}
            />
          )}

          {/* TAB 5: GAMES & WORLD MAP */}
          {activeTab === 'game' && (
            <GameHub
              childId={activeChild.id}
              initialTab={gameSubTab}
              userAccount={presentationAccount}
              onOpenUpgradeModal={() => setShowPlanModal(true)}
              onOpenRegisterModal={() => {
                setAuthModalMode('register');
                setShowAuthModal(true);
              }}
              onOpenStarShop={() => setShowStarShopModal(true)}
              onNavigateToLand={(tab, subView) => {
                GlobalAudioManager.stopAll();
                setActiveTab(tab);
                if (tab === 'tahfiz' && subView) {
                  navigateTahfiz(subView);
                } else if (tab === 'alquran' && subView) {
                  navigateAlQuran(subView as any);
                }
              }}
            />
          )}

          {/* TAB 5: AKUN */}
          {activeTab === 'akun' && (
            <AkunHome
              parentDashboardRequest={parentDashboardRequest}
              onParentDashboardOpened={() => setParentDashboardRequest(0)}
              userAccount={presentationAccount}
              activeChild={activeChild}
              childrenList={childrenList}
              onSwitchChild={handleSwitchChild}
              onRefreshData={() => {
                refreshChildData(activeChild.id);
                setUserAccount(StorageService.getUserAccount());
                setChildrenList(StorageService.getChildren());
              }}
              onOpenCalendar={() => handleOpenCalendar('rekap')}
              onOpenTilawahAyah={(surahNumber, ayahNumber) => {
                GlobalAudioManager.stopAll();
                const surahName = SURAHS_METADATA.find((surah) => surah.number === surahNumber)?.nameLatin || `Surah ${surahNumber}`;
                const targetSession = {
                  ...StorageService.getLastSession(activeChild.id),
                  surahNumber,
                  surahName,
                  blockNumber: 1,
                  startAyah: ayahNumber,
                  endAyah: ayahNumber,
                  mode: 'hafalan',
                  timestamp: new Date().toISOString(),
                };
                StorageService.setLastSession(activeChild.id, targetSession);
                setLastSession(targetSession);
                setHafalanTarget({ surahNumber, ayahNumber, mode: 'correction' });
                setActiveTab('tahfiz');
                navigateTahfiz('hafalan');
              }}
            />
          )}
          </React.Suspense></RouteLoadBoundary>
        </main>

        {/* Fixed Mobile Bottom Navigation */}
        <BottomNavigation
          activeTab={activeTab}
          onTabChange={(tab) => {
            if (tab === 'tahfiz' && tahfizSubView === 'ziadah_player') {
              // Preserve session but stop any ongoing sound
              GlobalAudioManager.stopAll();
              setActiveTab(tab);
            } else {
              navigateToTab(tab);
            }
          }}
          murojaahDueCount={weakAyahsCount}
        />

        {/* Quick Child Switcher Modal */}
        <React.Suspense fallback={<div role="status" aria-live="polite" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"><span className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#164C68]">Menyiapkan jendela…</span></div>}>
        {showQuickChildSwitcher && <QuickChildSwitcherModal
          isOpen={showQuickChildSwitcher}
          onClose={() => setShowQuickChildSwitcher(false)}
          childrenList={childrenList}
          activeChildId={activeChild.id}
          isPro={isPro}
          onSwitchChild={(id) => {
            handleSwitchChild(id);
            setShowQuickChildSwitcher(false);
          }}
          onDeleteChild={(id) => {
            handleDeleteChild(id);
          }}
          onOpenUpgradeModal={() => {
            setShowQuickChildSwitcher(false);
            setShowPlanModal(true);
          }}
          onOpenCreateChild={() => {
            setShowQuickChildSwitcher(false);
            setShowAddChildModal(true);
          }}
        />}

        {/* Add Child Profile Modal */}
        {showAddChildModal && <ChildProfileModal
          isOpen={showAddChildModal}
          onClose={() => setShowAddChildModal(false)}
          isRequired={Boolean(isSignedIn && userAccount.isRegistered && !childrenList.some((child) => child.id !== 'guest-child'))}
          isPro={isPro}
          // Santri Baru is only the guest placeholder and must not consume the
          // one free learner-profile slot after the first authenticated login.
          existingChildrenCount={childrenList.filter((child) => child.id !== 'guest-child').length}
          onOpenUpgradeModal={() => {
            setShowAddChildModal(false);
            setShowPlanModal(true);
          }}
          onChildCreated={(newChild) => {
            handleSwitchChild(newChild.id);
            setShowAddChildModal(false);
          }}
        />}

        {/* Star Shop (Beli Bintang, Makan Pet & Dekorasi) Modal */}
        {showStarShopModal && <StarShopModal
          isOpen={showStarShopModal}
          onClose={() => setShowStarShopModal(false)}
          child={activeChild}
          companion={companion}
          onStarsUpdated={() => {
            refreshChildData(activeChild.id);
            setChildrenList(StorageService.getChildren());
          }}
        />}

        {/* Pro vs Free Classification Modal */}
        {showPlanModal && <ProVsFreeModal
          isOpen={showPlanModal}
          onClose={() => setShowPlanModal(false)}
          userAccount={userAccount}
          onPlanChanged={(updated) => {
            setUserAccount(updated);
          }}
          onOpenCheckout={(planId) => {
            setCheckoutPlanId(planId);
            setShowCheckoutModal(true);
          }}
          onOpenAiTokenTopup={() => {
            setShowPlanModal(false);
            setShowAiTokenModal(true);
          }}
        />}

        {/* Payment Checkout Modal */}
        {showCheckoutModal && <PaymentCheckoutModal
          isOpen={showCheckoutModal}
          onClose={() => setShowCheckoutModal(false)}
          selectedPlanId={checkoutPlanId}
          userAccount={userAccount}
          onSuccess={(updated) => {
            setUserAccount(updated);
            setShowCheckoutModal(false);
          }}
        />}

        {/* AI Token Top-Up Modal (Flexible Pay-as-you-go) */}
        {showAiTokenModal && <AiTokenTopupModal
          isOpen={showAiTokenModal}
          onClose={() => setShowAiTokenModal(false)}
          userAccount={userAccount}
          onSuccess={(updated) => {
            setUserAccount(updated);
          }}
          onOpenProModal={() => {
            setShowAiTokenModal(false);
            setShowPlanModal(true);
          }}
        />}

        {/* Hijalearn-style Auth & Registration Modal */}
        {showAuthModal && <AuthModal
          isOpen={showAuthModal}
          initialMode={authModalMode}
          onClose={() => setShowAuthModal(false)}
          onAuthSuccess={(updated) => {
            setUserAccount(updated);
            setShowAuthModal(false);
            setChildrenList(StorageService.getChildren());
            setActiveChild(StorageService.getActiveChild());
          }}
        />}
        </React.Suspense>

        {/* Desktop share dock; mobile has one inline action above page content. */}
        {activeTab !== 'alquran' && (
          <FloatingSocialShareDock
            hidden={hideShareQuickAction}
            onOpenShareModal={(payload) => {
              setSharePayload(
                payload || {
                  title: "Cahaya Tahfidz - Belajar & Hafalan Al-Qur'an Anak Berbasis AI",
                  text: `Dampingi anak belajar tartil, makhraj, dan menghafal Al-Qur'an bersama Sahabat 3D Lumi di Cahaya Tahfidz!`,
                  url: typeof window !== 'undefined' ? window.location.href : 'https://cahaya-tahfiz.app',
                  category: "Aplikasi Edukasi Tahfiz",
                }
              );
              setShowShareModal(true);
            }}
          />
        )}

        {/* Global Share Modal */}
        <React.Suspense fallback={<div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"><span className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#164C68]">Menyiapkan berbagi…</span></div>}>{showShareModal && <ShareModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          payload={sharePayload}
          onHideQuickAction={hideDashboardShareAction}
        />}</React.Suspense>

        {/* Dedicated Admin Portal, opened only through the configured route. */}
        {showAdminPortal && <React.Suspense fallback={<div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 text-white">Menyiapkan portal admin…</div>}><AdminDashboard
          isOpen={showAdminPortal}
          onClose={() => {
            setShowAdminPortal(false);
            if (isAdminRoute()) {
              history.replaceState(null, '', window.location.pathname);
            }
          }}
          currentUser={userAccount}
        /></React.Suspense>}

        {showTeacherPortal && <React.Suspense fallback={<div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 text-white">Menyiapkan ruang guru…</div>}><TeacherDashboard
          isOpen={showTeacherPortal}
          onClose={() => {
            setShowTeacherPortal(false);
            if (['#/guru', '#teacher'].includes(window.location.hash.toLowerCase())) {
              history.replaceState(null, '', window.location.pathname);
            }
          }}
        /></React.Suspense>}

        {/* Global Broadcast Announcement & Daily Push Notification Modal */}
        <React.Suspense fallback={<div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"><span className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#164C68]">Menyiapkan pengumuman…</span></div>}>{activeBroadcastNotice && <BroadcastNoticeModal
          isOpen={!!activeBroadcastNotice}
          onClose={() => setActiveBroadcastNotice(null)}
          broadcast={activeBroadcastNotice}
          onActionClick={(target) => {
            if (target === 'mufrodat' || target === 'bahasa') {
              setActiveTab('alquran');
              setAlQuranSubView('bahasa');
            } else if (target === 'iqra') {
              setActiveTab('alquran');
              setAlQuranSubView('iqra');
            } else if (target === 'tahfiz') {
              setActiveTab('tahfiz');
              navigateTahfiz('murojaah');
            } else if (target === 'pro') {
              setShowPlanModal(true);
            } else if (target === 'akun') {
              setActiveTab('akun');
            }
          }}
        />}</React.Suspense>

        {/* Kalender Interaktif: Murojaah, Daily Task Adab, Target Custom, & Jadwal Ujian Hafalan */}
        <React.Suspense fallback={<div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"><span className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#164C68]">Menyiapkan kalender…</span></div>}>{activeChild && showCalendarModal && (
          <SantriProgressCalendarModal
            isOpen={showCalendarModal}
            onClose={() => {
              setShowCalendarModal(false);
              setCalendarOpenWizard(false);
              if (window.location.hash.toLowerCase().includes('calendar')) {
                history.replaceState(null, '', window.location.pathname);
              }
            }}
            activeChild={activeChild}
            childrenList={childrenList}
            onSwitchChild={handleSwitchChild}
            initialTab={calendarInitialTab}
            initialOpenWizard={calendarOpenWizard}
            isPro={isPro}
            onOpenUpgrade={() => setShowPlanModal(true)}
            onNavigateToMurojaah={() => {
              setShowCalendarModal(false);
              setActiveTab('tahfiz');
              navigateTahfiz('murojaah');
            }}
            onNavigateToZiadah={(surahNumber?: number) => {
              setShowCalendarModal(false);
              setCalendarOpenWizard(false);
              setActiveTab('tahfiz');
              if (surahNumber) {
                setLastSession((prev: any) => ({
                  ...prev,
                  surahNumber,
                  surahName:
                    SURAHS_METADATA.find((s: any) => s.number === surahNumber)?.nameLatin || prev.surahName,
                  blockNumber: 1,
                  startAyah: 1,
                  endAyah: 7,
                }));
              }
              navigateTahfiz('ziadah_config');
            }}
          />
        )}

        {/* Real Achievement Milestone Celebration Modal */}
        {achievementCelebration?.isOpen && (
          <MilestoneCelebrationModal
            isOpen={achievementCelebration.isOpen}
            type="achievement"
            achievementTitle={achievementCelebration.title}
            achievementDescription={achievementCelebration.desc}
            achievementIcon={achievementCelebration.icon}
            bonusStars={achievementCelebration.bonusStars}
            bonusXp={achievementCelebration.bonusXp}
            onClose={() => setAchievementCelebration(null)}
          />
        )}
      </React.Suspense></div>
    </div>
  );
}
