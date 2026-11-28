import type { ReactNode } from 'react';
import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import type { AccessRule } from '../constants/permissions';

/** Renders the children only when the current user satisfies the rule. */
export function Can({ rule, children, fallback = null }: { rule: AccessRule; children: ReactNode; fallback?: ReactNode }) {
  const { canAccess } = useAuth();
  return <>{canAccess(rule) ? children : fallback}</>;
}

/** Route guard: shows a 403 page instead of the page when the rule is not met. */
export function RequireAccess({ rule, children }: { rule: AccessRule; children: ReactNode }) {
  const { canAccess } = useAuth();
  const navigate = useNavigate();
  if (canAccess(rule)) return <>{children}</>;
  return (
    <Result
      status="403"
      title="Không có quyền truy cập"
      subTitle="Tài khoản của bạn chưa được cấp quyền sử dụng chức năng này. Liên hệ quản trị viên nếu cần."
      extra={<Button type="primary" onClick={() => navigate('/')}>Về trang chủ</Button>}
    />
  );
}
