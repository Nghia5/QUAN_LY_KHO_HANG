/**
 * Khối giao diện dùng chung theo Figma "WMS Workspace":
 * hàng KPI, tab trạng thái, panel chi tiết bên phải và card thông tin cuối trang.
 * Chỉ hiển thị — không chứa logic nghiệp vụ.
 */
import { useEffect, useState } from 'react';
import { Card, Col, Row, Empty, Skeleton } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import { colors } from '../theme';

type Tone = 'primary' | 'warning' | 'danger' | 'info' | 'neutral';
const TONE: Record<Tone, string> = {
  primary: colors.primary,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
  neutral: colors.textMuted,
};

export interface KpiItem {
  title: string;
  value: number | string | null | undefined;
  hint?: string;
  /** Màu của dòng gợi ý (để nhấn mạnh cảnh báo). */
  tone?: Tone;
}

/** Hàng 4 thẻ số liệu ở đầu trang. */
export function KpiRow({ items }: { items: KpiItem[] }) {
  return (
    <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
      {items.map(k => (
        <Col key={k.title} xs={24} sm={12} xl={24 / Math.min(items.length, 4)}>
          <Card className="wms-kpi">
            <div className="wms-kpi-top"><span>{k.title}</span></div>
            <div className="wms-kpi-value">
              <b>{k.value === null || k.value === undefined ? '—' : typeof k.value === 'number' ? k.value.toLocaleString('vi-VN') : k.value}</b>
              {k.hint && <span style={k.tone ? { color: TONE[k.tone] } : undefined}>{k.hint}</span>}
            </div>
          </Card>
        </Col>
      ))}
    </Row>
  );
}

export interface StatusTabItem {
  key: string;
  label: string;
  count?: number | null;
}

/** Tab lọc nhanh dạng liên kết: "Tất cả (128)  Chờ duyệt (12)  ..." */
export function StatusTabs({ items, value, onChange }: {
  items: StatusTabItem[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="wms-status-tabs">
      {items.map(t => (
        <span
          key={t.key}
          className={`wms-status-tab${t.key === value ? ' active' : ''}`}
          onClick={() => onChange(t.key)}
        >
          {t.label}{t.count !== undefined && t.count !== null ? ` (${t.count.toLocaleString('vi-VN')})` : ''}
        </span>
      ))}
    </div>
  );
}

export interface DetailField {
  label: string;
  value: React.ReactNode;
}

/** Panel "Chi tiết ..." bên phải danh sách — hiển thị dòng đang chọn. */
export function DetailPanel({ title, icon, heading, sub, tag, fields, actions, emptyText, loading }: {
  title: string;
  icon?: React.ReactNode;
  heading?: React.ReactNode;
  sub?: React.ReactNode;
  tag?: React.ReactNode;
  fields?: DetailField[];
  actions?: React.ReactNode;
  emptyText?: string;
  loading?: boolean;
}) {
  const hasContent = heading !== undefined && heading !== null;
  return (
    <Card title={title} className="wms-detail-panel">
      {loading ? <Skeleton active /> : !hasContent ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText ?? 'Chọn một dòng trong danh sách để xem chi tiết'} />
      ) : (
        <>
          {icon && <div className="wms-detail-icon">{icon}</div>}
          <div className="wms-detail-heading">{heading}</div>
          {sub && <div className="wms-detail-sub">{sub}</div>}
          {tag && <div style={{ marginTop: 8 }}>{tag}</div>}
          <div style={{ marginTop: 14 }}>
            {(fields ?? []).map(f => (
              <div key={f.label} className="wms-detail-field">
                <div className="wms-detail-label">{f.label}</div>
                <div className="wms-detail-value">{f.value ?? '—'}</div>
              </div>
            ))}
          </div>
          {actions && <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actions}</div>}
        </>
      )}
    </Card>
  );
}

export interface InfoCardItem {
  title: string;
  lines: React.ReactNode[];
  link?: { label: string; onClick: () => void };
}

/** Hai card thông tin / gợi ý ở cuối trang. */
export function InfoCards({ items }: { items: InfoCardItem[] }) {
  return (
    <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
      {items.map(item => (
        <Col key={item.title} xs={24} lg={24 / items.length}>
          <Card style={{ height: '100%' }}>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>{item.title}</div>
            {item.lines.map((l, i) => (
              <div key={i} style={{ color: colors.textSecondary, fontSize: 12.5, lineHeight: 1.7 }}>{l}</div>
            ))}
            {item.link && (
              <div style={{ marginTop: 10 }}>
                <span className="wms-link" onClick={item.link.onClick}>{item.link.label} <ArrowRightOutlined /></span>
              </div>
            )}
          </Card>
        </Col>
      ))}
    </Row>
  );
}

/** Bố cục danh sách (trái) + panel chi tiết (phải). */
export function ListDetailLayout({ list, detail }: { list: React.ReactNode; detail: React.ReactNode }) {
  return (
    <Row gutter={[16, 16]} align="stretch">
      <Col xs={24} xl={17}>{list}</Col>
      <Col xs={24} xl={7}>{detail}</Col>
    </Row>
  );
}

type ListFn = (params: Record<string, unknown>) => Promise<{ data: { totalCount: number } }>;

/**
 * Đếm số bản ghi theo từng trạng thái (gọi list với pageSize=1 — chỉ đọc).
 * Trả về { all, [status]: count }. Khóa '' = tất cả.
 */
export function useStatusCounts(listFn: ListFn, statuses: string[], baseParams: Record<string, unknown> = {}, refreshKey: unknown = 0) {
  const [counts, setCounts] = useState<Record<string, number | null>>({});
  const baseKey = JSON.stringify(baseParams);
  const statusKey = statuses.join('|');

  useEffect(() => {
    let cancelled = false;
    const keys = ['', ...statuses];
    Promise.allSettled(keys.map(s => listFn({ ...baseParams, pageSize: 1, page: 1, ...(s ? { status: s } : {}) })))
      .then(results => {
        if (cancelled) return;
        const next: Record<string, number | null> = {};
        results.forEach((r, i) => { next[keys[i]] = r.status === 'fulfilled' ? r.value.data.totalCount : null; });
        setCounts(next);
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey, statusKey, refreshKey]);

  return counts;
}

/** Định dạng ngày dd/MM/yyyy (hoặc kèm giờ). */
export function fmtDate(v?: string | null, withTime = false) {
  if (!v) return '—';
  const d = new Date(v);
  return withTime ? d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : d.toLocaleDateString('vi-VN');
}
