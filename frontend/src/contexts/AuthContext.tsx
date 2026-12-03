import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import type { AuthUserSummary, CurrentUserProfile } from '../types';
import { authApi, rolesApi } from '../api/services';
import { PERMISSION_MODULES, type AccessRule } from '../constants/permissions';

/**
 * Quyền nghiệp vụ kho: backend (WarehouseAccess.cs) chỉ công nhận khi được gán vai trò THEO KHO
 * (trừ ADMIN). Vai trò hệ thống không mở các quyền này, nên giao diện cũng không được tính.
 */
const WAREHOUSE_SCOPED = new Set(
  PERMISSION_MODULES.filter(m => m.scope === 'warehouse').flatMap(m => m.permissions.map(p => p.code))
);

type AuthUser = AuthUserSummary & Partial<Omit<CurrentUserProfile, keyof AuthUserSummary>>;

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  loading: boolean;
  isAdmin: boolean;
  login: (accessToken: string, refreshToken: string, user: AuthUserSummary) => Promise<void>;
  logout: () => void;
  /** Reloads /auth/me, e.g. after an admin changed the current account's roles. */
  refreshProfile: () => Promise<void>;
  /** Permission granted system-wide or at any warehouse (or at the given warehouse). */
  hasPermission: (perm: string, warehouseId?: number) => boolean;
  /** Permission granted through a system-wide role only (catalog management). */
  hasGlobalPermission: (perm: string) => boolean;
  /** Warehouses where the permission applies; null = every warehouse. */
  warehousesWith: (perm: string) => number[] | null;
  canAccess: (rule: AccessRule) => boolean;
}

const AuthContext = createContext<AuthState>(null!);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async () => {
    const { data } = await authApi.me();
    const profile = data as unknown as AuthUser;
    if (typeof profile.isAdmin !== 'boolean') {
      // Older API without isAdmin/roleCodes (roles holds display names only): ask an admin-only
      // endpoint instead of guessing from role names.
      profile.isAdmin = await rolesApi.list().then(() => true, () => false);
    }
    setUser(profile);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      loadProfile().catch(() => localStorage.clear()).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [loadProfile]);

  const login = async (accessToken: string, refreshToken: string, u: AuthUserSummary) => {
    localStorage.clear(); // drop any state left by the previous account
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    try {
      // The login response has no permissions; load the full profile of the new account.
      await loadProfile();
    } catch {
      setUser(u);
    }
  };

  const logout = () => {
    const rt = localStorage.getItem('refreshToken');
    if (rt) authApi.revoke(rt).catch(() => {});
    localStorage.clear();
    setUser(null);
  };

  const value = useMemo<AuthState>(() => {
    // `roles` holds display names; `roleCodes`/`isAdmin` come from /auth/me.
    const isAdmin = !!user && (user.isAdmin === true || !!user.roleCodes?.includes('ADMIN'));
    const global = new Set(user?.permissions ?? []);
    const byWarehouse = user?.warehousePermissions ?? [];

    const hasGlobalPermission = (perm: string) => isAdmin || global.has(perm);
    const hasPermission = (perm: string, warehouseId?: number) => {
      if (isAdmin) return true;
      if (!WAREHOUSE_SCOPED.has(perm) && global.has(perm)) return true;
      return byWarehouse.some(w => (warehouseId === undefined || w.warehouseId === warehouseId) && w.permissions.includes(perm));
    };
    const warehousesWith = (perm: string) =>
      isAdmin || (!WAREHOUSE_SCOPED.has(perm) && global.has(perm)) ? null : byWarehouse.filter(w => w.permissions.includes(perm)).map(w => w.warehouseId);
    const canAccess = (rule: AccessRule) => {
      if (!user) return false;
      if (rule === 'all') return true;
      if (rule === 'admin') return isAdmin;
      if ('global' in rule) return rule.global.some(hasGlobalPermission);
      return rule.any.some(p => hasPermission(p));
    };

    return {
      user, isAuthenticated: !!user, loading, isAdmin,
      login, logout, refreshProfile: loadProfile,
      hasPermission, hasGlobalPermission, warehousesWith, canAccess,
    };
    // login/logout are stable enough: they only touch storage and setUser.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
