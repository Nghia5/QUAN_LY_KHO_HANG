import { useEffect, useState, useCallback } from 'react';
import {
  Table, Button, Space, Input, Select, Drawer, Descriptions,
  Divider, Modal, Form, InputNumber, Card, Tag, Alert, App
} from 'antd';
import {
  PlusOutlined, ReloadOutlined, EyeOutlined, DeleteOutlined,
  PrinterOutlined, DownloadOutlined, InboxOutlined
} from '@ant-design/icons';
import type {
  GoodsReceiptSummary, GoodsReceiptDetail, WarehouseResponse,
  SupplierResponse, ProductResponse, LocationResponse
} from '../../types';
import {
  goodsReceiptsApi, warehousesApi, suppliersApi, productsApi, locationsApi, extractItems
} from '../../api/services';
import { Can } from '../../components/Access';
import { useAuth } from '../../contexts/AuthContext';
import { canEditAttachments } from '../../constants/documentPermissions';
import { P } from '../../constants/permissions';
import { StatusTag, DocumentActions } from '../../components/DocumentActions';
import { DocumentAttachments } from '../../components/DocumentAttachments';
import { exportToCsv, printDocument } from '../../utils/exportReceipt';
import { useNavigate } from 'react-router-dom';
import PageActions from '../../components/PageActions';
import { KpiRow, StatusTabs, DetailPanel, InfoCards, ListDetailLayout, useStatusCounts, fmtDate } from '../../components/Workspace';

export default function GoodsReceiptsPage() {
  const { hasPermission } = useAuth();
  const { message, modal } = App.useApp();
  const [data, setData] = useState<GoodsReceiptSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [warehouses, setWarehouses] = useState<WarehouseResponse[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierResponse[]>([]);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [locations, setLocations] = useState<LocationResponse[]>([]);

  const [params, setParams] = useState<Record<string, any>>({ page: 1, pageSize: 20 });
  const [detail, setDetail] = useState<GoodsReceiptDetail | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Modal tạo phiếu nhập
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [selectedWarehouseForCreate, setSelectedWarehouseForCreate] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const navigate = useNavigate();
  const counts = useStatusCounts(goodsReceiptsApi.list as any, ['Completed', 'PendingApproval', 'Draft'], {}, data);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: res } = await goodsReceiptsApi.list(params);
      setData(res.items);
      setTotal(res.totalCount);
    } catch {
      message.error('Không thể tải danh sách phiếu nhập kho');
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    warehousesApi.list({ pageSize: 100 }).then(r => setWarehouses(extractItems(r.data))).catch(() => setWarehouses([]));
    suppliersApi.list({ pageSize: 100 }).then(r => setSuppliers(extractItems(r.data))).catch(() => setSuppliers([]));
    productsApi.list({ pageSize: 100 }).then(r => setProducts(extractItems(r.data))).catch(() => setProducts([]));
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Load locations khi chọn kho trong modal tạo mới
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
      const { data } = await goodsReceiptsApi.get(id);
      setDetail(data);
      setDrawerOpen(true);
    } catch {
      message.error('Lỗi khi tải chi tiết phiếu nhập');
    }
  };

  const handleAction = async (action: string, reason?: string) => {
    if (!detail) return;
    const act = action.toLowerCase();
    if (act === 'delete') {
      try {
        await goodsReceiptsApi.delete(detail.id);
        message.success('Đã xóa phiếu nhập kho thành công');
        setDrawerOpen(false);
        fetchData();
      } catch (err: any) {
        message.error(err.response?.data?.detail || err.response?.data?.message || 'Không thể xóa phiếu');
      }
      return;
    }
    if (act === 'edit') {
      message.info('Để chỉnh sửa thông tin hàng hóa, bạn có thể xóa phiếu nháp này và tạo lại.');
      return;
    }
    const fn = (goodsReceiptsApi as any)[act] || (goodsReceiptsApi as any)[action];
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

  const handlePrint = () => {
    if (!detail) return;
    printDocument({
      documentNo: detail.documentNo,
      type: 'RECEIPT',
      date: detail.receiptDate || new Date().toISOString(),
      warehouseName: detail.warehouseCode || 'Kho chính',
      partnerName: detail.supplierName,
      referenceNo: detail.referenceNo,
      note: detail.note,
      lines: (detail.lines || []).map(l => ({
        sku: l.productSku,
        name: l.productName,
        location: l.locationCode,
        quantity: l.quantity,
        unitCost: l.unitCost,
        batchCode: l.batchCode,
      })),
    });
  };

  const handleExportCsv = () => {
    if (!detail) return;
    const headers = ['Mã SP', 'Tên sản phẩm', 'Vị trí', 'Số lượng', 'Đơn giá', 'Lô hàng'];
    const rows = (detail.lines || []).map(l => [
      l.productSku,
      l.productName,
      l.locationCode,
      l.quantity,
      l.unitCost || 0,
      l.batchCode || '',
    ]);
    exportToCsv(`PhieuNhapKho_${detail.documentNo}`, headers, rows);
  };

  const handleCreateReceipt = async (values: any) => {
    try {
      await goodsReceiptsApi.create({
        warehouseId: values.warehouseId,
        supplierId: values.supplierId,
        supplierName: suppliers.find(s => s.id === values.supplierId)?.name || values.supplierName,
        referenceNo: values.referenceNo,
        note: values.note,
        lines: (values.lines || []).map((l: any) => ({
          productId: l.productId,
          locationId: l.locationId,
          quantity: Number(l.quantity),
          unitCost: Number(l.unitCost) || 0,
          batchCode: l.batchCode,
          expiryDate: l.expiryDate,
          note: l.note,
        })),
      });
      message.success('Tạo phiếu nhập kho thành công!');
      setCreateModalOpen(false);
      createForm.resetFields();
      fetchData();
    } catch (err: any) {
      const detail = err.response?.data?.detail || err.response?.data?.message || err.message || 'Không thể tạo phiếu nhập kho';
      modal.error({
        title: 'Không thể tạo phiếu nhập kho (Quy tắc nghiệp vụ WMS)',
        content: (
          <div>
            <p>Hệ thống từ chối tạo phiếu nhập kho do vi phạm quy tắc ràng buộc:</p>
            <div
              style={{
                background: '#fff2f0',
                border: '1px solid #ffccc7',
                padding: '10px 14px',
                borderRadius: 6,
                color: '#cf1322',
                fontSize: 13,
                lineHeight: 1.6,
                marginTop: 8,
              }}
            >
              {detail}
            </div>
            <p style={{ marginTop: 12, color: '#666', fontSize: 13 }}>
              * <b>Lưu ý quan trọng:</b> Hàng hóa trong kho chỉ có thể nhập vào vị trí ô chứa hàng cấp <b>Bin</b> (các cấp
              Zone, Rack, Shelf là cấp cha nhóm vị trí, không thể nhập hàng trực tiếp).
            </p>
          </div>
        ),
        width: 560,
        okText: 'Đã hiểu',
      });
    }
  };

  const columns = [
    { title: 'Số phiếu', dataIndex: 'documentNo', width: 160, render: (v: string) => <b style={{ whiteSpace: 'nowrap' }}>{v}</b> },
    { title: 'Kho', dataIndex: 'warehouseCode', width: 110 },
    { title: 'Nhà cung cấp', dataIndex: 'supplierName', ellipsis: true },
    { title: 'Ngày nhập', dataIndex: 'receiptDate', width: 120, render: (v: string) => v ? new Date(v).toLocaleDateString('vi-VN') : '-' },
    { title: 'Dòng', dataIndex: 'lineCount', width: 70 },
    { title: 'Tổng SL', dataIndex: 'totalQuantity', width: 100, render: (v: number) => v?.toLocaleString() },
    { title: 'Trạng thái', dataIndex: 'status', width: 130, render: (v: any) => <StatusTag status={v} /> },
    {
      title: 'Thao tác',
      width: 90,
      fixed: 'right' as const,
      render: (_: any, r: GoodsReceiptSummary) => (
        <Button icon={<EyeOutlined />} size="small" type="primary" ghost onClick={() => showDetail(r.id)}>
          Xem
        </Button>
      ),
    },
  ];

  const openCreate = () => {
    createForm.resetFields();
    createForm.setFieldsValue({
      lines: [{ quantity: 1, unitCost: 0 }]
    });
    setCreateModalOpen(true);
  };

  const selected = data.find(r => r.id === selectedId) ?? data[0];

  return (
    <div>
      <PageActions>
        <Button icon={<ReloadOutlined />} onClick={fetchData}>Làm mới</Button>
        <Can rule={{ any: [P.GoodsReceiptCreate] }}>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Tạo phiếu nhập</Button>
        </Can>
      </PageActions>

      <KpiRow items={[
        { title: 'Tổng phiếu nhập', value: counts[''], hint: 'phiếu trong hệ thống' },
        { title: 'Hoàn tất', value: counts.Completed, hint: 'phiếu đã ghi nhận tồn' },
        { title: 'Chờ duyệt', value: counts.PendingApproval, hint: 'phiếu cần xác nhận', tone: counts.PendingApproval ? 'warning' : undefined },
        { title: 'Bản nháp', value: counts.Draft, hint: 'phiếu chưa gửi duyệt' },
      ]} />

      <ListDetailLayout
        list={
          <Card title="Danh sách phiếu nhập" className="wms-list-card">
            <StatusTabs
              value={params.status ?? ''}
              onChange={k => setParams(p => ({ ...p, status: k || undefined, page: 1 }))}
              items={[
                { key: '', label: 'Tất cả', count: counts[''] },
                { key: 'PendingApproval', label: 'Chờ duyệt', count: counts.PendingApproval },
                { key: 'Completed', label: 'Hoàn tất', count: counts.Completed },
                { key: 'Draft', label: 'Nháp', count: counts.Draft },
              ]}
            />
            <div className="wms-filter-bar">
              <Input.Search
                placeholder="Tìm số phiếu, ghi chú..."
                allowClear
                onSearch={(v) => setParams(p => ({ ...p, keyword: v, page: 1 }))}
                style={{ width: 260 }}
              />
              <Select
                placeholder="Tất cả kho"
                allowClear
                style={{ width: 200 }}
                onChange={(v) => setParams(p => ({ ...p, warehouseId: v, page: 1 }))}
                options={(warehouses || []).map(w => ({ value: w.id, label: w.name }))}
              />
              <Select
                placeholder="Tất cả nhà cung cấp"
                allowClear
                style={{ width: 220 }}
                onChange={(v) => setParams(p => ({ ...p, supplierId: v, page: 1 }))}
                options={(suppliers || []).map(s => ({ value: s.id, label: s.name }))}
              />
            </div>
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
                showTotal: (t) => `Tổng ${t} phiếu nhập`,
              }}
              onChange={(p) => setParams(prev => ({ ...prev, page: p.current || 1, pageSize: p.pageSize || 20 }))}
            />
          </Card>
        }
        detail={
          <DetailPanel
            title="Chi tiết phiếu nhập"
            icon={<InboxOutlined />}
            heading={selected?.documentNo}
            sub={selected?.referenceNo ? `Tham chiếu ${selected.referenceNo}` : undefined}
            tag={selected && <StatusTag status={selected.status} />}
            fields={selected ? [
              { label: 'Kho nhận', value: selected.warehouseCode },
              { label: 'Nhà cung cấp', value: selected.supplierName || '—' },
              { label: 'Ngày nhập', value: fmtDate(selected.receiptDate) },
              { label: 'Số dòng hàng', value: selected.lineCount },
              { label: 'Tổng số lượng', value: selected.totalQuantity?.toLocaleString('vi-VN') },
              { label: 'Ngày tạo', value: fmtDate(selected.createdAt, true) },
            ] : []}
            actions={selected && (
              <Button icon={<EyeOutlined />} onClick={() => showDetail(selected.id)}>Xem / xử lý phiếu</Button>
            )}
            emptyText="Chưa có phiếu nhập"
          />
        }
      />

      <InfoCards items={[
        {
          title: 'Lộ trình xử lý phiếu',
          lines: ['Tạo phiếu → Gửi duyệt → Duyệt → Hoàn tất nhập kho', 'Tồn kho chỉ tăng khi phiếu ở trạng thái Hoàn tất.'],
        },
        {
          title: 'Lưu ý vị trí nhập',
          lines: ['Hàng hóa chỉ nhập vào ô chứa cấp Bin.', 'Zone / Rack / Shelf là cấp cha để nhóm vị trí.'],
          link: { label: 'Quản lý vị trí kho', onClick: () => navigate('/locations') },
        },
      ]} />

      {/* Modal Tạo Phiếu Nhập Kho Mới */}
      <Modal
        title="Tạo phiếu nhập kho"
        open={createModalOpen}
        onCancel={() => setCreateModalOpen(false)}
        onOk={() => createForm.submit()}
        okText="Tạo phiếu nhập"
        cancelText="Hủy"
        width={850}
      >
        <Form form={createForm} layout="vertical" onFinish={handleCreateReceipt}>
          {selectedWarehouseForCreate && (locations || []).filter(l => l.type === 'Bin').length === 0 && (
            <Alert
              type="warning"
              showIcon
              message="Kho này chưa có Ô chứa hàng (Bin)"
              description="Hàng hóa chỉ có thể nhập vào ô chứa hàng cấp Bin. Vui lòng vào trang 'Vị trí kho' để tạo thêm phân cấp Zone > Rack > Shelf > Bin cho kho này."
              style={{ marginBottom: 16 }}
            />
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item
              name="warehouseId"
              label="Kho nhận hàng"
              rules={[{ required: true, message: 'Vui lòng chọn kho' }]}
            >
              <Select
                placeholder="Chọn kho hàng nhận"
                options={(warehouses || []).map(w => ({ value: w.id, label: `${w.name} (${w.code})` }))}
                onChange={(val) => {
                  setSelectedWarehouseForCreate(val);
                }}
              />
            </Form.Item>

            <Form.Item
              name="supplierId"
              label="Nhà cung cấp"
              rules={[{ required: true, message: 'Vui lòng chọn nhà cung cấp' }]}
            >
              <Select
                placeholder="Chọn nhà cung cấp"
                options={(suppliers || []).map(s => ({ value: s.id, label: `${s.name} (${s.code})` }))}
              />
            </Form.Item>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item name="referenceNo" label="Mã tham chiếu / Số hóa đơn NCC">
              <Input placeholder="VD: PO-2026-001, HĐ-8892" />
            </Form.Item>
            <Form.Item name="note" label="Ghi chú nhập kho">
              <Input placeholder="Ghi chú đợt giao hàng..." />
            </Form.Item>
          </div>

          <Divider orientation="left">Danh sách hàng hóa nhập kho</Divider>

          <Form.List name="lines">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }) => (
                  <div key={key} style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12, background: '#fafafa', padding: 10, borderRadius: 6 }}>
                    <Form.Item
                      {...restField}
                      name={[name, 'productId']}
                      rules={[{ required: true, message: 'Chọn SP' }]}
                      style={{ flex: 3, margin: 0 }}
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
                      style={{ flex: 3, margin: 0 }}
                    >
                      <Select
                        placeholder="Vị trí ô chứa (Bin)"
                        options={(locations || []).map(l => ({
                          value: l.id,
                          label: l.type === 'Bin' ? `📦 [Bin] ${l.code} - ${l.name}` : `🚫 [${l.type}] ${l.code} (Cần chọn Bin)`,
                          disabled: l.type !== 'Bin',
                        }))}
                        disabled={!selectedWarehouseForCreate}
                      />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'quantity']}
                      rules={[{ required: true, message: 'SL' }]}
                      style={{ flex: 2, margin: 0 }}
                    >
                      <InputNumber min={1} placeholder="Số lượng" style={{ width: '100%' }} />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'unitCost']}
                      style={{ flex: 2, margin: 0 }}
                    >
                      <InputNumber min={0} placeholder="Giá nhập (₫)" style={{ width: '100%' }} />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'batchCode']}
                      style={{ flex: 2, margin: 0 }}
                    >
                      <Input placeholder="Số lô (nếu có)" />
                    </Form.Item>

                    <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(name)} />
                  </div>
                ))}
                <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                  Thêm dòng sản phẩm
                </Button>
              </>
            )}
          </Form.List>
        </Form>
      </Modal>

      {/* Drawer Chi tiết Phiếu Nhập Kho */}
      <Drawer
        title={`Chi tiết phiếu: ${detail?.documentNo || ''}`}
        width={720}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        extra={
          <Space>
            <Button icon={<PrinterOutlined />} onClick={handlePrint}>In phiếu</Button>
            <Button icon={<DownloadOutlined />} onClick={handleExportCsv}>Xuất CSV</Button>
          </Space>
        }
      >
        {detail && (
          <>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="Số phiếu">{detail.documentNo}</Descriptions.Item>
              <Descriptions.Item label="Trạng thái"><StatusTag status={detail.status} /></Descriptions.Item>
              <Descriptions.Item label="Kho nhận">{detail.warehouseCode}</Descriptions.Item>
              <Descriptions.Item label="Nhà cung cấp">{detail.supplierName || '-'}</Descriptions.Item>
              <Descriptions.Item label="Ngày nhập">{detail.receiptDate ? new Date(detail.receiptDate).toLocaleString('vi-VN') : '-'}</Descriptions.Item>
              <Descriptions.Item label="Mã tham chiếu">{detail.referenceNo || '-'}</Descriptions.Item>
              <Descriptions.Item label="Ghi chú" span={2}>{detail.note || '-'}</Descriptions.Item>
            </Descriptions>

            <Divider orientation="left">Chi tiết hàng nhập</Divider>
            <Table
              size="small"
              rowKey="id"
              dataSource={detail.lines}
              pagination={false}
              columns={[
                { title: 'Sản phẩm', render: (_: any, r: any) => `${r.productSku} - ${r.productName}` },
                { title: 'Vị trí', dataIndex: 'locationCode' },
                { title: 'SL', dataIndex: 'quantity', render: (v: number) => v?.toLocaleString() },
                { title: 'Đơn giá', dataIndex: 'unitCost', render: (v: number) => v ? `${Number(v).toLocaleString()} ₫` : '-' },
                { title: 'Lô hàng', dataIndex: 'batchCode', render: (v: string) => v ? <Tag color="blue">{v}</Tag> : '-' },
              ]}
            />

            <Divider orientation="left">Quy trình xử lý</Divider>
            <DocumentActions
              availableActions={detail.availableActions}
              onAction={handleAction}
              doc={{ kind: 'Receipt', warehouseId: detail.warehouseId }}
            />

            <Divider orientation="left">Tệp đính kèm (Chứng từ, hóa đơn, biên bản)</Divider>
            <DocumentAttachments
              documentType="Receipt"
              documentId={detail.id}
              readonly={detail.status === 'Completed' || detail.status === 'Cancelled' || !canEditAttachments(hasPermission, { kind: 'Receipt', warehouseId: detail.warehouseId })}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}
