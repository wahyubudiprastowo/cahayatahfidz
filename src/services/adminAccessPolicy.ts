export type ManagedRole = 'user' | 'affiliate' | 'guru' | 'finance' | 'admin' | 'super_admin';

const MANAGED_ROLES: ReadonlyArray<ManagedRole> = ['user', 'affiliate', 'guru', 'finance', 'admin', 'super_admin'];
const DELEGABLE_ROLES: ReadonlyArray<ManagedRole> = ['user', 'affiliate', 'guru', 'finance'];

export function roleChangeError(actorRole: string, actorId: string, targetRole: string, targetId: string, requestedRole: string): string | null {
  if (!MANAGED_ROLES.includes(requestedRole as ManagedRole)) return 'Role tidak valid';
  if (actorId === targetId) return 'Role akun sendiri tidak dapat diubah dari sini';
  if (actorRole === 'super_admin') return null;
  if (actorRole !== 'admin') return 'Role Anda tidak memiliki izin untuk aksi ini';
  if (!DELEGABLE_ROLES.includes(requestedRole as ManagedRole) || ['admin', 'super_admin'].includes(targetRole)) return 'Hanya super admin dapat mengubah role admin';
  return null;
}

export function revokeProError(actorRole: string, actorId: string, targetRole: string, targetId: string): string | null {
  if (actorRole === 'super_admin') return null;
  if (actorId === targetId) return 'PRO akun sendiri hanya dapat dicabut oleh super admin';
  if (actorRole !== 'admin' || ['admin', 'super_admin'].includes(targetRole)) return 'Hanya super admin dapat mencabut PRO akun admin';
  return null;
}

export function suspendUserError(actorRole: string, actorId: string, targetRole: string, targetId: string): string | null {
  if (actorId === targetId) return 'Status akun sendiri tidak dapat diubah dari sini';
  if (actorRole === 'super_admin') return null;
  if (actorRole !== 'admin' || ['admin', 'super_admin'].includes(targetRole)) return 'Hanya super admin dapat mengubah status akun admin';
  return null;
}

export function resetPasswordError(actorRole: string, actorId: string, targetRole: string, targetId: string): string | null {
  if (actorId === targetId) return 'Gunakan pengaturan akun Clerk untuk mengganti password sendiri';
  if (actorRole === 'super_admin') return null;
  if (actorRole !== 'admin' || ['admin', 'super_admin'].includes(targetRole)) return 'Hanya super admin dapat mereset password akun admin';
  return null;
}
