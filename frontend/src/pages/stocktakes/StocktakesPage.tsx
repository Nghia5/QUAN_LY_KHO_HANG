import { useEffect, useState, useCallback } from 'react';
import {
  Table, Button, Space, Input, Select, Drawer, Descriptions, App,
  Divider, Statistic, Row, Col, Modal, Form, InputNumber, Card, Tag, Alert,
  Typography
} from 'antd';
import {
  PlusOutlined, ReloadOutlined, EyeOutlined, CheckSquareOutlined,
  EditOutlined, DownloadOutlined
} from '@ant-design/icons';
import type {
  StocktakeSummary, StocktakeDetail, WarehouseResponse,
  ProductResponse, LocationResponse
} from '../../types';
import {
  stocktakesApi, warehousesApi, productsApi, locationsApi, extractItems
} from '../../api/services';
import { Can } from '../../components/Access';
import { useAuth } from '../../contexts/AuthContext';
import { canEditAttachments } from '../../constants/documentPermissions';
import { useNavigate } from 'react-router-dom';
import { AuditOutlined as PanelIcon } from '@ant-design/icons';
import { KpiRow, StatusTabs, DetailPanel, InfoCards, ListDetailLayout, useStatusCounts, fmtDate } from '../../components/Workspace';
import { P } from '../../constants/permissions';
import { StatusTag, DocumentActions } from '../../components/DocumentActions';
import { DocumentAttachments } from '../../components/DocumentAttachments';
import { exportToCsv } from '../../utils/exportReceipt';

export default function StocktakesPage() {
  const { hasPermission } = useAuth();
  const { message, modal } = App.useApp();
  const [data, setData] = useState<StocktakeSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [warehouses, setWarehouses] = useState<WarehouseResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [locations, setLocations] = useState<LocationResponse[]>([]);

  const [params, setParams] = useState<Record<string, any>>({ page: 1, pageSize: 20 });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const navigate = useNavigate();
  const counts = useStatusCounts(stocktakesApi.list as any, ["Completed","InProgress","PendingApproval"], {}, data);
  const [detail, setDetail] = useState<StocktakeDetail | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Modal tạo đợt kiểm kê
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm] = Form.useForm();

  // Modal ghi nhận số đếm kiểm kê (Count Item)
  const [countModalOpen, setCountModalOpen] = useState(false);
  const [countForm] = Form.useForm();
  const [selectedLineForCount, setSelectedLineForCount] = useState<any | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: res } = await stocktakesApi.list(params);
      setData(res.items);
      setTotal(res.totalCount);
    } catch {
      message.error('Không thể tải danh sách đợt kiểm kê');
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    warehousesApi.list({ pageSize: 100 }).then(r => setWarehouses(extractItems(r.data))).catch(() => setWarehouses([]));
    productsApi.list({ pageSize: 100 }).then(r => setProducts(extractItems(r.data))).catch(() => setProducts([]));
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const showDetail = async (id: number) => {
    try {
      const { data } = await stocktakesApi.get(id);
      setDetail(data);
      setDrawerOpen(true);
      if (data.warehouseId) {
        locationsApi.list(data.warehouseId, { pageSize: 100 })
          .then(r => setLocations(extractItems(r.data)))
          .catch(() => setLocations([]));
      }
    } catch {
      message.error('Lỗi khi tải chi tiết đợt kiểm kê');
    }
  };

  const handleAction = async (action: string, reason?: string) => {
    if (!detail) return;
    const act = action.toLowerCase();
    if (act === 'delete') {
      try {
        await stocktakesApi.delete(detail.id);
        message.success('Đã xóa đợt kiểm kê thành công');
        setDrawerOpen(false);
        fetchData();
      } catch (err: any) {
        message.error(err.response?.data?.detail || err.response?.data?.message || 'Không thể xóa phiếu');
      }
      return;
    }
    if (act === 'count') {
      countForm.resetFields();
      setSelectedLineForCount(null);
      setCountModalOpen(true);
      return;
    }
    if (act === 'submit') {
      // Backend yêu cầu: có ít nhất 1 dòng và mọi dòng đều đã nhập số đếm
      const lines = detail.lines || [];
      const uncounted = lines.filter(l => l.countedQuantity == null);
      if (lines.length === 0) {
        modal.warning({
          title: 'Chưa thể gửi duyệt',
          content: 'Phiếu kiểm kê không có dòng nào: lúc chốt số tồn, phạm vi kiểm kê không có hàng tồn. '
            + 'Nếu có hàng thực tế, hãy dùng "Thêm hàng phát hiện khi đếm" rồi gửi duyệt; nếu không, hãy hủy phiếu.',
          okText: 'Đã hiểu',
        });
        return;
      }
      if (uncounted.length > 0) {
        modal.warning({
          title: `Còn ${uncounted.length}/${lines.length} dòng chưa nhập số đếm`,
          content: (
            <div>
              <p>Phải nhập số đếm cho <b>tất cả</b> các dòng (kể cả dòng khớp với tồn hệ thống) trước khi gửi duyệt:</p>
              <ul style={{ maxHeight: 220, overflow: 'auto', paddingLeft: 18 }}>
                {uncounted.map(l => (
                  <li key={l.id}>{l.productSku} - {l.productName} @ <b>{l.locationCode}</b></li>
                ))}
              </ul>
            </div>
          ),
          width: 560,
          okText: 'Đã hiểu',
        });
        return;
      }
    }
    if (act === 'edit') {
      message.info('Để chỉnh sửa phạm vi, bạn có thể xóa đợt kiểm kê nháp này và tạo lại.');
      return;
    }
    const fn = (stocktakesApi as any)[act] || (stocktakesApi as any)[action];
    if (fn) {
      try {
        if (reason) await fn(detail.id, reason);
        else await fn(detail.id);
        message.success('Thao tác thành công');
        await showDetail(detail.id);
        fetchData();
      } catch (err: any) {
        const msg = err.response?.data?.detail || err.response?.data?.message || err.message || 'Thao tác không thành công';
        if (err.response?.status === 422) {
          modal.warning({
            title: 'Quy tắc nghiệp vụ WMS',
            content: (
              <div>
                <p>Hệ thống không thể thực hiện thao tác do ràng buộc nghiệp vụ kho:</p>
                <div
                  style={{
                    background: '#fffbe6',
                    border: '1px solid #ffe58f',
                    padding: '10px 14px',
                    borderRadius: 6,
                    color: '#d46b08',
                    fontSize: 13,
                    lineHeight: 1.6,
                    marginTop: 8,
                  }}
                >
                  {msg}
                </div>
              </div>
            ),
            width: 540,
            okText: 'Đã hiểu',
          });
        } else {
          message.error(msg);
        }
      }
    } else {
      message.warning(`Chưa hỗ trợ thao tác: ${action}`);
    }
  };

  const handleCreateStocktake = async (values: any) => {
    try {
      await stocktakesApi.create({
        warehouseId: values.warehouseId,
        note: values.note,
      });
      message.success('Khởi tạo đợt kiểm kê thành công!');
      setCreateModalOpen(false);
      createForm.resetFields();
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.detail || err.response?.data?.message || 'Không thể tạo đợt kiểm kê');
    }
  };

  // Chỉ nhập số đếm khi phiếu đang ở bước đếm (đã Snapshot, chưa gửi duyệt)
  const canCount = !!detail?.availableActions?.some(a => String(a).toLowerCase() === 'count')
    && hasPermission(P.StocktakeCount, detail.warehouseId);
  const binLocations = locations.filter(l => l.type === 'Bin' && l.isActive);

  const handleRecordCount = async (values: any) => {
    if (!detail) return;
    try {
      await stocktakesApi.counts(detail.id, [
        {
          productId: selectedLineForCount ? selectedLineForCount.productId : values.productId,
          locationId: selectedLineForCount ? selectedLineForCount.locationId : values.locationId,
          countedQuantity: Number(values.countedQuantity),
        }
      ]);
      message.success('Đã ghi nhận số lượng kiểm đếm!');
      setCountModalOpen(false);
      countForm.resetFields();
      setSelectedLineForCount(null);
      await showDetail(detail.id);
    } catch (err: any) {
      const data = err.response?.data;
      const msg = (data?.errors && Object.values(data.errors as Record<string, string[]>).flat().join(' '))
        || data?.detail || data?.message || 'Không thể cập nhật số lượng kiểm đếm';
      modal.error({ title: 'Không thể ghi nhận số đếm', content: msg, okText: 'Đã hiểu' });
    }
  };

  const columns = [
    { title: 'Số phiếu', dataIndex: 'documentNo', width: 140, render: (v: string) => <b>{v}</b> },
    { title: 'Kho kiểm kê', dataIndex: 'warehouseCode', width: 120 },
    { title: 'Tổng dòng', dataIndex: 'lineCount', width: 90 },
    { title: 'Đã đếm', dataIndex: 'countedLines', width: 90, render: (v: number) => <Tag color="blue">{v}</Tag> },
    {
      title: 'Có chênh lệch',
      dataIndex: 'linesWithDifference',
      width: 120,
      render: (v: number) => <Tag color={v > 0 ? 'red' : 'green'}>{v} dòng</Tag>
    },
    { title: 'Trạng thái', dataIndex: 'status', width: 130, render: (v: any) => <StatusTag status={v} /> },
    {
      title: 'Thao tác',
      width: 90,
      fixed: 'right' as const,
      render: (_: any, r: StocktakeSummary) => (
        <Button icon={<EyeOutlined />} size="small" type="primary" ghost onClick={() => showDetail(r.id)}>
          Xem
        </Button>
      ),
    },
  ];

  const selected = data.find(r => r.id === selectedId) ?? data[0];

  return (
    <div>
      <KpiRow items={[
        { title: 'Tổng đợt kiểm kê', value: counts[''], hint: 'đợt trong hệ thống' },
        { title: 'Đã hoàn tất', value: counts.Completed, hint: 'đợt đã chốt số liệu' },
        { title: 'Đang kiểm đếm', value: counts.InProgress, hint: 'đợt đang thực hiện', tone: counts.InProgress ? 'info' : undefined },
        { title: 'Chờ đối soát', value: counts.PendingApproval, hint: 'đợt cần phê duyệt', tone: counts.PendingApproval ? 'warning' : undefined },
      ]} />

      <ListDetailLayout list={<>
      <Card
        className="wms-list-card"
        title="Danh sách đợt kiểm kê"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={fetchData} />
            <Can rule={{ any: [P.StocktakeCreate] }}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                createForm.resetFields();
                setCreateModalOpen(true);
              }}
            >
              Tạo đợt kiểm kê mới
            </Button>
            </Can>
          </Space>
        }
        style={{ marginBottom: 16 }}
      >
        <StatusTabs
          value={params.status ?? ''}
          onChange={k => setParams(prev => ({ ...prev, status: k || undefined, page: 1 }))}
          items={[{ key: '', label: 'Tất cả', count: counts[''] }, { key: 'InProgress', label: 'Đang kiểm đếm', count: counts.InProgress }, { key: 'PendingApproval', label: 'Chờ đối soát', count: counts.PendingApproval }, { key: 'Completed', label: 'Hoàn tất', count: counts.Completed }]}
        />
        <Space wrap>
          <Input.Search
            placeholder="Tìm theo số phiếu..."
            allowClear
            onSearch={(v) => setParams(p => ({ ...p, keyword: v, page: 1 }))}
            style={{ width: 260 }}
          />
          <Select
            placeholder="Lọc theo kho"
            allowClear
            style={{ width: 220 }}
            onChange={(v) => setParams(p => ({ ...p, warehouseId: v, page: 1 }))}
            options={(warehouses || []).map(w => ({ value: w.id, label: w.name }))}
          />
        </Space>
      </Card>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        scroll={{ x: 900 }}
        rowClassName={(r) => (r.id === selected?.id ? 'wms-row-selected' : '')}
        onRow={(r) => ({ onClick: () => setSelectedId(r.id), style: { cursor: 'pointer' } })}
        pagination={{
          current: params.page,
          pageSize: params.pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `Tổng ${t} đợt kiểm kê`,
        }}
        onChange={(p) => setParams(prev => ({ ...prev, page: p.current || 1, pageSize: p.pageSize || 20 }))}
      />
      </>} detail={
        <DetailPanel
          title="Tiến độ kiểm kê"
          icon={<PanelIcon />}
          heading={selected?.documentNo}
          sub={selected ? `Kho ${selected.warehouseCode}` : undefined}
          tag={selected && <StatusTag status={selected.status} />}
          fields={selected ? [
              { label: 'Kho kiểm kê', value: selected.warehouseCode },
              { label: 'Số dòng tồn', value: selected.lineCount },
              { label: 'Đã kiểm', value: `${selected.countedLines} / ${selected.lineCount} dòng · ${selected.lineCount ? Math.round((selected.countedLines / selected.lineCount) * 100) : 0}%` },
              { label: 'Dòng chênh lệch', value: selected.linesWithDifference },
              { label: 'Ngày tạo', value: fmtDate(selected.createdAt, true) },
            ] : []}
          actions={selected && <Button icon={<EyeOutlined />} onClick={() => showDetail(selected.id)}>Xem / xử lý phiếu</Button>}
          emptyText="Chưa có dữ liệu"
        />
      } />

      <InfoCards items={[
        { title: 'Quy trình kiểm kê', lines: ['Chụp số liệu → Kiểm đếm từng dòng → Gửi duyệt → Hoàn tất', 'Phải đếm đủ tất cả các dòng trước khi gửi duyệt.'] },
        { title: 'Xử lý chênh lệch', lines: ['Chênh lệch được ghi nhận khi đợt kiểm kê hoàn tất.'], link: { label: 'Xem phiếu điều chỉnh', onClick: () => navigate('/stock-adjustments') } },
      ]} />

      {/* Modal Tạo Đợt Kiểm Kê */}
      <Modal
        title="Tạo đợt kiểm kê"
        open={createModalOpen}
        onCancel={() => setCreateModalOpen(false)}
        onOk={() => createForm.submit()}
        okText="Bắt đầu kiểm kê"
        cancelText="Hủy"
      >
        <Alert
          type="info"
          showIcon
          message="Lưu ý kiểm kê"
          description="Khi bắt đầu kiểm kê, hệ thống sẽ tự động chụp lại tồn kho hiện tại (Snapshot). Đội ngũ kho sau đó đi kiểm đếm và ghi nhận số lượng thực tế."
          style={{ marginBottom: 16 }}
        />
        <Form form={createForm} layout="vertical" onFinish={handleCreateStocktake}>
          <Form.Item
            name="warehouseId"
            label="Kho hàng cần kiểm kê"
            rules={[{ required: true, message: 'Vui lòng chọn kho kiểm kê' }]}
          >
            <Select
              placeholder="Chọn kho kiểm kê"
              options={(warehouses || []).map(w => ({ value: w.id, label: `${w.name} (${w.code})` }))}
            />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú đợt kiểm kê">
            <Input.TextArea rows={2} placeholder="VD: Kiểm kê định kỳ tháng 11, kiểm tra đột xuất..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal Nhập Số Đếm Thực Tế */}
      <Modal
        title="Ghi nhận số lượng kiểm đếm thực tế"
        open={countModalOpen}
        onCancel={() => { setCountModalOpen(false); setSelectedLineForCount(null); }}
        onOk={() => countForm.submit()}
        okText="Cập nhật số đếm"
        cancelText="Hủy"
      >
        <Form form={countForm} layout="vertical" onFinish={handleRecordCount}>
          {selectedLineForCount && (
            <Alert
              message={`Sản phẩm: ${selectedLineForCount.productSku} - ${selectedLineForCount.productName}`}
              description={`Vị trí: ${selectedLineForCount.locationCode} | Tồn hệ thống lúc chụp: ${selectedLineForCount.systemQuantity}`}
              style={{ marginBottom: 16 }}
            />
          )}

          {!selectedLineForCount && (
            <>
              <Form.Item name="productId" label="Sản phẩm" rules={[{ required: true }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Chọn sản phẩm"
                  options={(products || []).map(p => ({ value: p.id, label: `${p.sku} - ${p.name}` }))}
                />
              </Form.Item>
              <Form.Item
                name="locationId"
                label="Vị trí kho (chỉ Bin trong phạm vi kiểm kê)"
                rules={[{ required: true, message: 'Chọn vị trí Bin' }]}
              >
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Chọn vị trí ô chứa (Bin)"
                  notFoundContent="Kho này chưa có Bin nào đang hoạt động"
                  options={binLocations.map(l => ({ value: l.id, label: `${l.code} - ${l.name}` }))}
                />
              </Form.Item>
            </>
          )}

          <Form.Item
            name="countedQuantity"
            label="Số lượng thực tế đếm được"
            rules={[{ required: true, message: 'Vui lòng nhập số đếm' }]}
          >
            <InputNumber min={0} style={{ width: '100%' }} placeholder="Nhập số thực tế đếm được" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Drawer Chi tiết Phiếu Kiểm Kê */}
      <Drawer
        title={`Chi tiết đợt kiểm kê: ${detail?.documentNo || ''}`}
        width={780}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        extra={
          <Button
            icon={<DownloadOutlined />}
            onClick={() => {
              if (!detail) return;
              const headers = ['Mã SP', 'Tên sản phẩm', 'Vị trí', 'Tồn sổ sách', 'Thực tế đếm', 'Chênh lệch'];
              const rows = (detail.lines || []).map(l => [
                l.productSku,
                l.productName,
                l.locationCode,
                l.systemQuantity,
                l.countedQuantity !== undefined && l.countedQuantity !== null ? l.countedQuantity : 'Chưa đếm',
                l.difference ?? '-',
              ]);
              exportToCsv(`KiemKe_${detail.documentNo}`, headers, rows);
            }}
          >
            Xuất CSV
          </Button>
        }
      >
        {detail && (
          <>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="Số phiếu">{detail.documentNo}</Descriptions.Item>
              <Descriptions.Item label="Trạng thái"><StatusTag status={detail.status} /></Descriptions.Item>
              <Descriptions.Item label="Kho kiểm">{detail.warehouseCode}</Descriptions.Item>
              <Descriptions.Item label="Ghi chú">{detail.note || '-'}</Descriptions.Item>
            </Descriptions>

            <Row gutter={16} style={{ marginTop: 16, marginBottom: 16 }}>
              <Col span={8}>
                <Card size="small">
                  <Statistic title="Tổng mặt hàng" value={detail.totals?.lineCount ?? detail.lines?.length ?? 0} />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="Đã kiểm đếm"
                    value={detail.totals?.countedLines ?? 0}
                    valueStyle={{ color: '#1677ff' }}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="Số mặt hàng chênh lệch"
                    value={detail.totals?.linesWithDifference ?? 0}
                    valueStyle={{ color: '#cf1322' }}
                  />
                </Card>
              </Col>
            </Row>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Typography.Text strong>Chi tiết dòng kiểm kê:</Typography.Text>
              {canCount && (
                <Button
                  size="small"
                  type="primary"
                  icon={<CheckSquareOutlined />}
                  onClick={() => {
                    countForm.resetFields();
                    setSelectedLineForCount(null);
                    setCountModalOpen(true);
                  }}
                >
                  Thêm hàng phát hiện khi đếm
                </Button>
              )}
            </div>

            {!canCount && detail.lines?.length === 0 && (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                message='Phiếu chưa chốt số tồn. Bấm "Chốt số tồn (Snapshot)" ở phần Quy trình xử lý bên dưới để bắt đầu đếm.'
              />
            )}

            <Table
              size="small"
              rowKey="id"
              dataSource={detail.lines}
              pagination={false}
              columns={[
                { title: 'Sản phẩm', render: (_: any, r: any) => `${r.productSku} - ${r.productName}` },
                { title: 'Vị trí', dataIndex: 'locationCode', width: 90 },
                { title: 'Tồn hệ thống', dataIndex: 'systemQuantity', width: 100, render: (v: number) => v?.toLocaleString() },
                {
                  title: 'Thực tế đếm',
                  dataIndex: 'countedQuantity',
                  width: 110,
                  render: (v: number | null | undefined) => v != null ? <b>{v.toLocaleString()}</b> : <Tag color="orange">Chưa đếm</Tag>
                },
                {
                  title: 'Chênh lệch',
                  dataIndex: 'difference',
                  width: 100,
                  render: (v: number) => {
                    if (v === undefined || v === null) return '-';
                    if (v === 0) return <Tag color="green">Khớp (0)</Tag>;
                    return <Tag color={v > 0 ? 'blue' : 'red'}>{v > 0 ? `+${v}` : v}</Tag>;
                  }
                },
                {
                  title: 'Đếm',
                  width: 70,
                  render: (_: any, r: any) => (
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      disabled={!canCount}
                      title={canCount ? 'Nhập số đếm' : 'Chỉ nhập số đếm khi phiếu đang kiểm kê'}
                      onClick={() => {
                        setSelectedLineForCount(r);
                        countForm.setFieldsValue({ countedQuantity: r.countedQuantity ?? r.systemQuantity });
                        setCountModalOpen(true);
                      }}
                    />
                  )
                }
              ]}
            />

            <Divider orientation="left">Quy trình xử lý</Divider>
            <DocumentActions
              availableActions={detail.availableActions}
              onAction={handleAction}
              doc={{ kind: 'Stocktake', warehouseId: detail.warehouseId }}
            />

            <Divider orientation="left">Tệp đính kèm (Biên bản kiểm kê, phiếu ghi chép)</Divider>
            <DocumentAttachments
              documentType="Stocktake"
              documentId={detail.id}
              readonly={detail.status === 'Completed' || detail.status === 'Cancelled' || !canEditAttachments(hasPermission, { kind: 'Stocktake', warehouseId: detail.warehouseId })}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}
