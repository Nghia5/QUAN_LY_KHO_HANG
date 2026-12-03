import { useEffect, useState, useCallback } from 'react';
import {
  Table, Button, Space, Input, Select, Drawer, Descriptions, App,
  Divider, Tag, Modal, Form, InputNumber, Card
} from 'antd';
import {
  PlusOutlined, ReloadOutlined, EyeOutlined, DeleteOutlined, DownloadOutlined
} from '@ant-design/icons';
import type {
  StockAdjustmentSummary, StockAdjustmentDetail, WarehouseResponse,
  ProductResponse, LocationResponse
} from '../../types';
import {
  stockAdjustmentsApi, warehousesApi, productsApi, locationsApi, extractItems
} from '../../api/services';
import { Can } from '../../components/Access';
import { useAuth } from '../../contexts/AuthContext';
import { canEditAttachments } from '../../constants/documentPermissions';
import { useNavigate } from 'react-router-dom';
import { ToolOutlined as PanelIcon } from '@ant-design/icons';
import { KpiRow, StatusTabs, DetailPanel, InfoCards, ListDetailLayout, useStatusCounts, fmtDate } from '../../components/Workspace';
import { P } from '../../constants/permissions';
import { StatusTag, DocumentActions } from '../../components/DocumentActions';
import { DocumentAttachments } from '../../components/DocumentAttachments';
import { exportToCsv } from '../../utils/exportReceipt';
import {
  ADJUSTMENT_REASON_OPTIONS as REASON_OPTIONS,
  ADJUSTMENT_REASON_LABELS as reasonLabels,
  ADJUSTMENT_REASON_RULES,
} from '../../constants/adjustmentReasons';

/** Thông báo lỗi dễ đọc từ ProblemDetails / ValidationProblemDetails. */
const apiErrorMessage = (err: any, fallback: string): string => {
  const data = err?.response?.data;
  if (data?.errors) return Object.values(data.errors as Record<string, string[]>).flat().join(' ');
  return data?.detail || data?.message || data?.title || fallback;
};

export default function StockAdjustmentsPage() {
  const { hasPermission } = useAuth();
  const { message, modal } = App.useApp();
  const [data, setData] = useState<StockAdjustmentSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [warehouses, setWarehouses] = useState<WarehouseResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [locations, setLocations] = useState<LocationResponse[]>([]);

  const [params, setParams] = useState<Record<string, any>>({ page: 1, pageSize: 20 });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const navigate = useNavigate();
  const counts = useStatusCounts(stockAdjustmentsApi.list as any, ["Completed","PendingApproval","Draft"], {}, data);
  const [detail, setDetail] = useState<StockAdjustmentDetail | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Modal tạo điều chỉnh
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [selectedWarehouseForCreate, setSelectedWarehouseForCreate] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: res } = await stockAdjustmentsApi.list(params);
      setData(res.items);
      setTotal(res.totalCount);
    } catch {
      message.error('Không thể tải danh sách phiếu điều chỉnh');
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

  useEffect(() => {
    if (selectedWarehouseForCreate) {
      locationsApi.list(selectedWarehouseForCreate, { pageSize: 100 })
        .then(r => setLocations(extractItems(r.data)))
        .catch(() => setLocations([]));
    } else {
      setLocations([]);
    }
  }, [selectedWarehouseForCreate]);

  const showDetail = async (id: number) => {
    try {
      const { data } = await stockAdjustmentsApi.get(id);
      setDetail(data);
      setDrawerOpen(true);
    } catch {
      message.error('Lỗi khi tải chi tiết phiếu điều chỉnh');
    }
  };

  const handleAction = async (action: string, reason?: string) => {
    if (!detail) return;
    const act = action.toLowerCase();
    if (act === 'delete') {
      try {
        await stockAdjustmentsApi.delete(detail.id);
        message.success('Đã xóa phiếu điều chỉnh thành công');
        setDrawerOpen(false);
        fetchData();
      } catch (err: any) {
        message.error(err.response?.data?.detail || err.response?.data?.message || 'Không thể xóa phiếu');
      }
      return;
    }
    if (act === 'edit') {
      message.info('Để chỉnh sửa, bạn có thể xóa phiếu nháp này và tạo lại.');
      return;
    }
    const fn = (stockAdjustmentsApi as any)[act] || (stockAdjustmentsApi as any)[action];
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

  const handleCreateAdjustment = async (values: any) => {
    try {
      const selectedReasonText = REASON_OPTIONS.find(o => o.value === values.reasonCode)?.label || 'Điều chỉnh tồn kho';
      await stockAdjustmentsApi.create({
        warehouseId: values.warehouseId,
        reasonCode: values.reasonCode,
        reason: values.reason || selectedReasonText,
        note: values.note,
        lines: (values.lines || []).map((l: any) => ({
          productId: l.productId,
          locationId: l.locationId,
          adjustmentQuantity: Number(l.quantity),
          note: l.reason || values.reason || selectedReasonText,
        })),
      });
      message.success('Tạo phiếu điều chỉnh tồn kho thành công!');
      setCreateModalOpen(false);
      createForm.resetFields();
      fetchData();
    } catch (err: any) {
      modal.error({
        title: 'Không thể tạo phiếu điều chỉnh',
        content: apiErrorMessage(err, 'Không thể tạo phiếu điều chỉnh'),
        okText: 'Đã hiểu',
      });
    }
  };

  const columns = [
    { title: 'Số phiếu', dataIndex: 'documentNo', width: 140, render: (v: string) => <b>{v}</b> },
    { title: 'Kho', dataIndex: 'warehouseCode', width: 110 },
    {
      title: 'Lý do',
      dataIndex: 'reasonCode',
      width: 140,
      render: (v: keyof typeof reasonLabels) => <Tag color="blue">{reasonLabels[v] || v}</Tag>
    },
    {
      title: 'Tăng tồn',
      dataIndex: 'totalIncrease',
      width: 100,
      render: (v: number) => (v > 0 ? <Tag color="green">+{v}</Tag> : '0')
    },
    {
      title: 'Giảm tồn',
      dataIndex: 'totalDecrease',
      width: 100,
      render: (v: number) => (v > 0 ? <Tag color="red">-{v}</Tag> : '0')
    },
    { title: 'Trạng thái', dataIndex: 'status', width: 130, render: (v: any) => <StatusTag status={v} /> },
    {
      title: 'Thao tác',
      width: 90,
      fixed: 'right' as const,
      render: (_: any, r: StockAdjustmentSummary) => (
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
        { title: 'Phiếu điều chỉnh', value: counts[''], hint: 'phiếu trong hệ thống' },
        { title: 'Hoàn tất', value: counts.Completed, hint: 'đã cập nhật tồn' },
        { title: 'Chờ duyệt', value: counts.PendingApproval, hint: 'phiếu cần xem xét', tone: counts.PendingApproval ? 'warning' : undefined },
        { title: 'Bản nháp', value: counts.Draft, hint: 'phiếu chưa gửi duyệt' },
      ]} />

      <ListDetailLayout list={<>
      <Card
        className="wms-list-card"
        title="Danh sách phiếu điều chỉnh"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={fetchData} />
            <Can rule={{ any: [P.StockAdjustmentCreate] }}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                createForm.resetFields();
                setSelectedWarehouseForCreate(null);
                createForm.setFieldsValue({
                  reasonCode: 'DataCorrection',
                  lines: [{ quantity: 1 }]
                });
                setCreateModalOpen(true);
              }}
            >
              Tạo phiếu điều chỉnh mới
            </Button>
            </Can>
          </Space>
        }
        style={{ marginBottom: 16 }}
      >
        <StatusTabs
          value={params.status ?? ''}
          onChange={k => setParams(prev => ({ ...prev, status: k || undefined, page: 1 }))}
          items={[{ key: '', label: 'Tất cả', count: counts[''] }, { key: 'PendingApproval', label: 'Chờ duyệt', count: counts.PendingApproval }, { key: 'Completed', label: 'Hoàn tất', count: counts.Completed }, { key: 'Draft', label: 'Nháp', count: counts.Draft }]}
        />
        <Space wrap>
          <Input.Search
            placeholder="Tìm theo số phiếu, lý do..."
            allowClear
            onSearch={(v) => setParams(p => ({ ...p, keyword: v, page: 1 }))}
            style={{ width: 260 }}
          />
          <Select
            placeholder="Lọc theo kho"
            allowClear
            style={{ width: 200 }}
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
          showTotal: (t) => `Tổng ${t} phiếu điều chỉnh`,
        }}
        onChange={(p) => setParams(prev => ({ ...prev, page: p.current || 1, pageSize: p.pageSize || 20 }))}
      />
      </>} detail={
        <DetailPanel
          title="Yêu cầu điều chỉnh"
          icon={<PanelIcon />}
          heading={selected?.documentNo}
          sub={selected?.reason}
          tag={selected && <StatusTag status={selected.status} />}
          fields={selected ? [
              { label: 'Kho điều chỉnh', value: selected.warehouseCode },
              { label: 'Lý do', value: reasonLabels[selected.reasonCode as keyof typeof reasonLabels] ?? String(selected.reasonCode) },
              { label: 'Số dòng', value: selected.lineCount },
              { label: 'Tổng tăng', value: <span style={{ color: '#0B8A76' }}>+{selected.totalIncrease?.toLocaleString('vi-VN')}</span> },
              { label: 'Tổng giảm', value: <span style={{ color: '#D14343' }}>-{selected.totalDecrease?.toLocaleString('vi-VN')}</span> },
              { label: 'Ngày tạo', value: fmtDate(selected.createdAt, true) },
            ] : []}
          actions={selected && <Button icon={<EyeOutlined />} onClick={() => showDetail(selected.id)}>Xem / xử lý phiếu</Button>}
          emptyText="Chưa có dữ liệu"
        />
      } />

      <InfoCards items={[
        { title: 'Quy tắc điều chỉnh', lines: ['Mỗi phiếu cần lý do rõ ràng và được phê duyệt trước khi cập nhật tồn.', 'Chỉ điều chỉnh tại ô chứa cấp Bin.'] },
        { title: 'Đối chiếu kiểm kê', lines: ['Chênh lệch lớn nên được xác minh bằng một đợt kiểm kê.'], link: { label: 'Mở kiểm kê', onClick: () => navigate('/stocktakes') } },
      ]} />

      {/* Modal Tạo Phiếu Điều Chỉnh */}
      <Modal
        title="Tạo phiếu điều chỉnh tồn kho"
        open={createModalOpen}
        onCancel={() => setCreateModalOpen(false)}
        onOk={() => createForm.submit()}
        okText="Tạo phiếu điều chỉnh"
        cancelText="Hủy"
        width={850}
      >
        <Form form={createForm} layout="vertical" onFinish={handleCreateAdjustment}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item
              name="warehouseId"
              label="Kho hàng cần điều chỉnh"
              rules={[{ required: true, message: 'Vui lòng chọn kho' }]}
            >
              <Select
                placeholder="Chọn kho hàng"
                options={(warehouses || []).map(w => ({ value: w.id, label: `${w.name} (${w.code})` }))}
                onChange={(val) => setSelectedWarehouseForCreate(val)}
              />
            </Form.Item>

            <Form.Item
              name="reasonCode"
              label="Phân loại lý do điều chỉnh"
              rules={[{ required: true, message: 'Chọn phân loại lý do' }]}
            >
              <Select options={REASON_OPTIONS} />
            </Form.Item>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item
              name="reason"
              label="Lý do chi tiết"
              rules={ADJUSTMENT_REASON_RULES}
            >
              <Input placeholder="VD: Hàng bị vỡ trong lúc dỡ pallet, bù trừ sau kiểm kê..." />
            </Form.Item>
            <Form.Item name="note" label="Ghi chú">
              <Input placeholder="Ghi chú thêm..." />
            </Form.Item>
          </div>

          <Divider orientation="left">Danh sách mặt hàng điều chỉnh số lượng</Divider>

          <Form.List name="lines">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }) => (
                  <div key={key} style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12, background: '#fafafa', padding: 10, borderRadius: 6 }}>
                    <Form.Item
                      {...restField}
                      name={[name, 'productId']}
                      rules={[{ required: true, message: 'Chọn SP' }]}
                      style={{ flex: 4, margin: 0 }}
                    >
                      <Select
                        placeholder="Chọn sản phẩm"
                        showSearch
                        optionFilterProp="label"
                        options={(products || []).map(p => ({ value: p.id, label: `${p.sku} - ${p.name}` }))}
                      />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'locationId']}
                      rules={[{ required: true, message: 'Chọn vị trí' }]}
                      style={{ flex: 4, margin: 0 }}
                    >
                      <Select
                        placeholder="Vị trí ô chứa (Bin)"
                        showSearch
                        optionFilterProp="label"
                        options={(locations || [])
                          .filter(l => l.type === 'Bin')
                          .map(l => ({ value: l.id, label: `${l.code} - ${l.name}` }))}
                        disabled={!selectedWarehouseForCreate}
                      />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'quantity']}
                      rules={[
                        { required: true, message: 'SL thay đổi' },
                        {
                          validator: (_, v) => v === 0
                            ? Promise.reject(new Error('Phải khác 0'))
                            : Promise.resolve(),
                        },
                      ]}
                      style={{ flex: 3, margin: 0 }}
                    >
                      <InputNumber
                        placeholder="+Tăng hoặc -Giảm"
                        style={{ width: '100%' }}
                      />
                    </Form.Item>

                    <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(name)} />
                  </div>
                ))}
                <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                  Thêm dòng điều chỉnh
                </Button>
              </>
            )}
          </Form.List>
        </Form>
      </Modal>

      {/* Drawer Chi tiết Phiếu Điều Chỉnh */}
      <Drawer
        title={`Chi tiết phiếu điều chỉnh: ${detail?.documentNo || ''}`}
        width={720}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        extra={
          <Button
            icon={<DownloadOutlined />}
            onClick={() => {
              if (!detail) return;
              const headers = ['Mã SP', 'Tên sản phẩm', 'Vị trí', 'Số lượng thay đổi', 'Ghi chú'];
              const rows = (detail.lines || []).map(l => [
                l.productSku,
                l.productName,
                l.locationCode,
                l.adjustmentQuantity > 0 ? `+${l.adjustmentQuantity}` : l.adjustmentQuantity,
                l.note || '',
              ]);
              exportToCsv(`DieuChinhKho_${detail.documentNo}`, headers, rows);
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
              <Descriptions.Item label="Kho">{detail.warehouseCode}</Descriptions.Item>
              <Descriptions.Item label="Phân loại">{reasonLabels[detail.reasonCode] || detail.reasonCode}</Descriptions.Item>
              <Descriptions.Item label="Lý do" span={2}>{detail.reason}</Descriptions.Item>
              <Descriptions.Item label="Ghi chú" span={2}>{detail.note || '-'}</Descriptions.Item>
            </Descriptions>

            <Divider orientation="left">Chi tiết hàng điều chỉnh</Divider>
            <Table
              size="small"
              rowKey="id"
              dataSource={detail.lines}
              pagination={false}
              columns={[
                { title: 'Sản phẩm', render: (_: any, r: any) => `${r.productSku} - ${r.productName}` },
                { title: 'Vị trí', dataIndex: 'locationCode' },
                {
                  title: 'Số lượng thay đổi',
                  dataIndex: 'adjustmentQuantity',
                  render: (v: number) => {
                    if (v > 0) return <Tag color="green">+{v}</Tag>;
                    if (v < 0) return <Tag color="red">{v}</Tag>;
                    return '0';
                  }
                },
                { title: 'Ghi chú dòng', dataIndex: 'note' },
              ]}
            />

            <Divider orientation="left">Quy trình xử lý</Divider>
            <DocumentActions
              availableActions={detail.availableActions}
              onAction={handleAction}
              doc={{ kind: 'Adjustment', warehouseId: detail.warehouseId }}
            />

            <Divider orientation="left">Tệp đính kèm (Biên bản kiểm tra, ảnh hiện trường)</Divider>
            <DocumentAttachments
              documentType="Adjustment"
              documentId={detail.id}
              readonly={detail.status === 'Completed' || detail.status === 'Cancelled' || !canEditAttachments(hasPermission, { kind: 'Adjustment', warehouseId: detail.warehouseId })}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}
