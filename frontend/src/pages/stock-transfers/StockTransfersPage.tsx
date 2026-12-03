import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Table, Button, Space, Input, Select, Drawer, Descriptions, App,
  Divider, Steps, Modal, Form, InputNumber, Card, Tag
} from 'antd';
import {
  PlusOutlined, ReloadOutlined, EyeOutlined, DeleteOutlined,
  PrinterOutlined, DownloadOutlined
} from '@ant-design/icons';
import type {
  StockTransferSummary, StockTransferDetail, WarehouseResponse,
  InventoryResponse, LocationResponse
} from '../../types';
import {
  stockTransfersApi, warehousesApi, locationsApi, extractItems
} from '../../api/services';
import { loadWarehouseStock, stockProductOptions, stockBinsFor } from '../../utils/warehouseStock';
import { Can } from '../../components/Access';
import { useAuth } from '../../contexts/AuthContext';
import { canEditAttachments } from '../../constants/documentPermissions';
import { useNavigate } from 'react-router-dom';
import { SwapOutlined as PanelIcon } from '@ant-design/icons';
import { KpiRow, StatusTabs, DetailPanel, InfoCards, ListDetailLayout, useStatusCounts, fmtDate } from '../../components/Workspace';
import { P } from '../../constants/permissions';
import { StatusTag, DocumentActions } from '../../components/DocumentActions';
import { DocumentAttachments } from '../../components/DocumentAttachments';
import { exportToCsv, printDocument } from '../../utils/exportReceipt';

export default function StockTransfersPage() {
  const { hasPermission } = useAuth();
  const { message, modal } = App.useApp();
  const [data, setData] = useState<StockTransferSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [warehouses, setWarehouses] = useState<WarehouseResponse[]>([]);
  const [sourceStock, setSourceStock] = useState<InventoryResponse[]>([]);
  const [sourceStockLoading, setSourceStockLoading] = useState(false);
  const [destLocations, setDestLocations] = useState<LocationResponse[]>([]);

  const [params, setParams] = useState<Record<string, any>>({ page: 1, pageSize: 20 });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const navigate = useNavigate();
  const counts = useStatusCounts(stockTransfersApi.list as any, ["Completed","InTransit","PendingApproval"], {}, data);
  const [detail, setDetail] = useState<StockTransferDetail | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Modal tạo chuyển kho
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [selectedSourceWh, setSelectedSourceWh] = useState<number | null>(null);
  const [selectedDestWh, setSelectedDestWh] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: res } = await stockTransfersApi.list(params);
      setData(res.items);
      setTotal(res.totalCount);
    } catch {
      message.error('Không thể tải danh sách phiếu chuyển kho');
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    warehousesApi.list({ pageSize: 100 }).then(r => setWarehouses(extractItems(r.data))).catch(() => setWarehouses([]));
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Load vị trí khi chọn kho nguồn / đích
  // Tồn kho của kho nguồn → chỉ cho chọn sản phẩm đang có hàng ở kho đó
  useEffect(() => {
    if (!selectedSourceWh) {
      setSourceStock([]);
      return;
    }
    let cancelled = false;
    setSourceStockLoading(true);
    loadWarehouseStock(selectedSourceWh)
      .then(rows => { if (!cancelled) setSourceStock(rows); })
      .catch(() => {
        if (!cancelled) {
          setSourceStock([]);
          message.error('Không thể tải tồn kho của kho nguồn');
        }
      })
      .finally(() => { if (!cancelled) setSourceStockLoading(false); });
    return () => { cancelled = true; };
  }, [selectedSourceWh]);

  const productOptions = useMemo(() => stockProductOptions(sourceStock), [sourceStock]);

  const watchedLines: any[] = Form.useWatch('lines', createForm) || [];
  const sourceBinsFor = (productId?: number) => stockBinsFor(sourceStock, productId);

  /** Chỉ Bin đang hoạt động mới nhận hàng (yêu cầu của backend). */
  const destBinOptions = useMemo(
    () => destLocations
      .filter(l => l.type === 'Bin' && l.isActive)
      .map(l => ({ value: l.id, label: `${l.code} - ${l.name}` })),
    [destLocations]
  );

  useEffect(() => {
    if (selectedDestWh) {
      locationsApi.list(selectedDestWh, { pageSize: 100 }).then(r => setDestLocations(extractItems(r.data))).catch(() => setDestLocations([]));
    } else {
      setDestLocations([]);
    }
  }, [selectedDestWh]);

  const showDetail = async (id: number) => {
    try {
      const { data } = await stockTransfersApi.get(id);
      setDetail(data);
      setDrawerOpen(true);
    } catch {
      message.error('Lỗi khi tải chi tiết phiếu chuyển kho');
    }
  };

  const handleAction = async (action: string, reason?: string) => {
    if (!detail) return;
    const act = action.toLowerCase();
    if (act === 'delete') {
      try {
        await stockTransfersApi.delete(detail.id);
        message.success('Đã xóa phiếu chuyển kho thành công');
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
    const fn = (stockTransfersApi as any)[act] || (stockTransfersApi as any)[action];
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
      type: 'TRANSFER',
      date: (detail as any).createdAt || new Date().toISOString(),
      warehouseName: `${detail.sourceWarehouseCode} -> ${detail.destinationWarehouseCode}`,
      partnerTitle: 'Kho tiếp nhận:',
      partnerName: detail.destinationWarehouseCode,
      note: detail.reason ? `${detail.reason}${detail.note ? ' - ' + detail.note : ''}` : detail.note,
      lines: (detail.lines || []).map(l => ({
        sku: l.productSku,
        name: l.productName,
        location: `${l.fromLocationCode} ➔ ${l.toLocationCode}`,
        quantity: l.quantity,
      })),
    });
  };

  const handleExportCsv = () => {
    if (!detail) return;
    const headers = ['Mã SP', 'Tên sản phẩm', 'Vị trí đi', 'Vị trí đến', 'Số lượng'];
    const rows = (detail.lines || []).map(l => [
      l.productSku,
      l.productName,
      l.fromLocationCode,
      l.toLocationCode,
      l.quantity,
    ]);
    exportToCsv(`PhieuChuyenKho_${detail.documentNo}`, headers, rows);
  };

  const handleCreateTransfer = async (values: any) => {
    try {
      await stockTransfersApi.create({
        warehouseId: values.warehouseId,
        destinationWarehouseId: values.destinationWarehouseId,
        reason: values.reason,
        note: values.note,
        lines: (values.lines || []).map((l: any) => ({
          productId: l.productId,
          fromLocationId: l.sourceLocationId,
          toLocationId: l.destinationLocationId,
          quantity: Number(l.quantity),
          note: l.note,
        })),
      });
      message.success('Tạo phiếu chuyển kho thành công!');
      setCreateModalOpen(false);
      createForm.resetFields();
      fetchData();
    } catch (err: any) {
      const data = err.response?.data;
      const validationErrors = data?.errors
        ? Object.values(data.errors as Record<string, string[]>).flat().join(' ')
        : undefined;
      message.error(validationErrors || data?.detail || data?.message || data?.title || 'Không thể tạo phiếu chuyển kho');
    }
  };

  const getTransferStep = () => {
    if (!detail) return 0;
    if (detail.progress?.receivedAt) return 3;
    if (detail.progress?.shippedAt) return 2;
    if (detail.progress?.pickedAt) return 1;
    return 0;
  };

  const columns = [
    { title: 'Số phiếu', dataIndex: 'documentNo', width: 140, render: (v: string) => <b>{v}</b> },
    { title: 'Từ kho', dataIndex: 'sourceWarehouseCode', width: 110 },
    { title: 'Đến kho', dataIndex: 'destinationWarehouseCode', width: 110 },
    {
      title: 'Phân loại',
      dataIndex: 'isInternal',
      width: 100,
      render: (v: boolean) => <Tag color={v ? 'purple' : 'cyan'}>{v ? 'Nội bộ kho' : 'Liên kho'}</Tag>
    },
    { title: 'Dòng', dataIndex: 'lineCount', width: 70 },
    { title: 'Tổng SL', dataIndex: 'totalQuantity', width: 100, render: (v: number) => v?.toLocaleString() },
    { title: 'Trạng thái', dataIndex: 'status', width: 130, render: (v: any) => <StatusTag status={v} /> },
    {
      title: 'Thao tác',
      width: 90,
      fixed: 'right' as const,
      render: (_: any, r: StockTransferSummary) => (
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
        { title: 'Tổng phiếu chuyển', value: counts[''], hint: 'phiếu trong hệ thống' },
        { title: 'Hoàn tất', value: counts.Completed, hint: 'phiếu đã nhận đủ' },
        { title: 'Đang vận chuyển', value: counts.InTransit, hint: 'phiếu chưa nhập kho đích', tone: counts.InTransit ? 'info' : undefined },
        { title: 'Chờ duyệt', value: counts.PendingApproval, hint: 'phiếu cần xác nhận', tone: counts.PendingApproval ? 'warning' : undefined },
      ]} />

      <ListDetailLayout list={<>
      <Card
        className="wms-list-card"
        title="Danh sách phiếu chuyển kho"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={fetchData} />
            <Can rule={{ any: [P.StockTransferCreate] }}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                createForm.resetFields();
                setSelectedSourceWh(null);
                setSelectedDestWh(null);
                createForm.setFieldsValue({
                  lines: [{ quantity: 1 }]
                });
                setCreateModalOpen(true);
              }}
            >
              Tạo phiếu chuyển mới
            </Button>
            </Can>
          </Space>
        }
        style={{ marginBottom: 16 }}
      >
        <StatusTabs
          value={params.status ?? ''}
          onChange={k => setParams(prev => ({ ...prev, status: k || undefined, page: 1 }))}
          items={[{ key: '', label: 'Tất cả', count: counts[''] }, { key: 'PendingApproval', label: 'Chờ duyệt', count: counts.PendingApproval }, { key: 'InTransit', label: 'Đang vận chuyển', count: counts.InTransit }, { key: 'Completed', label: 'Hoàn tất', count: counts.Completed }]}
        />
        <Space wrap>
          <Input.Search
            placeholder="Tìm theo số phiếu..."
            allowClear
            onSearch={(v) => setParams(p => ({ ...p, keyword: v, page: 1 }))}
            style={{ width: 260 }}
          />
          <Select
            placeholder="Kho nguồn"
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
          showTotal: (t) => `Tổng ${t} phiếu chuyển`,
        }}
        onChange={(p) => setParams(prev => ({ ...prev, page: p.current || 1, pageSize: p.pageSize || 20 }))}
      />
      </>} detail={
        <DetailPanel
          title="Theo dõi giao nhận"
          icon={<PanelIcon />}
          heading={selected?.documentNo}
          sub={selected ? (selected.isInternal ? 'Chuyển nội bộ trong kho' : 'Chuyển giữa hai kho') : undefined}
          tag={selected && <StatusTag status={selected.status} />}
          fields={selected ? [
              { label: 'Kho nguồn', value: selected.sourceWarehouseCode },
              { label: 'Kho đích', value: selected.destinationWarehouseCode },
              { label: 'Số dòng hàng', value: selected.lineCount },
              { label: 'Tổng số lượng', value: selected.totalQuantity?.toLocaleString('vi-VN') },
              { label: 'Ngày tạo', value: fmtDate(selected.createdAt, true) },
            ] : []}
          actions={selected && <Button icon={<EyeOutlined />} onClick={() => showDetail(selected.id)}>Xem / xử lý phiếu</Button>}
          emptyText="Chưa có dữ liệu"
        />
      } />

      <InfoCards items={[
        { title: 'Lộ trình giao nhận', lines: ['Tạo phiếu → Duyệt → Lấy hàng → Xuất khỏi kho nguồn → Nhận tại kho đích', 'Hàng được giữ chỗ tại kho nguồn cho đến khi xuất đi.'] },
        { title: 'Tồn kho theo vị trí', lines: ['Chỉ chuyển được hàng đang có tại ô chứa nguồn.'], link: { label: 'Xem tồn kho', onClick: () => navigate('/inventory') } },
      ]} />

      {/* Modal Tạo Phiếu Chuyển Kho */}
      <Modal
        title="Tạo phiếu chuyển kho"
        open={createModalOpen}
        onCancel={() => setCreateModalOpen(false)}
        onOk={() => createForm.submit()}
        okText="Tạo phiếu chuyển"
        cancelText="Hủy"
        width={850}
      >
        <Form form={createForm} layout="vertical" onFinish={handleCreateTransfer}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item
              name="warehouseId"
              label="Từ kho (Kho xuất đi)"
              rules={[{ required: true, message: 'Vui lòng chọn kho nguồn' }]}
            >
              <Select
                placeholder="Chọn kho nguồn"
                options={(warehouses || []).map(w => ({ value: w.id, label: `${w.name} (${w.code})` }))}
                onChange={(val) => {
                  setSelectedSourceWh(val);
                  // Đổi kho nguồn → bỏ sản phẩm / vị trí đi đã chọn của kho cũ
                  const lines = createForm.getFieldValue('lines') || [];
                  createForm.setFieldsValue({
                    lines: lines.map((l: any) => ({ ...l, productId: undefined, sourceLocationId: undefined })),
                  });
                }}
              />
            </Form.Item>

            <Form.Item
              name="destinationWarehouseId"
              label="Đến kho (Kho nhận đến)"
              rules={[{ required: true, message: 'Vui lòng chọn kho đích' }]}
            >
              <Select
                placeholder="Chọn kho nhận đến"
                options={(warehouses || []).map(w => ({ value: w.id, label: `${w.name} (${w.code})` }))}
                onChange={(val) => setSelectedDestWh(val)}
              />
            </Form.Item>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item name="reason" label="Lý do điều chuyển">
              <Input placeholder="VD: Cân đối tồn kho, Tiếp ứng chi nhánh..." />
            </Form.Item>
            <Form.Item name="note" label="Ghi chú">
              <Input placeholder="Ghi chú thêm..." />
            </Form.Item>
          </div>

          <Divider orientation="left">Danh sách hàng hóa điều chuyển</Divider>

          <Form.List name="lines">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ key, name, ...restField }) => {
                  const line = watchedLines[name] || {};
                  const bins = sourceBinsFor(line.productId);
                  const binAvailable = bins.find(b => b.locationId === line.sourceLocationId)?.availableQuantity;
                  return (
                  <div key={key} style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12, background: '#fafafa', padding: 10, borderRadius: 6 }}>
                    <Form.Item
                      {...restField}
                      name={[name, 'productId']}
                      rules={[{ required: true, message: 'Chọn SP' }]}
                      style={{ flex: 3, margin: 0 }}
                    >
                      <Select
                        placeholder={selectedSourceWh ? 'Chọn sản phẩm' : 'Chọn kho nguồn trước'}
                        showSearch
                        optionFilterProp="label"
                        disabled={!selectedSourceWh}
                        loading={sourceStockLoading}
                        notFoundContent={sourceStockLoading ? 'Đang tải...' : 'Kho này không có sản phẩm còn hàng'}
                        options={productOptions}
                        onChange={() => {
                          // Đổi sản phẩm → vị trí lấy hàng cũ có thể không còn chứa sản phẩm này
                          createForm.setFieldValue(['lines', name, 'sourceLocationId'], undefined);
                        }}
                      />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'sourceLocationId']}
                      rules={[{ required: true, message: 'Vui lòng chọn vị trí đi' }]}
                      style={{ flex: 3, margin: 0 }}
                    >
                      <Select
                        placeholder={line.productId ? 'Vị trí lấy hàng' : 'Chọn sản phẩm trước'}
                        options={bins.map(b => ({
                          value: b.locationId,
                          label: `${b.locationCode} (khả dụng: ${b.availableQuantity.toLocaleString()})`,
                        }))}
                        notFoundContent="Không có vị trí nào còn hàng"
                        disabled={!line.productId}
                      />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'destinationLocationId']}
                      dependencies={[['lines', name, 'sourceLocationId']]}
                      rules={[
                        { required: true, message: 'Vui lòng chọn vị trí đến' },
                        {
                          validator: (_, value) =>
                            value && value === line.sourceLocationId
                              ? Promise.reject(new Error('Vị trí đến phải khác vị trí đi'))
                              : Promise.resolve(),
                        },
                      ]}
                      style={{ flex: 3, margin: 0 }}
                    >
                      <Select
                        placeholder="Vị trí cất hàng"
                        options={destBinOptions}
                        notFoundContent="Kho đích chưa có Bin nào đang hoạt động"
                        disabled={!selectedDestWh}
                      />
                    </Form.Item>

                    <Form.Item
                      {...restField}
                      name={[name, 'quantity']}
                      dependencies={[['lines', name, 'sourceLocationId']]}
                      rules={[
                        { required: true, message: 'SL' },
                        {
                          validator: (_, value) =>
                            binAvailable !== undefined && value > binAvailable
                              ? Promise.reject(new Error(`Tối đa ${binAvailable.toLocaleString()}`))
                              : Promise.resolve(),
                        },
                      ]}
                      style={{ flex: 2, margin: 0 }}
                    >
                      <InputNumber min={1} max={binAvailable} placeholder="Số lượng" style={{ width: '100%' }} />
                    </Form.Item>

                    <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(name)} />
                  </div>
                  );
                })}
                <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                  Thêm dòng chuyển kho
                </Button>
              </>
            )}
          </Form.List>
        </Form>
      </Modal>

      {/* Drawer Chi tiết Phiếu Chuyển Kho */}
      <Drawer
        title={`Chi tiết phiếu chuyển: ${detail?.documentNo || ''}`}
        width={750}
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
              <Descriptions.Item label="Từ kho">{detail.sourceWarehouseCode}</Descriptions.Item>
              <Descriptions.Item label="Đến kho">{detail.destinationWarehouseCode}</Descriptions.Item>
              <Descriptions.Item label="Lý do">{detail.reason || '-'}</Descriptions.Item>
              <Descriptions.Item label="Ghi chú">{detail.note || '-'}</Descriptions.Item>
            </Descriptions>

            <Divider orientation="left">Tiến trình vận chuyển</Divider>
            <Steps
              size="small"
              current={getTransferStep()}
              items={[
                { title: 'Tạo phiếu' },
                { title: 'Đã lấy hàng (Pick)' },
                { title: 'Đang giao (Ship)' },
                { title: 'Đã nhận (Receive)' },
              ]}
              style={{ marginBottom: 20 }}
            />

            <Divider orientation="left">Chi tiết hàng chuyển</Divider>
            <Table
              size="small"
              rowKey="id"
              dataSource={detail.lines}
              pagination={false}
              columns={[
                { title: 'Sản phẩm', render: (_: any, r: any) => `${r.productSku} - ${r.productName}` },
                { title: 'Vị trí đi', dataIndex: 'fromLocationCode' },
                { title: 'Vị trí đến', dataIndex: 'toLocationCode' },
                { title: 'SL chuyển', dataIndex: 'quantity', render: (v: number) => v?.toLocaleString() },
              ]}
            />

            <Divider orientation="left">Quy trình xử lý</Divider>
            <DocumentActions
              availableActions={detail.availableActions}
              onAction={handleAction}
              doc={{ kind: 'Transfer', warehouseId: detail.sourceWarehouseId, destinationWarehouseId: detail.destinationWarehouseId }}
            />

            <Divider orientation="left">Tệp đính kèm (Biên bản vận chuyển, phiếu điều chuyển)</Divider>
            <DocumentAttachments
              documentType="Transfer"
              documentId={detail.id}
              readonly={detail.status === 'Completed' || detail.status === 'Cancelled' || !canEditAttachments(hasPermission, { kind: 'Transfer', warehouseId: detail.sourceWarehouseId, destinationWarehouseId: detail.destinationWarehouseId })}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}
