export type AdminDashboardTab =
  | 'users_overview'
  | 'payments_tracking'
  | 'fraud_detection'
  | 'security_passwords'
  | 'active_subscriptions'
  | 'affiliate_stats'
  | 'audit_logs'
  | 'broadcast_announcements'
  | 'reports_analytics';

export const ADMIN_TAB_GROUPS: ReadonlyArray<{
  label: string;
  tabs: ReadonlyArray<{ value: AdminDashboardTab; label: string }>;
}> = [
  { label: 'Pengguna & transaksi', tabs: [
    { value: 'users_overview', label: 'Pendaftaran & Pengguna' },
    { value: 'payments_tracking', label: 'Tracking Pembayaran' },
    { value: 'fraud_detection', label: 'Peringatan Transaksi' },
  ] },
  { label: 'Subscription & mitra', tabs: [
    { value: 'active_subscriptions', label: 'Subscription Aktif' },
    { value: 'affiliate_stats', label: 'Afiliasi Sahabat Syiar' },
  ] },
  { label: 'Keamanan & audit', tabs: [
    { value: 'security_passwords', label: 'Keamanan Akun & Password' },
    { value: 'audit_logs', label: 'Log Audit Admin' },
  ] },
  { label: 'Komunikasi & laporan', tabs: [
    { value: 'broadcast_announcements', label: 'Broadcast & Pengumuman' },
    { value: 'reports_analytics', label: 'Laporan Data & Raport Santri' },
  ] },
];

const FINANCE_TABS: ReadonlyArray<AdminDashboardTab> = [
  'payments_tracking', 'affiliate_stats', 'audit_logs', 'reports_analytics',
];

export function canSeeAdminTab(role: string, tab: AdminDashboardTab): boolean {
  if (role === 'admin' || role === 'super_admin') return true;
  return role === 'finance' && FINANCE_TABS.includes(tab);
}

export function getVisibleAdminTabGroups(role: string) {
  return ADMIN_TAB_GROUPS.map(group => ({
    label: group.label,
    tabs: group.tabs.filter(tab => canSeeAdminTab(role, tab.value)),
  })).filter(group => group.tabs.length > 0);
}
