import { useEffect, useState } from 'react';
import { Card, Select, Empty, Spin, Tooltip } from 'antd';
import { stockMovementsApi } from '../api/services';
import { colors } from '../theme';

type Row = { date: string; inQuantity: number; outQuantity: number };

const OUT_COLOR = '#A9BCD4';

/** Biểu đồ cột "Biến động nhập – xuất kho" (SVG thuần, không cần thư viện). */
export default function MovementChart() {
  const [days, setDays] = useState(7);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    stockMovementsApi.daily({ days })
      .then(r => r.data)
      // API chưa có endpoint /daily (chưa khởi động lại) → tự tổng hợp từ lịch sử biến động.
      .catch(() => aggregateFromHistory(days))
      .then(data => { if (!cancelled) { setRows(data); setFailed(false); } })
      .catch(() => { if (!cancelled) { setRows([]); setFailed(true); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [days]);

  const max = Math.max(1, ...rows.flatMap(r => [r.inQuantity, r.outQuantity]));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = [0, 1, 2, 3, 4].map(i => (top / 4) * i);
  const empty = !loading && (failed || rows.every(r => r.inQuantity === 0 && r.outQuantity === 0));

  const W = 640, H = 210, padL = 44, padB = 26, padT = 8;
  const plotW = W - padL - 8, plotH = H - padB - padT;
  const groupW = rows.length ? plotW / rows.length : 0;
  const barW = Math.max(4, Math.min(18, groupW * 0.28));
  const y = (v: number) => padT + plotH - (v / top) * plotH;

  return (
    <Card
      title="Biến động nhập – xuất kho"
      extra={
        <Select size="small" value={days} onChange={setDays} style={{ width: 150 }}
          options={[{ value: 7, label: '7 ngày gần nhất' }, { value: 14, label: '14 ngày gần nhất' }, { value: 30, label: '30 ngày gần nhất' }]} />
      }
      style={{ height: '100%' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: colors.textMuted, marginBottom: 6 }}>
        <span>Số lượng sản phẩm</span>
        <span style={{ display: 'flex', gap: 14 }}>
          <span><Dot c={colors.primary} /> Nhập kho</span>
          <span><Dot c={OUT_COLOR} /> Xuất kho</span>
        </span>
      </div>
      <Spin spinning={loading}>
        {empty ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ margin: '40px 0' }}
            description={failed ? 'Không tải được dữ liệu biến động kho' : 'Chưa có phiếu nhập / xuất hoàn tất trong khoảng này'} />
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            {ticks.map(t => (
              <g key={t}>
                <line x1={padL} x2={W - 8} y1={y(t)} y2={y(t)} stroke="#EDF1F5" />
                <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize="8" fill={colors.textMuted}>{fmt(t)}</text>
              </g>
            ))}
            {rows.map((r, i) => {
              const cx = padL + groupW * i + groupW / 2;
              const d = new Date(r.date);
              const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
              const showLabel = rows.length <= 14 || i % Math.ceil(rows.length / 10) === 0;
              return (
                <Tooltip key={r.date} title={`${label} · Nhập ${r.inQuantity.toLocaleString('vi-VN')} · Xuất ${r.outQuantity.toLocaleString('vi-VN')}`}>
                  <g style={{ cursor: 'default' }}>
                    <rect x={cx - groupW / 2} y={padT} width={groupW} height={plotH} fill="transparent" />
                    <rect x={cx - barW - 2} y={y(r.inQuantity)} width={barW} height={Math.max(0, plotH + padT - y(r.inQuantity))} rx={3} fill={colors.primary} />
                    <rect x={cx + 2} y={y(r.outQuantity)} width={barW} height={Math.max(0, plotH + padT - y(r.outQuantity))} rx={3} fill={OUT_COLOR} />
                    {showLabel && <text x={cx} y={H - 8} textAnchor="middle" fontSize="8" fill={colors.textMuted}>{label}</text>}
                  </g>
                </Tooltip>
              );
            })}
          </svg>
        )}
      </Spin>
    </Card>
  );
}

/** Ngày theo giờ địa phương dạng yyyy-MM-dd. */
function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Tổng hợp nhập (Receipt) / xuất (Issue) theo ngày từ API lịch sử biến động hiện có (chỉ đọc). */
async function aggregateFromHistory(days: number): Promise<Row[]> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));

  const buckets = new Map<string, Row>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    buckets.set(dayKey(d), { date: d.toISOString(), inQuantity: 0, outQuantity: 0 });
  }

  for (const type of ['Receipt', 'Issue'] as const) {
    for (let page = 1; page <= 30; page++) {
      const { data } = await stockMovementsApi.list({ movementType: type, from: start.toISOString(), page, pageSize: 100 });
      for (const m of data.items as { createdAt: string; quantity: number }[]) {
        const row = buckets.get(dayKey(new Date(m.createdAt)));
        if (!row) continue;
        if (type === 'Receipt') row.inQuantity += Number(m.quantity);
        else row.outQuantity += Math.abs(Number(m.quantity));
      }
      if (page * 100 >= data.totalCount) break;
    }
  }
  return [...buckets.values()];
}

function Dot({ c }: { c: string }) {
  return <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: c, marginRight: 4 }} />;
}

function niceStep(max: number) {
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

function fmt(v: number) {
  return v >= 1000 ? `${(v / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}k` : v.toLocaleString('vi-VN');
}
