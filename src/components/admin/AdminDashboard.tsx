import React, { useState, useMemo, useEffect } from 'react';
import { canSeeAdminTab, getVisibleAdminTabGroups, type AdminDashboardTab } from './adminNavigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  ShieldAlert,
  Users,
  CreditCard,
  Search,
  Filter,
  Download,
  Copy,
  Check,
  X,
  Crown,
  Sparkles,
  TrendingUp,
  Clock,
  Mail,
  Phone,
  FileSpreadsheet,
  RefreshCw,
  Lock,
  Unlock,
  KeyRound,
  Eye,
  EyeOff,
  Edit3,
  Globe,
  BarChart3,
  History,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Info,
  SlidersHorizontal,
  ArrowUpDown,
  UserCheck,
  UserX,
  AlertTriangle,
  AlertCircle,
  DollarSign,
  CheckCircle,
  XCircle,
  ShieldCheck,
  BadgeCheck,
  FileText,
  Send,
  HelpCircle,
  BookOpen,
  Smartphone,
  Laptop,
  Radio,
  LogIn,
  LogOut,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ExternalLink,
  Shield,
  Bell,
  Activity,
  Flame,
  Zap,
  Mic,
  Calendar,
  Award,
  Megaphone,
  Printer,
  QrCode,
  CheckCircle2,
  BookmarkCheck,
} from 'lucide-react';
import {
  UserAccount,
  PaymentTransaction,
  PlanTier,
  AdminAuditLog,
  FraudAnalysisResult,
  AdminManualAssignPayload,
  UserLoginRecord,
  SuspiciousPatternAlert,
  ChildProfile,
  TahfizExamSchedule,
  ChildBlockProgress,
  ChildAyahProgress,
} from '../../types';
import { StorageService } from '../../services/storageService';
import { getAdminHash, isAdminRoute, markPendingAdminSignIn } from '../../services/adminAccess';
import { SURAHS_METADATA } from '../../data/surahsMetadata';
import { BroadcastManagerTab } from './BroadcastManagerTab';
import { useAppAuth } from '../auth/ClerkAuthContext';
import { SUBSCRIPTION_PLANS } from '../../config/pricing';

interface AdminDashboardProps {
  /** If controlled externally via URL hash or parent state */
  isOpen?: boolean;
  onClose?: () => void;
  currentUser?: UserAccount;
}

type NeonAdminUser = {
  id: string;
  clerk_user_id: string;
  email: string | null;
  display_name: string | null;
  phone: string | null;
  role: string;
  tier: 'guest' | 'free' | 'pro';
  active_plan_key?: string | null;
  subscription_ends_at?: string | null;
  is_suspended: boolean;
  suspended_reason: string | null;
  created_at: string;
  child_id: string | null;
  child_name: string | null;
  total_stars: number | null;
  total_xp: number | null;
  streak_days: number | null;
  learning_level: string | null;
  login_history?: UserLoginRecord[];
};

const MANUAL_ASSIGN_PLANS = {
  plan_1month: SUBSCRIPTION_PLANS['1_month'],
  plan_3month: SUBSCRIPTION_PLANS['3_months'],
  plan_yearly: SUBSCRIPTION_PLANS['1_year'],
  plan_lifetime: SUBSCRIPTION_PLANS.lifetime,
} as const;

function getManualAssignPlan(planId: string) {
  return MANUAL_ASSIGN_PLANS[planId as keyof typeof MANUAL_ASSIGN_PLANS] || MANUAL_ASSIGN_PLANS.plan_1month;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  isOpen: externalIsOpen,
  onClose: externalOnClose,
  currentUser,
}) => {
  // The parent controls visibility; the custom route is checked by App.
  const [internalIsOpen, setInternalIsOpen] = useState<boolean>(false);

  const isDashboardVisible = externalIsOpen !== undefined ? externalIsOpen : internalIsOpen;

  // --- KEAMANAN TINGKAT TINGGI & 2FA GATEWAY ---
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [adminAuthStatus, setAdminAuthStatus] = useState<'idle' | 'checking' | 'ready' | 'denied'>('idle');
  const [currentAdminRole, setCurrentAdminRole] = useState<string>('');
  const [currentAdminUserId, setCurrentAdminUserId] = useState<string>('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Dynamic 2FA token countdown simulator

  // Tab State
  const [activeTab, setActiveTab] = useState<AdminDashboardTab>('users_overview');

  // Global notification toast & copied text tracker
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [isSendingTestEmail, setIsSendingTestEmail] = useState<boolean>(false);
  const [gatewayPayments, setGatewayPayments] = useState<Array<{ id: string; provider_payment_id?: string; invoice_number: string; provider?: string; plan_key: string; amount_minor: number; transaction_fee_minor?: number; affiliate_commission_minor?: number; currency: string; status: string; display_name: string | null; email: string | null; phone: string | null; created_at: string; paid_at: string | null; raw_event?: unknown }>>([]);
  const [affiliatePayouts, setAffiliatePayouts] = useState<Array<{ id: string; amount_minor: number; bank_name: string; account_number: string; account_holder: string; status: string; provider_status?: string; payout_reference?: string | null; requested_at: string; processed_at?: string | null; code?: string; email?: string | null; display_name?: string | null }>>([]);
  const [midtransIrisConfigured, setMidtransIrisConfigured] = useState(false);
  const [isLoadingGatewayPayments, setIsLoadingGatewayPayments] = useState<boolean>(false);
  const [adminAuthAttempt, setAdminAuthAttempt] = useState(0);
  const [neonSubscriptions, setNeonSubscriptions] = useState<any[]>([]);
  const [neonReport, setNeonReport] = useState<any | null>(null);
  const [neonAffiliateStats, setNeonAffiliateStats] = useState<{ totals: any; partners: any[] } | null>(null);
  const [neonChildren, setNeonChildren] = useState<any[]>([]);
  const [adminPages, setAdminPages] = useState<Record<string, { nextOffset: number | null; hasMore: boolean }>>({});
  const [loadingMoreAdmin, setLoadingMoreAdmin] = useState(false);

  const canSeeTab = (tab: AdminDashboardTab) => canSeeAdminTab(currentAdminRole, tab);

  useEffect(() => {
    if (currentAdminRole && !canSeeTab(activeTab)) setActiveTab(currentAdminRole === 'finance' ? 'payments_tracking' : 'users_overview');
  }, [currentAdminRole]);

  // Live Data State
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [roleSearch, setRoleSearch] = useState('');
  const [roleTargetId, setRoleTargetId] = useState('');
  const [roleToAssign, setRoleToAssign] = useState('user');
  const [roleSaving, setRoleSaving] = useState(false);
  const [revokeProUser, setRevokeProUser] = useState<UserAccount | null>(null);
  const [revokeProReason, setRevokeProReason] = useState('');
  const [revokeProSaving, setRevokeProSaving] = useState(false);
  const [planPriceDrafts, setPlanPriceDrafts] = useState<Record<string, { priceIdr: string; originalPriceIdr: string }>>({});
  const [planPriceSaving, setPlanPriceSaving] = useState<string | null>(null);
  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const { getToken, isLoaded: clerkLoaded, isSignedIn, userEmail, openSignIn, signOut } = useAppAuth();
  const activeAccountEmail = userEmail || currentUser?.email || '';
  const openAdminSignIn = () => {
    markPendingAdminSignIn();
    const targetUrl = typeof window !== 'undefined' ? window.location.href : undefined;
    openSignIn?.(targetUrl ? { fallbackRedirectUrl: targetUrl, signUpFallbackRedirectUrl: targetUrl } : {});
  };
  const switchAdminAccount = async () => {
    await signOut?.();
    openAdminSignIn();
  };

  // The admin portal is authorized by Clerk + the Neon role.  The legacy
  // localStorage password/2FA gate must never decide whether this UI is open.
  useEffect(() => {
    if (!isDashboardVisible) {
      setAdminAuthStatus('idle');
      setIsUnlocked(false);
      return;
    }

    let cancelled = false;
    setAdminAuthStatus('checking');
    setAuthError(null);
    if (!clerkLoaded) return;
    (async () => {
      try {
        if (!isSignedIn) throw new Error('Masuk dengan akun admin Anda terlebih dahulu. Hak akses akan diperiksa setelah login.');
        let token: string | null = null;
        for (const delay of [0, 300, 1000, 2000]) {
          if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
          token = await getToken();
          if (token) break;
        }
        if (!token) throw new Error('Sesi Clerk belum aktif.');
        const response = await fetch('/api/admin/me', { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(response.status === 401 ? 'Sesi login tidak diterima server. Muat ulang lalu masuk kembali dengan akun admin.' : payload.error || 'Akun ini tidak memiliki role admin Neon.');
        }
        const payload = await response.json().catch(() => ({}));
        if (!cancelled) {
          setCurrentAdminRole(String(payload.admin?.role || ''));
          setCurrentAdminUserId(String(payload.admin?.id || ''));
          setAdminAuthStatus('ready');
          setIsUnlocked(true);
        }
      } catch (error: any) {
        if (!cancelled) {
          setAdminAuthStatus('denied');
          setIsUnlocked(false);
          setAuthError(error?.message || 'Akses admin ditolak.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isDashboardVisible, getToken, clerkLoaded, isSignedIn, adminAuthAttempt]);

  // --- TAB 1: USER PENDAFTARAN (Search, Filter, Pagination, Detail) ---
  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [userSubStatusFilter, setUserSubStatusFilter] = useState<'all' | 'active_pro' | 'free' | 'expired' | 'lifetime'>('all');
  const [userSecurityFilter, setUserSecurityFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [userTierFilter, setUserTierFilter] = useState<'all' | 'pro' | 'free'>('all');
  const [userDateFilter, setUserDateFilter] = useState<'all' | 'today' | '7days' | '30days' | 'this_month' | 'older'>('all');
  const [userProviderFilter, setUserProviderFilter] = useState<'all' | 'google' | 'whatsapp' | 'email'>('all');
  const [userSortBy, setUserSortBy] = useState<'created_desc' | 'created_asc' | 'name_asc' | 'name_desc' | 'status_pro_first'>('created_desc');
  const [userPage, setUserPage] = useState<number>(1);
  const [userRowsPerPage, setUserRowsPerPage] = useState<number>(10);
  const [detailUser, setDetailUser] = useState<UserAccount | null>(null);

  // --- TAB 2: TRACKING PEMBAYARAN & TRANSFER BANK ---
  const [paymentSearchQuery, setPaymentSearchQuery] = useState<string>('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'pending' | 'success' | 'failed'>('all');
  const [inspectingPayment, setInspectingPayment] = useState<PaymentTransaction | null>(null);
  const [receiptZoom, setReceiptZoom] = useState<number>(1);
  const [receiptRotation, setReceiptRotation] = useState<number>(0);
  const [rejectPromptPayment, setRejectPromptPayment] = useState<PaymentTransaction | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState<string>('');
  const [evidenceRrnInput, setEvidenceRrnInput] = useState<string>('');
  const [evidenceHashInput, setEvidenceHashInput] = useState<string>('');
  const [evidenceUrlInput, setEvidenceUrlInput] = useState<string>('');
  const [selectedPaymentIds, setSelectedPaymentIds] = useState<string[]>([]);

  // --- TAB 3: FRAUD DETECTION & BANK MUTATION CHECKER ---

  // --- TAB 4: KEAMANAN AKUN, RESET PASSWORD & SUSPEND AKUN ---
  const [passwordTargetUserId, setPasswordTargetUserId] = useState<string>('');
  const [passwordModalUser, setPasswordModalUser] = useState<UserAccount | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [passwordNotesInput, setPasswordNotesInput] = useState<string>('');
  const [showPasswordText, setShowPasswordText] = useState<boolean>(true);

  // Account Suspension Modal / Action State
  const [suspendTargetUser, setSuspendTargetUser] = useState<UserAccount | null>(null);
  const [suspendReasonInput, setSuspendReasonInput] = useState<string>('');
  const [securityFilterTab, setSecurityFilterTab] = useState<'all' | 'suspended_only' | 'suspicious_only'>('all');

  // --- TAB 5: ACTIVE SUBSCRIPTIONS TAB FILTER ---
  const [subscriptionFilter, setSubscriptionFilter] = useState<'all' | 'yearly' | 'monthly' | 'lifetime'>('all');
  const [subSearchQuery, setSubSearchQuery] = useState<string>('');

  // --- TAB 6: AUDIT LOGS SEARCH & FILTER ---
  const [auditSearchQuery, setAuditSearchQuery] = useState<string>('');
  const [auditActionFilter, setAuditActionFilter] = useState<string>('all');

  // --- MODAL: CUSTOM AFFILIATE LINK EDITOR ---
  const [editingAffiliateUser, setEditingAffiliateUser] = useState<UserAccount | null>(null);
  const [customSlugInput, setCustomSlugInput] = useState<string>('');
  const [customPrefixInput, setCustomPrefixInput] = useState<'reff' | 'aff' | 'ref'>('reff');
  const [customLinkError, setCustomLinkError] = useState<string | null>(null);
  const [customLinkSuccess, setCustomLinkSuccess] = useState<string | null>(null);

  // --- MODAL: ASSIGN PRO MANUAL ---
  const [showManualAssignModal, setShowManualAssignModal] = useState<boolean>(false);
  const [assignUserId, setAssignUserId] = useState<string>('');
  const [assignPlanId, setAssignPlanId] = useState<string>('plan_yearly');
  const [assignPaymentSource, setAssignPaymentSource] = useState<string>('Beasiswa atau bantuan belajar');
  const [assignNotes, setAssignNotes] = useState<string>('');
  const [promoCodeInput, setPromoCodeInput] = useState<string>('');
  const [promoKindInput, setPromoKindInput] = useState<'trial' | 'pro'>('trial');
  const [promoDaysInput, setPromoDaysInput] = useState<number>(7);
  const [promoMaxInput, setPromoMaxInput] = useState<number>(1);
  const [promoCodes, setPromoCodes] = useState<any[]>([]);
  const [discountCodeInput, setDiscountCodeInput] = useState<string>('');
  const [discountPlanInput, setDiscountPlanInput] = useState<string>('');
  const [discountPercentInput, setDiscountPercentInput] = useState<number>(50);
  const [discountMaxInput, setDiscountMaxInput] = useState<number>(1);
  const [discountExpiresInput, setDiscountExpiresInput] = useState<string>('');
  const [discountCodes, setDiscountCodes] = useState<any[]>([]);

  // --- TAB 9: LAPORAN DATA SANTRI & REKAP KEUANGAN ---
  const [reportSubTab, setReportSubTab] = useState<'santri' | 'keuangan'>('santri');
  const [santriSearchQuery, setSantriSearchQuery] = useState<string>('');
  const [santriLevelFilter, setSantriLevelFilter] = useState<'all' | 'pemula' | 'menengah' | 'mahir'>('all');
  const [santriProgressFilter, setSantriProgressFilter] = useState<'all' | 'has_memorized' | 'needs_review' | 'has_passed_exam'>('all');
  const [selectedSantriReport, setSelectedSantriReport] = useState<ChildProfile | null>(null);
  const [selectedSantriReportDetail, setSelectedSantriReportDetail] = useState<any | null>(null);
  const [receiptModalPayment, setReceiptModalPayment] = useState<PaymentTransaction | null>(null);

  // --- AUTOMATED SUSPICIOUS PATTERN ALERTS & NOTIFICATIONS ---
  const [suspiciousAlerts, setSuspiciousAlerts] = useState<SuspiciousPatternAlert[]>([]);
  const [showAlertsModal, setShowAlertsModal] = useState<boolean>(false);
  const [activeAlertFilter, setActiveAlertFilter] = useState<'all' | 'rapid_registrations_same_ip' | 'duplicate_transfer_proof'>('all');

  // --- RECHARTS VISUALIZATION: PENDAFTARAN & AKTIVITAS SANTRI ---
  const [chartActiveView, setChartActiveView] = useState<'all' | 'registrations' | 'activities'>('all');
  const [regTrendRange, setRegTrendRange] = useState<'7days' | '14days' | '30days' | 'monthly'>('7days');
  const [regChartType, setRegChartType] = useState<'area' | 'bar' | 'line'>('area');
  const [activityTrendRange, setActivityTrendRange] = useState<'7days' | '14days' | '30days'>('7days');
  const [activityChartMode, setActivityChartMode] = useState<'sessions_audio' | 'ayahs_games' | 'peak_hours'>('sessions_audio');

  // Listen only for the configured route. No public shortcut is exposed.
  useEffect(() => {
    const checkUrlRoute = () => {
      if (isAdminRoute()) {
        setInternalIsOpen(true);
      }
    };

    window.addEventListener('hashchange', checkUrlRoute);
    window.addEventListener('popstate', checkUrlRoute);

    return () => {
      window.removeEventListener('hashchange', checkUrlRoute);
      window.removeEventListener('popstate', checkUrlRoute);
    };
  }, []);

  const refreshData = () => {
    if (adminAuthStatus === 'ready') void loadNeonAdminData();
  };

  const jumpToUserTool = (elementId: string) => {
    setActiveTab('users_overview');
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      document.getElementById(elementId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  };

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 4000);
  };

  const adminRequest = async (path: string, options: RequestInit = {}) => {
    const token = await getToken();
    if (!token) throw new Error('Sesi Clerk admin belum tersedia.');
    const response = await fetch(path, {
      ...options,
      headers: { 'content-type': 'application/json', ...(options.headers || {}), Authorization: `Bearer ${token}` },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Aksi admin gagal.');
    return payload;
  };

  const toCachedUser = (user: NeonAdminUser): UserAccount => ({
    id: user.id,
    email: user.email || '',
    parentName: user.display_name || 'Pengguna Cahaya Tahfiz',
    studentName: user.child_name || undefined,
    whatsapp: user.phone || undefined,
    activeChildId: user.child_id || '',
    pin: '',
    entitlement: user.tier === 'pro' ? (user.active_plan_key === 'lifetime' ? 'lifetime' : 'active') : user.tier,
    planTier: user.tier === 'pro' ? 'pro' : 'free',
    serverTier: user.tier === 'pro' ? 'pro' : 'free',
    serverEntitlementSyncedAt: new Date().toISOString(),
    entitlementExpiry: user.tier === 'pro' ? (user.active_plan_key === 'lifetime' ? '2099-12-31' : user.subscription_ends_at || '') : '',
    createdAt: user.created_at,
    accountStatus: user.is_suspended ? 'suspended' : 'active',
    suspendedReason: user.suspended_reason || undefined,
    authProvider: 'email',
    role: user.role as UserAccount['role'],
    loginHistory: user.login_history || [],
  });

  const toCachedPayment = (payment: any): PaymentTransaction => ({
    id: payment.id,
    userId: payment.user_id,
    userName: payment.display_name || undefined,
    userEmail: payment.email || undefined,
    userWhatsapp: payment.phone || undefined,
    planId: payment.plan_key,
    planName: payment.plan_key,
    amountUsd: 0,
    amountIdr: Number(payment.amount_minor || 0),
    paymentMethod: payment.provider === 'admin_manual' || payment.provider === 'admin_verified'
      ? 'admin_manual'
      : payment.payment_method || 'qris',
    status: payment.status === 'paid' ? 'success' : payment.status === 'failed' || payment.status === 'refunded' ? 'failed' : 'pending',
    invoiceNumber: payment.invoice_number,
    createdAt: payment.created_at,
    referralCode: payment.referral_code || undefined,
    receiptReviewedAt: payment.receipt_reviewed_at || undefined,
    transferRrn: payment.rrn || undefined,
    transferProofHash: payment.receipt_hash || undefined,
    transferProofUrl: payment.receipt_url || undefined,
  });

  const loadNeonAdminData = async () => {
    try {
      const canManageCodes = currentAdminRole === 'admin' || currentAdminRole === 'super_admin';
      const results = await Promise.allSettled([
        adminRequest('/api/admin/users'),
        adminRequest('/api/admin/payments'),
        adminRequest('/api/admin/subscriptions'),
        adminRequest('/api/admin/reports'),
        adminRequest('/api/admin/audit'),
        adminRequest('/api/admin/affiliate/payouts'),
        adminRequest('/api/admin/affiliate/stats'),
        canManageCodes ? adminRequest('/api/admin/promo-codes') : Promise.resolve({ codes: [] }),
        canManageCodes ? adminRequest('/api/admin/discount-codes') : Promise.resolve({ discounts: [] }),
        adminRequest('/api/admin/alerts'),
        adminRequest('/api/admin/children'),
        canManageCodes ? fetch('/api/pricing/plans', { cache: 'no-store' }).then(async response => {
          if (!response.ok) throw new Error('Harga paket belum dapat dimuat.');
          return response.json();
        }) : Promise.resolve({ plans: [] }),
      ]);
      const failures = results.filter(result => result.status === 'rejected');
      if (failures.length === results.length) throw new Error('Semua sumber data admin gagal dimuat.');
      const payload = (index: number): any | null => results[index].status === 'fulfilled' ? (results[index] as PromiseFulfilledResult<any>).value : null;
      const [userPayload, paymentPayload, subscriptionPayload, reportPayload, auditPayload, affiliatePayoutPayload, affiliateStatsPayload, promoPayload, discountPayload, alertPayload, childrenPayload, pricingPayload] = results.map((_, index) => payload(index));
      setAdminPages((current) => ({ ...current,
        ...(userPayload?.page ? { users_overview: userPayload.page } : {}),
        ...(paymentPayload?.page ? { payments_tracking: paymentPayload.page } : {}),
        ...(subscriptionPayload?.page ? { active_subscriptions: subscriptionPayload.page } : {}),
        ...(auditPayload?.page ? { audit_logs: auditPayload.page } : {}),
        ...(affiliateStatsPayload?.page ? { affiliate_stats: affiliateStatsPayload.page } : {}),
        ...(childrenPayload?.page ? { reports_analytics: childrenPayload.page } : {}),
      }));
      if (userPayload) setUsers(((userPayload.users || []) as NeonAdminUser[]).map(toCachedUser));
      if (paymentPayload) {
        setPayments((paymentPayload.payments || []).map(toCachedPayment));
        setGatewayPayments(paymentPayload.payments || []);
      }
      if (subscriptionPayload) setNeonSubscriptions(subscriptionPayload.subscriptions || []);
      if (reportPayload) setNeonReport(reportPayload.report || null);
      if (childrenPayload) setNeonChildren(childrenPayload.children || []);
      if (affiliatePayoutPayload) {
        setAffiliatePayouts(affiliatePayoutPayload.payouts || []);
        setMidtransIrisConfigured(Boolean(affiliatePayoutPayload.irisConfigured));
      }
      if (affiliateStatsPayload) setNeonAffiliateStats(affiliateStatsPayload);
      if (promoPayload) setPromoCodes(promoPayload.codes || []);
      if (discountPayload) setDiscountCodes(discountPayload.discounts || []);
      if (canManageCodes && pricingPayload) setPlanPriceDrafts(Object.fromEntries((pricingPayload.plans || []).map((plan: any) => [plan.id, {
        priceIdr: String(plan.priceIdr),
        originalPriceIdr: plan.originalPriceIdr == null ? '' : String(plan.originalPriceIdr),
      }])));
      if (alertPayload) setSuspiciousAlerts((alertPayload.alerts || []).map((alert: any) => ({
        ...alert,
        indicators: Array.isArray(alert.indicators) ? alert.indicators : [],
        affectedTransactionIds: alert.affected_transaction_ids || [],
        affectedUserIds: alert.affected_user_ids || [],
        affectedUserNames: alert.affected_user_name ? [alert.affected_user_name] : [],
        ipAddress: alert.ip_address || undefined,
        detectedAt: alert.detected_at,
      })));
      if (auditPayload) setAuditLogs((auditPayload.logs || []).map((log: any) => ({
        id: log.id,
        timestamp: log.created_at,
        adminName: log.actor_name || 'Admin',
        adminId: log.actor_user_id,
        action: log.action,
        targetUserId: log.target_user_id,
        targetUserName: log.target_name || undefined,
        targetUserEmail: log.target_email || undefined,
        description: log.action,
        metadata: log.metadata || {},
      })));
      if (failures.length) showToast(`${failures.length} sumber data admin belum dapat dimuat; data lain tetap diperbarui.`);
    } catch (error: any) {
      showToast(error.message || 'Gagal memuat sumber data Neon.');
    }
  };

  const loadMoreAdmin = async () => {
    const config: Record<string, [string, string]> = {
      users_overview: ['/api/admin/users', 'users'], payments_tracking: ['/api/admin/payments', 'payments'],
      active_subscriptions: ['/api/admin/subscriptions', 'subscriptions'], audit_logs: ['/api/admin/audit', 'logs'],
      affiliate_stats: ['/api/admin/affiliate/stats', 'partners'], reports_analytics: ['/api/admin/children', 'children'],
    };
    const source = config[activeTab];
    const offset = adminPages[activeTab]?.nextOffset;
    if (!source || offset == null || loadingMoreAdmin) return;
    setLoadingMoreAdmin(true);
    try {
      const payload = await adminRequest(`${source[0]}?offset=${offset}&limit=100`);
      const rows = payload[source[1]] || [];
      if (activeTab === 'users_overview') setUsers((current) => [...current, ...rows.map(toCachedUser)]);
      else if (activeTab === 'payments_tracking') {
        setPayments((current) => [...current, ...rows.map(toCachedPayment)]);
        setGatewayPayments((current) => [...current, ...rows]);
      } else if (activeTab === 'active_subscriptions') setNeonSubscriptions((current) => [...current, ...rows]);
      else if (activeTab === 'audit_logs') setAuditLogs((current) => [...current, ...rows.map((log: any) => ({
        id: log.id, timestamp: log.created_at, adminName: log.actor_name || 'Admin', adminId: log.actor_user_id,
        action: log.action, targetUserId: log.target_user_id, targetUserName: log.target_name || undefined,
        targetUserEmail: log.target_email || undefined, description: log.action, metadata: log.metadata || {},
      }))]);
      else if (activeTab === 'affiliate_stats') setNeonAffiliateStats((current) => current ? { ...current, partners: [...current.partners, ...rows] } : payload);
      else if (activeTab === 'reports_analytics') setNeonChildren((current) => [...current, ...rows]);
      setAdminPages((current) => ({ ...current, [activeTab]: payload.page }));
      if (activeTab === 'users_overview') setUserPage(Math.ceil((users.length + rows.length) / userRowsPerPage));
    } catch (error: any) { showToast(error.message || 'Halaman berikutnya gagal dimuat.'); }
    finally { setLoadingMoreAdmin(false); }
  };

  const processAffiliatePayout = async (payoutId: string, status: 'approved' | 'paid' | 'rejected' | 'cancelled') => {
    try {
      await adminRequest(`/api/admin/affiliate/payouts/${encodeURIComponent(payoutId)}/process`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      showToast(`Payout affiliate berhasil diubah menjadi ${status}.`);
      await loadNeonAdminData();
    } catch (error: any) {
      showToast(error.message || 'Payout affiliate gagal diproses.');
    }
  };

  const dispatchAffiliatePayout = async (payoutId: string) => {
    try {
      await adminRequest(`/api/admin/affiliate/payouts/${encodeURIComponent(payoutId)}/dispatch`, { method: 'POST' });
      showToast('Payout dikirim ke Midtrans Iris. Status pencairan tetap menunggu konfirmasi provider.');
      await loadNeonAdminData();
    } catch (error: any) {
      showToast(error.message || 'Payout otomatis belum tersedia atau gagal dikirim.');
    }
  };

  const handleRoleChange = async (userId: string, role: string) => {
    if (!userId || roleSaving) return;
    setRoleSaving(true);
    try {
      await adminRequest(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      showToast('Role pengguna berhasil diperbarui.');
      await loadNeonAdminData();
    } catch (error: any) {
      showToast(error.message || 'Gagal memperbarui role pengguna.');
    } finally {
      setRoleSaving(false);
    }
  };

  const handleSavePlanPrice = async (planKey: string) => {
    const draft = planPriceDrafts[planKey];
    if (!draft || planPriceSaving) return;
    setPlanPriceSaving(planKey);
    try {
      await adminRequest('/api/admin/pricing/plans', {
        method: 'PUT',
        body: JSON.stringify({ planKey, priceIdr: Number(draft.priceIdr), originalPriceIdr: draft.originalPriceIdr === '' ? null : Number(draft.originalPriceIdr) }),
      });
      showToast('Harga aktif dan harga coret berhasil diperbarui. Checkout baru memakai harga ini.');
      await loadNeonAdminData();
    } catch (error: any) {
      showToast(error.message || 'Harga paket gagal diperbarui.');
    } finally {
      setPlanPriceSaving(null);
    }
  };

  const handleRevokePro = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!revokeProUser || revokeProSaving) return;
    setRevokeProSaving(true);
    try {
      await adminRequest(`/api/admin/users/${encodeURIComponent(revokeProUser.id)}/pro/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: revokeProReason }),
      });
      showToast(`Akses PRO ${revokeProUser.parentName} dicabut. Akun tetap aktif sebagai Free.`);
      setRevokeProUser(null);
      setRevokeProReason('');
      await loadNeonAdminData();
    } catch (error: any) {
      showToast(error.message || 'Akses PRO gagal dicabut.');
    } finally {
      setRevokeProSaving(false);
    }
  };

  useEffect(() => {
    if (adminAuthStatus === 'ready') void loadNeonAdminData();
  }, [adminAuthStatus]);

  const handleSendResendTest = async () => {
    const targetEmail = currentUser?.email?.trim();
    if (!targetEmail) {
      setActionToast('Email admin belum tersedia untuk tes Resend.');
      return;
    }
    setIsSendingTestEmail(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi Clerk admin belum tersedia.');
      const response = await fetch('/api/admin/email/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: targetEmail }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Tes email gagal dikirim.');
      setActionToast(`Email tes Resend dikirim ke ${targetEmail}.`);
    } catch (error: any) {
      setActionToast(error.message || 'Tes email Resend gagal.');
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  const openSantriReport = async (santri: ChildProfile) => {
    setSelectedSantriReport(santri);
    setSelectedSantriReportDetail(null);
    try {
      const payload = await adminRequest(`/api/admin/children/${encodeURIComponent(santri.id)}/report`);
      setSelectedSantriReportDetail(payload);
    } catch (error: any) {
      showToast(error.message || 'Detail raport server gagal dimuat.');
    }
  };

  const handleRefreshGatewayPayments = async () => {
    setIsLoadingGatewayPayments(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi Clerk admin belum tersedia.');
      const response = await fetch('/api/admin/payments', { headers: { Authorization: `Bearer ${token}` } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Gagal memuat pembayaran Midtrans.');
      setGatewayPayments(payload.payments || []);
    } catch (error: any) {
      setActionToast(error.message || 'Gagal memuat pembayaran Midtrans.');
    } finally {
      setIsLoadingGatewayPayments(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(id);
    setTimeout(() => setCopiedText(null), 2500);
  };

  const handleClose = () => {
    setDetailUser(null);
    setPasswordModalUser(null);
    setSuspendTargetUser(null);
    setRevokeProUser(null);
    setInspectingPayment(null);
    setRejectPromptPayment(null);
    setEditingAffiliateUser(null);
    setShowManualAssignModal(false);
    setShowAlertsModal(false);
    setReceiptModalPayment(null);
    setSelectedSantriReport(null);
    if (externalOnClose) {
      externalOnClose();
    } else {
      setInternalIsOpen(false);
    }
    if (isAdminRoute()) {
      history.replaceState(null, '', window.location.pathname);
    }
  };

  useEffect(() => {
    if (!isDashboardVisible) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (selectedSantriReport) setSelectedSantriReport(null);
      else if (receiptModalPayment) setReceiptModalPayment(null);
      else if (showAlertsModal) setShowAlertsModal(false);
      else if (showManualAssignModal) setShowManualAssignModal(false);
      else if (editingAffiliateUser) setEditingAffiliateUser(null);
      else if (rejectPromptPayment) setRejectPromptPayment(null);
      else if (inspectingPayment) setInspectingPayment(null);
      else if (suspendTargetUser) setSuspendTargetUser(null);
      else if (revokeProUser) setRevokeProUser(null);
      else if (passwordModalUser) setPasswordModalUser(null);
      else if (detailUser) setDetailUser(null);
      else handleClose();
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [isDashboardVisible, selectedSantriReport, receiptModalPayment, showAlertsModal, showManualAssignModal, editingAffiliateUser, rejectPromptPayment, inspectingPayment, suspendTargetUser, revokeProUser, passwordModalUser, detailUser, externalOnClose]);

  const handleLockSession = () => {
    setIsUnlocked(false);
    showToast('🔒 Sesi Admin telah dikunci demi keamanan.');
  };

  // Helper for determining user subscription status
  const getUserSubStatus = (u: UserAccount): 'active_pro' | 'lifetime' | 'expired' | 'free' => {
    const isLifetime = u.entitlement === 'lifetime' || u.entitlementExpiry?.startsWith('2099');
    if (isLifetime) return 'lifetime';
    if (u.planTier === 'pro') {
      if (!u.entitlementExpiry) return 'active_pro';
      const exp = new Date(u.entitlementExpiry);
      const now = new Date();
      return exp >= now ? 'active_pro' : 'expired';
    }
    return 'free';
  };

  // Registration Metrics
  const registrationStats = useMemo(() => {
    const total = users.length;
    const activeSubscribers = users.filter((u) => u.planTier === 'pro' && getUserSubStatus(u) !== 'expired').length;
    const freeUsers = users.filter((u) => u.planTier !== 'pro' || getUserSubStatus(u) === 'free').length;
    const affiliatePartners = users.filter((u) => u.role === 'affiliate' || u.affiliateEnabled).length;
    const suspendedUsers = users.filter((u) => u.accountStatus === 'suspended').length;
    const pendingPaymentsCount = payments.filter((p) => p.status === 'pending').length;
    const fakeAlertCount = payments.filter((p) => (p.fraudAnalysis?.status === 'suspicious' || p.fraudAnalysis?.status === 'confirmed_fake') && p.status === 'pending').length;

    return {
      total,
      activeSubscribers,
      freeUsers,
      affiliatePartners,
      suspendedUsers,
      pendingPaymentsCount,
      fakeAlertCount,
    };
  }, [users, payments]);

  // --- RECHARTS DATASET 1: TREN PENDAFTARAN PENGGUNA BARU ---
  const registrationTrendData = useMemo(() => {
    const source = regTrendRange === 'monthly'
      ? (Array.isArray(neonReport?.registrationMonthly) ? [...neonReport.registrationMonthly].reverse() : [])
      : (Array.isArray(neonReport?.registrationTrend) ? neonReport.registrationTrend : []);
    const countDays = regTrendRange === '7days' ? 7 : regTrendRange === '14days' ? 14 : 30;
    if (regTrendRange === 'monthly') return source.map((row: any, index: number, rows: any[]) => ({
      label: row.label,
      pendaftar: Number(row.signups || 0),
      konversiPro: Number(row.pro || 0),
      free: Number(row.free || 0),
      google: 0,
      wa: 0,
      email: Number(row.signups || 0),
      kumulatif: rows.slice(0, index + 1).reduce((sum, item) => sum + Number(item.signups || 0), 0),
    }));
    return source.slice(-countDays).map((row: any, index: number, rows: any[]) => ({
      label: new Date(row.day).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
      day: new Date(row.day).toLocaleDateString('id-ID', { weekday: 'short' }),
      pendaftar: Number(row.signups || 0),
      konversiPro: Number(row.pro || 0),
      free: Number(row.free || 0),
      google: 0,
      wa: 0,
      email: Number(row.signups || 0),
      kumulatif: rows.slice(0, index + 1).reduce((sum, item) => sum + Number(item.signups || 0), 0),
    }));
  }, [neonReport, regTrendRange]);

  const registrationTrendSummary = useMemo(() => {
    const totalSignups = registrationTrendData.reduce((acc: number, curr: any) => acc + curr.pendaftar, 0);
    const totalPro = registrationTrendData.reduce((acc: number, curr: any) => acc + curr.konversiPro, 0);
    const conversionRate = totalSignups > 0 ? ((totalPro / totalSignups) * 100).toFixed(1) : '0';
    const dailyAvg = (totalSignups / Math.max(registrationTrendData.length, 1)).toFixed(1);

    return {
      totalSignups,
      totalPro,
      conversionRate,
      dailyAvg,
    };
  }, [registrationTrendData]);

  // --- RECHARTS DATASET 2: TREN AKTIVITAS HARIAN SANTRI ---
  const dailySantriActivityData = useMemo(() => {
    const source = Array.isArray(neonReport?.activityTrend) ? neonReport.activityTrend : [];
    const countDays = activityTrendRange === '7days' ? 7 : activityTrendRange === '14days' ? 14 : 30;
    return source.slice(-countDays).map((row: any) => {
      const d = new Date(row.day);
      return {
        label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
        day: d.toLocaleDateString('id-ID', { weekday: 'short' }),
        activeSantri: Number(row.active_santri || 0),
        practiceSessions: Number(row.practice_sessions || 0),
        audioRecordings: Number(row.audio_recordings || 0),
        ayahsMemorized: Number(row.ayahs_memorized || 0),
        gameSessions: Number(row.game_sessions || 0),
        aiCorrections: Number(row.ai_corrections || 0),
      };
    });
  }, [neonReport, activityTrendRange]);

  const dailySantriActivitySummary = useMemo(() => {
    const totalSessions = dailySantriActivityData.reduce((acc: number, c: any) => acc + c.practiceSessions, 0);
    const totalAudio = dailySantriActivityData.reduce((acc: number, c: any) => acc + c.audioRecordings, 0);
    const totalAyahs = dailySantriActivityData.reduce((acc: number, c: any) => acc + c.ayahsMemorized, 0);
    const avgDau = Math.round(
      dailySantriActivityData.reduce((acc: number, c: any) => acc + c.activeSantri, 0) / Math.max(dailySantriActivityData.length, 1)
    );

    return {
      totalSessions,
      totalAudio,
      totalAyahs,
      avgDau,
    };
  }, [dailySantriActivityData]);

  // --- RECHARTS DATASET 3: DISTRIBUSI JAM AKTIVITAS BELAJAR SANTRI ---
  const peakHoursDistributionData = useMemo(() => {
    return Array.isArray(neonReport?.peakHours) ? neonReport.peakHours.map((row: any) => ({
      hour: row.hour,
      label: row.hour,
      santriAktif: Number(row.santri_aktif || 0),
      sesiBelajar: Number(row.sesi_belajar || 0),
      audioDisetor: Number(row.audio_disetor || 0),
      deskripsi: 'Agregasi aktivitas aktual dari Neon',
    })) : [];
  }, [neonReport]);

  // --- FILTER & PAGINATION: TAB 1 USER PENDAFTARAN ---
  const filteredUsers = useMemo(() => {
    let result = [...users];

    if (userSearchQuery.trim()) {
      const q = userSearchQuery.toLowerCase().trim();
      result = result.filter(
        (u) =>
          u.parentName.toLowerCase().includes(q) ||
          (u.studentName && u.studentName.toLowerCase().includes(q)) ||
          u.email.toLowerCase().includes(q) ||
          (u.whatsapp && u.whatsapp.includes(q)) ||
          u.id.toLowerCase().includes(q) ||
          (u.affiliateCode && u.affiliateCode.toLowerCase().includes(q)) ||
          (u.referredByCode && u.referredByCode.toLowerCase().includes(q))
      );
    }

    if (userSubStatusFilter !== 'all') {
      result = result.filter((u) => {
        const status = getUserSubStatus(u);
        return status === userSubStatusFilter;
      });
    }

    if (userSecurityFilter !== 'all') {
      result = result.filter((u) => {
        if (userSecurityFilter === 'suspended') return u.accountStatus === 'suspended';
        return u.accountStatus !== 'suspended';
      });
    }

    if (userTierFilter !== 'all') {
      result = result.filter((u) => u.planTier === userTierFilter);
    }

    if (userProviderFilter !== 'all') {
      result = result.filter((u) => {
        const provider = u.authProvider || 'email';
        return provider === userProviderFilter;
      });
    }

    if (userDateFilter !== 'all') {
      const now = new Date();
      result = result.filter((u) => {
        const created = new Date(u.createdAt);
        const diffMs = now.getTime() - created.getTime();
        const diffDays = diffMs / (1000 * 60 * 60 * 24);

        if (userDateFilter === 'today') return diffDays <= 1;
        if (userDateFilter === '7days') return diffDays <= 7;
        if (userDateFilter === '30days') return diffDays <= 30;
        if (userDateFilter === 'this_month') {
          return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear();
        }
        if (userDateFilter === 'older') return diffDays > 30;
        return true;
      });
    }

    result.sort((a, b) => {
      if (userSortBy === 'created_desc') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (userSortBy === 'created_asc') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (userSortBy === 'name_asc') {
        return a.parentName.localeCompare(b.parentName);
      }
      if (userSortBy === 'name_desc') {
        return b.parentName.localeCompare(a.parentName);
      }
      if (userSortBy === 'status_pro_first') {
        const aPro = a.planTier === 'pro' ? 1 : 0;
        const bPro = b.planTier === 'pro' ? 1 : 0;
        return bPro - aPro;
      }
      return 0;
    });

    return result;
  }, [
    users,
    userSearchQuery,
    userSubStatusFilter,
    userSecurityFilter,
    userTierFilter,
    userProviderFilter,
    userDateFilter,
    userSortBy,
  ]);

  const userTotalPages = Math.ceil(filteredUsers.length / userRowsPerPage) || 1;
  const paginatedUsers = useMemo(() => {
    const startIndex = (userPage - 1) * userRowsPerPage;
    return filteredUsers.slice(startIndex, startIndex + userRowsPerPage);
  }, [filteredUsers, userPage, userRowsPerPage]);

  const handleResetUserFilters = () => {
    setUserSearchQuery('');
    setUserSubStatusFilter('all');
    setUserSecurityFilter('all');
    setUserTierFilter('all');
    setUserDateFilter('all');
    setUserProviderFilter('all');
    setUserSortBy('created_desc');
    setUserPage(1);
  };

  // --- TAB 2: FILTER PEMBAYARAN & TRANSFER BANK ---
  const filteredPayments = useMemo(() => {
    let list = [...payments];

    if (paymentSearchQuery.trim()) {
      const q = paymentSearchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.invoiceNumber.toLowerCase().includes(q) ||
          p.planName.toLowerCase().includes(q) ||
          p.paymentMethod.toLowerCase().includes(q) ||
          (p.senderAccountName && p.senderAccountName.toLowerCase().includes(q)) ||
          (p.userName && p.userName.toLowerCase().includes(q)) ||
          (p.userEmail && p.userEmail.toLowerCase().includes(q)) ||
          (p.userWhatsapp && p.userWhatsapp.toLowerCase().includes(q)) ||
          (p.referralCode && p.referralCode.toLowerCase().includes(q)) ||
          p.amountIdr.toString().includes(q)
      );
    }

    if (paymentStatusFilter !== 'all') {
      list = list.filter((p) => p.status === paymentStatusFilter);
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [payments, paymentSearchQuery, paymentStatusFilter]);

  // --- TAB 5: ACTIVE SUBSCRIPTIONS ---
  const activeSubscriptions = useMemo(() => {
    if (neonSubscriptions.length > 0) {
      return neonSubscriptions
        .filter((subscription) => subscription.status === 'active' && (!subscription.ends_at || new Date(subscription.ends_at).getTime() > Date.now()))
        .map((subscription) => ({
          id: subscription.id,
          userName: subscription.display_name || 'Pengguna Cahaya Tahfiz',
          userEmail: subscription.email || '',
          userPhone: subscription.phone || '-',
          planName: subscription.plan_key,
          amountIdr: 0,
          invoiceNumber: subscription.provider_subscription_id || subscription.id,
          expiryDate: subscription.ends_at || '2099-12-31',
          paymentMethod: subscription.provider,
          isLifetime: !subscription.ends_at,
          referralCode: '-',
        }));
    }
    return [];
  }, [users, payments, neonSubscriptions]);

  const filteredActiveSubscriptions = useMemo(() => {
    return activeSubscriptions.filter((s) => {
      const matchSearch =
        !subSearchQuery.trim() ||
        s.userName.toLowerCase().includes(subSearchQuery.toLowerCase()) ||
        s.userEmail.toLowerCase().includes(subSearchQuery.toLowerCase()) ||
        s.invoiceNumber.toLowerCase().includes(subSearchQuery.toLowerCase());

      const matchFilter =
        subscriptionFilter === 'all' ||
        (subscriptionFilter === 'yearly' && s.planName === '1_year') ||
        (subscriptionFilter === 'monthly' && ['1_month', '3_months'].includes(s.planName)) ||
        (subscriptionFilter === 'lifetime' && s.isLifetime);

      return matchSearch && matchFilter;
    });
  }, [activeSubscriptions, subSearchQuery, subscriptionFilter]);

  // --- TAB 6: STATISTIK AFILIASI SAHABAT SYIAR ---
  const affiliateStats = useMemo(() => {
    const totals = neonAffiliateStats?.totals || {};
    const partners = (neonAffiliateStats?.partners || []).map((partner: any) => ({
      user: {
        id: partner.user_id,
        parentName: partner.display_name || 'Mitra Affiliate',
        email: partner.email || '',
        whatsapp: partner.phone || undefined,
        affiliateCode: partner.code,
        affiliateCustomSlug: partner.custom_slug || undefined,
        affiliateLinkPrefix: partner.link_prefix || 'reff',
        affiliateEnabled: partner.enabled,
        affiliateBankDetails: partner.bank_name ? {
          bankName: partner.bank_name,
          accountNumber: partner.account_number,
          accountHolder: partner.account_holder,
        } : undefined,
      } as UserAccount,
      referralsCount: Number(partner.referrals_count || 0),
      totalGmv: Number(partner.total_gmv || 0),
      commissionAmount: Number(partner.commission_amount || 0),
    }));
    return {
      activePartnersCount: Number(totals.activePartnersCount || 0),
      recruitedStudentsCount: Number(totals.recruitedStudentsCount || 0),
      totalEarnings: Number(totals.totalEarnings || 0),
      pendingBalance: Number(totals.pendingBalance || 0),
      paidOut: Number(totals.paidOut || 0),
      totalGmv: Number(totals.totalGmv || 0),
      partners,
    };
  }, [neonAffiliateStats]);

  const handleReviewReceipt = async (paymentId: string) => {
    try {
      await adminRequest(`/api/admin/payments/${encodeURIComponent(paymentId)}/review`, { method: 'POST' });
      showToast('Struk ditandai sudah diperiksa.');
      await refreshData();
    } catch (error: any) {
      showToast(error.message || 'Gagal menandai struk.');
    }
  };

  const handleSavePaymentEvidence = async () => {
    if (!inspectingPayment) return;
    try {
      await adminRequest(`/api/admin/payments/${encodeURIComponent(inspectingPayment.id)}/evidence`, { method: 'POST', body: JSON.stringify({ rrn: evidenceRrnInput, receiptHash: evidenceHashInput, receiptUrl: evidenceUrlInput }) });
      showToast('RRN dan bukti pembayaran disimpan ke Neon.');
      await loadNeonAdminData();
      setInspectingPayment(null);
    } catch (error: any) {
      showToast(error.message || 'Bukti pembayaran gagal disimpan.');
    }
  };

  const handleBulkPaymentAction = async (action: 'cancel' | 'archive') => {
    if (!selectedPaymentIds.length) return;
    const label = action === 'archive' ? 'mengarsipkan' : 'membatalkan';
    if (!window.confirm(`Yakin ${label} ${selectedPaymentIds.length} transaksi yang sudah diperiksa?`)) return;
    try {
      const result = await adminRequest('/api/admin/payments/bulk', { method: 'POST', body: JSON.stringify({ paymentIds: selectedPaymentIds, action }) });
      showToast(`${result.affected || 0} transaksi diproses; ${result.skipped || 0} dilewati karena belum memenuhi syarat.`);
      setSelectedPaymentIds([]);
      await refreshData();
    } catch (error: any) {
      showToast(error.message || 'Aksi bulk pembayaran gagal.');
    }
  };

  const handleConfirmRejectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectPromptPayment) return;
    try {
      await adminRequest(`/api/admin/payments/${encodeURIComponent(rejectPromptPayment.id)}/verify`, { method: 'POST', body: JSON.stringify({ status: 'failed', notes: rejectReasonInput }) });
      showToast('Transfer pembayaran berhasil ditolak.');
      refreshData();
      setRejectPromptPayment(null);
      setRejectReasonInput('');
      setInspectingPayment(null);
    } catch (error: any) {
      showToast(error.message || 'Gagal menolak pembayaran.');
    }
  };

  const handleFlagFakePayment = async (paymentId: string) => {
    try {
      await adminRequest(`/api/admin/payments/${encodeURIComponent(paymentId)}/review`, { method: 'POST' });
      await adminRequest('/api/admin/payments/bulk', { method: 'POST', body: JSON.stringify({ paymentIds: [paymentId], action: 'archive', reason: 'Duplikat/dummy atau bukti pembayaran tidak valid' }) });
      showToast('Transaksi diarsipkan sebagai data tidak valid. Riwayat audit tetap tersimpan.');
      setInspectingPayment(null);
      await loadNeonAdminData();
    } catch (error: any) {
      showToast(error.message || 'Transaksi tidak dapat diarsipkan.');
    }
  };

  const handleResolveServerPaymentAlert = async (alert: SuspiciousPatternAlert) => {
    try {
      const ids = alert.affectedTransactionIds || [];
      for (const id of ids) {
        await adminRequest(`/api/admin/payments/${encodeURIComponent(id)}/review`, { method: 'POST' });
      }
      if (ids.length) {
        await adminRequest('/api/admin/payments/bulk', { method: 'POST', body: JSON.stringify({ paymentIds: ids, action: 'archive', reason: 'Pola invoice pending berulang' }) });
      }
      await adminRequest(`/api/admin/alerts/${encodeURIComponent(alert.id)}`, { method: 'POST', body: JSON.stringify({ state: 'resolved' }) });
      await loadNeonAdminData();
      showToast('Invoice berulang diarsipkan dan peringatan ditandai selesai.');
    } catch (error: any) {
      showToast(error.message || 'Peringatan pembayaran gagal diproses.');
    }
  };

  const handleSuspendServerAlert = async (alert: SuspiciousPatternAlert) => {
    const ids = alert.affectedUserIds || [];
    if (!ids.length) return;
    try {
      await Promise.all(ids.map((id) => adminRequest(`/api/admin/users/${encodeURIComponent(id)}/suspend`, {
        method: 'POST',
        body: JSON.stringify({ suspended: true, reason: `Pola pendaftaran mencurigakan berulang dari IP ${alert.ipAddress || 'tidak diketahui'}` }),
      })));
      await adminRequest(`/api/admin/alerts/${encodeURIComponent(alert.id)}`, { method: 'POST', body: JSON.stringify({ state: 'resolved' }) });
      await refreshData();
      showToast(`Berhasil menonaktifkan ${ids.length} akun melalui server.`);
    } catch (error: any) {
      showToast(error.message || 'Gagal menonaktifkan akun mencurigakan.');
    }
  };

  // --- ACTIONS: TOGGLE TIER USER ---
  const handleQuickToggleTier = async (user: UserAccount) => {
    const newTier: PlanTier = user.planTier === 'pro' ? 'free' : 'pro';
    if (newTier === 'free') {
      setRevokeProUser(user);
      setRevokeProReason('');
      return;
    }
    try {
      await adminRequest('/api/admin/subscriptions/assign', { method: 'POST', body: JSON.stringify({ userId: user.id, planKey: '1_year', notes: 'Assign PRO dari dashboard admin' }) });
      showToast(`Status langganan ${user.parentName} diubah ke PRO`);
      refreshData();
    } catch (error: any) { showToast(error.message || 'Gagal mengaktifkan PRO.'); }
  };

  const handleGeneratePromoCode = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const payload = await adminRequest('/api/admin/promo-codes', {
        method: 'POST',
        body: JSON.stringify({ code: promoCodeInput || undefined, kind: promoKindInput, durationDays: promoDaysInput, maxRedemptions: promoMaxInput }),
      });
      setPromoCodeInput('');
      showToast(`Voucher ${payload.code?.code || ''} berhasil dibuat.`);
    } catch (error: any) {
      showToast(error.message || 'Gagal membuat voucher trial.');
    }
  };

  const handleGenerateDiscountCode = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const payload = await adminRequest('/api/admin/discount-codes', {
        method: 'POST',
        body: JSON.stringify({
          code: discountCodeInput || undefined,
          planKey: discountPlanInput || undefined,
          discountPercent: discountPercentInput,
          maxRedemptions: discountMaxInput,
          expiresAt: discountExpiresInput ? new Date(`${discountExpiresInput}T23:59:59`).toISOString() : undefined,
        }),
      });
      setDiscountCodeInput('');
      await loadNeonAdminData();
      showToast(`Kode diskon ${payload.discount?.code || ''} berhasil dibuat.`);
    } catch (error: any) {
      showToast(error.message || 'Gagal membuat kode diskon.');
    }
  };

  // --- ACTIONS: GANTI PASSWORD USER / RESET PIN (REQUIREMENT 4) ---
  const handleSaveUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModalUser) return;

    try {
      await adminRequest(`/api/admin/users/${encodeURIComponent(passwordModalUser.email || passwordModalUser.id)}/reset-password`, { method: 'POST', body: JSON.stringify({ password: newPasswordInput, reason: passwordNotesInput.trim() }) });
      showToast('Password pengguna berhasil direset melalui Clerk.');
      refreshData();
      setPasswordModalUser(null);
      setNewPasswordInput('');
      setPasswordNotesInput('');
    } catch (error: any) {
      showToast(error.message || 'Gagal mereset password pengguna.');
    }
  };

  const generateRandomPassword = () => {
    const prefixes = ['Tahfiz', 'Berkah', 'Amanah', 'Santri', 'Cahaya', 'Quran', 'Makhraj'];
    const randomPrefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const symbols = ['!', '#', '@', '$'];
    const randomSymbol = symbols[Math.floor(Math.random() * symbols.length)];
    const generated = `${randomPrefix}-${randomNum}${randomSymbol}`;
    setNewPasswordInput(generated);
  };

  // --- ACTIONS: SUSPEND & REACTIVATE USER (REQUIREMENT 4) ---
  const handleConfirmSuspendUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTargetUser) return;

    try {
      await adminRequest(`/api/admin/users/${encodeURIComponent(suspendTargetUser.email || suspendTargetUser.id)}/suspend`, { method: 'POST', body: JSON.stringify({ suspended: true, reason: suspendReasonInput }) });
      showToast('Pengguna berhasil ditangguhkan melalui server.');
      refreshData();
      setSuspendTargetUser(null);
      setSuspendReasonInput('');
      if (detailUser?.id === suspendTargetUser.id) {
        setDetailUser((prev) => (prev ? { ...prev, accountStatus: 'suspended' } : null));
      }
    } catch (error: any) {
      showToast(error.message || 'Gagal menangguhkan pengguna.');
    }
  };

  const handleReactivateUser = async (targetUser: UserAccount) => {
    try {
      await adminRequest(`/api/admin/users/${encodeURIComponent(targetUser.email || targetUser.id)}/suspend`, { method: 'POST', body: JSON.stringify({ suspended: false }) });
      showToast('Pengguna berhasil diaktifkan kembali melalui server.');
      refreshData();
      if (detailUser?.id === targetUser.id) {
        setDetailUser((prev) => (prev ? { ...prev, accountStatus: 'active' } : null));
      }
    } catch (error: any) {
      showToast(error.message || 'Gagal mengaktifkan pengguna.');
    }
  };

  // Custom Affiliate Link Editor Handlers
  const handleOpenCustomLinkEditor = (user: UserAccount) => {
    setEditingAffiliateUser(user);
    setCustomSlugInput(user.affiliateCustomSlug || user.affiliateCode || 'mitra');
    setCustomPrefixInput((user.affiliateLinkPrefix as any) || 'reff');
    setCustomLinkError(null);
    setCustomLinkSuccess(null);
  };

  const handleSaveCustomLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAffiliateUser) return;
    try {
      await adminRequest(`/api/admin/affiliate/partners/${encodeURIComponent(editingAffiliateUser.id)}/link`, { method: 'PUT', body: JSON.stringify({ slug: customSlugInput, prefix: customPrefixInput }) });
      setCustomLinkSuccess('Tautan tersimpan di server.');
      setCustomLinkError(null);
      await loadNeonAdminData();
      setTimeout(() => {
        setEditingAffiliateUser(null);
        showToast('Tautan afiliasi diperbarui.');
      }, 1200);
    } catch (error: any) {
      setCustomLinkError(error.message || 'Tautan gagal disimpan.');
      setCustomLinkSuccess(null);
    }
  };

  // Submit Manual Assign PRO
  const handleSubmitManualAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignUserId) {
      showToast('Pilih akun pengguna tujuan terlebih dahulu.');
      return;
    }

    const selectedPlan = getManualAssignPlan(assignPlanId);
    const payload: AdminManualAssignPayload = {
      userId: assignUserId,
      planId: assignPlanId,
      planName: selectedPlan.name,
      durationMonths: selectedPlan.durationMonths,
      amountIdr: selectedPlan.priceIdr,
      paymentSource: assignPaymentSource,
      transferRefNumber: '',
      adminNotes: `${assignPaymentSource}: ${assignNotes.trim() || 'Hibah akses admin'}`,
    };

    try {
      const assignedUser = users.find((item) => item.id === payload.userId);
      await adminRequest('/api/admin/subscriptions/assign', { method: 'POST', body: JSON.stringify({ userId: assignedUser?.id, email: assignedUser?.email, planKey: selectedPlan.id, durationMonths: payload.durationMonths, amountIdr: payload.amountIdr, paymentSource: payload.paymentSource, transferRefNumber: payload.transferRefNumber, notes: payload.adminNotes }) });
      showToast(`🎉 Sukses! Paket PRO ${payload.planName} berhasil diaktifkan melalui server.`);
      setAssignNotes('');
      setShowManualAssignModal(false);
      refreshData();
    } catch (error: any) { showToast(error.message || 'Gagal mengaktifkan paket PRO.'); }
  };

  // Export Active Subscriptions CSV
  const handleExportCsv = () => {
    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += 'Invoice,Nama Pengguna,Email,WhatsApp,Paket,Nominal,Masa Berlaku,Metode Pembayaran,Referral\n';

    filteredActiveSubscriptions.forEach((sub) => {
      const row = [
        `"${sub.invoiceNumber}"`,
        `"${sub.userName}"`,
        `"${sub.userEmail}"`,
        `"${sub.userPhone}"`,
        `"${sub.planName}"`,
        `"Rp ${sub.amountIdr.toLocaleString('id-ID')}"`,
        `"${sub.isLifetime ? 'Seumur Hidup' : sub.expiryDate}"`,
        `"${sub.paymentMethod}"`,
        `"${sub.referralCode || '-'}"`,
      ].join(',');
      csvContent += row + '\n';
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Subscription_Aktif_CahayaTahfiz_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Berhasil mengunduh CSV subscription aktif.');
  };

  // Helper function for Indonesian currency words (Terbilang)
  const formatTerbilangRupiah = (amount: number): string => {
    if (amount <= 0) return 'Nol Rupiah';
    const units = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    const konversi = (n: number): string => {
      if (n < 12) return units[n];
      if (n < 20) return konversi(n - 10) + ' Belas';
      if (n < 100) return konversi(Math.floor(n / 10)) + ' Puluh ' + units[n % 10];
      if (n < 200) return 'Seratus ' + konversi(n - 100);
      if (n < 1000) return konversi(Math.floor(n / 100)) + ' Ratus ' + konversi(n % 100);
      if (n < 2000) return 'Seribu ' + konversi(n - 1000);
      if (n < 1000000) return konversi(Math.floor(n / 1000)) + ' Ribu ' + konversi(n % 1000);
      if (n < 1000000000) return konversi(Math.floor(n / 1000000)) + ' Juta ' + konversi(n % 1000000);
      return n.toString();
    };
    return (konversi(Math.floor(amount)).replace(/\s+/g, ' ').trim() + ' Rupiah');
  };

  // Export Payments CSV
  const handleExportPaymentsCsv = () => {
    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += 'Invoice,Tanggal,Pengguna,Email,WhatsApp,Paket,Nominal_IDR,Status_Pembayaran,Metode,Bank_Tujuan,Pengirim_Struk,Bank_Pengirim,Skor_Keaslian,Admin_Verifikasi\n';

    filteredPayments.forEach((p) => {
      const row = [
        `"${p.invoiceNumber}"`,
        `"${new Date(p.createdAt).toISOString()}"`,
        `"${p.userName || '-'}"`,
        `"${p.userEmail || '-'}"`,
        `"${p.userWhatsapp || '-'}"`,
        `"${p.planName}"`,
        `"${p.amountIdr}"`,
        `"${p.status.toUpperCase()}"`,
        `"${p.paymentMethod}"`,
        `"${p.transferBankName || 'Yayasan'}"`,
        `"${p.senderAccountName || '-'}"`,
        `"${p.senderBankName || '-'}"`,
        `"${p.fraudAnalysis?.authenticityScore || 0}%"`,
        `"${p.verifiedByAdminName || '-'}"`,
      ].join(',');
      csvContent += row + '\n';
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Laporan_Transaksi_Pembayaran_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Berhasil mengunduh CSV riwayat transaksi pembayaran.');
  };

  // All Children Data
  const allChildrenData = useMemo(() => {
    return neonChildren.map((child) => ({
      id: child.id,
      name: child.name || 'Santri',
      avatar: '🌱',
      learningLevel: child.learning_level || 'pemula',
      totalStars: Number(child.total_stars || 0),
      totalXp: Number(child.total_xp || 0),
      level: Math.max(1, Math.floor(Number(child.total_xp || 0) / 100) + 1),
      streakDays: Number(child.streak_days || 0),
      lastActiveDate: child.updated_at,
      createdAt: child.created_at,
      updatedAt: child.updated_at,
      serverMetrics: child,
    } as ChildProfile & { serverMetrics: any }));
  }, [neonChildren]);

  // Filtered Santri for Laporan
  const filteredSantri = useMemo(() => {
    return allChildrenData.filter((c) => {
      if (santriSearchQuery) {
        const q = santriSearchQuery.toLowerCase();
        if (!c.name.toLowerCase().includes(q)) return false;
      }
      if (santriLevelFilter !== 'all' && c.learningLevel !== santriLevelFilter) {
        return false;
      }
      if (santriProgressFilter === 'has_memorized') {
        if (Number((c as any).serverMetrics?.mastery_state_count || 0) < 1) return false;
      }
      if (santriProgressFilter === 'needs_review') {
        if (Number((c as any).serverMetrics?.weak_ayah_count || 0) < 1) return false;
      }
      if (santriProgressFilter === 'has_passed_exam') {
        if (Number((c as any).serverMetrics?.passed_exam_count || 0) < 1) return false;
      }
      return true;
    });
  }, [allChildrenData, santriSearchQuery, santriLevelFilter, santriProgressFilter]);

  // Export Santri Progress Report CSV
  const handleExportSantriCsv = () => {
    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += 'ID_Santri,Nama_Santri,Usia,Jenjang,Total_Bintang,Level,Streak_Hari,Blok_Hafalan_Selesai,Ayat_Lemah_Murojaah,Nilai_Ujian_Terakhir\n';

    filteredSantri.forEach((santri) => {
      const metrics = (santri as any).serverMetrics || {};
      const memorizedCount = Number(metrics.mastery_state_count || 0);
      const weakCount = Number(metrics.weak_ayah_count || 0);
      const latestExam = Number(metrics.passed_exam_count || 0) > 0 ? 'Lulus (detail tersedia di raport)' : 'Belum Ujian';

      const row = [
        `"${santri.id}"`,
        `"${santri.name}"`,
        `"${santri.age || '-'}"`,
        `"${santri.learningLevel}"`,
        `"${santri.totalStars}"`,
        `"${santri.level}"`,
        `"${santri.streakDays}"`,
        `"${memorizedCount}"`,
        `"${weakCount}"`,
        `"${latestExam}"`,
      ].join(',');
      csvContent += row + '\n';
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Laporan_Data_Progres_Santri_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Berhasil mengunduh CSV laporan data progres santri.');
  };

  // Financial Summary Calculation
  const financialSummary = useMemo(() => {
    let totalGross = 0;
    let totalVerified = 0;
    let totalPending = 0;
    let totalFailed = 0;
    const byBank: Record<string, { count: number; total: number }> = {};
    const byPlan: Record<string, { count: number; total: number }> = {};

    gatewayPayments.forEach((p) => {
      if (p.provider === 'admin_manual' || p.provider === 'admin_verified') return;
      const amount = Number(p.amount_minor || 0) + Number(p.transaction_fee_minor || 0);
      totalGross += amount;
      if (p.status === 'paid') {
        totalVerified += amount;
      } else if (p.status === 'pending') {
        totalPending += amount;
      } else if (['failed', 'expired', 'refunded'].includes(p.status)) {
        totalFailed += amount;
      }

      const raw = p.raw_event as any;
      const paymentType = String(raw?.payment_type || raw?.transaction_details?.payment_type || p.provider || 'unknown');
      const bKey = paymentType === 'other_qris' ? 'QRIS' : paymentType === 'credit_card' ? 'Kartu' : paymentType.includes('va') || paymentType === 'echannel' ? 'Virtual Account' : paymentType === 'gopay' || paymentType === 'shopeepay' ? 'E-Wallet' : paymentType;

      if (!byBank[bKey]) byBank[bKey] = { count: 0, total: 0 };
      byBank[bKey].count += 1;
      if (p.status === 'paid') byBank[bKey].total += amount;

      // Plan grouping
      const planName = p.plan_key === 'lifetime' ? 'Premium Seumur Hidup' : p.plan_key === '1_year' ? 'Premium 1 Tahun' : p.plan_key === '3_months' ? 'Premium 3 Bulan' : p.plan_key === '1_month' ? 'Premium 1 Bulan' : p.plan_key.startsWith('stars_') ? 'Paket Bintang' : p.plan_key;
      if (!byPlan[planName]) byPlan[planName] = { count: 0, total: 0 };
      byPlan[planName].count += 1;
      if (p.status === 'paid') byPlan[planName].total += amount;
    });

    return {
      totalGross,
      totalVerified,
      totalPending,
      totalFailed,
      byBank,
      byPlan,
    };
  }, [gatewayPayments]);

  // Never render a discoverable admin launcher in the user application.
  if (!isDashboardVisible) {
    return null;
  }

  if (isDashboardVisible && adminAuthStatus !== 'ready') {
    return (
      <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
        <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 sm:p-8 text-center max-h-[90dvh] overflow-y-auto my-4">
          <div className="mx-auto mb-4 w-16 h-16 rounded-3xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-cyan-700">
            {adminAuthStatus === 'checking' ? <RefreshCw size={30} className="animate-spin" /> : <ShieldAlert size={30} />}
          </div>
          <h2 className="text-xl font-black text-slate-900">{adminAuthStatus === 'checking' ? 'Memverifikasi akses admin…' : !isSignedIn ? 'Masuk ke portal admin' : 'Akses admin belum tersedia'}</h2>
          <p className="mt-2 text-sm text-slate-600">{adminAuthStatus === 'checking' ? 'Memeriksa sesi login dan hak akses akun.' : (authError || 'Masuk dengan akun Clerk yang memiliki role admin atau super_admin.')}</p>
          {adminAuthStatus !== 'checking' && isSignedIn && activeAccountEmail && (
            <p className="mt-2 text-xs font-semibold text-slate-500">Akun aktif saat ini: <span className="font-mono text-slate-800">{activeAccountEmail}</span></p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {!isSignedIn && <button onClick={openAdminSignIn} className="min-h-11 px-5 py-2.5 rounded-2xl bg-[#08B9EF] text-white font-bold cursor-pointer">Masuk Admin</button>}
            {isSignedIn && signOut && openSignIn && <button onClick={() => void switchAdminAccount()} className="min-h-11 px-5 py-2.5 rounded-2xl bg-[#08B9EF] text-white font-bold cursor-pointer">Ganti Akun</button>}
            <button onClick={() => setAdminAuthAttempt((value) => value + 1)} className="min-h-11 px-5 py-2.5 rounded-2xl border border-[#C9E1ED] text-[#164C68] font-bold cursor-pointer">Coba Lagi</button>
            <button onClick={handleClose} className="min-h-11 px-5 py-2.5 rounded-2xl bg-[#164C68] text-white font-bold cursor-pointer">Tutup</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-[#F8FAFC] border-2 border-slate-700/90 rounded-3xl w-full max-w-7xl max-h-[96dvh] flex flex-col shadow-2xl overflow-visible text-slate-800">
        
        {/* HEADER BAR */}
        <div className="bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#0F172A] text-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-700 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-400 shadow-inner">
              <ShieldAlert size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <h2 className="text-base sm:text-lg font-black font-heading tracking-tight text-white break-words">
                  Pusat Kendali Admin & Sistem Pengelola
                </h2>
                <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
                  Master Portal 🛡️
                </span>
                <span className="hidden md:inline text-[9px] text-slate-400 font-mono bg-slate-800 px-2 py-0.5 rounded-md border border-slate-700">
                  Direct Link: {getAdminHash()}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 font-medium">
                Pusat pendaftaran santri, tracking pembayaran & transfer bank, deteksi struk palsu, serta manajemen keamanan & password
              </p>
            </div>
          </div>

              <div className="flex w-full lg:w-auto flex-wrap items-center justify-end gap-2 shrink-0">
            {/* Direct Link Copier */}
            <button
              onClick={() => {
                const directUrl = `${window.location.origin}${window.location.pathname}${getAdminHash()}`;
                copyToClipboard(directUrl, 'admin-link');
                showToast(`Link Akses Langsung Disalin: ${directUrl}`);
              }}
              title="Salin tautan akses admin yang dikonfigurasi"
              className="hidden lg:flex px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold items-center gap-1.5 cursor-pointer border border-slate-700"
            >
              {copiedText === 'admin-link' ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              <span>Link Standalone</span>
            </button>

            {isUnlocked && (
              <>
                {/* AUTOMATED SUSPICIOUS PATTERN ALERT BELL */}
                <button
                  onClick={() => setShowAlertsModal(true)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                    suspiciousAlerts.length > 0
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/50 hover:bg-rose-500/30'
                      : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-white'
                  }`}
                  title="Pusat Peringatan Pola Transaksi Mencurigakan"
                >
                  <div className="relative">
                    <Bell size={14} className={suspiciousAlerts.length > 0 ? 'text-rose-400' : ''} />
                    {suspiciousAlerts.length > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-rose-500 rounded-full animate-ping" />
                    )}
                  </div>
                  <span>
                    {suspiciousAlerts.length > 0
                      ? `${suspiciousAlerts.length} Pola Mencurigakan`
                      : '0 Peringatan'}
                  </span>
                </button>

                {canSeeTab('active_subscriptions') && <button
                  type="button"
                  onClick={() => setShowManualAssignModal(true)}
                  className="inline-flex min-h-11 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black items-center gap-1.5 cursor-pointer shadow-xs transition-all active:scale-95"
                >
                  <Crown size={14} />
                  <span>Assign PRO Manual</span>
                </button>}

                <button
                  onClick={refreshData}
                  title="Perbarui Data"
                  className="p-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer border border-slate-700 flex items-center gap-1.5 text-xs font-bold"
                >
                  <RefreshCw size={13} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>

                <button
                  onClick={handleLockSession}
                  title="Kunci Sesi Admin"
                  className="p-2.5 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 hover:text-amber-300 transition-all cursor-pointer border border-amber-500/30 flex items-center gap-1.5 text-xs font-bold"
                >
                  <Lock size={14} />
                  <span className="hidden sm:inline">Kunci Sesi</span>
                </button>
              </>
            )}

            <button
              type="button"
              aria-label="Tutup portal admin"
              onClick={handleClose}
              title="Tutup Admin Portal"
              className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-2xl bg-slate-800 hover:bg-red-500/20 hover:text-red-300 text-slate-200 transition-all cursor-pointer border border-slate-700"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* NOTIFICATION TOAST BAR */}
        {actionToast && (
          <div className="bg-emerald-600 text-white text-xs font-bold px-4 py-2 flex items-center justify-between shrink-0 animate-in slide-in-from-top">
            <div className="flex items-center gap-2">
              <CheckCircle size={15} />
              <span>{actionToast}</span>
            </div>
            <button type="button" aria-label="Tutup pemberitahuan" onClick={() => setActionToast(null)} className="min-h-11 min-w-11 inline-flex items-center justify-center text-emerald-100 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* BANNER NOTIFIKASI OTOMATIS POLA TRANSAKSI & PENDAFTARAN MENCURIGAKAN */}
        {isUnlocked && suspiciousAlerts.length > 0 && (
          <div className="bg-gradient-to-r from-rose-950 via-rose-900 to-slate-900 border-b border-rose-700/60 p-3 px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs text-rose-100 shrink-0 shadow-inner">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                <AlertTriangle size={18} className="animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-rose-200 uppercase tracking-wider text-[10px] bg-rose-500/30 px-2 py-0.5 rounded-md">
                    Sistem Peringatan Otomatis
                  </span>
                  <span className="font-extrabold text-white text-xs">
                    {suspiciousAlerts.length} Pola Transaksi & Pendaftaran Mencurigakan Terdeteksi!
                  </span>
                </div>
                <p className="text-[11px] text-rose-200/90 mt-0.5 line-clamp-1">
                  {suspiciousAlerts.map((a) => a.title).join(' • ')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
              <button
                onClick={() => setShowAlertsModal(true)}
                className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-xs cursor-pointer shadow-xs transition-all active:scale-95 flex items-center gap-1.5"
              >
                <ShieldAlert size={14} />
                <span>Investigasi ({suspiciousAlerts.length})</span>
              </button>
              <button
                onClick={() => {
                  const testAlert = StorageService.simulateSuspiciousPattern('duplicate_proof');
                  setSuspiciousAlerts((current) => [testAlert, ...current]);
                  showToast(`Simulasi Pola Ditambahkan: ${testAlert.title}`);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-rose-200 text-xs font-bold cursor-pointer border border-white/20 transition-all"
                title="Simulasikan Pola Baru (Testing)"
                style={{ display: import.meta.env.DEV ? undefined : 'none' }}
              >
                + Tes Simulasi
              </button>
            </div>
          </div>
        )}

        {/* Admin access is already authorized by Clerk + Neon role. */}
          <>
            {/* TAB SELECTOR STRIP */}
            <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-col items-stretch gap-2 shrink-0">
              <div className="flex items-center gap-3 w-full">
                <label htmlFor="admin-section-select" className="shrink-0 text-xs font-black uppercase tracking-wider text-slate-500">Menu admin</label>
                <select
                  id="admin-section-select"
                  value={activeTab}
                  onChange={(event) => {
                    const requestedTab = event.target.value as AdminDashboardTab;
                    if (canSeeTab(requestedTab)) setActiveTab(requestedTab);
                  }}
                  className="min-w-0 flex-1 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-sm font-black text-slate-800 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
                >
                  {getVisibleAdminTabGroups(currentAdminRole).map(group => <optgroup key={group.label} label={group.label}>
                    {group.tabs.map(tab => <option key={tab.value} value={tab.value}>{tab.label}</option>)}
                  </optgroup>)}
                </select>
                <span className="hidden sm:inline shrink-0 rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-black text-slate-500">Pilih kategori</span>
              </div>
              {(currentAdminRole === 'admin' || currentAdminRole === 'super_admin') && <nav aria-label="Aksi cepat admin" className="flex flex-wrap gap-2">
                <button type="button" onClick={() => jumpToUserTool('admin-role-management')} className="min-h-11 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-indigo-900">Atur role</button>
                <button type="button" onClick={() => jumpToUserTool('admin-pro-pricing')} className="min-h-11 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-950">Atur harga & harga coret</button>
                <button type="button" onClick={() => jumpToUserTool('admin-user-list')} className="min-h-11 rounded-xl border border-cyan-200 bg-cyan-50 px-3 text-xs font-bold text-cyan-900">Akses PRO pengguna</button>
              </nav>}
              <div className="hidden">
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-2 space-y-1">
                  <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400">Pengguna & transaksi</div>
                <button
                  onClick={() => setActiveTab('users_overview')}
                  style={{ display: canSeeTab('users_overview') ? undefined : 'none' }}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'users_overview'
                      ? 'bg-[#164C68] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Users size={15} />
                  <span>Pendaftaran & Pengguna ({registrationStats.total})</span>
                </button>

                <button
                  onClick={() => setActiveTab('payments_tracking')}
                  style={{ display: canSeeTab('payments_tracking') ? undefined : 'none' }}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'payments_tracking'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <CreditCard size={15} />
                  <span>Tracking Pembayaran ({payments.length})</span>
                  {registrationStats.pendingPaymentsCount > 0 && (
                    <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center animate-pulse">
                      {registrationStats.pendingPaymentsCount}
                    </span>
                  )}
                </button>

                </div>

                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-2 space-y-1">
                  <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400">Subscription & mitra</div>

                <button
                  onClick={() => setActiveTab('fraud_detection')}
                  style={{ display: canSeeTab('fraud_detection') ? undefined : 'none' }}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'fraud_detection'
                      ? 'bg-rose-700 text-white shadow-xs ring-2 ring-rose-200'
                      : 'text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200'
                  }`}
                >
                  <ShieldAlert size={15} />
                  <span>Deteksi Transfer Palsu 🛡️</span>
                  {registrationStats.fakeAlertCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black">
                      {registrationStats.fakeAlertCount} Perlu Dicek
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('security_passwords')}
                  style={{ display: canSeeTab('security_passwords') ? undefined : 'none' }}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'security_passwords'
                      ? 'bg-indigo-700 text-white shadow-xs'
                      : 'text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200'
                  }`}
                >
                  <KeyRound size={15} />
                  <span>Keamanan Akun & Password 🛡️</span>
                  {registrationStats.suspendedUsers > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black">
                      {registrationStats.suspendedUsers} Suspended
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('active_subscriptions')}
                  style={{ display: canSeeTab('active_subscriptions') ? undefined : 'none' }}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'active_subscriptions'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Crown size={15} />
                  <span>Subscription Aktif ({activeSubscriptions.length})</span>
                </button>

                <button
                  onClick={() => setActiveTab('affiliate_stats')}
                  style={{ display: canSeeTab('affiliate_stats') ? undefined : 'none' }}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'affiliate_stats'
                      ? 'bg-purple-800 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <TrendingUp size={15} />
                  <span>Afiliasi Sahabat Syiar ({affiliateStats.activePartnersCount} Mitra)</span>
                </button>

                <button
                  onClick={() => setActiveTab('audit_logs')}
                  style={{ display: canSeeTab('audit_logs') ? undefined : 'none' }}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'audit_logs'
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <History size={15} />
                  <span>Log Audit Admin ({auditLogs.length})</span>
                </button>

                </div>

                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-2 space-y-1">
                  <div className="px-2 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400">Komunikasi & laporan</div>
                <button
                  onClick={() => setActiveTab('broadcast_announcements')}
                  style={{ display: canSeeTab('broadcast_announcements') ? undefined : 'none' }}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'broadcast_announcements'
                      ? 'bg-amber-500 text-slate-950 shadow-xs ring-2 ring-amber-200'
                      : 'text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200'
                  }`}
                >
                  <Megaphone size={15} />
                  <span>Broadcast & Pengumuman 📢</span>
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                </button>

                <button
                  onClick={() => setActiveTab('reports_analytics')}
                  style={{ display: canSeeTab('reports_analytics') ? undefined : 'none' }}
                  className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                    activeTab === 'reports_analytics'
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200'
                  }`}
                >
                  <BarChart3 size={15} />
                  <span>Laporan Data & Raport Santri 📊</span>
                </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                {activeTab === 'payments_tracking' && (
                  <>
                    <button
                      onClick={handleSendResendTest}
                      disabled={isSendingTestEmail}
                      className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 transition-all active:scale-95 disabled:opacity-60"
                      title="Kirim email tes melalui Resend ke email admin"
                    >
                      <Mail size={14} />
                      <span>{isSendingTestEmail ? 'Mengirim...' : 'Tes Email Resend'}</span>
                    </button>
                    <button
                      onClick={handleExportPaymentsCsv}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 transition-all active:scale-95"
                      title="Unduh seluruh data transaksi pembayaran CSV"
                    >
                      <FileSpreadsheet size={14} />
                      <span>Ekspor CSV Pembayaran</span>
                    </button>
                  </>
                )}

                {activeTab === 'reports_analytics' && (
                  <button
                    onClick={handleExportSantriCsv}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 transition-all active:scale-95"
                    title="Unduh rekapitulasi data santri CSV"
                  >
                    <FileSpreadsheet size={14} />
                    <span>Ekspor CSV Santri</span>
                  </button>
                )}

                {activeTab === 'active_subscriptions' && (
                  <button
                    onClick={handleExportCsv}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 transition-all active:scale-95"
                  >
                    <FileSpreadsheet size={14} />
                    <span>Ekspor CSV</span>
                  </button>
                )}
              </div>
            </div>

            {/* TAB CONTENTS CONTAINER */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">

              {adminPages[activeTab] && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50 px-4 py-2 text-xs text-sky-900">
                  <span>Daftar server ditampilkan bertahap, 100 data per pemuatan. Pencarian dan ekspor saat ini berlaku pada data yang sudah dimuat.</span>
                  {adminPages[activeTab].hasMore && <button type="button" onClick={() => void loadMoreAdmin()} disabled={loadingMoreAdmin} className="min-h-11 rounded-lg bg-sky-700 px-4 font-bold text-white disabled:opacity-50">{loadingMoreAdmin ? 'Memuat…' : 'Muat 100 data berikutnya'}</button>}
                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 1: PENDAFTARAN & PENGGUNA SKALA BESAR                 */}
              {/* ======================================================== */}
              {activeTab === 'users_overview' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
                    <div id="admin-role-management" className="rounded-3xl border border-indigo-100 bg-indigo-50 p-5 scroll-mt-4">
                      <div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-black text-indigo-950">Pembagian akses role</h3><p className="text-xs text-indigo-700">Role menentukan menu dan aksi yang dapat dipakai setiap user.</p></div><span className="rounded-full bg-white px-3 py-1 text-[10px] font-black uppercase text-indigo-700">Anda: {currentAdminRole}</span></div>
                      <div className="grid gap-2 text-xs sm:grid-cols-2"><div className="rounded-xl bg-white p-3"><b className="text-cyan-800">Guru</b><p className="text-slate-600">Santri yang ditugaskan, progres, dan evaluasi hafalan.</p></div><div className="rounded-xl bg-white p-3"><b className="text-emerald-800">Finance</b><p className="text-slate-600">Tracking pembayaran, payout affiliate, dan audit keuangan.</p></div><div className="rounded-xl bg-white p-3"><b className="text-amber-800">Admin</b><p className="text-slate-600">Pengguna, keamanan, subscription, broadcast, dan laporan.</p></div><div className="rounded-xl bg-white p-3"><b className="text-purple-800">Super admin</b><p className="text-slate-600">Semua akses serta pembagian role. Tidak boleh diturunkan jika tersisa satu.</p></div></div>
                      {(currentAdminRole === 'admin' || currentAdminRole === 'super_admin') && <form className="mt-4 space-y-3 rounded-2xl border border-indigo-200 bg-white p-4" onSubmit={(event) => { event.preventDefault(); void handleRoleChange(roleTargetId, roleToAssign); }}>
                        <h4 className="text-sm font-black text-indigo-950">Tetapkan role pengguna</h4>
                        <p className="text-xs text-slate-600">Admin dapat menetapkan Guru, Finance, Affiliate, atau User. Role Admin dan Super admin hanya dapat diberikan Super admin.</p>
                        <label className="block text-xs font-bold text-slate-700">Cari akun
                          <input type="search" value={roleSearch} onChange={event => setRoleSearch(event.target.value)} placeholder="Nama atau email" className="mt-1 min-h-11 w-full rounded-xl border border-indigo-200 px-3 text-sm" />
                        </label>
                        <label className="block text-xs font-bold text-slate-700">Pengguna
                          <select required value={roleTargetId} onChange={event => { const id = event.target.value; setRoleTargetId(id); const selected = users.find(user => user.id === id); setRoleToAssign(selected && ['user', 'affiliate', 'guru', 'finance'].includes(String(selected.role)) ? String(selected.role) : 'user'); }} className="mt-1 min-h-11 w-full rounded-xl border border-indigo-200 bg-white px-3 text-sm">
                            <option value="">Pilih pengguna</option>
                            {users.filter(user => user.id !== currentAdminUserId && (currentAdminRole === 'super_admin' || !['admin', 'super_admin'].includes(String(user.role))) && `${user.parentName} ${user.email || ''}`.toLowerCase().includes(roleSearch.toLowerCase())).slice(0, 100).map(user => <option key={user.id} value={user.id}>{user.parentName} · {user.email || user.id} · {user.role || 'user'}</option>)}
                          </select>
                        </label>
                        <label className="block text-xs font-bold text-slate-700">Role baru
                          <select value={roleToAssign} onChange={event => setRoleToAssign(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-indigo-200 bg-white px-3 text-sm">
                            <option value="user">User</option><option value="affiliate">Affiliate</option><option value="guru">Guru</option><option value="finance">Finance</option>
                            {currentAdminRole === 'super_admin' && <><option value="admin">Admin</option><option value="super_admin">Super admin</option></>}
                          </select>
                        </label>
                        <button type="submit" disabled={!roleTargetId || roleSaving} className="min-h-11 w-full rounded-xl bg-indigo-700 px-4 text-sm font-black text-white disabled:opacity-50">{roleSaving ? 'Menyimpan…' : 'Simpan role'}</button>
                      </form>}
                    </div>
                    {(currentAdminRole === 'admin' || currentAdminRole === 'super_admin') && <section id="admin-pro-pricing" className="xl:col-span-2 rounded-3xl border border-amber-200 bg-amber-50 p-5 scroll-mt-4" aria-label="Harga paket PRO">
                      <h3 className="text-base font-black text-amber-950">Harga paket PRO</h3>
                      <p className="mt-1 text-xs text-amber-900">Harga aktif dipakai untuk checkout baru. Harga coret adalah harga pembanding yang ditampilkan di halaman paket dan harus lebih besar dari harga aktif. Gunakan hanya harga pembanding yang dapat dipertanggungjawabkan. Invoice lama tetap memakai nominalnya sendiri.</p>
                      <div className="mt-4 grid gap-3 md:grid-cols-2">
                        {Object.values(SUBSCRIPTION_PLANS).map(plan => {
                          const draft = planPriceDrafts[plan.id];
                          return <div key={plan.id} className="rounded-2xl border border-amber-200 bg-white p-4">
                            <h4 className="text-sm font-black text-slate-900">{plan.name}</h4>
                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                              <label className="text-xs font-bold text-slate-700">Harga aktif (Rp)
                                <input type="number" min="1000" max="100000000" step="1" value={draft?.priceIdr ?? ''} onChange={event => setPlanPriceDrafts(previous => ({ ...previous, [plan.id]: { priceIdr: event.target.value, originalPriceIdr: previous[plan.id]?.originalPriceIdr ?? '' } }))} className="mt-1 min-h-11 w-full rounded-xl border border-amber-200 px-3 text-sm" />
                              </label>
                              <label className="text-xs font-bold text-slate-700">Harga coret (Rp, opsional)
                                <input type="number" min="1000" max="100000000" step="1" value={draft?.originalPriceIdr ?? ''} onChange={event => setPlanPriceDrafts(previous => ({ ...previous, [plan.id]: { priceIdr: previous[plan.id]?.priceIdr ?? '', originalPriceIdr: event.target.value } }))} className="mt-1 min-h-11 w-full rounded-xl border border-amber-200 px-3 text-sm" />
                              </label>
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-3">
                              <p className="text-xs text-slate-600">Tampil: {draft?.originalPriceIdr && Number(draft.originalPriceIdr) > Number(draft.priceIdr) ? <s>Rp {Number(draft.originalPriceIdr).toLocaleString('id-ID')}</s> : null} <strong>Rp {Number(draft?.priceIdr || 0).toLocaleString('id-ID')}</strong></p>
                              <button type="button" disabled={!draft?.priceIdr || Boolean(planPriceSaving)} onClick={() => void handleSavePlanPrice(plan.id)} className="min-h-11 shrink-0 rounded-xl bg-amber-500 px-4 text-xs font-black text-amber-950 disabled:opacity-50">{planPriceSaving === plan.id ? 'Menyimpan…' : 'Simpan harga'}</button>
                            </div>
                          </div>;
                        })}
                      </div>
                    </section>}
                    {(currentAdminRole === 'admin' || currentAdminRole === 'super_admin') && <>
                      <form onSubmit={handleGeneratePromoCode} className="rounded-3xl border border-amber-200 bg-amber-50 p-5"><h3 className="font-black text-amber-950">Generate voucher trial / testing</h3><p className="mb-3 text-xs text-amber-800">Kode dapat dipakai user untuk membuka PRO sementara tanpa pembayaran. Semua penggunaan tetap tercatat.</p><div className="grid gap-2 sm:grid-cols-2"><input value={promoCodeInput} onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())} placeholder="Kosong = generate otomatis" className="rounded-xl border border-amber-200 bg-white p-2.5 text-xs" /><select value={promoKindInput} onChange={(e) => setPromoKindInput(e.target.value as 'trial' | 'pro')} className="rounded-xl border border-amber-200 bg-white p-2.5 text-xs"><option value="trial">Trial testing</option><option value="pro">PRO voucher</option></select><input type="number" min="1" max="3650" value={promoDaysInput} onChange={(e) => setPromoDaysInput(Number(e.target.value))} placeholder="Durasi hari" className="rounded-xl border border-amber-200 bg-white p-2.5 text-xs" /><input type="number" min="1" max="100000" value={promoMaxInput} onChange={(e) => setPromoMaxInput(Number(e.target.value))} placeholder="Batas pemakaian" className="rounded-xl border border-amber-200 bg-white p-2.5 text-xs" /></div><button className="mt-3 w-full rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-black text-amber-950 hover:bg-amber-400">Buat kode voucher</button></form>
                      <form onSubmit={handleGenerateDiscountCode} className="rounded-3xl border border-cyan-200 bg-cyan-50 p-5"><h3 className="font-black text-cyan-950">Atur diskon harga paket</h3><p className="mb-3 text-xs text-cyan-800">Diskon divalidasi server, hanya berlaku pada paket yang dipilih, dan tidak mengubah invoice lama.</p><div className="grid gap-2 sm:grid-cols-2"><input value={discountCodeInput} onChange={(e) => setDiscountCodeInput(e.target.value.toUpperCase())} placeholder="Kosong = generate otomatis" className="rounded-xl border border-cyan-200 bg-white p-2.5 text-xs" /><select value={discountPlanInput} onChange={(e) => setDiscountPlanInput(e.target.value)} className="rounded-xl border border-cyan-200 bg-white p-2.5 text-xs"><option value="">Semua paket PRO</option><option value="1_month">PRO 1 Bulan</option><option value="3_months">PRO 3 Bulan</option><option value="1_year">PRO 1 Tahun</option><option value="lifetime">PRO Lifetime</option></select><input type="number" min="1" max="90" value={discountPercentInput} onChange={(e) => setDiscountPercentInput(Number(e.target.value))} placeholder="Diskon %" className="rounded-xl border border-cyan-200 bg-white p-2.5 text-xs" /><input type="number" min="1" max="100000" value={discountMaxInput} onChange={(e) => setDiscountMaxInput(Number(e.target.value))} placeholder="Batas penggunaan" className="rounded-xl border border-cyan-200 bg-white p-2.5 text-xs" /><input type="date" value={discountExpiresInput} onChange={(e) => setDiscountExpiresInput(e.target.value)} className="rounded-xl border border-cyan-200 bg-white p-2.5 text-xs sm:col-span-2" /></div><button className="mt-3 w-full rounded-xl bg-cyan-600 px-4 py-2.5 text-xs font-black text-white hover:bg-cyan-700">Buat kode diskon</button></form>
                      <div className="rounded-3xl border border-slate-200 bg-white p-5"><div className="mb-3 flex items-center justify-between gap-2"><div><h3 className="font-black text-slate-900">Voucher yang sudah dibuat</h3><p className="text-xs text-slate-500">Redeemed menunjukkan jumlah penggunaan; voucher tidak otomatis menghapus invoice.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-black text-slate-600">{promoCodes.length} kode</span></div><div className="max-h-64 space-y-2 overflow-auto">{promoCodes.length === 0 ? <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">Belum ada voucher production.</p> : promoCodes.map((code) => <div key={code.id} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"><div className="flex items-center justify-between gap-3"><div><b className="font-mono text-slate-900">{code.code}</b><span className="ml-2 text-slate-500">{code.kind} · {code.duration_days} hari</span></div><span className={`font-black ${code.active && code.redeemed_count < code.max_redemptions ? 'text-emerald-700' : 'text-rose-600'}`}>{code.redeemed_count}/{code.max_redemptions} dipakai</span></div>{Array.isArray(code.redeemers) && code.redeemers.length > 0 && <p className="mt-1 truncate text-[10px] text-slate-500">Dipakai oleh: {code.redeemers.map((r: any) => r.email || r.displayName || 'akun').join(', ')}</p>}</div>)}</div></div>
                      <div className="rounded-3xl border border-cyan-200 bg-white p-5"><div className="mb-3 flex items-center justify-between gap-2"><div><h3 className="font-black text-slate-900">Kode diskon harga</h3><p className="text-xs text-slate-500">Kuota mencakup invoice yang sedang dicadangkan dan sudah lunas.</p></div><span className="rounded-full bg-cyan-50 px-3 py-1 text-[10px] font-black text-cyan-700">{discountCodes.length} kode</span></div><div className="max-h-64 space-y-2 overflow-auto">{discountCodes.length === 0 ? <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">Belum ada kode diskon production.</p> : discountCodes.map((code) => <div key={code.id} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"><div className="flex items-center justify-between gap-3"><div><b className="font-mono text-slate-900">{code.code}</b><span className="ml-2 text-cyan-700">-{code.discount_percent}% · {code.plan_key || 'semua paket'}</span></div><span className="font-black text-slate-700">{code.redeemed_count}/{code.max_redemptions} lunas</span></div><p className="mt-1 text-[10px] text-slate-500">Cadangan checkout aktif: {code.reserved_count || 0} · {code.expires_at ? `berakhir ${new Date(code.expires_at).toLocaleDateString('id-ID')}` : 'tanpa tanggal akhir'}</p></div>)}</div></div>
                    </>}
                  </div>
                  {/* Metric Cards Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Total Akun Terdaftar</span>
                        <Users size={16} className="text-[#08B9EF]" />
                      </div>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-[#164C68]">
                        {registrationStats.total} <span className="text-xs font-bold text-slate-400">Akun</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Orang tua & santri terdaftar</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Santri PRO Aktif</span>
                        <Crown size={16} className="text-amber-500" />
                      </div>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-amber-600">
                        {registrationStats.activeSubscribers} <span className="text-xs font-bold text-slate-400">Santri</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Langganan bulanan & tahunan aktif</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider">User Free Login</span>
                        <UserCheck size={16} className="text-emerald-600" />
                      </div>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-emerald-700">
                        {registrationStats.freeUsers} <span className="text-xs font-bold text-slate-400">Akun</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Akses santri tahfiz gratis</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Mitra Afiliasi</span>
                        <TrendingUp size={16} className="text-purple-600" />
                      </div>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-purple-700">
                        {registrationStats.affiliatePartners} <span className="text-xs font-bold text-slate-400">Mitra</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Sahabat Syiar 10% aktif</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Akun Suspended</span>
                        <UserX size={16} className="text-rose-600" />
                      </div>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-rose-700">
                        {registrationStats.suspendedUsers} <span className="text-xs font-bold text-slate-400">Akun</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Dinonaktifkan demi keamanan</span>
                    </div>
                  </div>

                  {/* ======================================================== */}
                  {/* RECHARTS DATA VISUALIZATION SUITE: PENDAFTARAN & AKTIVITAS */}
                  {/* ======================================================== */}
                  <div className="space-y-4">
                    {/* Visual Navigation Switcher Bar */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-2.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-2">
                          Visualisasi Recharts:
                        </span>
                        <button
                          onClick={() => setChartActiveView('all')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all ${
                            chartActiveView === 'all'
                              ? 'bg-[#164C68] text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          Semua Grafik (Pertumbuhan & Aktivitas)
                        </button>
                        <button
                          onClick={() => setChartActiveView('registrations')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-1.5 ${
                            chartActiveView === 'registrations'
                              ? 'bg-[#08B9EF] text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          <TrendingUp size={13} />
                          <span>Tren Pendaftaran Pengguna</span>
                        </button>
                        <button
                          onClick={() => setChartActiveView('activities')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all flex items-center gap-1.5 ${
                            chartActiveView === 'activities'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          <Activity size={13} />
                          <span>Aktivitas Harian Santri</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto text-[11px] text-slate-500 font-medium">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span>Data Real-time & Pertumbuhan Dinamis</span>
                      </div>
                    </div>

                    {/* ==================================================== */}
                    {/* PANEL 1: GRAFIK TREN PENDAFTARAN PENGGUNA BARU       */}
                    {/* ==================================================== */}
                    {(chartActiveView === 'all' || chartActiveView === 'registrations') && (
                      <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-4">
                        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="w-2 h-2 rounded-full bg-[#08B9EF]" />
                              <h4 className="font-black text-[#164C68] text-sm sm:text-base flex items-center gap-2 font-heading">
                                <TrendingUp size={18} className="text-[#08B9EF]" />
                                <span>Grafik Tren Pendaftaran Pengguna Baru & Konversi PRO</span>
                              </h4>
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800">
                                Total {users.length} Akun Riil
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Memantau laju akuisisi pengguna baru, perbandingan paket Free vs PRO, serta sebaran kanal registrasi
                            </p>
                          </div>

                          {/* Control Toggles: Time Range & Chart Type */}
                          <div className="flex flex-wrap items-center gap-2 self-stretch lg:self-auto">
                            {/* Time Range Selector */}
                            <div className="flex items-center bg-slate-100 p-1 rounded-2xl text-xs font-bold border border-slate-200">
                              <button
                                onClick={() => setRegTrendRange('7days')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  regTrendRange === '7days' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                }`}
                              >
                                7 Hari
                              </button>
                              <button
                                onClick={() => setRegTrendRange('14days')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  regTrendRange === '14days' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                }`}
                              >
                                14 Hari
                              </button>
                              <button
                                onClick={() => setRegTrendRange('30days')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  regTrendRange === '30days' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                }`}
                              >
                                30 Hari
                              </button>
                              <button
                                onClick={() => setRegTrendRange('monthly')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  regTrendRange === 'monthly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                }`}
                              >
                                Bulanan
                              </button>
                            </div>

                            {/* Chart Model Toggle */}
                            <div className="flex items-center bg-slate-100 p-1 rounded-2xl text-xs font-bold border border-slate-200">
                              <button
                                onClick={() => setRegChartType('area')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  regChartType === 'area' ? 'bg-[#164C68] text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                }`}
                                title="Area Bertumpuk"
                              >
                                Area
                              </button>
                              <button
                                onClick={() => setRegChartType('bar')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  regChartType === 'bar' ? 'bg-[#164C68] text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                }`}
                                title="Bar Multi-Kanal"
                              >
                                Bar Kanal
                              </button>
                              <button
                                onClick={() => setRegChartType('line')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  regChartType === 'line' ? 'bg-[#164C68] text-white shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                }`}
                                title="Garis Tren Kumulatif"
                              >
                                Kumulatif
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Metric Highlights Strip */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50/80 p-3 rounded-2xl border border-slate-200/70 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">
                              Pendaftar di Periode:
                            </span>
                            <span className="text-base sm:text-lg font-black font-mono text-[#164C68]">
                              +{registrationTrendSummary.totalSignups} Akun
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">
                              Rasio Konversi PRO:
                            </span>
                            <span className="text-base sm:text-lg font-black font-mono text-amber-600">
                              {registrationTrendSummary.conversionRate}%
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">
                              Laju Rata-Rata:
                            </span>
                            <span className="text-base sm:text-lg font-black font-mono text-emerald-600">
                              +{registrationTrendSummary.dailyAvg} / hari
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">
                              Kanal Terpopuler:
                            </span>
                            <span className="text-xs sm:text-sm font-black text-slate-800">
                              Google (54%) • WA (34%)
                            </span>
                          </div>
                        </div>

                        {/* Interactive Recharts Canvas */}
                        <div className="h-64 sm:h-80 w-full pt-2">
                          <ResponsiveContainer width="100%" height="100%">
                            {regChartType === 'area' ? (
                              <AreaChart data={registrationTrendData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                                <defs>
                                  <linearGradient id="pendaftarGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#08B9EF" stopOpacity={0.8} />
                                    <stop offset="95%" stopColor="#08B9EF" stopOpacity={0.05} />
                                  </linearGradient>
                                  <linearGradient id="proGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.85} />
                                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.05} />
                                  </linearGradient>
                                  <linearGradient id="freeGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.8} />
                                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.05} />
                                  </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.8} />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#0F172A',
                                    borderRadius: '16px',
                                    border: '1px solid #334155',
                                    color: '#F8FAFC',
                                    fontSize: '12px',
                                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3)',
                                  }}
                                />
                                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
                                <Area
                                  type="monotone"
                                  dataKey="pendaftar"
                                  name="Total Pendaftar Baru"
                                  stroke="#08B9EF"
                                  strokeWidth={2.5}
                                  fillOpacity={1}
                                  fill="url(#pendaftarGradient)"
                                />
                                <Area
                                  type="monotone"
                                  dataKey="konversiPro"
                                  name="Konversi Santri PRO"
                                  stroke="#F59E0B"
                                  strokeWidth={2}
                                  fillOpacity={1}
                                  fill="url(#proGradient)"
                                />
                                <Area
                                  type="monotone"
                                  dataKey="free"
                                  name="Pendaftar Free Tier"
                                  stroke="#10B981"
                                  strokeWidth={1.5}
                                  fillOpacity={0.4}
                                  fill="url(#freeGradient)"
                                />
                              </AreaChart>
                            ) : regChartType === 'bar' ? (
                              <BarChart data={registrationTrendData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.8} />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#0F172A',
                                    borderRadius: '16px',
                                    border: '1px solid #334155',
                                    color: '#F8FAFC',
                                    fontSize: '12px',
                                  }}
                                />
                                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
                                <Bar dataKey="google" name="Google Auth" fill="#4285F4" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="wa" name="WhatsApp OTP" fill="#22C55E" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="email" name="Email Mandiri" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                              </BarChart>
                            ) : (
                              <LineChart data={registrationTrendData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.8} />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#0F172A',
                                    borderRadius: '16px',
                                    border: '1px solid #334155',
                                    color: '#F8FAFC',
                                    fontSize: '12px',
                                  }}
                                />
                                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
                                <Line
                                  type="monotone"
                                  dataKey="kumulatif"
                                  name="Total Kumulatif Santri"
                                  stroke="#6366F1"
                                  strokeWidth={3}
                                  dot={{ r: 4, fill: '#6366F1' }}
                                  activeDot={{ r: 6 }}
                                />
                                <Line
                                  type="monotone"
                                  dataKey="pendaftar"
                                  name="Laju Harian"
                                  stroke="#08B9EF"
                                  strokeWidth={2}
                                  strokeDasharray="4 4"
                                />
                              </LineChart>
                            )}
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}

                    {/* ==================================================== */}
                    {/* PANEL 2: GRAFIK TREN AKTIVITAS HARIAN SANTRI         */}
                    {/* ==================================================== */}
                    {(chartActiveView === 'all' || chartActiveView === 'activities') && (
                      <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-4">
                        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="w-2 h-2 rounded-full bg-emerald-500" />
                              <h4 className="font-black text-[#164C68] text-sm sm:text-base flex items-center gap-2 font-heading">
                                <Activity size={18} className="text-emerald-600" />
                                <span>Grafik Aktivitas Harian Santri & Pertumbuhan Ekosistem Belajar</span>
                              </h4>
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                DAU Aktif: {dailySantriActivitySummary.avgDau} Santri/Hari
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Memantau volume sesi latihan hafalan Al-Qur'an, setoran rekaman audio AI, hafalan mutqin, dan jam teraktif
                            </p>
                          </div>

                          {/* Control Toggles: Metric Mode & Time Range */}
                          <div className="flex flex-wrap items-center gap-2 self-stretch lg:self-auto">
                            {/* Metric Mode Selector */}
                            <div className="flex items-center bg-slate-100 p-1 rounded-2xl text-xs font-bold border border-slate-200">
                              <button
                                onClick={() => setActivityChartMode('sessions_audio')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  activityChartMode === 'sessions_audio'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Sesi & Audio
                              </button>
                              <button
                                onClick={() => setActivityChartMode('ayahs_games')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  activityChartMode === 'ayahs_games'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Ayat & Game
                              </button>
                              <button
                                onClick={() => setActivityChartMode('peak_hours')}
                                className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                  activityChartMode === 'peak_hours'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Jam Puncak 🌙
                              </button>
                            </div>

                            {/* Range Selector (except peak_hours which is hourly) */}
                            {activityChartMode !== 'peak_hours' && (
                              <div className="flex items-center bg-slate-100 p-1 rounded-2xl text-xs font-bold border border-slate-200">
                                <button
                                  onClick={() => setActivityTrendRange('7days')}
                                  className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                    activityTrendRange === '7days' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                  }`}
                                >
                                  7 Hari
                                </button>
                                <button
                                  onClick={() => setActivityTrendRange('14days')}
                                  className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                    activityTrendRange === '14days' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                  }`}
                                >
                                  14 Hari
                                </button>
                                <button
                                  onClick={() => setActivityTrendRange('30days')}
                                  className={`px-2.5 py-1 rounded-xl cursor-pointer transition-all ${
                                    activityTrendRange === '30days' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                  }`}
                                >
                                  30 Hari
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Activity Metric Highlights Strip */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-emerald-50/60 p-3 rounded-2xl border border-emerald-200/60 text-xs">
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">
                              Santri Aktif Harian (DAU):
                            </span>
                            <span className="text-base sm:text-lg font-black font-mono text-emerald-800">
                              ~{dailySantriActivitySummary.avgDau} Santri / Hari
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">
                              Total Sesi Hafalan:
                            </span>
                            <span className="text-base sm:text-lg font-black font-mono text-cyan-800">
                              {dailySantriActivitySummary.totalSessions.toLocaleString('id-ID')} Sesi
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">
                              Setoran Rekaman Audio:
                            </span>
                            <span className="text-base sm:text-lg font-black font-mono text-purple-800">
                              {dailySantriActivitySummary.totalAudio.toLocaleString('id-ID')} Rekaman
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">
                              Jam Belajar Paling Ramai:
                            </span>
                            <span className="text-xs sm:text-sm font-black text-indigo-950 flex items-center gap-1">
                              <span>18:00 - 20:30 WIB</span>
                              <span className="text-[10px] text-amber-600 bg-amber-100 px-1.5 py-0.2 rounded font-bold">Peak</span>
                            </span>
                          </div>
                        </div>

                        {/* Interactive Recharts Canvas for Daily Santri Activities */}
                        <div className="h-64 sm:h-80 w-full pt-2">
                          <ResponsiveContainer width="100%" height="100%">
                            {activityChartMode === 'sessions_audio' ? (
                              <AreaChart data={dailySantriActivityData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                                <defs>
                                  <linearGradient id="sessionsGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.8} />
                                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.05} />
                                  </linearGradient>
                                  <linearGradient id="recordingsGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.8} />
                                    <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.05} />
                                  </linearGradient>
                                  <linearGradient id="activeSantriGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#08B9EF" stopOpacity={0.8} />
                                    <stop offset="95%" stopColor="#08B9EF" stopOpacity={0.05} />
                                  </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.8} />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#0F172A',
                                    borderRadius: '16px',
                                    border: '1px solid #334155',
                                    color: '#F8FAFC',
                                    fontSize: '12px',
                                  }}
                                />
                                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
                                <Area
                                  type="monotone"
                                  dataKey="practiceSessions"
                                  name="Sesi Hafalan & Latihan"
                                  stroke="#10B981"
                                  strokeWidth={2.5}
                                  fillOpacity={1}
                                  fill="url(#sessionsGradient)"
                                />
                                <Area
                                  type="monotone"
                                  dataKey="audioRecordings"
                                  name="Setoran Audio Santri"
                                  stroke="#8B5CF6"
                                  strokeWidth={2}
                                  fillOpacity={1}
                                  fill="url(#recordingsGradient)"
                                />
                                <Area
                                  type="monotone"
                                  dataKey="activeSantri"
                                  name="Santri Aktif (DAU)"
                                  stroke="#08B9EF"
                                  strokeWidth={1.5}
                                  fillOpacity={0.3}
                                  fill="url(#activeSantriGradient)"
                                />
                              </AreaChart>
                            ) : activityChartMode === 'ayahs_games' ? (
                              <BarChart data={dailySantriActivityData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.8} />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#0F172A',
                                    borderRadius: '16px',
                                    border: '1px solid #334155',
                                    color: '#F8FAFC',
                                    fontSize: '12px',
                                  }}
                                />
                                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
                                <Bar dataKey="ayahsMemorized" name="Ayat Tuntas Dihafal" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="gameSessions" name="Sesi Game Tahfiz / PVP" fill="#38BDF8" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="aiCorrections" name="Koreksi AI Tajwid" fill="#10B981" radius={[6, 6, 0, 0]} />
                              </BarChart>
                            ) : (
                              <BarChart data={peakHoursDistributionData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.8} />
                                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#0F172A',
                                    borderRadius: '16px',
                                    border: '1px solid #334155',
                                    color: '#F8FAFC',
                                    fontSize: '12px',
                                  }}
                                />
                                <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
                                <Bar dataKey="santriAktif" name="Santri Aktif Online" fill="#08B9EF" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="sesiBelajar" name="Sesi Belajar Dimulai" fill="#10B981" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="audioDisetor" name="Setoran Audio Masuk" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                              </BarChart>
                            )}
                          </ResponsiveContainer>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* SEARCH & ADVANCED FILTER CONTROLS */}
                  <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-4">
                    <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                      {/* Search Bar */}
                      <div className="relative flex-1">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Cari nama orang tua, santri, email, WhatsApp, User ID, atau kode referral..."
                          value={userSearchQuery}
                          onChange={(e) => {
                            setUserSearchQuery(e.target.value);
                            setUserPage(1);
                          }}
                          className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-2xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#08B9EF] shadow-2xs font-medium"
                        />
                        {userSearchQuery && (
                          <button
                            onClick={() => setUserSearchQuery('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>

                      {/* Reset Button */}
                      {(userSearchQuery || userSubStatusFilter !== 'all' || userSecurityFilter !== 'all' || userTierFilter !== 'all' || userDateFilter !== 'all' || userProviderFilter !== 'all') && (
                        <button
                          onClick={handleResetUserFilters}
                          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start md:self-auto shrink-0 transition-colors"
                        >
                          <RotateCcw size={13} />
                          <span>Reset Filter</span>
                        </button>
                      )}
                    </div>

                    {/* Filter Pills Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1 border-t border-slate-100 text-xs">
                      {/* Status Langganan Filter */}
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          Status Subscription:
                        </label>
                        <select
                          value={userSubStatusFilter}
                          onChange={(e) => {
                            setUserSubStatusFilter(e.target.value as any);
                            setUserPage(1);
                          }}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#08B9EF]"
                        >
                          <option value="all">Semua Status Sub ({users.length})</option>
                          <option value="active_pro">👑 PRO Aktif</option>
                          <option value="lifetime">🌟 Lifetime Seumur Hidup</option>
                          <option value="free">🟢 Free Tier</option>
                          <option value="expired">⚠️ Kedaluwarsa</option>
                        </select>
                      </div>

                      {/* Status Keamanan Filter (Requirement 4) */}
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          Keamanan Akun:
                        </label>
                        <select
                          value={userSecurityFilter}
                          onChange={(e) => {
                            setUserSecurityFilter(e.target.value as any);
                            setUserPage(1);
                          }}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#08B9EF]"
                        >
                          <option value="all">Semua Status Keamanan</option>
                          <option value="active">🟢 Akun Aktif Normal</option>
                          <option value="suspended">⛔ Akun Suspended / Dinonaktifkan</option>
                        </select>
                      </div>

                      {/* Periode Pendaftaran Filter */}
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          Tanggal Daftar:
                        </label>
                        <select
                          value={userDateFilter}
                          onChange={(e) => {
                            setUserDateFilter(e.target.value as any);
                            setUserPage(1);
                          }}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#08B9EF]"
                        >
                          <option value="all">Semua Waktu</option>
                          <option value="today">Hari Ini</option>
                          <option value="7days">7 Hari Terakhir</option>
                          <option value="30days">30 Hari Terakhir</option>
                          <option value="this_month">Bulan Ini</option>
                        </select>
                      </div>

                      {/* Provider Pendaftaran Filter */}
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          Saluran / Provider:
                        </label>
                        <select
                          value={userProviderFilter}
                          onChange={(e) => {
                            setUserProviderFilter(e.target.value as any);
                            setUserPage(1);
                          }}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#08B9EF]"
                        >
                          <option value="all">Semua Provider</option>
                          <option value="email">Email Langsung</option>
                          <option value="google">Google Account</option>
                          <option value="whatsapp">WhatsApp OTP</option>
                        </select>
                      </div>

                      {/* Sorting Filter */}
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          Urutkan Berdasarkan:
                        </label>
                        <select
                          value={userSortBy}
                          onChange={(e) => setUserSortBy(e.target.value as any)}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#08B9EF]"
                        >
                          <option value="created_desc">Terbaru Mendaftar</option>
                          <option value="created_asc">Terlama Mendaftar</option>
                          <option value="status_pro_first">Prioritas Santri PRO</option>
                          <option value="name_asc">Nama (A - Z)</option>
                          <option value="name_desc">Nama (Z - A)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* USER TABLE DATA */}
                  <div id="admin-user-list" className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs scroll-mt-4">
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2 text-xs">
                      <span className="font-bold text-slate-700">
                        Menampilkan <strong>{filteredUsers.length}</strong> pengguna dari total <strong>{users.length}</strong> akun
                      </span>

                      <div className="flex items-center gap-2">
                        <span className="text-slate-500">Tampilkan per halaman:</span>
                        <select
                          value={userRowsPerPage}
                          onChange={(e) => {
                            setUserRowsPerPage(Number(e.target.value));
                            setUserPage(1);
                          }}
                          className="p-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
                        >
                          <option value={10}>10 Baris</option>
                          <option value={20}>20 Baris</option>
                          <option value={50}>50 Baris</option>
                        </select>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                            <th className="p-3.5 pl-4">Pengguna / Santri</th>
                            <th className="p-3.5">Kontak</th>
                            <th className="p-3.5">Role</th>
                            <th className="p-3.5">Status Langganan</th>
                            <th className="p-3.5">Status Keamanan</th>
                            <th className="p-3.5">Login Terakhir (IP & Device)</th>
                            <th className="p-3.5">Password / PIN</th>
                            <th className="p-3.5 text-right pr-4">Aksi Admin</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {paginatedUsers.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="p-8 text-center text-slate-400">
                                <Users size={28} className="mx-auto mb-2 text-slate-300" />
                                <p className="font-bold">Tidak ada pengguna yang cocok dengan kriteria pencarian/filter.</p>
                                <button
                                  onClick={handleResetUserFilters}
                                  className="mt-2 text-xs font-bold text-cyan-600 hover:underline cursor-pointer"
                                >
                                  Reset filter pencarian
                                </button>
                              </td>
                            </tr>
                          ) : (
                            paginatedUsers.map((u) => {
                              const subStatus = getUserSubStatus(u);
                              const isSuspended = u.accountStatus === 'suspended';
                              const canResetUserPassword = u.id !== currentAdminUserId &&
                                (currentAdminRole === 'super_admin' || !['admin', 'super_admin'].includes(String(u.role)));
                              const canChangeAccountStatus = u.id !== currentAdminUserId &&
                                (currentAdminRole === 'super_admin' || !['admin', 'super_admin'].includes(String(u.role))) &&
                                (isSuspended || u.role !== 'super_admin' || users.filter(item => item.role === 'super_admin' && item.accountStatus !== 'suspended').length > 1);
                              const loginHistory = u.loginHistory || [];
                              const latestLogin = loginHistory[0];

                              return (
                                <tr key={u.id} className={`hover:bg-slate-50/80 transition-colors ${
                                  isSuspended ? 'bg-rose-50/30' : ''
                                }`}>
                                  {/* Pengguna & Santri */}
                                  <td className="p-3.5 pl-4 font-black text-slate-900">
                                    <div>
                                      <div className="flex items-center gap-1.5">
                                        <span>{u.parentName}</span>
                                        {u.planTier === 'pro' && (
                                          <Crown size={12} className="text-amber-500 inline shrink-0" />
                                        )}
                                      </div>
                                      {u.studentName && (
                                        <span className="text-[10px] text-cyan-700 font-semibold block">
                                          Santri: {u.studentName} ({u.studentAge ? `${u.studentAge} thn` : 'Santri'})
                                        </span>
                                      )}
                                      <span className="font-mono text-[9px] text-slate-400 block font-normal">
                                        ID: {u.id}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Kontak */}
                                  <td className="p-3.5">
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-1 text-slate-700">
                                        <span className="font-semibold truncate max-w-[160px]">{u.email}</span>
                                        <button
                                          onClick={() => copyToClipboard(u.email, `email-${u.id}`)}
                                          className="text-slate-400 hover:text-cyan-600 p-0.5 cursor-pointer"
                                          title="Salin Email"
                                        >
                                          {copiedText === `email-${u.id}` ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                        </button>
                                      </div>
                                      {u.whatsapp ? (
                                        <a
                                          href={`https://wa.me/${u.whatsapp.replace(/^0/, '62')}`}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-[10px] text-emerald-700 font-bold flex items-center gap-1 hover:underline"
                                        >
                                          <Phone size={10} />
                                          <span>{u.whatsapp}</span>
                                        </a>
                                      ) : (
                                        <span className="text-[10px] text-slate-400">Tanpa WhatsApp</span>
                                      )}
                                    </div>
                                  </td>

                                  {/* Role server-side; only super_admin may assign roles. */}
                                  <td className="p-3.5">
                                    {(currentAdminRole === 'super_admin' || (currentAdminRole === 'admin' && u.id !== currentAdminUserId && !['admin', 'super_admin'].includes(String(u.role)))) && u.id !== currentAdminUserId ? (
                                      <select
                                        value={(u as any).role || 'user'}
                                        onChange={(e) => void handleRoleChange(u.id, e.target.value)}
                                        disabled={roleSaving}
                                        className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10px] font-black text-slate-700"
                                        title="Role di Neon"
                                      >
                                        <option value="user">User</option>
                                        <option value="affiliate">Affiliate</option>
                                        <option value="guru">Guru</option>
                                        <option value="finance">Finance</option>
                                        {currentAdminRole === 'super_admin' && <><option value="admin">Admin</option><option value="super_admin">Super admin</option></>}
                                      </select>
                                    ) : (
                                      <span className="inline-flex rounded-full bg-indigo-50 px-2 py-1 text-[10px] font-black capitalize text-indigo-700">{(u as any).role || 'user'}</span>
                                    )}
                                  </td>

                                  {/* Status Langganan */}
                                  <td className="p-3.5">
                                    <span
                                      className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase inline-flex items-center gap-1 ${
                                        subStatus === 'lifetime'
                                          ? 'bg-purple-100 text-purple-900 border border-purple-300'
                                          : subStatus === 'active_pro'
                                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                          : subStatus === 'expired'
                                          ? 'bg-rose-100 text-rose-900 border border-rose-300'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {subStatus === 'lifetime'
                                        ? '🌟 LIFETIME'
                                        : subStatus === 'active_pro'
                                        ? '👑 PRO AKTIF'
                                        : subStatus === 'expired'
                                        ? '⚠️ KEDALUWARSA'
                                        : '🟢 FREE'}
                                    </span>
                                    {u.entitlementExpiry && subStatus !== 'lifetime' && (
                                      <span className="text-[9px] text-slate-400 block mt-0.5">
                                        s/d {u.entitlementExpiry}
                                      </span>
                                    )}
                                  </td>

                                  {/* Status Keamanan Akun (Requirement 4) */}
                                  <td className="p-3.5">
                                    {isSuspended ? (
                                      <div className="space-y-0.5">
                                        <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-black text-[10px] inline-flex items-center gap-1 border border-rose-300">
                                          <UserX size={10} />
                                          <span>SUSPENDED</span>
                                        </span>
                                        <span className="text-[9px] text-rose-600 block truncate max-w-[130px]" title={u.suspendedReason}>
                                          {u.suspendedReason || 'Akun Dinonaktifkan'}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-black text-[10px] inline-flex items-center gap-1 border border-emerald-300">
                                        <UserCheck size={10} />
                                        <span>AKTIF NORMAL</span>
                                      </span>
                                    )}
                                  </td>

                                  {/* Login Terakhir (IP, Device, Lokasi) */}
                                  <td className="p-3.5">
                                    {latestLogin ? (
                                      <div className="space-y-0.5">
                                        <div className="flex items-center gap-1">
                                          <span className="font-mono text-[10px] font-bold text-slate-700">
                                            {latestLogin.ipAddress}
                                          </span>
                                          {latestLogin.isSuspicious && (
                                            <span className="text-[9px] text-rose-700 font-black bg-rose-100 px-1 rounded">
                                              PROXY!
                                            </span>
                                          )}
                                        </div>
                                        <span className="text-[10px] text-slate-500 block truncate max-w-[150px]">
                                          {latestLogin.device}
                                        </span>
                                        <span className="text-[9px] text-slate-400 block">
                                          {latestLogin.location}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-[10px] text-slate-400">-</span>
                                    )}
                                  </td>

                                  {/* Password / PIN */}
                                  <td className="p-3.5">
                                    <div className="space-y-1">
                                      <span className="font-mono text-[11px] font-black text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md inline-block">
                                        PIN tidak dapat dilihat oleh admin
                                      </span>
                                      <button
                                        onClick={() => {
                                          setPasswordModalUser(u);
                                          setNewPasswordInput('');
                                          setPasswordNotesInput('');
                                        }}
                                        className="text-[10px] text-indigo-700 hover:text-indigo-900 font-bold flex items-center gap-1 hover:underline cursor-pointer"
                                      >
                                        <KeyRound size={11} />
                                        <span>Ganti Password</span>
                                      </button>
                                    </div>
                                  </td>

                                  {/* Aksi Admin Lengkap */}
                                  <td className="p-3.5 text-right pr-4">
                                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                      {/* Detail Profile Button */}
                                      <button
                                        onClick={() => setDetailUser(u)}
                                        className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                        title="Lihat Profil Santri & Riwayat Login Lengkap"
                                      >
                                        <Eye size={13} />
                                      </button>

                                      {/* Quick Ganti Password Button */}
                                      <button
                                        onClick={() => {
                                          setPasswordModalUser(u);
                                          setNewPasswordInput('');
                                          setPasswordNotesInput('');
                                        }}
                                        disabled={!canResetUserPassword}
                                        className="px-2 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer border border-indigo-200 disabled:cursor-not-allowed disabled:opacity-40"
                                        title="Ganti Password / Reset PIN Pengguna"
                                      >
                                        <KeyRound size={11} />
                                        <span>Password</span>
                                      </button>

                                      {/* Suspend / Reactivate Button (Requirement 4) */}
                                      {isSuspended ? (
                                        <button
                                          onClick={() => handleReactivateUser(u)}
                                          disabled={!canChangeAccountStatus}
                                          className="px-2 py-1 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-black text-[11px] flex items-center gap-1 cursor-pointer border border-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
                                          title="Aktifkan Kembali Akun Santri"
                                        >
                                          <UserCheck size={11} />
                                          <span>Aktifkan</span>
                                        </button>
                                      ) : (
                                        <button
                                          onClick={() => {
                                            setSuspendTargetUser(u);
                                            setSuspendReasonInput('Aktivitas login mencurigakan atau investigasi bukti transaksi');
                                          }}
                                          disabled={!canChangeAccountStatus}
                                          className="px-2 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer border border-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
                                          title="Nonaktifkan (Suspend) Akun yang Mencurigakan"
                                        >
                                          <UserX size={11} />
                                          <span>Suspend</span>
                                        </button>
                                      )}

                                      {/* Quick Toggle PRO Button */}
                                      <button
                                        type="button"
                                        onClick={() => handleQuickToggleTier(u)}
                                        disabled={(u.id === currentAdminUserId && currentAdminRole !== 'super_admin') || (currentAdminRole === 'admin' && ['admin', 'super_admin'].includes(String(u.role)))}
                                        className={`px-2 py-1 rounded-xl font-black text-[11px] flex items-center gap-1 cursor-pointer transition-all active:scale-95 ${
                                          u.planTier === 'pro'
                                            ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300'
                                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                                        }`}
                                      >
                                        <Crown size={11} />
                                        <span>{u.planTier === 'pro' ? 'Cabut PRO' : 'Assign PRO'}</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Bar */}
                    <div className="p-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between flex-wrap gap-2 text-xs">
                      <span className="text-slate-500 font-medium">
                        Halaman <strong>{userPage}</strong> dari <strong>{userTotalPages}</strong> ({filteredUsers.length} akun terfilter)
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setUserPage(1)}
                          disabled={userPage <= 1}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                        >
                          <ChevronsLeft size={14} />
                        </button>
                        <button
                          onClick={() => setUserPage((prev) => Math.max(1, prev - 1))}
                          disabled={userPage <= 1}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <span className="px-3 py-1 font-bold bg-white border border-slate-200 rounded-lg">
                          {userPage}
                        </span>
                        <button
                          onClick={() => setUserPage((prev) => Math.min(userTotalPages, prev + 1))}
                          disabled={userPage >= userTotalPages}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                        >
                          <ChevronRight size={14} />
                        </button>
                        <button
                          onClick={() => setUserPage(userTotalPages)}
                          disabled={userPage >= userTotalPages}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100 cursor-pointer"
                        >
                          <ChevronsRight size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 2: TRACKING PEMBAYARAN & TRANSFER BANK               */}
              {/* ======================================================== */}
              {activeTab === 'payments_tracking' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  <div className="rounded-3xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                    <p className="font-black">Cara membaca identitas pembayaran</p>
                    <p className="mt-1 text-amber-800">Data gateway menampilkan identitas Clerk/email/nomor telepon bila tersedia. Pada transfer manual, “Belum diisi oleh pengguna” berarti payer belum mengisi nama pengirim; “SIMULASI — bukan pembayaran nyata” hanya berasal dari tombol uji dan tidak boleh diverifikasi sebagai dana masuk.</p>
                  </div>
                  <div className="bg-sky-50 border border-sky-200 rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-black text-sky-900">Tracking Midtrans resmi</p>
                      <p className="text-[11px] text-sky-700">Data ini berasal dari Neon dan webhook Midtrans, bukan simulasi browser.</p>
                    </div>
                    <button type="button" onClick={handleRefreshGatewayPayments} disabled={isLoadingGatewayPayments} className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer">
                      <RefreshCw size={14} className={isLoadingGatewayPayments ? 'animate-spin' : ''} />
                      {isLoadingGatewayPayments ? 'Memuat...' : 'Refresh Midtrans'}
                    </button>
                  </div>
                  {gatewayPayments.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-3xl p-4 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead><tr className="text-left text-slate-500 border-b border-slate-100"><th className="p-2">Invoice</th><th className="p-2">Pengguna</th><th className="p-2">Rincian nominal</th><th className="p-2">Status</th><th className="p-2">Dibuat</th></tr></thead>
                        <tbody>{gatewayPayments.map((payment) => { const fee = Number(payment.transaction_fee_minor || 0); const total = Number(payment.amount_minor || 0) + fee; return <tr key={payment.id} className="border-b border-slate-50"><td className="p-2 font-mono font-bold">{payment.invoice_number}<span className="block text-[10px] font-normal text-slate-400">{payment.provider || 'midtrans'} · {payment.provider_payment_id || payment.invoice_number}</span></td><td className="p-2">{payment.display_name || payment.email || payment.phone || '-'}</td><td className="p-2"><strong className="block">Total Rp {total.toLocaleString('id-ID')}</strong><span className="block text-[10px] text-slate-500">Harga paket Rp {Number(payment.amount_minor).toLocaleString('id-ID')}</span><span className="block text-[10px] text-amber-700">Biaya transaksi Rp {fee.toLocaleString('id-ID')}</span>{Number(payment.affiliate_commission_minor || 0) > 0 && <span className="block text-[10px] text-purple-700">Komisi affiliate Rp {Number(payment.affiliate_commission_minor).toLocaleString('id-ID')}</span>}</td><td className="p-2"><span className={`px-2 py-1 rounded-full font-black ${payment.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : payment.status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'}`}>{payment.status}</span><span className="block text-[10px] text-slate-400">{payment.paid_at ? `paid ${new Date(payment.paid_at).toLocaleString('id-ID')}` : 'menunggu webhook'}</span></td><td className="p-2 text-slate-500">{new Date(payment.created_at).toLocaleString('id-ID')}</td></tr>; })}</tbody>
                      </table>
                    </div>
                  )}
                  {/* Summary Metric Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Transaksi</span>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-slate-900">
                        {payments.length} <span className="text-xs font-bold text-slate-400">Invoice</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Riwayat transfer yayasan & QRIS</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Menunggu Verifikasi</span>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-amber-600">
                        {registrationStats.pendingPaymentsCount} <span className="text-xs font-bold text-slate-400">Transfer</span>
                      </div>
                      <span className="text-[11px] text-amber-700 font-bold block">Perlu dicek di mutasi rekening</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Pembayaran Berhasil</span>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-emerald-600">
                        {payments.filter((p) => p.status === 'success').length} <span className="text-xs font-bold text-slate-400">Sukses</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">PRO aktif & komisi tercatat</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Ditolak / Fiktif</span>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-rose-600">
                        {payments.filter((p) => p.status === 'failed').length} <span className="text-xs font-bold text-slate-400">Gagal</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Struk palsu atau dana belum masuk</span>
                    </div>
                  </div>

                  {/* Filter & Search Bar */}
                  <div className="bg-white border border-slate-200 rounded-3xl p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
                    <div className="relative flex-1">
                      <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Cari invoice, user, email, no. telepon, pengirim, nominal, atau referral..."
                        value={paymentSearchQuery}
                        onChange={(e) => setPaymentSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-cyan-500"
                      />
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      <select
                        value={paymentStatusFilter}
                        onChange={(e) => setPaymentStatusFilter(e.target.value as any)}
                        className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
                      >
                        <option value="all">Semua Status Invoice</option>
                        <option value="pending">⏳ Menunggu Verifikasi</option>
                        <option value="success">✅ Pembayaran Sukses</option>
                        <option value="failed">❌ Ditolak / Gagal</option>
                      </select>

                      <button
                        onClick={handleExportPaymentsCsv}
                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 transition-all active:scale-95"
                        title="Unduh seluruh riwayat transaksi pembayaran ke format CSV Excel"
                      >
                        <FileSpreadsheet size={14} />
                        <span>Unduh CSV</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-xs">
                    <div>
                      <p className="font-black text-indigo-900">Checklist verifikasi transaksi</p>
                      <p className="text-indigo-700">Arsip bulk hanya memproses transaksi yang sudah ditandai diperiksa. Pembatalan bulk hanya untuk transfer manual pending; transaksi Midtrans mengikuti webhook resmi. Data diarsipkan secara soft-delete agar audit tetap utuh.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={!selectedPaymentIds.length} onClick={() => void handleBulkPaymentAction('cancel')} className="rounded-xl border border-rose-200 bg-white px-3 py-2 font-black text-rose-700 disabled:opacity-40">Batalkan terpilih</button>
                      <button type="button" disabled={!selectedPaymentIds.length} onClick={() => void handleBulkPaymentAction('archive')} className="rounded-xl bg-slate-800 px-3 py-2 font-black text-white disabled:opacity-40">Arsipkan terpilih</button>
                    </div>
                  </div>

                  {/* Payment Transactions Table */}
                  <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                            <th className="p-3.5 pl-4"><input type="checkbox" aria-label="Pilih semua pembayaran" checked={filteredPayments.length > 0 && filteredPayments.every((p) => selectedPaymentIds.includes(p.id))} onChange={(e) => setSelectedPaymentIds(e.target.checked ? Array.from(new Set([...selectedPaymentIds, ...filteredPayments.map((p) => p.id)])) : selectedPaymentIds.filter((id) => !filteredPayments.some((p) => p.id === id)))} /> <span className="ml-2">No. Invoice & Tanggal</span></th>
                            <th className="p-3.5">Paket & Nominal</th>
                            <th className="p-3.5">Metode & Rekening Tujuan</th>
                            <th className="p-3.5">Pengirim Struk</th>
                            <th className="p-3.5">Status Pembayaran</th>
                            <th className="p-3.5">Pemeriksaan Bukti</th>
                            <th className="p-3.5 pr-4 text-right">Aksi Verifikasi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredPayments.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-8 text-center text-slate-400">
                                <CreditCard size={28} className="mx-auto mb-2 text-slate-300" />
                                <p className="font-bold">Tidak ada transaksi yang cocok dengan filter pencarian.</p>
                              </td>
                            </tr>
                          ) : (
                            filteredPayments.map((p) => {
                              return (
                                <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                                  {/* Invoice */}
                                  <td className="p-3.5 pl-4 font-mono font-bold text-slate-900">
                                    <div>
                                      <input type="checkbox" aria-label={`Pilih ${p.invoiceNumber}`} checked={selectedPaymentIds.includes(p.id)} onChange={(e) => setSelectedPaymentIds((current) => e.target.checked ? Array.from(new Set([...current, p.id])) : current.filter((id) => id !== p.id))} className="mr-2" />
                                      <span>{p.invoiceNumber}</span>
                                      <span className="text-[10px] text-slate-500 font-sans block">
                                        {new Date(p.createdAt).toLocaleDateString('id-ID', {
                                          day: 'numeric',
                                          month: 'short',
                                          year: 'numeric',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Paket & Nominal */}
                                  <td className="p-3.5">
                                    <div>
                                      <span className="font-bold text-slate-800 block">{p.planName}</span>
                                      <span className="font-mono font-black text-emerald-700 text-xs">
                                        Rp {p.amountIdr.toLocaleString('id-ID')}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Metode & Rekening */}
                                  <td className="p-3.5">
                                    <span className="font-semibold text-slate-700 block">{p.paymentMethod === 'admin_manual' ? 'Hibah akses admin lama' : p.paymentMethod}</span>
                                    <span className="text-[10px] text-slate-500">
                                      {p.paymentMethod === 'admin_manual' ? 'Bukan bukti kas masuk' : p.transferBankName || 'Menunggu provider'}
                                    </span>
                                  </td>

                                  {/* Pengirim */}
                                  <td className="p-3.5">
                                    <div>
                                      <span className="font-bold text-slate-900 block">
                                        {p.paymentMethodDetails?.toLowerCase().includes('simulasi') || p.userName?.toLowerCase().includes('simulasi')
                                          ? 'SIMULASI — bukan pembayaran nyata'
                                          : p.senderAccountName || 'Belum diisi oleh pengguna'}
                                      </span>
                                      <span className="text-[10px] text-slate-500 font-mono">
                                        {p.senderBankName ? `${p.senderBankName}` : ''} {p.senderAccountNumber ? `• ${p.senderAccountNumber}` : ''}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Status */}
                                  <td className="p-3.5">
                                    <span
                                      className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase inline-flex items-center gap-1 ${
                                        p.status === 'success'
                                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                          : p.status === 'pending'
                                          ? 'bg-amber-100 text-amber-900 border border-amber-300 animate-pulse'
                                          : 'bg-rose-100 text-rose-900 border border-rose-300'
                                      }`}
                                    >
                                      {p.paymentMethod === 'admin_manual'
                                        ? 'HIBAH ADMIN LAMA'
                                        : p.status === 'success'
                                        ? '✅ SUKSES'
                                        : p.status === 'pending'
                                        ? '⏳ MENUNGGU VERIFIKASI'
                                        : '❌ DITOLAK'}
                                    </span>
                                  </td>

                                  {/* Pemeriksaan bukti */}
                                  <td className="p-3.5">
                                    <span className="text-[10px] text-slate-500">Tidak dinilai otomatis</span>
                                  </td>

                                  {/* Aksi Verifikasi */}
                                  <td className="p-3.5 text-right pr-4">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {/* Inspeksi Struk */}
                                      <button
                                        onClick={() => {
                                          setInspectingPayment(p);
                                          setEvidenceRrnInput(p.transferRrn || '');
                                          setEvidenceHashInput(p.transferProofHash || '');
                                          setEvidenceUrlInput(p.transferProofUrl || '');
                                          setReceiptZoom(1);
                                          setReceiptRotation(0);
                                        }}
                                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                        title="Lihat bukti yang tercatat"
                                      >
                                        <Eye size={13} />
                                        <span>Periksa</span>
                                      </button>

                                      {/* Cetak Kwitansi Resmi jika Sukses */}
                                      {p.status === 'success' && p.paymentMethod !== 'admin_manual' && (
                                        <button
                                          onClick={() => setReceiptModalPayment(p)}
                                          className="px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                                          title="Cetak Kwitansi Pembayaran Resmi (Lunas)"
                                        >
                                          <Printer size={13} />
                                          <span>Kwitansi</span>
                                        </button>
                                      )}

                                      {/* Quick Verify */}
                                      <button
                                        onClick={() => void handleReviewReceipt(p.id)}
                                        disabled={!!p.receiptReviewedAt}
                                        className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold disabled:opacity-50 cursor-pointer"
                                        title="Tandai bukti sudah diperiksa"
                                      >
                                        {p.receiptReviewedAt ? '✓ Diperiksa' : 'Tandai diperiksa'}
                                      </button>
                                      {p.status === 'pending' && <span className="text-xs text-amber-800">Menunggu konfirmasi provider pembayaran</span>}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 3: DETEKSI TRANSFER PALSU & CEK MUTASI BANK           */}
              {/* ======================================================== */}
              {activeTab === 'fraud_detection' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Warning Header */}
                  <div className="bg-gradient-to-r from-rose-900 to-rose-950 text-white p-5 rounded-3xl border border-rose-800 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-400 shrink-0">
                        <ShieldAlert size={28} />
                      </div>
                      <div>
                        <h4 className="text-base font-black font-heading text-white">
                          Peringatan Pola Transaksi dan Akun
                        </h4>
                        <p className="text-xs text-rose-200 mt-0.5">
                          Peringatan berbasis pola transaksi yang tercatat di aplikasi. Bukti transfer tetap perlu diverifikasi melalui provider atau rekening bank.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-stretch md:self-auto">
                      <span className="px-3 py-1.5 rounded-xl bg-rose-500/20 text-rose-200 text-xs font-bold border border-rose-400/30">
                        Pemeriksaan pola transaksi
                      </span>
                    </div>
                  </div>

                  {/* SISTEM PERINGATAN OTOMATIS POLA TRANSAKSI MENCURIGAKAN WIDGET */}
                  <div className="bg-white border-2 border-rose-200 rounded-3xl p-5 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-rose-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                          <h5 className="font-black text-slate-900 text-sm flex items-center gap-2">
                            <AlertTriangle size={17} className="text-rose-600" />
                            <span>Pusat Peringatan Otomatis Pola Transaksi & Pendaftaran ({suspiciousAlerts.length} Aktif)</span>
                          </h5>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Sistem otomatis memindai pola pendaftaran massal dari IP yang sama dan bukti transfer yang diunggah berulang kali
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setShowAlertsModal(true)}
                          className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer flex items-center gap-1.5"
                        >
                          <ShieldAlert size={14} />
                          <span>Buka Modal Investigasi</span>
                        </button>
                        <button
                          onClick={() => {
                            const testAlert = StorageService.simulateSuspiciousPattern('rapid_ip');
                            refreshData();
                            showToast(`Simulasi Pola Ditambahkan: ${testAlert.title}`);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer border border-slate-300"
                          style={{ display: import.meta.env.DEV ? undefined : 'none' }}
                        >
                          + Tes Pola IP
                        </button>
                      </div>
                    </div>

                    {/* Alerts List */}
                    {suspiciousAlerts.length === 0 ? (
                      <div className="p-6 bg-emerald-50 rounded-2xl border border-emerald-200 text-center space-y-1">
                        <CheckCircle size={28} className="text-emerald-600 mx-auto" />
                        <h6 className="text-xs font-bold text-emerald-950">
                          Tidak Ada Pola Mencurigakan Terdeteksi
                        </h6>
                        <p className="text-[11px] text-emerald-700">
                          Semua pendaftaran akun dan bukti transfer yang diunggah berada dalam ambang batas normal.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {suspiciousAlerts.map((alert) => (
                          <div
                            key={alert.id}
                            className={`p-4 rounded-2xl border space-y-3 transition-all ${
                              alert.severity === 'critical'
                                ? 'bg-rose-50/70 border-rose-300'
                                : 'bg-amber-50/70 border-amber-300'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${
                                  alert.severity === 'critical'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-amber-600 text-white'
                                }`}>
                                  {alert.severity === 'critical' ? '🚨 KRITIS' : '⚠️ PERINGATAN'}
                                </span>
                                <span className="text-[10px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                                  {alert.type === 'rapid_registrations_same_ip' ? 'Pendaftaran Masal IP Sama' : 'Bukti Transfer Berulang'}
                                </span>
                                <h6 className="font-extrabold text-xs text-slate-900">
                                  {alert.title}
                                </h6>
                              </div>
                              <span className="text-[10px] text-slate-500">
                                {new Date(alert.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                              </span>
                            </div>

                            <p className="text-xs text-slate-700 font-medium">
                              {alert.description}
                            </p>

                            {/* Indicators bullet points */}
                            <div className="bg-white/80 p-3 rounded-xl border border-slate-200/60 space-y-1 text-xs">
                              <span className="font-bold text-[11px] text-slate-600 uppercase block tracking-wider">
                                Indikator Pola Terdeteksi:
                              </span>
                              {alert.indicators.map((ind, i) => (
                                <div key={i} className="flex items-start gap-1.5 text-slate-700 text-[11px]">
                                  <span className="text-rose-500 font-bold shrink-0">•</span>
                                  <span>{ind}</span>
                                </div>
                              ))}
                            </div>

                            {/* Action Buttons */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
                              <span className="text-[10px] text-slate-500 italic">
                                Rekomendasi: {alert.recommendedAction}
                              </span>

                              <div className="flex items-center gap-2">
                                {alert.type === 'rapid_registrations_same_ip' && alert.affectedUserIds && (
                                  <button
                                    onClick={() => void handleSuspendServerAlert(alert)}
                                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs cursor-pointer shadow-xs transition-all active:scale-95 flex items-center gap-1"
                                  >
                                    <UserX size={12} />
                                    <span>Suspend Semua Akun ({alert.affectedUserIds.length})</span>
                                  </button>
                                )}

                                {alert.type === 'duplicate_transfer_proof' && alert.affectedTransactionIds && (
                                  <button
                                    onClick={() => void handleResolveServerPaymentAlert(alert)}
                                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs cursor-pointer shadow-xs transition-all active:scale-95 flex items-center gap-1"
                                  >
                                    <XCircle size={12} />
                                    <span>Tandai Semua Transfer Palsu</span>
                                  </button>
                                )}

                                <button
                                  onClick={() => {
                                    void adminRequest(`/api/admin/alerts/${encodeURIComponent(alert.id)}`, { method: 'POST', body: JSON.stringify({ state: 'dismissed' }) }).then(() => { refreshData(); showToast('Peringatan diarsipkan di server.'); }).catch((error: any) => showToast(error.message || 'Peringatan gagal diarsipkan.'));
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
                                >
                                  Arsipkan
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    Belum ada integrasi mutasi bank atau pemeriksaan keaslian gambar. Peringatan di atas hanya menunjukkan pola dari data aplikasi; jangan gunakan sebagai keputusan bahwa suatu struk palsu.
                  </div>

                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 4: KEAMANAN AKUN, RESET PASSWORD & SUSPEND (REQ 4)    */}
              {/* ======================================================== */}
              {activeTab === 'security_passwords' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Security Header Banner */}
                  <div className="bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 text-white p-5 rounded-3xl border border-indigo-800 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-400 shrink-0">
                        <KeyRound size={28} />
                      </div>
                      <div>
                        <h4 className="text-base font-black font-heading text-white">
                          Pusat Keamanan Akun & Manajemen Kredensial Pengguna
                        </h4>
                        <p className="text-xs text-indigo-200 mt-0.5">
                          Reset password manual, pemantauan riwayat login terakhir (IP/Perangkat), serta penonaktifan akun mencurigakan
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-xl bg-indigo-500/20 text-indigo-200 text-xs font-bold border border-indigo-400/30">
                        Fitur Keamanan Terintegrasi 🛡️
                      </span>
                    </div>
                  </div>

                  {/* SUB-MODUL 1: FORM GANTI PASSWORD USER MANUAL (REQUIREMENT 4) */}
                  <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-5">
                    <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                      <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                        <Edit3 size={20} />
                      </div>
                      <div>
                        <h5 className="text-sm font-black font-heading text-[#164C68]">
                          1. Form Reset Password Pengguna Secara Manual
                        </h5>
                        <p className="text-xs text-slate-500">
                          Pilih akun wali santri untuk mereset kata sandi melalui Clerk. Catat alasannya untuk jejak audit.
                        </p>
                      </div>
                    </div>

                    {/* Step 1: Pilih Pengguna */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block">
                          Pilih Akun Santri / Orang Tua Target:
                        </label>
                        <select
                          value={passwordTargetUserId}
                          onChange={(e) => {
                            const selectedId = e.target.value;
                            setPasswordTargetUserId(selectedId);
                            const found = users.find((u) => u.id === selectedId);
                            if (found) {
                              setPasswordModalUser(found);
                              setNewPasswordInput('');
                              setPasswordNotesInput('');
                            }
                          }}
                          className="w-full p-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                        >
                          <option value="">-- Pilih Akun dari Daftar ({users.length} Akun) --</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.parentName} ({u.email}) - {u.accountStatus === 'suspended' ? '[⛔ SUSPENDED]' : '[AKTIF]'}
                            </option>
                          ))}
                        </select>
                      </div>

                      {passwordModalUser && (
                        <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-2xl text-xs space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Nama Wali:</span>
                            <strong className="text-slate-900">{passwordModalUser.parentName}</strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Email:</span>
                            <span className="font-mono text-slate-700">{passwordModalUser.email}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">WhatsApp:</span>
                            <span className="font-bold text-emerald-700">{passwordModalUser.whatsapp || 'Tidak ada nomor'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Status Akun:</span>
                            <span className={`font-black text-[10px] px-2 py-0.5 rounded ${
                              passwordModalUser.accountStatus === 'suspended' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {passwordModalUser.accountStatus === 'suspended' ? '⛔ SUSPENDED' : '🟢 AKTIF'}
                            </span>
                          </div>
                          <div className="flex justify-between pt-1 border-t border-indigo-200">
                            <span className="text-indigo-800 font-bold">Password saat ini:</span>
                            <span className="font-mono font-black text-indigo-900 bg-white px-2 py-0.5 rounded border border-indigo-300">
                              Tidak dapat dilihat oleh admin
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Step 2: Form Ganti Password */}
                    {passwordModalUser && (
                      <form onSubmit={handleSaveUserPassword} className="space-y-4 pt-3 border-t border-slate-100">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-bold text-slate-700 block">
                                Password / PIN Baru:
                              </label>
                              <button
                                type="button"
                                onClick={generateRandomPassword}
                                className="text-[11px] font-black text-indigo-600 hover:text-indigo-800 cursor-pointer flex items-center gap-1"
                              >
                                ⚡ Generate Acak Kuat
                              </button>
                            </div>
                            <div className="relative">
                              <input
                                type={showPasswordText ? 'text' : 'password'}
                                placeholder="Minimal 8 karakter"
                                value={newPasswordInput}
                                onChange={(e) => setNewPasswordInput(e.target.value)}
                                className="w-full p-3 bg-white border border-slate-300 rounded-2xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:border-indigo-500 pr-10"
                                required
                              />
                              <button
                                type="button"
                                onClick={() => setShowPasswordText(!showPasswordText)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                              >
                                {showPasswordText ? <EyeOff size={16} /> : <Eye size={16} />}
                              </button>
                            </div>

                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 block">
                              Catatan Alasan Perubahan Admin:
                            </label>
                            <input
                              type="text"
                              placeholder="Cth: Permintaan wali santri via WhatsApp, lupa sandi, dsb..."
                              value={passwordNotesInput}
                              onChange={(e) => setPasswordNotesInput(e.target.value)}
                              className="w-full p-3 bg-white border border-slate-300 rounded-2xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                            />
                            <span className="text-[10px] text-slate-400">
                              Catatan akan otomatis dicatat dalam Log Audit Admin.
                            </span>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                          <div className="flex items-center gap-2">
                            {newPasswordInput && (
                              <button
                                type="button"
                                onClick={() => copyToClipboard(`Email: ${passwordModalUser.email}\nPassword Baru: ${newPasswordInput}`, 'new-pass')}
                                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                {copiedText === 'new-pass' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                <span>Salin Kredensial</span>
                              </button>
                            )}

                            {passwordModalUser.whatsapp && newPasswordInput && (
                              <a
                                href={`https://wa.me/${passwordModalUser.whatsapp.replace(/^0/, '62')}?text=${encodeURIComponent(
                                  `Assalamu'alaikum ${passwordModalUser.parentName},\n\nPassword/PIN akun Cahaya Tahfiz ananda telah berhasil direset oleh Admin Yayasan.\n\n📧 Email: ${passwordModalUser.email}\n🔑 Password/PIN Baru: ${newPasswordInput}\n\nSilakan login kembali di aplikasi Cahaya Tahfiz. Jazakumullahu khairan.`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Send size={14} />
                                <span>Kirim via WhatsApp ➔</span>
                              </a>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setPasswordModalUser(null);
                                setPasswordTargetUserId('');
                              }}
                              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="submit"
                              className="px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-black text-xs cursor-pointer shadow-md transition-all active:scale-95"
                            >
                              Simpan & Terapkan Password Baru
                            </button>
                          </div>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* SUB-MODUL 2: PEMANTAUAN RIWAYAT LOGIN TERAKHIR & PERANGKAT (REQUIREMENT 4) */}
                  {passwordModalUser && (
                    <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <Laptop size={18} className="text-cyan-600" />
                          <h5 className="text-sm font-black font-heading text-slate-900">
                            2. Riwayat Login Terakhir & Informasi Perangkat ({passwordModalUser.parentName})
                          </h5>
                        </div>
                        <span className="text-xs text-slate-500 font-mono">
                          ID: {passwordModalUser.id}
                        </span>
                      </div>

                      {/* Login History List */}
                      <div className="space-y-2.5">
                        {(() => {
                          const logs: UserLoginRecord[] = passwordModalUser.loginHistory || [];

                          return logs.map((log) => (
                            <div
                              key={log.id}
                              className={`p-3.5 rounded-2xl border text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                                log.isSuspicious
                                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                                  : 'bg-slate-50 border-slate-200 text-slate-800'
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-slate-900">{log.ipAddress}</span>
                                  {log.isSuspicious ? (
                                    <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-black text-[10px] flex items-center gap-1">
                                      <AlertTriangle size={11} />
                                      <span>IP MENCURIGAKAN / TOR PROXY</span>
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                      {log.status === 'success' ? 'LOGIN SUKSES' : 'SALAH PIN/SANDI'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-slate-600 flex items-center gap-2 text-[11px]">
                                  <span>{log.device}</span>
                                  <span>•</span>
                                  <span>{log.location}</span>
                                </div>
                              </div>

                              <div className="text-right text-[11px] text-slate-500 shrink-0">
                                <span>{new Date(log.timestamp).toLocaleString('id-ID')}</span>
                              </div>
                            </div>
                          ));
                        })()}
                      </div>

                      {/* Kontrol Suspend Langsung untuk Akun Terpilih */}
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                        <div>
                          <span className="text-xs font-bold text-slate-800 block">
                            Kontrol Status Keamanan Akun:
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {passwordModalUser.accountStatus === 'suspended'
                              ? `Akun saat ini DINONAKTIFKAN. Alasan: ${passwordModalUser.suspendedReason || '-'}`
                              : 'Akun saat ini berstatus aktif normal.'}
                          </span>
                        </div>

                        {passwordModalUser.accountStatus === 'suspended' ? (
                          <button
                            onClick={() => handleReactivateUser(passwordModalUser)}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs cursor-pointer shadow-xs flex items-center gap-1.5"
                          >
                            <UserCheck size={14} />
                            <span>Aktifkan Kembali Akun</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setSuspendTargetUser(passwordModalUser);
                              setSuspendReasonInput('Aktivitas login mencurigakan atau indikasi pelanggaran');
                            }}
                            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs cursor-pointer shadow-xs flex items-center gap-1.5"
                          >
                            <UserX size={14} />
                            <span>Nonaktifkan Akun Ini (Suspend)</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* SUB-MODUL 3: TABEL MONITORING KEAMANAN SELURUH PENGGUNA (REQUIREMENT 4) */}
                  <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <h5 className="font-black text-slate-900 text-sm flex items-center gap-2">
                          <Shield size={16} className="text-indigo-600" />
                          <span>3. Tabel Monitoring Keamanan & Status Seluruh Pengguna</span>
                        </h5>
                        <p className="text-xs text-slate-500">
                          Memantau riwayat login terakhir dan menonaktifkan akun mencurigakan secara terpusat
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setSecurityFilterTab('all')}
                          className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer ${
                            securityFilterTab === 'all' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Semua ({users.length})
                        </button>
                        <button
                          onClick={() => setSecurityFilterTab('suspended_only')}
                          className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer ${
                            securityFilterTab === 'suspended_only' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Suspended ({registrationStats.suspendedUsers})
                        </button>
                        <button
                          onClick={() => setSecurityFilterTab('suspicious_only')}
                          className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer ${
                            securityFilterTab === 'suspicious_only' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Login Berisiko ⚠️
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                            <th className="p-3 pl-3">Pengguna / Wali</th>
                            <th className="p-3">Status Akun</th>
                            <th className="p-3">Login Terakhir (IP & Lokasi)</th>
                            <th className="p-3">Perangkat / Browser</th>
                            <th className="p-3">Waktu Login</th>
                            <th className="p-3 text-right pr-3">Aksi Keamanan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {users
                            .filter((u) => {
                              if (securityFilterTab === 'suspended_only') return u.accountStatus === 'suspended';
                              if (securityFilterTab === 'suspicious_only') {
                                const logs = u.loginHistory || [];
                                return logs.some((l) => l.isSuspicious);
                              }
                              return true;
                            })
                            .map((u) => {
                              const logs = u.loginHistory || [];
                              const latest = logs[0];
                              const isSuspended = u.accountStatus === 'suspended';

                              return (
                                <tr key={u.id} className={`hover:bg-slate-50/70 ${isSuspended ? 'bg-rose-50/40' : ''}`}>
                                  <td className="p-3 pl-3">
                                    <strong className="text-slate-900 block">{u.parentName}</strong>
                                    <span className="text-[10px] text-slate-500 font-mono">{u.email}</span>
                                  </td>

                                  <td className="p-3">
                                    {isSuspended ? (
                                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-black text-[10px] border border-rose-300">
                                        ⛔ SUSPENDED
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                        🟢 AKTIF
                                      </span>
                                    )}
                                  </td>

                                  <td className="p-3">
                                    {latest ? (
                                      <div>
                                        <div className="flex items-center gap-1">
                                          <span className="font-mono font-bold text-slate-800">{latest.ipAddress}</span>
                                          {latest.isSuspicious && (
                                            <span className="px-1 py-0.2 rounded bg-rose-600 text-white text-[9px] font-black">
                                              PROXY
                                            </span>
                                          )}
                                        </div>
                                        <span className="text-[10px] text-slate-500">{latest.location}</span>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">-</span>
                                    )}
                                  </td>

                                  <td className="p-3 text-slate-600 text-[11px]">
                                    {latest ? latest.device : '-'}
                                  </td>

                                  <td className="p-3 text-slate-500 text-[11px]">
                                    {latest ? new Date(latest.timestamp).toLocaleString('id-ID') : '-'}
                                  </td>

                                  <td className="p-3 text-right pr-3">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        onClick={() => {
                                          setPasswordTargetUserId(u.id);
                                          setPasswordModalUser(u);
                                          setNewPasswordInput('');
                                          setPasswordNotesInput('');
                                        }}
                                        className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold border border-indigo-200 cursor-pointer"
                                      >
                                        Ganti Sandi
                                      </button>

                                      {isSuspended ? (
                                        <button
                                          onClick={() => handleReactivateUser(u)}
                                          className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
                                        >
                                          Aktifkan
                                        </button>
                                      ) : (
                                        <button
                                          onClick={() => {
                                            setSuspendTargetUser(u);
                                            setSuspendReasonInput('Aktivitas mencurigakan atau pengamanan akun');
                                          }}
                                          className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold border border-rose-200 cursor-pointer"
                                        >
                                          Suspend
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 5: SUBSCRIPTION AKTIF                                */}
              {/* ======================================================== */}
              {activeTab === 'active_subscriptions' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  {/* Top Stats Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Aktif</span>
                      <div className="text-2xl font-black font-heading text-amber-600">
                        {activeSubscriptions.length} <span className="text-xs font-bold text-slate-400">Santri PRO</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Semua paket langganan</span>
                    </div>

                    <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Paket 1 Tahun</span>
                      <div className="text-2xl font-black font-heading text-emerald-600">
                        {activeSubscriptions.filter((s) => s.planName === '1_year').length}
                      </div>
                      <span className="text-[11px] text-slate-500 block">Komitmen tahunan santri</span>
                    </div>

                    <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Paket Bulanan</span>
                      <div className="text-2xl font-black font-heading text-sky-600">
                        {activeSubscriptions.filter((s) => ['1_month', '3_months'].includes(s.planName)).length}
                      </div>
                      <span className="text-[11px] text-slate-500 block">Langganan bulanan aktif</span>
                    </div>

                    <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Wakaf Lifetime</span>
                      <div className="text-2xl font-black font-heading text-purple-600">
                        {activeSubscriptions.filter((s) => s.isLifetime).length}
                      </div>
                      <span className="text-[11px] text-slate-500 block">Seumur hidup aktif</span>
                    </div>
                  </div>

                  {/* Filter & Search Bar */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
                    <div className="relative flex-1">
                      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Cari user berbayar, email, atau nomor invoice..."
                        value={subSearchQuery}
                        onChange={(e) => setSubSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#08B9EF]"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                      {[
                        { id: 'all', label: 'Semua Paket' },
                        { id: 'yearly', label: '1 Tahun' },
                        { id: 'monthly', label: 'Bulanan' },
                        { id: 'lifetime', label: 'Wakaf Lifetime' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setSubscriptionFilter(f.id as any)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                            subscriptionFilter === f.id
                              ? 'bg-[#164C68] text-white shadow-2xs'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Table Active Subscriptions */}
                  <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                            <th className="p-3.5 pl-4">No. Invoice</th>
                            <th className="p-3.5">Nama Orang Tua & Santri</th>
                            <th className="p-3.5">Paket Langganan</th>
                            <th className="p-3.5">Nominal</th>
                            <th className="p-3.5">Masa Berlaku</th>
                            <th className="p-3.5">Metode Bayar</th>
                            <th className="p-3.5 pr-4 text-right">Referral</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredActiveSubscriptions.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-8 text-center text-slate-400">
                                Tidak ada data subscription aktif yang sesuai filter.
                              </td>
                            </tr>
                          ) : (
                            filteredActiveSubscriptions.map((sub) => (
                              <tr key={sub.id} className="hover:bg-slate-50/70 transition-colors">
                                <td className="p-3.5 pl-4 font-mono font-bold text-slate-900">{sub.invoiceNumber}</td>
                                <td className="p-3.5">
                                  <span className="font-black text-slate-900 block">{sub.userName}</span>
                                  <span className="text-[10px] text-slate-500 block">{sub.userEmail}</span>
                                </td>
                                <td className="p-3.5 font-bold text-slate-800">
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black border border-amber-300">
                                    {sub.planName}
                                  </span>
                                </td>
                                <td className="p-3.5 font-mono font-bold text-emerald-700">
                                  Rp {sub.amountIdr.toLocaleString('id-ID')}
                                </td>
                                <td className="p-3.5 text-slate-700 font-bold">
                                  {sub.isLifetime ? 'Seumur Hidup' : sub.expiryDate}
                                </td>
                                <td className="p-3.5 text-slate-600 text-[11px]">{sub.paymentMethod}</td>
                                <td className="p-3.5 pr-4 text-right">
                                  {sub.referralCode ? (
                                    <span className="font-mono text-[10px] bg-purple-50 text-purple-700 font-black px-2 py-0.5 rounded border border-purple-200">
                                      {sub.referralCode}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 text-[10px]">-</span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 6: STATISTIK AFILIASI SAHABAT SYIAR & RECHARTS       */}
              {/* ======================================================== */}
              {activeTab === 'affiliate_stats' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Cards Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Mitra Terdaftar</span>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-purple-700">
                        {affiliateStats.activePartnersCount} <span className="text-xs font-bold text-slate-400">Mitra</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Sahabat Syiar Cahaya Tahfiz</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Santri Terkonversi</span>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-emerald-600">
                        {affiliateStats.recruitedStudentsCount} <span className="text-xs font-bold text-slate-400">Santri</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block">Total transaksi via kode referral</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Komisi (10%)</span>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-slate-900">
                        Rp {affiliateStats.totalEarnings.toLocaleString('id-ID')}
                      </div>
                      <span className="text-[11px] text-slate-500 block">Hak syiar mitra terkumpul</span>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Komisi Belum Cair</span>
                      <div className="text-2xl sm:text-3xl font-black font-heading text-amber-600">
                        Rp {affiliateStats.pendingBalance.toLocaleString('id-ID')}
                      </div>
                      <span className="text-[11px] text-amber-700 font-bold block">Menunggu verifikasi transfer</span>
                    </div>
                  </div>

                  {/* Mitra Afiliasi Table */}
                  <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs space-y-3 p-5">
                    <h5 className="font-black text-slate-900 text-sm">
                      Daftar Mitra Sahabat Syiar & Tautan Natural Masing-Masing:
                    </h5>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                            <th className="p-3 pl-3">Mitra & Kontak</th>
                            <th className="p-3">Kode Referral</th>
                            <th className="p-3">Tautan Natural</th>
                            <th className="p-3">Rekening Bank Pencairan</th>
                            <th className="p-3">Rekrutan Santri</th>
                            <th className="p-3 pr-3 text-right">Saldo Komisi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {affiliateStats.partners.map(({ user, referralsCount, commissionAmount }) => {
                            const naturalUrl = StorageService.getAffiliateShareUrl(user);
                            return (
                              <tr key={user.id} className="hover:bg-slate-50/70">
                                <td className="p-3 pl-3">
                                  <strong className="text-slate-900 block">{user.parentName}</strong>
                                  <span className="text-[10px] text-slate-500">{user.email}</span>
                                </td>
                                <td className="p-3">
                                  <span className="font-mono font-black text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                                    {user.affiliateCode}
                                  </span>
                                </td>
                                <td className="p-3">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-[11px] text-slate-600 truncate max-w-[150px]">
                                      {naturalUrl.replace('https://', '')}
                                    </span>
                                    <button type="button" onClick={() => handleOpenCustomLinkEditor(user)} className="rounded-lg bg-purple-100 px-2 py-1 text-[10px] font-bold text-purple-800">Ubah tautan</button>
                                  </div>
                                </td>
                                <td className="p-3">
                                  {user.affiliateBankDetails ? (
                                    <div className="text-[11px]">
                                      <strong className="text-slate-800 block">{user.affiliateBankDetails.bankName}</strong>
                                      <span className="font-mono text-slate-600">
                                        {user.affiliateBankDetails.accountNumber} ({user.affiliateBankDetails.accountHolder})
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">Belum diisi</span>
                                  )}
                                </td>
                                <td className="p-3 font-bold text-slate-800">
                                  {referralsCount} Santri
                                </td>
                                <td className="p-3 pr-3 text-right font-mono font-black text-emerald-700">
                                  Rp {commissionAmount.toLocaleString('id-ID')}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs space-y-3 p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h5 className="font-black text-slate-900 text-sm">Permintaan pencairan affiliate</h5>
                        <p className="text-[11px] text-slate-500">Sumber Neon; proses manual dicatat ke audit log.</p>
                      </div>
                      <button type="button" onClick={() => void loadNeonAdminData()} className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-black hover:bg-slate-200 cursor-pointer">Refresh</button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead><tr className="text-slate-500 border-b border-slate-100"><th className="p-2">Mitra</th><th className="p-2">Nominal</th><th className="p-2">Rekening</th><th className="p-2">Status</th><th className="p-2">Aksi</th></tr></thead>
                        <tbody>{affiliatePayouts.length === 0 ? <tr><td colSpan={5} className="p-4 text-center text-slate-400">Belum ada permintaan payout server.</td></tr> : affiliatePayouts.map((payout) => <tr key={payout.id} className="border-b border-slate-50"><td className="p-2"><strong className="block">{payout.display_name || payout.email || '-'}</strong><span className="font-mono text-[10px] text-purple-700">{payout.code || '-'}</span></td><td className="p-2 font-black">Rp {Number(payout.amount_minor).toLocaleString('id-ID')}</td><td className="p-2"><strong>{payout.bank_name}</strong><span className="block font-mono">{payout.account_number}</span><span className="block text-[10px]">{payout.account_holder}</span></td><td className="p-2"><span className="px-2 py-1 rounded-full bg-slate-100 font-black">{payout.status}</span><span className="block text-[10px]">Provider: {payout.provider_status || 'not_sent'}</span><span className="block text-[10px] text-slate-500">{payout.payout_reference ? `Ref: ${payout.payout_reference}` : 'Belum dikirim ke provider'}</span></td><td className="p-2"><div className="flex flex-wrap gap-1">{(payout.status === 'requested' || payout.status === 'approved') && <>{midtransIrisConfigured && <button type="button" onClick={() => void dispatchAffiliatePayout(payout.id)} className="px-2 py-1 rounded-lg bg-cyan-100 text-cyan-800 font-black cursor-pointer">Kirim ke Midtrans Iris</button>}<button type="button" onClick={() => void processAffiliatePayout(payout.id, 'paid')} className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-black cursor-pointer">Tandai dibayar manual</button><button type="button" onClick={() => void processAffiliatePayout(payout.id, 'rejected')} className="px-2 py-1 rounded-lg bg-rose-100 text-rose-800 font-black cursor-pointer">Tolak</button></>}</div></td></tr>)}</tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 7: LOG AUDIT ADMIN                                   */}
              {/* ======================================================== */}
              {activeTab === 'audit_logs' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  {/* Filter & Search Bar */}
                  <div className="bg-white border border-slate-200 rounded-3xl p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
                    <div className="relative flex-1">
                      <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Cari deskripsi log, nama admin, target user, atau aksi..."
                        value={auditSearchQuery}
                        onChange={(e) => setAuditSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-cyan-500"
                      />
                    </div>

                    <select
                      value={auditActionFilter}
                      onChange={(e) => setAuditActionFilter(e.target.value)}
                      className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
                    >
                      <option value="all">Semua Jenis Aksi</option>
                      <option value="user_reset_password">🔑 Reset password pengguna</option>
                      <option value="user_suspend">⛔ Suspend akun</option>
                      <option value="user_reactivate">✅ Aktifkan kembali akun</option>
                      <option value="payment_verify">💰 Tandai transfer manual gagal</option>
                      <option value="assign_pro">👑 Hibah akses PRO admin</option>
                      <option value="revoke_pro">Cabut akses PRO</option>
                      <option value="user_role_change">Ubah role</option>
                      <option value="subscription_plan_price_changed">Ubah harga paket</option>
                    </select>
                  </div>

                  {/* Audit Logs List */}
                  <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs space-y-3">
                    <h5 className="font-black text-slate-900 text-sm flex items-center gap-2 border-b border-slate-100 pb-2">
                      <History size={16} className="text-cyan-600" />
                      <span>Rekaman Jejak Audit Aktivitas Administrator:</span>
                    </h5>

                    <div className="divide-y divide-slate-100">
                      {auditLogs
                        .filter((log) => {
                          const matchSearch =
                            !auditSearchQuery.trim() ||
                            log.description.toLowerCase().includes(auditSearchQuery.toLowerCase()) ||
                            log.adminName.toLowerCase().includes(auditSearchQuery.toLowerCase()) ||
                            (log.targetUserName && log.targetUserName.toLowerCase().includes(auditSearchQuery.toLowerCase()));

                          const matchAction = auditActionFilter === 'all' || log.action === auditActionFilter;
                          return matchSearch && matchAction;
                        })
                        .map((log) => (
                          <div key={log.id} className="py-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-900">{log.adminName}</span>
                                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                  log.action === 'user_reset_password'
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : log.action === 'user_suspend'
                                    ? 'bg-rose-100 text-rose-800'
                                    : log.action === 'user_reactivate'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : log.action === 'flag_fake_transfer'
                                    ? 'bg-rose-100 text-rose-800'
                                    : log.action === 'payment_verify'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}>
                                  {log.action.replace(/_/g, ' ')}
                                </span>
                                {log.targetUserName && (
                                  <span className="text-slate-500 font-medium">
                                    ➜ Target: <strong>{log.targetUserName}</strong>
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-700">{log.description}</p>
                              {(log.previousValue || log.newValue) && (
                                <div className="text-[10px] font-mono text-slate-500 flex items-center gap-2">
                                  {log.previousValue && <span>Semula: {log.previousValue}</span>}
                                  {log.previousValue && log.newValue && <span>➜</span>}
                                  {log.newValue && <span className="text-emerald-700 font-bold">Baru: {log.newValue}</span>}
                                </div>
                              )}
                            </div>

                            <span className="text-[11px] text-slate-400 font-mono shrink-0">
                              {new Date(log.timestamp).toLocaleString('id-ID')}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 8: BROADCAST PENGUMUMAN & PUSH NOTIFIKASI PENYEMANGAT */}
              {/* ======================================================== */}
              {activeTab === 'broadcast_announcements' && (
                <div className="animate-in fade-in duration-200">
                  <BroadcastManagerTab
                    onNotify={(msg) => {
                      setActionToast(msg);
                      setTimeout(() => setActionToast(null), 4000);
                      void loadNeonAdminData();
                    }}
                  />
                </div>
              )}

              {/* ======================================================== */}
              {/* TAB 9: LAPORAN DATA SANTRI & REKAP KEUANGAN              */}
              {/* ======================================================== */}
              {activeTab === 'reports_analytics' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Subtab Toggle Buttons */}
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setReportSubTab('santri')}
                        className={`px-4 py-2 rounded-2xl text-xs font-black flex items-center gap-2 cursor-pointer transition-all ${
                          reportSubTab === 'santri'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Award size={15} />
                        <span>Laporan Progres & Raport Santri ({filteredSantri.length})</span>
                      </button>
                      <button
                        onClick={() => setReportSubTab('keuangan')}
                        className={`px-4 py-2 rounded-2xl text-xs font-black flex items-center gap-2 cursor-pointer transition-all ${
                          reportSubTab === 'keuangan'
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <DollarSign size={15} />
                        <span>Laporan Keuangan & Rekap Omset</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {reportSubTab === 'santri' ? (
                        <button
                          onClick={handleExportSantriCsv}
                          className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all active:scale-95"
                        >
                          <FileSpreadsheet size={14} />
                          <span>Unduh CSV Santri</span>
                        </button>
                      ) : (
                        <button
                          onClick={handleExportPaymentsCsv}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all active:scale-95"
                        >
                          <FileSpreadsheet size={14} />
                          <span>Unduh CSV Keuangan</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {reportSubTab === 'santri' ? (
                    <div className="space-y-6">
                      {/* Santri Metric Overview Cards */}
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Santri Terdata</span>
                          <div className="text-2xl sm:text-3xl font-black font-heading text-blue-700">
                            {neonReport?.children?.total ?? allChildrenData.length} <span className="text-xs font-bold text-slate-400">Santri</span>
                          </div>
                          <span className="text-[11px] text-slate-500 block">Seluruh profil santri yang tercatat</span>
                        </div>

                        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Bintang Diraih</span>
                          <div className="text-2xl sm:text-3xl font-black font-heading text-amber-500">
                            {Number(neonReport?.children?.stars ?? allChildrenData.reduce((acc, c) => acc + (c.totalStars || 0), 0)).toLocaleString('id-ID')} <span className="text-xs font-bold text-slate-400">⭐</span>
                          </div>
                          <span className="text-[11px] text-slate-500 block">Reward hafalan & adab harian</span>
                        </div>

                        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">State Hafalan Tersimpan</span>
                          <div className="text-2xl sm:text-3xl font-black font-heading text-emerald-600">
                            {allChildrenData.reduce((acc, c) => acc + Number((c as any).serverMetrics?.mastery_state_count || 0), 0)} <span className="text-xs font-bold text-slate-400">State mastery server</span>
                          </div>
                          <span className="text-[11px] text-emerald-700 font-bold block">Status Mutqin santri</span>
                        </div>

                        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Ujian Tahfiz Lulus</span>
                          <div className="text-2xl sm:text-3xl font-black font-heading text-indigo-700">
                            {allChildrenData.reduce((acc, c) => acc + Number((c as any).serverMetrics?.passed_exam_count || 0), 0)} <span className="text-xs font-bold text-slate-400">Jadwal ujian lulus</span>
                          </div>
                          <span className="text-[11px] text-slate-500 block">Predikat Mumtaz & Jayyid</span>
                        </div>
                      </div>

                      {/* Filter & Search Bar Santri */}
                      <div className="bg-white border border-slate-200 rounded-3xl p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
                        <div className="relative flex-1">
                          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            placeholder="Cari santri berdasarkan nama..."
                            value={santriSearchQuery}
                            onChange={(e) => setSantriSearchQuery(e.target.value)}
                            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                          <select
                            value={santriLevelFilter}
                            onChange={(e) => setSantriLevelFilter(e.target.value as any)}
                            className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
                          >
                            <option value="all">Semua Jenjang Belajar</option>
                            <option value="pemula">Pemula (Iqra / Juz 30)</option>
                            <option value="menengah">Menengah (Tartil)</option>
                            <option value="mahir">Mahir (Hafizh Cilik)</option>
                          </select>

                          <select
                            value={santriProgressFilter}
                            onChange={(e) => setSantriProgressFilter(e.target.value as any)}
                            className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
                          >
                            <option value="all">Semua Status Progres</option>
                            <option value="has_memorized">🌟 Telah Memiliki Hafalan</option>
                            <option value="needs_review">⚠️ Butuh Murojaah (Ayat Lemah)</option>
                            <option value="has_passed_exam">🏆 Telah Lulus Ujian Tasmi'</option>
                          </select>
                        </div>
                      </div>

                      {/* Santri Progress Table */}
                      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                                <th className="p-3.5 pl-4">Santri & Jenjang</th>
                                <th className="p-3.5">Level & Bintang</th>
                                <th className="p-3.5">Hafalan Juz 30</th>
                                <th className="p-3.5">Ayat Lemah (Murojaah)</th>
                                <th className="p-3.5">Streak Kedisiplinan</th>
                                <th className="p-3.5">Ujian Terakhir</th>
                                <th className="p-3.5 pr-4 text-right">Aksi Raport</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {filteredSantri.length === 0 ? (
                                <tr>
                                  <td colSpan={7} className="p-8 text-center text-slate-400">
                                    <Award size={28} className="mx-auto mb-2 text-slate-300" />
                                    <p className="font-bold">Tidak ada data santri yang cocok dengan filter pencarian.</p>
                                  </td>
                                </tr>
                              ) : (
                                filteredSantri.map((santri) => {
                                  const metrics = (santri as any).serverMetrics || {};
                                  const memorizedBlocks = Array.from({ length: Number(metrics.mastery_state_count || 0) }, () => ({ state: 'MEMORIZED' }));
                                  const weakAyahs: any[] = Array.from({ length: Number(metrics.weak_ayah_count || 0) }, () => ({ needsReview: true }));
                                  const exams: any[] = Array.from({ length: Number(metrics.passed_exam_count || 0) }, () => ({ status: 'passed' }));
                                  const latestExam: any = null;

                                  return (
                                    <tr key={santri.id} className="hover:bg-slate-50/80 transition-colors">
                                      <td className="p-3.5 pl-4">
                                        <div className="flex items-center gap-2.5">
                                          <span className="w-8 h-8 rounded-full bg-blue-100 border border-blue-300 flex items-center justify-center text-base">
                                            {santri.avatar || '🌟'}
                                          </span>
                                          <div>
                                            <span className="font-bold text-slate-900 block">{santri.name}</span>
                                            <span className="text-[10px] text-slate-500">
                                              Usia {santri.age || 7} Thn • {santri.learningLevel ? santri.learningLevel.toUpperCase() : 'PEMULA'}
                                            </span>
                                          </div>
                                        </div>
                                      </td>

                                      <td className="p-3.5">
                                        <div className="flex items-center gap-1.5">
                                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold text-[10px]">
                                            Lvl {santri.level || 1}
                                          </span>
                                          <span className="font-bold text-slate-800 flex items-center gap-0.5">
                                            <span>⭐</span>
                                            <span>{santri.totalStars || 0}</span>
                                          </span>
                                        </div>
                                      </td>

                                      <td className="p-3.5">
                                        <div>
                                          <span className="font-bold text-emerald-700 block">
                                            {memorizedBlocks.length} Blok Selesai
                                          </span>
                                          <span className="text-[10px] text-slate-500">
                                            Target Total: 37 Surah Juz 30
                                          </span>
                                        </div>
                                      </td>

                                      <td className="p-3.5">
                                        {weakAyahs.length > 0 ? (
                                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                                            ⚠️ {weakAyahs.length} Ayat Perlu Review
                                          </span>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold">
                                            ✅ Mutqin Lancar
                                          </span>
                                        )}
                                      </td>

                                      <td className="p-3.5 font-bold text-slate-700">
                                        <span className="inline-flex items-center gap-1">
                                          <span>🔥</span>
                                          <span>{santri.streakDays || 1} Hari</span>
                                        </span>
                                      </td>

                                      <td className="p-3.5">
                                        {latestExam ? (
                                          <div>
                                            <span className="font-bold text-slate-900 block">
                                              Nilai: {latestExam.score}
                                            </span>
                                            <span className="text-[10px] text-emerald-700 font-bold">
                                              {latestExam.grade || 'Mumtaz'}
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="text-[10px] text-slate-400">Belum Ujian</span>
                                        )}
                                      </td>

                                      <td className="p-3.5 text-right pr-4">
                                        <button
                                          onClick={() => void openSantriReport(santri)}
                                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer shadow-2xs transition-all active:scale-95 flex items-center gap-1.5 ml-auto"
                                        >
                                          <FileText size={13} />
                                          <span>Raport Santri</span>
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Subtab Keuangan & Rekapitulasi Omset */
                    <div className="space-y-6">
                      {/* Financial KPI Cards */}
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Omset Kotor</span>
                          <div className="text-xl sm:text-2xl font-black font-heading text-slate-900">
                            Rp {financialSummary.totalGross.toLocaleString('id-ID')}
                          </div>
                          <span className="text-[11px] text-slate-500 block">Akumulasi seluruh tagihan invoice</span>
                        </div>

                        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Dana Masuk (Lunas)</span>
                          <div className="text-xl sm:text-2xl font-black font-heading text-emerald-600">
                            Rp {financialSummary.totalVerified.toLocaleString('id-ID')}
                          </div>
                          <span className="text-[11px] text-emerald-700 font-bold block">Terverifikasi mutasi bank yayasan</span>
                        </div>

                        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Menunggu Verifikasi</span>
                          <div className="text-xl sm:text-2xl font-black font-heading text-amber-600">
                            Rp {financialSummary.totalPending.toLocaleString('id-ID')}
                          </div>
                          <span className="text-[11px] text-amber-700 font-bold block">Perlu verifikasi admin</span>
                        </div>

                        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Ditolak / Fiktif</span>
                          <div className="text-xl sm:text-2xl font-black font-heading text-rose-600">
                            Rp {financialSummary.totalFailed.toLocaleString('id-ID')}
                          </div>
                          <span className="text-[11px] text-rose-700 block">Transaksi dibatalkan</span>
                        </div>
                      </div>

                      {/* Financial Distribution Grids */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Per Bank Breakdown */}
                        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <h4 className="font-black text-sm text-slate-900 flex items-center gap-2">
                              <CreditCard size={16} className="text-blue-600" />
                              <span>Rekap Penerimaan per Rekening / Metode</span>
                            </h4>
                          </div>

                          <div className="space-y-2.5">
                            {Object.entries(financialSummary.byBank).map(([bankName, data]) => (
                              <div key={bankName} className="p-3 bg-slate-50 rounded-2xl flex items-center justify-between">
                                <div>
                                  <span className="font-bold text-slate-800 text-xs block">{bankName}</span>
                                  <span className="text-[10px] text-slate-500">{data.count} Transaksi</span>
                                </div>
                                <span className="font-mono font-bold text-xs text-emerald-700">
                                  Rp {data.total.toLocaleString('id-ID')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Per Plan Breakdown */}
                        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <h4 className="font-black text-sm text-slate-900 flex items-center gap-2">
                              <Crown size={16} className="text-amber-500" />
                              <span>Rekap Pendapatan per Paket Langganan</span>
                            </h4>
                          </div>

                          <div className="space-y-2.5">
                            {Object.entries(financialSummary.byPlan).map(([planName, data]) => (
                              <div key={planName} className="p-3 bg-slate-50 rounded-2xl flex items-center justify-between">
                                <div>
                                  <span className="font-bold text-slate-800 text-xs block">{planName}</span>
                                  <span className="text-[10px] text-slate-500">{data.count} Pelanggan</span>
                                </div>
                                <span className="font-mono font-bold text-xs text-slate-900">
                                  Rp {data.total.toLocaleString('id-ID')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

            </div>
          </>

      </div>

      {/* ================================================================ */}
      {/* Cabut PRO tanpa menangguhkan akun atau mengubah pembayaran lama. */}
      {revokeProUser && <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-3" role="presentation">
        <form onSubmit={handleRevokePro} role="dialog" aria-modal="true" aria-labelledby="revoke-pro-title" className="my-auto w-full max-w-md rounded-3xl border border-amber-300 bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div><h3 id="revoke-pro-title" className="text-lg font-black text-slate-900">Cabut akses PRO</h3><p className="mt-1 text-sm text-slate-600">{revokeProUser.parentName} · {revokeProUser.email}</p></div>
            <button type="button" aria-label="Tutup pencabutan PRO" onClick={() => setRevokeProUser(null)} className="min-h-11 min-w-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center"><X size={20} /></button>
          </div>
          <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Langganan aktif dibatalkan dan akses menjadi Free. Akun tetap aktif, riwayat pembayaran tidak dihapus, dan tidak ada refund otomatis. Suspend adalah tindakan terpisah.{revokeProUser.id === currentAdminUserId ? ' Anda sedang mencabut PRO akun sendiri; akses admin tetap mengikuti role super admin.' : ''}</p>
          <label className="mt-4 block text-sm font-bold text-slate-800">Alasan pencabutan
            <textarea required minLength={8} maxLength={500} value={revokeProReason} onChange={event => setRevokeProReason(event.target.value)} className="mt-1 min-h-24 w-full rounded-xl border border-slate-300 p-3 text-sm" placeholder="Tuliskan alasan untuk audit admin" />
          </label>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => setRevokeProUser(null)} className="min-h-11 flex-1 rounded-xl border border-slate-300 font-bold text-slate-700">Batal</button>
            <button type="submit" disabled={revokeProSaving || revokeProReason.trim().length < 8} className="min-h-11 flex-1 rounded-xl bg-amber-600 font-black text-white disabled:opacity-50">{revokeProSaving ? 'Memproses…' : 'Cabut PRO'}</button>
          </div>
        </form>
      </div>}

      {/* MODAL 1: DETAIL USER & RIWAYAT LOGIN LENGKAP                    */}
      {/* ================================================================ */}
      <AnimatePresence>
        {detailUser && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-slate-700 rounded-3xl w-full max-w-2xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden my-4">
              <div className="p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center font-bold">
                    <Users size={20} />
                  </div>
                  <div>
                    <h4 className="font-black text-base font-heading">
                      Detail Akun: {detailUser.parentName}
                    </h4>
                    <span className="text-xs text-slate-300 font-mono">
                      User ID: {detailUser.id}
                    </span>
                  </div>
                </div>
                <button type="button" aria-label="Tutup detail akun" onClick={() => setDetailUser(null)} className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5 text-xs">
                {/* Profile Grid */}
                <div className="grid grid-cols-2 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">Nama Orang Tua:</span>
                    <strong className="text-sm text-slate-900">{detailUser.parentName}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">Santri & Usia:</span>
                    <strong className="text-sm text-cyan-800">
                      {detailUser.studentName || 'Aisyah Az-Zahra'} ({detailUser.studentAge || 7} Tahun)
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">Email:</span>
                    <span className="font-mono text-slate-700">{detailUser.email}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">WhatsApp:</span>
                    <span className="font-bold text-emerald-700">{detailUser.whatsapp || '-'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">Status Langganan:</span>
                    <span className="font-black text-amber-700 uppercase">{detailUser.planTier} (Exp: {detailUser.entitlementExpiry})</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">Status Keamanan:</span>
                    <span className={`font-black text-[11px] ${detailUser.accountStatus === 'suspended' ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {detailUser.accountStatus === 'suspended' ? '⛔ SUSPENDED' : '🟢 AKTIF'}
                    </span>
                  </div>
                </div>

                {/* Login History */}
                <div className="space-y-3">
                  <h5 className="font-black text-slate-900 text-xs flex items-center gap-2">
                    <Laptop size={15} className="text-cyan-600" />
                    <span>Riwayat Login Terakhir & Lokasi:</span>
                  </h5>
                  <div className="space-y-2">
                    {(() => {
                      const logs = detailUser.loginHistory || [];

                      return logs.map((log) => (
                        <div key={log.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-800">{log.ipAddress}</span>
                              {log.isSuspicious && <span className="bg-rose-600 text-white text-[9px] px-1 rounded font-black">PROXY</span>}
                            </div>
                            <span className="text-[11px] text-slate-500">{log.device} • {log.location}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">{new Date(log.timestamp).toLocaleDateString('id-ID')}</span>
                        </div>
                      ));
                    })()}
                  </div>
                </div>

                {/* Action Buttons in Modal */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setPasswordModalUser(detailUser);
                      setDetailUser(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound size={14} />
                    <span>Ganti Password</span>
                  </button>

                  {detailUser.accountStatus === 'suspended' ? (
                    <button
                      onClick={() => {
                        handleReactivateUser(detailUser);
                        setDetailUser(null);
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserCheck size={14} />
                      <span>Aktifkan Akun</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setSuspendTargetUser(detailUser);
                        setSuspendReasonInput('Investigasi keamanan oleh admin');
                        setDetailUser(null);
                      }}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserX size={14} />
                      <span>Suspend Akun</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 2: GANTI PASSWORD USER MANUAL                             */}
      {/* ================================================================ */}
      <AnimatePresence>
        {passwordModalUser && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-indigo-700 rounded-3xl w-full max-w-lg max-h-[calc(100dvh-1.5rem)] flex flex-col shadow-2xl overflow-hidden my-4">
              <div className="p-5 bg-gradient-to-r from-indigo-900 to-slate-900 text-white flex items-center justify-between border-b border-indigo-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center font-bold">
                    <KeyRound size={18} />
                  </div>
                  <div>
                    <h4 className="font-black text-sm font-heading">
                      Reset Password: {passwordModalUser.parentName}
                    </h4>
                    <span className="text-[11px] text-indigo-200 font-mono">
                      {passwordModalUser.email}
                    </span>
                  </div>
                </div>
                <button type="button" aria-label="Tutup reset password" onClick={() => setPasswordModalUser(null)} className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveUserPassword} className="p-6 space-y-4 text-xs overflow-y-auto">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700 uppercase">
                      Password / PIN Baru:
                    </label>
                    <button
                      type="button"
                      onClick={generateRandomPassword}
                      className="text-[11px] font-black text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      ⚡ Acak Kuat
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPasswordText ? 'text' : 'password'}
                      placeholder="Minimal 4 karakter..."
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      className="w-full p-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:border-indigo-500 pr-10"
                      required
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswordText(!showPasswordText)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    >
                      {showPasswordText ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Catatan Alasan Perubahan:
                  </label>
                  <input
                    type="text"
                    placeholder="Cth: Permintaan wali via WA, lupa PIN, dsb..."
                    value={passwordNotesInput}
                    onChange={(e) => setPasswordNotesInput(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setPasswordModalUser(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-black text-xs cursor-pointer shadow-md"
                  >
                    Simpan Password Baru
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 3: SUSPEND / NONAKTIFKAN AKUN MENCURIGAKAN (REQ 4)         */}
      {/* ================================================================ */}
      <AnimatePresence>
        {suspendTargetUser && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-rose-600 rounded-3xl w-full max-w-md max-h-[calc(100dvh-1.5rem)] flex flex-col shadow-2xl overflow-hidden my-4">
              <div className="p-5 bg-gradient-to-r from-rose-900 to-slate-900 text-white flex items-center justify-between border-b border-rose-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-300 flex items-center justify-center font-bold">
                    <UserX size={18} />
                  </div>
                  <div>
                    <h4 className="font-black text-sm font-heading">
                      Nonaktifkan Akun Santri (Suspend)
                    </h4>
                    <span className="text-[11px] text-rose-200 font-mono">
                      {suspendTargetUser.parentName} ({suspendTargetUser.email})
                    </span>
                  </div>
                </div>
                <button type="button" aria-label="Tutup penonaktifan akun" onClick={() => setSuspendTargetUser(null)} className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleConfirmSuspendUser} className="p-6 space-y-4 text-xs overflow-y-auto">
                <div className="p-3 bg-rose-50 rounded-2xl border border-rose-200 text-rose-900 text-xs">
                  <p className="font-bold flex items-center gap-1.5 mb-1">
                    <AlertTriangle size={14} className="text-rose-600" />
                    <span>Konfirmasi Pembekuan Akun:</span>
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    Akun ini akan dibekukan sementara. Pengguna tidak dapat login ke aplikasi hingga admin mengaktifkannya kembali.
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Alasan Penonaktifan:
                  </label>
                  <input
                    type="text"
                    value={suspendReasonInput}
                    onChange={(e) => setSuspendReasonInput(e.target.value)}
                    placeholder="Cth: Terdeteksi upload struk palsu, login IP anomali, dsb..."
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs text-slate-800 focus:outline-none focus:border-rose-500"
                    required
                    autoFocus
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setSuspendTargetUser(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs cursor-pointer shadow-md"
                  >
                    Ya, Nonaktifkan Akun
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 4: PRATINJAU STRUK TRANSFER DENGAN ZOOM & ROTASI           */}
      {/* ================================================================ */}
      <AnimatePresence>
        {inspectingPayment && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-slate-700 rounded-3xl w-full max-w-3xl max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden my-4">
              <div className="p-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
                <div>
                  <h4 className="font-black text-sm">
                    Pemeriksaan Bukti Transfer ({inspectingPayment.invoiceNumber})
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Nominal: Rp {inspectingPayment.amountIdr.toLocaleString('id-ID')} • {inspectingPayment.paymentMethod}
                  </span>
                </div>
                <button type="button" aria-label="Tutup pemeriksaan pembayaran" onClick={() => setInspectingPayment(null)} className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <div className="p-4 overflow-y-auto flex-1 space-y-4 text-xs">
                {/* Image Viewer with Zoom Controls */}
                <div className="bg-slate-900 rounded-2xl p-4 flex flex-col items-center justify-center min-h-[300px] overflow-hidden relative">
                  <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10 bg-slate-950/80 p-1 rounded-xl border border-slate-700">
                    <button
                      onClick={() => setReceiptZoom((z) => Math.max(0.5, z - 0.25))}
                      className="p-1.5 text-slate-300 hover:text-white"
                      title="Perkecil"
                    >
                      <ZoomOut size={16} />
                    </button>
                    <span className="text-[10px] font-mono text-slate-300 px-1 font-bold">
                      {Math.round(receiptZoom * 100)}%
                    </span>
                    <button
                      onClick={() => setReceiptZoom((z) => Math.min(2.5, z + 0.25))}
                      className="p-1.5 text-slate-300 hover:text-white"
                      title="Perbesar"
                    >
                      <ZoomIn size={16} />
                    </button>
                    <button
                      onClick={() => setReceiptRotation((r) => (r + 90) % 360)}
                      className="p-1.5 text-slate-300 hover:text-white"
                      title="Putar 90 Derajat"
                    >
                      <RotateCw size={16} />
                    </button>
                  </div>

                  <div
                    className="transition-transform duration-200"
                    style={{
                      transform: `scale(${receiptZoom}) rotate(${receiptRotation}deg)`,
                    }}
                  >
                    {inspectingPayment.transferProofUrl ? (
                      <img
                        src={inspectingPayment.transferProofUrl}
                        alt="Bukti Transfer"
                        className="max-h-72 object-contain rounded-lg shadow-lg border border-slate-700"
                      />
                    ) : (
                      <div className="w-64 h-64 bg-slate-800 rounded-2xl flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                        <CreditCard size={36} className="mb-2 text-slate-500" />
                        <span className="font-bold">Simulasi Struk M-Banking</span>
                        <span className="text-[10px] text-slate-500 mt-1 font-mono">
                          TRF Rp {inspectingPayment.amountIdr.toLocaleString('id-ID')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-2xl border border-cyan-100 bg-cyan-50 p-3">
                  <label className="text-[11px] font-bold text-slate-700">RRN / Referensi
                    <input value={evidenceRrnInput} onChange={(e) => setEvidenceRrnInput(e.target.value)} placeholder="Nomor RRN bank" className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2 font-mono text-xs" />
                  </label>
                  <label className="text-[11px] font-bold text-slate-700">Hash bukti
                    <input value={evidenceHashInput} onChange={(e) => setEvidenceHashInput(e.target.value)} placeholder="SHA/hash file" className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2 font-mono text-xs" />
                  </label>
                  <label className="text-[11px] font-bold text-slate-700">URL bukti
                    <input value={evidenceUrlInput} onChange={(e) => setEvidenceUrlInput(e.target.value)} placeholder="URL storage" className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2 text-xs" />
                  </label>
                  <button type="button" onClick={() => void handleSavePaymentEvidence()} className="sm:col-span-3 rounded-xl bg-cyan-700 px-3 py-2 font-black text-white">Simpan bukti & cek duplikasi server</button>
                </div>

                {/* Fraud Analysis Box */}
                {inspectingPayment.fraudAnalysis && (
                  <div className={`p-4 rounded-2xl border ${
                    inspectingPayment.fraudAnalysis.status === 'suspicious' || inspectingPayment.fraudAnalysis.status === 'confirmed_fake'
                      ? 'bg-rose-50 border-rose-200 text-rose-950'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <strong className="text-xs flex items-center gap-1.5">
                        <ShieldAlert size={14} />
                        <span>Analisis Keaslian Struk AI:</span>
                      </strong>
                      <span className="font-mono font-black text-xs">
                        Skor: {inspectingPayment.fraudAnalysis.authenticityScore}%
                      </span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-700">
                      {inspectingPayment.fraudAnalysis.indicators.map((ind: string, i: number) => (
                        <li key={i}>{ind}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button
                    onClick={() => handleFlagFakePayment(inspectingPayment.id)}
                    className="px-3 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold text-xs cursor-pointer border border-rose-300"
                  >
                    Arsipkan Transaksi Tidak Valid
                  </button>

                  <div className="flex items-center gap-2">
                    {inspectingPayment.status === 'success' && inspectingPayment.paymentMethod !== 'admin_manual' && (
                      <button
                        onClick={() => setReceiptModalPayment(inspectingPayment)}
                        className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs cursor-pointer flex items-center gap-1.5 shadow-xs"
                      >
                        <Printer size={14} />
                        <span>Cetak Kwitansi Lunas</span>
                      </button>
                    )}
                    {inspectingPayment.status === 'pending' && <span className="text-xs text-amber-800">Menunggu konfirmasi provider pembayaran</span>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 5: TOLAK PEMBAYARAN DENGAN ALASAN                          */}
      {/* ================================================================ */}
      <AnimatePresence>
        {rejectPromptPayment && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-rose-600 rounded-3xl w-full max-w-md max-h-[calc(100dvh-1.5rem)] flex flex-col shadow-2xl overflow-hidden my-4">
              <div className="p-4 bg-rose-900 text-white flex items-center justify-between border-b border-rose-800">
                <h4 className="font-black text-sm">
                  Tolak Pembayaran ({rejectPromptPayment.invoiceNumber})
                </h4>
                <button type="button" aria-label="Tutup penolakan pembayaran" onClick={() => setRejectPromptPayment(null)} className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleConfirmRejectPayment} className="p-6 space-y-4 text-xs overflow-y-auto">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Alasan Penolakan:
                  </label>
                  <input
                    type="text"
                    value={rejectReasonInput}
                    onChange={(e) => setRejectReasonInput(e.target.value)}
                    placeholder="Cth: Dana belum masuk mutasi, bukti buram, struk fiktif..."
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs text-slate-800 focus:outline-none focus:border-rose-500"
                    required
                    autoFocus
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setRejectPromptPayment(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs cursor-pointer shadow-md"
                  >
                    Tolak Pembayaran
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 6: ASSIGN PRO MANUAL                                      */}
      {/* ================================================================ */}
      <AnimatePresence>
        {showManualAssignModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-amber-500 rounded-3xl w-full max-w-lg max-h-[calc(100dvh-1.5rem)] flex flex-col shadow-2xl overflow-hidden my-4">
              <div className="p-4 bg-gradient-to-r from-amber-600 to-amber-700 text-slate-950 flex items-center justify-between border-b border-amber-500">
                <div className="flex items-center gap-2">
                  <Crown size={20} />
                  <h4 className="font-black text-sm">
                    Hibah Akses PRO Admin
                  </h4>
                </div>
                <button type="button" aria-label="Tutup assign PRO" onClick={() => setShowManualAssignModal(false)} className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-950 hover:bg-white/20 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmitManualAssign} className="p-6 space-y-4 text-xs overflow-y-auto">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Pilih Pengguna Target:
                  </label>
                  <select
                    value={assignUserId}
                    onChange={(e) => setAssignUserId(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                    required
                  >
                    <option value="">-- Pilih Akun Santri --</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.parentName} ({u.email}) - Saat ini: {u.planTier.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                      Paket Langganan:
                    </label>
                    <select
                      value={assignPlanId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAssignPlanId(val);
                      }}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                    >
                      <option value="plan_1month">1 Bulan</option>
                      <option value="plan_3month">3 Bulan</option>
                      <option value="plan_yearly">1 Tahun</option>
                      <option value="plan_lifetime">Seumur Hidup</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                      Alasan hibah akses:
                    </label>
                    <select
                      value={assignPaymentSource}
                      onChange={(e) => setAssignPaymentSource(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold"
                    >
                      <option value="Beasiswa atau bantuan belajar">Beasiswa atau bantuan belajar</option>
                      <option value="Kemitraan TPA / Pesantren">Kemitraan Pesantren/TPA</option>
                      <option value="Koreksi akses">Koreksi akses</option>
                      <option value="Keputusan admin lainnya">Keputusan admin lainnya</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Catatan admin:
                  </label>
                  <input
                    type="text"
                    placeholder="Jelaskan alasan hibah akses..."
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowManualAssignModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs cursor-pointer shadow-md"
                  >
                    Berikan Akses PRO
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 7: KUSTOMISASI TAUTAN ALAMIAH AFILIASI MITRA               */}
      {/* ================================================================ */}
      <AnimatePresence>
        {editingAffiliateUser && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-purple-600 rounded-3xl w-full max-w-md max-h-[calc(100dvh-1.5rem)] flex flex-col shadow-2xl overflow-hidden my-4">
              <div className="p-4 bg-gradient-to-r from-purple-800 to-indigo-900 text-white flex items-center justify-between border-b border-purple-700">
                <h4 className="font-black text-sm">
                  Kustomisasi Tautan Mitra: {editingAffiliateUser.parentName}
                </h4>
                <button type="button" aria-label="Tutup tautan mitra" onClick={() => setEditingAffiliateUser(null)} className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveCustomLink} className="p-6 space-y-4 text-xs overflow-y-auto">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 uppercase block mb-1">
                    Slug Kustom Mitra:
                  </label>
                  <input
                    type="text"
                    value={customSlugInput}
                    onChange={(e) => setCustomSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                    placeholder="cth: ustadz-hendra atau sarah-tahfiz"
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs font-mono font-bold"
                    required
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Hasil Tautan: <code>{window.location.origin}/{customPrefixInput === 'ref' ? `?ref=${customSlugInput}` : `${customPrefixInput}/${customSlugInput}`}</code>
                  </span>
                </div>

                {customLinkError && (
                  <p className="text-rose-700 text-xs font-bold">{customLinkError}</p>
                )}

                {customLinkSuccess && (
                  <p className="text-emerald-700 text-xs font-bold">{customLinkSuccess}</p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingAffiliateUser(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs cursor-pointer shadow-md"
                  >
                    Simpan Tautan Kustom
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 8: PUSAT INVESTIGASI & NOTIFIKASI POLA TRANSAKSI MENCURIGAKAN */}
      {/* ================================================================ */}
      <AnimatePresence>
        {showAlertsModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-rose-500 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden my-4">
              {/* Header */}
              <div className="p-4 sm:p-5 bg-gradient-to-r from-rose-950 via-rose-900 to-slate-900 text-white flex items-center justify-between border-b border-rose-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                    <AlertTriangle size={20} className="animate-pulse" />
                  </div>
                  <div>
                    <h4 className="font-black text-sm sm:text-base">
                      Sistem Notifikasi Otomatis: Peringatan Pola Mencurigakan
                    </h4>
                    <p className="text-[11px] text-rose-200">
                      Pemindaian otomatis multi-pendaftaran IP dan daur ulang bukti transfer palsu
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup peringatan transaksi"
                  onClick={() => setShowAlertsModal(false)}
                  className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center text-rose-200 hover:text-white rounded-xl hover:bg-white/10 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Sub-header Controls & Filters */}
              <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                {/* Filter Pills */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={() => setActiveAlertFilter('all')}
                    className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer transition-all ${
                      activeAlertFilter === 'all'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Semua ({suspiciousAlerts.length})
                  </button>
                  <button
                    onClick={() => setActiveAlertFilter('rapid_registrations_same_ip')}
                    className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer transition-all ${
                      activeAlertFilter === 'rapid_registrations_same_ip'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    IP Massal ({suspiciousAlerts.filter((a) => a.type === 'rapid_registrations_same_ip').length})
                  </button>
                  <button
                    onClick={() => setActiveAlertFilter('duplicate_transfer_proof')}
                    className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer transition-all ${
                      activeAlertFilter === 'duplicate_transfer_proof'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Struk Duplikat ({suspiciousAlerts.filter((a) => a.type === 'duplicate_transfer_proof').length})
                  </button>
                </div>

                {/* Simulation Trigger Buttons */}
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <button
                    onClick={() => {
                      const alert = StorageService.simulateSuspiciousPattern('rapid_ip');
                      refreshData();
                      showToast(`Simulasi pendaftaran IP ditambahkan: ${alert.title}`);
                    }}
                    className="flex-1 sm:flex-none px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] border border-slate-300 cursor-pointer shadow-2xs"
                    style={{ display: import.meta.env.DEV ? undefined : 'none' }}
                    title="Simulasikan bot pendaftaran massal dari IP sama"
                  >
                    + Tes Pola IP
                  </button>
                  <button
                    onClick={() => {
                      const alert = StorageService.simulateSuspiciousPattern('duplicate_proof');
                      refreshData();
                      showToast(`Simulasi bukti duplikat ditambahkan: ${alert.title}`);
                    }}
                    className="flex-1 sm:flex-none px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] border border-slate-300 cursor-pointer shadow-2xs"
                    style={{ display: import.meta.env.DEV ? undefined : 'none' }}
                    title="Simulasikan bukti transfer yang diunggah berulang kali"
                  >
                    + Tes Struk Duplikat
                  </button>
                </div>
              </div>

              {/* Alert List Container */}
              <div className="p-4 sm:p-6 space-y-4 max-h-[60vh] overflow-y-auto">
                {suspiciousAlerts.filter((a) => activeAlertFilter === 'all' || a.type === activeAlertFilter).length === 0 ? (
                  <div className="p-10 text-center space-y-2 bg-slate-50 rounded-2xl border border-slate-200">
                    <CheckCircle size={36} className="text-emerald-500 mx-auto" />
                    <h5 className="font-bold text-slate-900 text-sm">Tidak Ada Peringatan Aktif</h5>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Semua transaksi pembayaran dan pendaftaran akun saat ini terverifikasi bersih dan aman dari pola mencurigakan.
                    </p>
                  </div>
                ) : (
                  suspiciousAlerts
                    .filter((a) => activeAlertFilter === 'all' || a.type === activeAlertFilter)
                    .map((alert) => (
                      <div
                        key={alert.id}
                        className={`p-4 sm:p-5 rounded-2xl border space-y-3 shadow-xs ${
                          alert.severity === 'critical'
                            ? 'bg-rose-50/70 border-rose-300'
                            : 'bg-amber-50/70 border-amber-300'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase ${
                              alert.severity === 'critical' ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white'
                            }`}>
                              {alert.severity === 'critical' ? '🚨 KRITIS' : '⚠️ PERINGATAN'}
                            </span>
                            <span className="text-[10px] font-bold text-slate-600 bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                              {alert.type === 'rapid_registrations_same_ip' ? 'Pola IP Massal' : 'Struk Diunggah Berulang'}
                            </span>
                            <h5 className="font-extrabold text-sm text-slate-900">
                              {alert.title}
                            </h5>
                          </div>
                          <span className="text-[11px] text-slate-500 font-mono">
                            {new Date(alert.timestamp).toLocaleString('id-ID')}
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed font-medium">
                          {alert.description}
                        </p>

                        {/* Indicators Box */}
                        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 space-y-1.5 text-xs">
                          <span className="font-black text-[11px] text-slate-700 uppercase tracking-wider block">
                            Temuan Investigasi Keamanan:
                          </span>
                          {alert.indicators.map((ind, i) => (
                            <div key={i} className="flex items-start gap-2 text-slate-700 text-[11px]">
                              <span className="text-rose-600 font-bold shrink-0">➔</span>
                              <span>{ind}</span>
                            </div>
                          ))}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
                          <div className="text-[11px] text-slate-600">
                            <strong>Rekomendasi Tindakan:</strong> {alert.recommendedAction}
                          </div>

                          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
                            {alert.type === 'rapid_registrations_same_ip' && alert.affectedUserIds && (
                              <button
                                onClick={() => void handleSuspendServerAlert(alert)}
                                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs cursor-pointer shadow-xs transition-all active:scale-95 flex items-center gap-1.5"
                              >
                                <UserX size={13} />
                                <span>Suspend Semua Akun ({alert.affectedUserIds.length})</span>
                              </button>
                            )}

                            {alert.type === 'duplicate_transfer_proof' && alert.affectedTransactionIds && (
                              <button
                                onClick={() => void handleResolveServerPaymentAlert(alert)}
                                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs cursor-pointer shadow-xs transition-all active:scale-95 flex items-center gap-1.5"
                              >
                                <XCircle size={13} />
                                <span>Tolak & Tandai Transfer Palsu</span>
                              </button>
                            )}

                            {alert.type === 'rapid_registrations_same_ip' ? (
                              <button
                                onClick={() => {
                                  setActiveTab('security_passwords');
                                  setShowAlertsModal(false);
                                }}
                                className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs cursor-pointer border border-indigo-200"
                              >
                                Keamanan Akun ➔
                              </button>
                            ) : (
                              <button
                                onClick={() => {
                                  setActiveTab('payments_tracking');
                                  setShowAlertsModal(false);
                                }}
                                className="px-3 py-2 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-800 font-bold text-xs cursor-pointer border border-cyan-200"
                              >
                                Pembayaran ➔
                              </button>
                            )}

                            <button
                              onClick={() => {
                                void adminRequest(`/api/admin/alerts/${encodeURIComponent(alert.id)}`, { method: 'POST', body: JSON.stringify({ state: 'dismissed' }) }).then(() => { refreshData(); showToast('Peringatan diarsipkan di server.'); }).catch((error: any) => showToast(error.message || 'Peringatan gagal diarsipkan.'));
                              }}
                              className="px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
                            >
                              Arsipkan
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-500 text-[11px]">
                  Pemeriksaan keamanan real-time berbasis IP audit trail & referensi bank RRN.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={refreshData}
                    className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-bold border border-slate-300 cursor-pointer flex items-center gap-1.5"
                  >
                    <RefreshCw size={13} />
                    <span>Pindai Ulang</span>
                  </button>
                  <button
                    onClick={() => setShowAlertsModal(false)}
                    className="px-4 py-2 rounded-xl bg-[#164C68] hover:bg-[#113a50] text-white font-bold cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 9: KWITANSI RESMI BUKTI PEMBAYARAN YAYASAN (PRINTABLE)     */}
      {/* ================================================================ */}
      <AnimatePresence>
        {receiptModalPayment && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
            <div className="bg-white border-2 border-slate-700 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden my-4 flex flex-col">
              {/* Modal Control Bar */}
              <div className="p-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Printer size={18} className="text-amber-400" />
                  <h4 className="font-black text-sm">
                    Kwitansi Bukti Pembayaran Resmi ({receiptModalPayment.invoiceNumber})
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  {receiptModalPayment.userWhatsapp && (
                    <a
                      href={`https://wa.me/${receiptModalPayment.userWhatsapp.replace(/^0/, '62')}?text=${encodeURIComponent(
                        `*KWITANSI RESMI CAHAYATAHFIZ INDONESIA*\n` +
                        `No. Dokumen: KW/${new Date(receiptModalPayment.createdAt).getFullYear()}/${receiptModalPayment.invoiceNumber}\n\n` +
                        `Assalamu'alaikum Ayah/Bunda ${receiptModalPayment.userName || receiptModalPayment.senderAccountName || 'Wali Santri'},\n\n` +
                        `Alhamdulillah, pembayaran untuk *Aktivasi Paket ${receiptModalPayment.planName}* telah BERHASIL diverifikasi dan LUNAS.\n\n` +
                        `• Nominal: Rp ${receiptModalPayment.amountIdr.toLocaleString('id-ID')}\n` +
                        `• Metode: ${receiptModalPayment.paymentMethod.toUpperCase()} (${receiptModalPayment.transferBankName || 'Yayasan'})\n` +
                        `• Tanggal: ${new Date(receiptModalPayment.verifiedAt || receiptModalPayment.createdAt).toLocaleDateString('id-ID')}\n` +
                        `• Status: LUNAS & AKTIF ✓\n\n` +
                        `Fitur Pro dan kurikulum tahfiz anak kini telah aktif penuh. Jazakumullahu khairan katsiran atas kepercayaan Ayah & Bunda.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs cursor-pointer flex items-center gap-1.5 shadow-xs"
                      title="Kirim konfirmasi lunas ke WhatsApp wali santri"
                    >
                      <Megaphone size={13} />
                      <span>Kirim WA</span>
                    </a>
                  )}
                  <button
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <Printer size={13} />
                    <span>Cetak Dokumen</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Tutup kuitansi"
                    onClick={() => setReceiptModalPayment(null)}
                    className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Printable Kwitansi Sheet */}
              <div className="p-6 sm:p-8 space-y-6 text-slate-900 bg-amber-50/20" id="official-receipt-print">
                {/* Header Yayasan */}
                <div className="border-b-2 border-slate-900 pb-4 flex items-center justify-between gap-4">
                  <div>
                    <span className="text-[10px] font-black tracking-widest uppercase text-slate-500 block">
                      YAYASAN PENDIDIKAN ISLAM & TAHFIZ QUR'AN
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black font-heading tracking-tight text-slate-950">
                      CAHAYATAHFIZ INDONESIA
                    </h3>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Pusat Pembinaan & Kurikulum Tahfiz Anak Interaktif • Jakarta, Indonesia
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-mono text-xs font-black tracking-wider inline-block">
                      ✓ STATUS: LUNAS
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-1 font-mono">
                      No. KW/{new Date(receiptModalPayment.createdAt).getFullYear()}/{receiptModalPayment.invoiceNumber}
                    </span>
                  </div>
                </div>

                {/* Kwitansi Body Table */}
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-2">
                    <span className="font-bold text-slate-500">Telah Terima Dari</span>
                    <span className="col-span-2 font-black text-slate-950 text-sm">
                      {receiptModalPayment.userName || receiptModalPayment.senderAccountName || 'Wali Santri CahayaTahfiz'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-2">
                    <span className="font-bold text-slate-500">Email & WhatsApp</span>
                    <span className="col-span-2 font-mono font-bold text-slate-800">
                      {receiptModalPayment.userEmail || '-'} • {receiptModalPayment.userWhatsapp || '-'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-2">
                    <span className="font-bold text-slate-500">Uang Sejumlah</span>
                    <div className="col-span-2">
                      <span className="font-mono font-black text-lg text-emerald-800 block">
                        Rp {receiptModalPayment.amountIdr.toLocaleString('id-ID')}
                      </span>
                      <span className="text-[11px] font-semibold italic text-slate-600 block mt-0.5">
                        ( {formatTerbilangRupiah(receiptModalPayment.amountIdr)} )
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-2">
                    <span className="font-bold text-slate-500">Untuk Pembayaran</span>
                    <span className="col-span-2 font-bold text-slate-800">
                      Aktivasi Paket {receiptModalPayment.planName} (Platform Belajar Tahfiz Anak)
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-2">
                    <span className="font-bold text-slate-500">Metode & Rekening</span>
                    <span className="col-span-2 text-slate-800">
                      {receiptModalPayment.paymentMethod.toUpperCase()} — {receiptModalPayment.transferBankName || 'Rekening Yayasan'}
                      {receiptModalPayment.senderAccountName && ` (Pengirim: ${receiptModalPayment.senderAccountName})`}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-2">
                    <span className="font-bold text-slate-500">Tanggal Transaksi</span>
                    <span className="col-span-2 font-mono text-slate-800">
                      {new Date(receiptModalPayment.verifiedAt || receiptModalPayment.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })} WIB
                    </span>
                  </div>
                </div>

                {/* Stamp & Signature Section */}
                <div className="pt-4 flex items-end justify-between">
                  <div className="border border-slate-200 p-2.5 rounded-2xl bg-white flex items-center gap-2">
                    <QrCode size={36} className="text-slate-800" />
                    <div className="text-[9px] text-slate-500">
                      <strong className="block text-slate-900">Validasi Digital</strong>
                      <span>Terenkripsi SHA-256</span>
                      <span className="block font-mono text-emerald-700">cahayatahfiz.id/verify</span>
                    </div>
                  </div>

                  <div className="text-center w-48 relative">
                    {/* Stempel Cap Lunas */}
                    <div className="absolute -top-3 left-6 border-2 border-dashed border-emerald-600 text-emerald-700 rounded-full w-24 h-24 flex flex-col items-center justify-center opacity-85 rotate-[-12deg] pointer-events-none">
                      <span className="text-[8px] font-black uppercase">YAYASAN</span>
                      <span className="text-xs font-black uppercase tracking-wider">LUNAS</span>
                      <span className="text-[7px] font-bold">CAHAYA TAHFIZ</span>
                    </div>

                    <span className="text-[10px] text-slate-500 block mb-12">
                      Bendahara Keuangan Yayasan
                    </span>
                    <div className="border-b border-slate-900 mx-auto w-36 mb-1"></div>
                    <span className="text-[11px] font-black text-slate-900 block">
                      {receiptModalPayment.verifiedByAdminName || 'Finance Administration'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-500 text-[11px]">
                  Kwitansi ini sah dan diterbitkan secara digital oleh Yayasan CahayaTahfiz Indonesia.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer flex items-center gap-1.5"
                  >
                    <Printer size={13} />
                    <span>Cetak Kwitansi</span>
                  </button>
                  <button
                    onClick={() => setReceiptModalPayment(null)}
                    className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 10: RAPORT PROGRES SANTRI LENGKAP (PRINTABLE RAPORT)       */}
      {/* ================================================================ */}
      <AnimatePresence>
        {selectedSantriReport && (() => {
          const detail = selectedSantriReportDetail;
          const masteryRows = Array.isArray(detail?.mastery) ? detail.mastery : [];
          const blocks = masteryRows.map((row: any) => ({ state: row.state?.status === 'mastered' ? 'MEMORIZED' : 'LEARNING', nodeId: row.node_id }));
          const memorizedBlocks = blocks.filter((block: any) => block.state === 'MEMORIZED');
          const learningBlocks = blocks.filter((block: any) => block.state === 'LEARNING');
          const ayahs: any[] = Array.isArray(detail?.progress) ? detail.progress : [];
          const weakAyahs: any[] = Array.isArray(detail?.weakAyahs) ? detail.weakAyahs : [];
          const exams: any[] = Array.isArray(detail?.exams) ? detail.exams : [];
          const passedExams: any[] = exams.filter((exam: any) => exam.status === 'passed');
          const badges: any[] = [];
          const sessionsCount = Array.isArray(detail?.events) ? detail.events.length : 0;

          return (
            <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in overflow-y-auto">
              <div className="bg-white border-2 border-slate-700 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden my-4 flex flex-col">
                {/* Top Control Bar */}
                <div className="p-4 bg-gradient-to-r from-blue-900 to-indigo-950 text-white flex items-center justify-between border-b border-blue-800">
                  <div className="flex items-center gap-2">
                    <FileText size={18} className="text-amber-400" />
                    <h4 className="font-black text-sm">
                      Raport Hasil Belajar & Capaian Tahfiz: {selectedSantriReport.name}
                    </h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => window.print()}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs cursor-pointer flex items-center gap-1.5 shadow-xs"
                    >
                      <Printer size={13} />
                      <span>Cetak Raport</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Tutup raport santri"
                      onClick={() => setSelectedSantriReport(null)}
                      className="min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                {/* Printable Raport Sheet */}
                <div className="p-6 sm:p-8 space-y-6 text-slate-900" id="official-raport-print">
                  {/* Kop Lembaga */}
                  <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
                    <span className="text-[10px] font-black tracking-widest uppercase text-blue-900 block">
                      LEMBAGA PENDIDIKAN AL-QUR'AN & TAHFIZ ANAK
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black font-heading tracking-tight text-slate-950">
                      RAPORT CAPAIAN HAFALAN & ADAB SANTRI
                    </h3>
                    <p className="text-xs text-slate-600">
                      Kurikulum Tahfiz Juz 30 Bertahap & Pembiasaan Karakter Islami
                    </p>
                  </div>

                  {/* Biodata Santri Card */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Nama Santri</span>
                      <strong className="text-sm font-black text-slate-950 block">{selectedSantriReport.name}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Usia / Jenjang</span>
                      <strong className="text-slate-900 block">{selectedSantriReport.age || 7} Tahun • {selectedSantriReport.learningLevel.toUpperCase()}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Total Bintang & Level</span>
                      <strong className="text-amber-600 block">⭐ {selectedSantriReport.totalStars || 0} (Level {selectedSantriReport.level || 1})</strong>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Kedisiplinan Streak</span>
                      <strong className="text-rose-600 block">🔥 {selectedSantriReport.streakDays || 1} Hari Murojaah</strong>
                    </div>
                  </div>

                  {/* Ringkasan Kemajuan Hafalan */}
                  <div className="space-y-3">
                    <h5 className="font-black text-xs uppercase tracking-wider text-slate-700 flex items-center gap-1.5 border-b pb-1">
                      <BookmarkCheck size={14} className="text-emerald-600" />
                      <span>1. Capaian Hafalan Al-Qur'an (Juz 30)</span>
                    </h5>

                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                        <span className="text-[10px] font-bold text-emerald-800 uppercase block">Blok Mutqin</span>
                        <strong className="text-xl font-black text-emerald-700">{memorizedBlocks.length}</strong>
                      </div>
                      <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200">
                        <span className="text-[10px] font-bold text-amber-800 uppercase block">Sedang Dipelajari</span>
                        <strong className="text-xl font-black text-amber-700">{learningBlocks.length}</strong>
                      </div>
                      <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200">
                        <span className="text-[10px] font-bold text-rose-800 uppercase block">Ayat Butuh Review</span>
                        <strong className="text-xl font-black text-rose-700">{weakAyahs.length}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Riwayat Ujian Tasmi' */}
                  <div className="space-y-3">
                    <h5 className="font-black text-xs uppercase tracking-wider text-slate-700 flex items-center gap-1.5 border-b pb-1">
                      <Award size={14} className="text-indigo-600" />
                      <span>2. Hasil Evaluasi Ujian & Tasmi'</span>
                    </h5>

                    {passedExams.length === 0 ? (
                      <p className="text-xs text-slate-400 italic p-3 bg-slate-50 rounded-xl text-center">
                        Santri belum mengikuti agenda ujian tasmi' resmi.
                      </p>
                    ) : (
                      <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs">
                        <table className="w-full text-left">
                          <thead className="bg-slate-100 font-bold text-slate-600 text-[10px] uppercase">
                            <tr>
                              <th className="p-2.5 pl-3">Tanggal</th>
                              <th className="p-2.5">Surah / Materi</th>
                              <th className="p-2.5">Nilai & Predikat</th>
                              <th className="p-2.5 pr-3">Catatan Tajwid</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {passedExams.map((ex) => (
                              <tr key={ex.id}>
                                <td className="p-2.5 pl-3 font-mono text-[11px]">{ex.date}</td>
                                <td className="p-2.5 font-bold text-slate-800">{ex.surahRange}</td>
                                <td className="p-2.5">
                                  <span className="font-black text-emerald-700">{ex.score}</span>{' '}
                                  <span className="text-[10px] text-slate-500">({ex.grade})</span>
                                </td>
                                <td className="p-2.5 pr-3 text-slate-600 text-[11px]">{ex.tajwidNotes || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* 3. Medali Digital & Penghargaan Prestasi */}
                  <div className="space-y-2">
                    <h5 className="font-black text-xs uppercase tracking-wider text-slate-700 flex items-center gap-1.5 border-b pb-1">
                      <Award size={14} className="text-amber-500" />
                      <span>3. Medali Digital Pencapaian Sesi Hafalan ({badges.length} Terbuka • {sessionsCount} Sesi Tuntas)</span>
                    </h5>

                    {badges.length === 0 ? (
                      <p className="text-[11px] text-slate-500 italic p-3 bg-slate-50 rounded-xl text-center">
                        Santri sedang menyelesaikan 5 sesi latihan pertama menuju Medali Perunggu 'Hafiz Cilik'.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {badges.map((b) => (
                          <div
                            key={b.id}
                            className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center gap-2.5 text-xs"
                          >
                            <span className="text-2xl shrink-0">{b.icon}</span>
                            <div className="min-w-0">
                              <strong className="text-slate-900 block truncate font-black">{b.title}</strong>
                              <span className="text-[10px] text-amber-800 font-semibold block truncate">
                                Milestone Sesi ke-{b.sessionsMilestone} • {b.tier.toUpperCase()}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Tanda Tangan */}
                  <div className="pt-6 grid grid-cols-2 text-center text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 block mb-12">
                        Wali Santri / Orang Tua
                      </span>
                      <div className="border-b border-slate-900 mx-auto w-36 mb-1"></div>
                      <span className="text-[11px] font-bold text-slate-800">
                        ( ........................................ )
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 block mb-12">
                        Kepala Pembina Tahfiz
                      </span>
                      <div className="border-b border-slate-900 mx-auto w-36 mb-1"></div>
                      <span className="text-[11px] font-black text-slate-950">
                        Ustadz H. Ahmad Syakir, Lc.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-500 text-[11px]">
                    Raport ini dapat dicetak langsung atau disimpan sebagai format PDF resmi.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => window.print()}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Printer size={13} />
                      <span>Cetak Raport</span>
                    </button>
                    <button
                      onClick={() => setSelectedSantriReport(null)}
                      className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </AnimatePresence>

    </div>
  );
};
