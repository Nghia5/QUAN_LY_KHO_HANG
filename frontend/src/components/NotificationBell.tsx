import { useCallback, useEffect, useState } from 'react';
import { Badge, Popover, Empty, Spin } from 'antd';
import {
  BellOutlined, WarningOutlined, StopOutlined, ImportOutlined, ExportOutlined,
  SyncOutlined, FileSearchOutlined, ToolOutlined, RightOutlined, ReloadOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import {
  inventoryApi, goodsReceiptsApi, goodsIssuesApi, stockTransfersApi, stocktakesApi, stockAdjustmentsApi,
} from '../api/services';
import { useAuth } from '../contexts/AuthContext';
import { ROUTE_ACCESS } from '../constants/permissions';
import { colors } from '../theme';

type Notice = { key: string; icon: React.ReactNode; tone: [string, string]; title: string; sub: string; to: string; count: number };

const REFRESH_MS = 60_000;

/** Số dòng tồn kho thấp (badge cạnh menu "Tồn kho"). Chỉ đọc; 0 nếu không có quyền. */
export function useLowStockCount() {
  const { canAccess } = useAuth();
  const allowed = canAccess(ROUTE_ACCESS['/inventory'] ?? 'admin');
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!allowed) return;
    const load = () => inventoryApi.list({ pageSize: 1, stockStatus: 2 })
      .then(r => setCount(r.data.totalCount))
      .catch(() => setCount(0));
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [allowed]);

  return allowed ? count : 0;
}

/** Chuông thông báo: tổng hợp cảnh báo tồn kho và chứng từ đang chờ duyệt (chỉ đọc dữ liệu). */
export default function NotificationBell() {
  const navigate = useNavigate();
  const { canAccess } = useAuth();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);

  const load = useCallback(async () => {
    const can = (path: string) => canAccess(ROUTE_ACCESS[path] ?? 'admin');
    const pending = { status: 'PendingApproval', pageSize: 1 };
    const jobs: { key: string; path: string; run: () => Promise<{ data: { totalCount: number } }>; build: (n: number) => Omit<Notice, 'count' | 'key' | 'to'> }[] = [
      { key: 'low', path: '/inventory', run: () => inventoryApi.list({ pageSize: 1, stockStatus: 2 }),
        build: n => ({ icon: <WarningOutlined />, tone: [colors.warningSoft, colors.warning], title: `${n} dòng tồn dưới định mức`, sub: 'Cần bổ sung hàng' }) },
      { key: 'out', path: '/inventory', run: () => inventoryApi.list({ pageSize: 1, stockStatus: 3 }),
        build: n => ({ icon: <StopOutlined />, tone: [colors.dangerSoft, colors.danger], title: `${n} dòng đã hết hàng`, sub: 'Không còn hàng khả dụng để xuất' }) },
      { key: 'gr', path: '/goods-receipts', run: () => goodsReceiptsApi.list(pending),
        build: n => ({ icon: <ImportOutlined />, tone: [colors.primarySoft, colors.primary], title: `${n} phiếu nhập chờ duyệt`, sub: 'Nhập kho' }) },
      { key: 'gi', path: '/goods-issues', run: () => goodsIssuesApi.list(pending),
        build: n => ({ icon: <ExportOutlined />, tone: [colors.infoSoft, colors.info], title: `${n} phiếu xuất chờ duyệt`, sub: 'Xuất kho' }) },
      { key: 'tr', path: '/stock-transfers', run: () => stockTransfersApi.list(pending),
        build: n => ({ icon: <SyncOutlined />, tone: [colors.infoSoft, colors.info], title: `${n} phiếu chuyển kho chờ duyệt`, sub: 'Chuyển kho' }) },
      { key: 'st', path: '/stocktakes', run: () => stocktakesApi.list(pending),
        build: n => ({ icon: <FileSearchOutlined />, tone: [colors.warningSoft, colors.warning], title: `${n} đợt kiểm kê chờ duyệt`, sub: 'Kiểm kê' }) },
      { key: 'adj', path: '/stock-adjustments', run: () => stockAdjustmentsApi.list(pending),
        build: n => ({ icon: <ToolOutlined />, tone: [colors.warningSoft, colors.warning], title: `${n} phiếu điều chỉnh chờ duyệt`, sub: 'Điều chỉnh tồn kho' }) },
    ];
    const allowed = jobs.filter(j => can(j.path));
    setLoading(true);
    const results = await Promise.allSettled(allowed.map(j => j.run()));
    setLoading(false);
    setNotices(allowed.flatMap((j, i) => {
      const r = results[i];
      const n = r.status === 'fulfilled' ? r.value.data.totalCount : 0;
      return n > 0 ? [{ key: j.key, to: j.path, count: n, ...j.build(n) }] : [];
    }));
  }, [canAccess]);

  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const total = notices.reduce((s, n) => s + n.count, 0);

  const content = (
    <div style={{ width: 340 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 4px 10px', borderBottom: `1px solid ${colors.border}` }}>
        <b style={{ fontSize: 14 }}>Thông báo</b>
        <ReloadOutlined style={{ color: colors.textMuted, cursor: 'pointer' }} onClick={load} spin={loading} />
      </div>
      <Spin spinning={loading && notices.length === 0}>
        {notices.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có thông báo mới" style={{ margin: '24px 0' }} />
        ) : notices.map(n => (
          <div key={n.key} className="wms-alert-row" style={{ padding: '10px 4px' }}
            onClick={() => { setOpen(false); navigate(n.to); }}>
            <span className="wms-kpi-icon" style={{ background: n.tone[0], color: n.tone[1], width: 32, height: 32 }}>{n.icon}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="wms-alert-title">{n.title}</div>
              <div className="wms-alert-sub">{n.sub}</div>
            </div>
            <RightOutlined style={{ color: colors.textMuted, fontSize: 11 }} />
          </div>
        ))}
      </Spin>
    </div>
  );

  return (
    <Popover content={content} trigger="click" placement="bottomRight" open={open} onOpenChange={setOpen} arrow={false}>
      <span className="wms-icon-btn" style={{ fontSize: 17 }}>
        <Badge count={total} size="small" overflowCount={99} offset={[2, -2]}>
          <BellOutlined style={{ fontSize: 17, color: colors.textSecondary }} />
        </Badge>
      </span>
    </Popover>
  );
}
