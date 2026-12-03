import { Card, Col, Row, Table, Tag, Empty, Button, Space } from 'antd';
import {
  HomeOutlined, InboxOutlined, WarningOutlined, StopOutlined, RightOutlined,
  ArrowRightOutlined, ThunderboltOutlined, ExperimentOutlined, PlusOutlined,
  ExportOutlined, ImportOutlined, SyncOutlined, DownloadOutlined,
} from '@ant-design/icons';
import { Can } from '../../components/Access';
import { P, ROUTE_ACCESS } from '../../constants/permissions';
import PageActions from '../../components/PageActions';
import { exportToCsv } from '../../utils/exportReceipt';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { inventoryApi, warehousesApi, stockMovementsApi } from '../../api/services';
import type { InventoryResponse, StockMovementResponse } from '../../types';
import { colors } from '../../theme';
import MovementChart from '../../components/MovementChart';

const MOVEMENT_LABELS: Record<string, { label: string; color: string }> = {
  Receipt: { label: 'Nhập kho', color: colors.primary },
  Issue: { label: 'Xuất kho', color: colors.danger },
  TransferIn: { label: 'Chuyển đến', color: colors.info },
  TransferOut: { label: 'Chuyển đi', color: colors.info },
  AdjustmentIn: { label: 'Điều chỉnh tăng', color: colors.warning },
  AdjustmentOut: { label: 'Điều chỉnh giảm', color: colors.warning },
  StocktakeIn: { label: 'Kiểm kê tăng', color: colors.textSecondary },
  StocktakeOut: { label: 'Kiểm kê giảm', color: colors.textSecondary },
};
// API có thể trả enum dạng số hoặc chuỗi
const MOVEMENT_BY_NUMBER = ['', 'Receipt', 'Issue', 'TransferIn', 'TransferOut', 'AdjustmentIn', 'AdjustmentOut', 'StocktakeIn', 'StocktakeOut'];
const movementMeta = (t: number | string) =>
  MOVEMENT_LABELS[typeof t === 'number' ? MOVEMENT_BY_NUMBER[t] : t] ?? { label: String(t), color: colors.textSecondary };

function Kpi({ title, value, hint, icon, tone, hintColor }: {
  title: string; value: number; hint: string; icon: React.ReactNode;
  tone: { bg: string; fg: string }; hintColor?: string;
}) {
  return (
    <Card className="wms-kpi">
      <div className="wms-kpi-top">
        <span>{title}</span>
        <span className="wms-kpi-icon" style={{ background: tone.bg, color: tone.fg }}>{icon}</span>
      </div>
      <div className="wms-kpi-value">
        <b>{value.toLocaleString('vi-VN')}</b>
        <span style={hintColor ? { color: hintColor } : undefined}>{hint}</span>
      </div>
    </Card>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ warehouses: 0, products: 0, lowStock: 0, outOfStock: 0 });
  const [lowItems, setLowItems] = useState<InventoryResponse[]>([]);
  const [movements, setMovements] = useState<StockMovementResponse[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // allSettled: an account without access to one of the lists still sees the other figures.
    Promise.allSettled([
      warehousesApi.list({ pageSize: 1 }),
      inventoryApi.list({ pageSize: 1 }),
      inventoryApi.list({ pageSize: 6, stockStatus: 2 }),
      inventoryApi.list({ pageSize: 1, stockStatus: 3 }),
      stockMovementsApi.list({ pageSize: 6 }),
    ]).then(([w, i, low, out, mv]) => {
      const count = (r: PromiseSettledResult<{ data: { totalCount: number } }>) => r.status === 'fulfilled' ? r.value.data.totalCount : 0;
      setStats({
        warehouses: count(w),
        products: count(i),
        lowStock: count(low),
        outOfStock: count(out),
      });
      setLowItems(low.status === 'fulfilled' ? low.value.data.items : []);
      setMovements(mv.status === 'fulfilled' ? mv.value.data.items : []);
    }).finally(() => setLoading(false));
  }, []);

  const attention = [
    {
      icon: <WarningOutlined />, tone: { bg: colors.warningSoft, fg: colors.warning },
      title: 'Tồn kho dưới định mức', sub: `${stats.lowStock} dòng tồn cần được bổ sung`, to: '/inventory',
    },
    {
      icon: <StopOutlined />, tone: stats.outOfStock > 0 ? { bg: colors.dangerSoft, fg: colors.danger } : { bg: colors.primarySoft, fg: colors.primary },
      title: stats.outOfStock > 0 ? `${stats.outOfStock} dòng đã hết hàng` : 'Không có sản phẩm hết hàng',
      sub: stats.outOfStock > 0 ? 'Cần lập phiếu nhập hoặc điều chuyển' : 'Tiếp tục duy trì mức tồn an toàn', to: '/inventory',
    },
    {
      icon: <ExperimentOutlined />, tone: { bg: colors.infoSoft, fg: colors.info },
      title: 'Kiểm soát lô & hạn dùng', sub: 'Xem nhanh các lô cần theo dõi', to: '/batches',
    },
  ];

  // Xuất CSV số liệu tổng quan + danh sách tồn thấp đang hiển thị (chỉ đọc)
  const exportReport = () => {
    const headers = ['Chỉ số / Sản phẩm', 'SKU', 'Kho', 'Vị trí', 'Tồn thực tế', 'Đặt giữ', 'Khả dụng'];
    const rows: (string | number)[][] = [
      ['Tổng kho hàng', '', '', '', stats.warehouses, '', ''],
      ['Dòng tồn kho', '', '', '', stats.products, '', ''],
      ['Tồn kho thấp', '', '', '', stats.lowStock, '', ''],
      ['Hết hàng', '', '', '', stats.outOfStock, '', ''],
      ...lowItems.map(r => [r.productName, r.productSku, r.warehouseName, r.locationCode, r.quantity, r.reservedQuantity, r.availableQuantity]),
    ];
    exportToCsv(`TongQuanKho_${new Date().toISOString().slice(0, 10)}`, headers, rows);
  };

  return (
    <div>
      <PageActions>
        <Button icon={<DownloadOutlined />} onClick={exportReport}>Xuất báo cáo</Button>
        <Can rule={{ any: [P.GoodsReceiptCreate] }}>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/goods-receipts')}>Tạo phiếu nhập</Button>
        </Can>
      </PageActions>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} xl={6}>
          <Kpi title="Tổng kho hàng" value={stats.warehouses} hint="kho đang quản lý" icon={<HomeOutlined />}
            tone={{ bg: colors.primarySoft, fg: colors.primary }} />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Kpi title="Dòng tồn kho" value={stats.products} hint="dòng tồn trên hệ thống" icon={<InboxOutlined />}
            tone={{ bg: colors.infoSoft, fg: colors.info }} />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Kpi title="Tồn kho thấp" value={stats.lowStock} hint="cần bổ sung hàng" icon={<WarningOutlined />}
            tone={{ bg: colors.warningSoft, fg: colors.warning }} hintColor={stats.lowStock > 0 ? colors.warning : undefined} />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Kpi title="Hết hàng" value={stats.outOfStock} hint={stats.outOfStock > 0 ? 'dòng đã hết hàng' : 'không có dòng hết hàng'} icon={<StopOutlined />}
            tone={{ bg: colors.dangerSoft, fg: colors.danger }} hintColor={stats.outOfStock > 0 ? colors.danger : undefined} />
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} xl={16}>
          <MovementChart />
        </Col>
        <Col xs={24} xl={8}>
          <Card
            title="Cần chú ý"
            extra={<Tag color={stats.lowStock + stats.outOfStock > 0 ? 'warning' : 'success'}>{stats.lowStock + stats.outOfStock}</Tag>}
            style={{ height: '100%' }}
          >
            {attention.map(a => (
              <div key={a.title} className="wms-alert-row" onClick={() => navigate(a.to)}>
                <span className="wms-kpi-icon" style={{ background: a.tone.bg, color: a.tone.fg, width: 32, height: 32 }}>{a.icon}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="wms-alert-title">{a.title}</div>
                  <div className="wms-alert-sub">{a.sub}</div>
                </div>
                <RightOutlined style={{ color: colors.textMuted, fontSize: 11 }} />
              </div>
            ))}
            <div style={{ textAlign: 'center', marginTop: 10 }}>
              <span className="wms-link" onClick={() => navigate('/n8n-alerts')}>Xem tất cả cảnh báo <ArrowRightOutlined /></span>
            </div>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={24}>
          <Card
            title={<Space>Tồn kho cần chú ý <Tag>Dưới định mức</Tag></Space>}
            extra={<span className="wms-link" onClick={() => navigate('/inventory')}>Xem toàn bộ tồn kho <ArrowRightOutlined /></span>}
            styles={{ body: { padding: 0 } }}
            style={{ height: '100%' }}
          >
            <Table
              size="middle"
              rowKey="id"
              loading={loading}
              dataSource={lowItems}
              pagination={false}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có dòng tồn nào dưới định mức" /> }}
              onRow={() => ({ onClick: () => navigate('/inventory') })}
              columns={[
                {
                  title: 'Sản phẩm / SKU',
                  render: (_: unknown, r: InventoryResponse) => (
                    <div>
                      <div style={{ fontWeight: 600 }}>{r.productName}</div>
                      <div style={{ fontSize: 12, color: colors.textMuted }}>{r.productSku}</div>
                    </div>
                  ),
                },
                {
                  title: 'Kho / Vị trí',
                  render: (_: unknown, r: InventoryResponse) => (
                    <div>
                      <div>{r.warehouseName}</div>
                      <div style={{ fontSize: 12, color: colors.textMuted }}>{r.locationCode}</div>
                    </div>
                  ),
                },
                { title: 'Tồn thực tế', dataIndex: 'quantity', align: 'right' as const, render: (v: number) => v?.toLocaleString('vi-VN') },
                { title: 'Đặt giữ', dataIndex: 'reservedQuantity', align: 'right' as const, render: (v: number) => <span style={{ color: colors.textMuted }}>{v?.toLocaleString('vi-VN')}</span> },
                { title: 'Khả dụng', dataIndex: 'availableQuantity', align: 'right' as const, render: (v: number) => <b style={{ color: colors.warning }}>{v?.toLocaleString('vi-VN')}</b> },
                { title: 'Trạng thái', render: () => <Tag color="warning">● Tồn kho thấp</Tag> },
              ]}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} xl={16}>
          <Card
            title="Hoạt động gần đây"
            extra={<span className="wms-link" onClick={() => navigate('/stock-movements')}>Lịch sử kho <ArrowRightOutlined /></span>}
            style={{ height: '100%' }}
          >
            {movements.length === 0 && !loading && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có biến động kho" />}
            {movements.map(m => {
              const meta = movementMeta(m.movementType);
              return (
                <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', fontSize: 13 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 999, background: meta.color, flexShrink: 0 }} />
                  <b style={{ minWidth: 110 }}>{m.referenceNo || `#${m.id}`}</b>
                  <span style={{ minWidth: 110, color: colors.textSecondary }}>{meta.label}</span>
                  <span style={{ flex: 1, color: colors.textMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {m.warehouseCode} · {m.productName}
                  </span>
                  <b style={{ color: m.quantity >= 0 ? colors.primary : colors.danger }}>
                    {m.quantity >= 0 ? '+' : '−'}{Math.abs(m.quantity).toLocaleString('vi-VN')}
                  </b>
                  <span style={{ width: 44, textAlign: 'right', color: colors.textMuted, fontSize: 12 }}>
                    {new Date(m.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              );
            })}
          </Card>
        </Col>

        <Col xs={24} xl={8}>
          <Card className="wms-automation" style={{ height: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 15 }}>
                <ThunderboltOutlined style={{ color: colors.primary }} /> Tự động hóa N8N
              </span>
              <span style={{ fontSize: 11, color: colors.textMuted, fontWeight: 600 }}>GỢI Ý</span>
            </div>
            <div style={{ fontWeight: 600, marginTop: 14 }}>Chủ động với mọi biến động tồn kho</div>
            <p style={{ color: colors.textSecondary, margin: '6px 0 16px' }}>
              Thiết lập thông báo tồn thấp, hết hàng và lô sắp hết hạn gửi tới Telegram / Email qua N8N.
            </p>
            <div><span className="wms-link" onClick={() => navigate('/n8n-alerts')}>Thiết lập cảnh báo <ArrowRightOutlined /></span></div>
            <Space wrap style={{ marginTop: 18 }}>
              <Can rule={ROUTE_ACCESS['/goods-receipts']}><Button size="small" icon={<ImportOutlined />} onClick={() => navigate('/goods-receipts')}>Nhập kho</Button></Can>
              <Can rule={ROUTE_ACCESS['/goods-issues']}><Button size="small" icon={<ExportOutlined />} onClick={() => navigate('/goods-issues')}>Xuất kho</Button></Can>
              <Can rule={ROUTE_ACCESS['/stock-transfers']}><Button size="small" icon={<SyncOutlined />} onClick={() => navigate('/stock-transfers')}>Chuyển kho</Button></Can>
            </Space>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
