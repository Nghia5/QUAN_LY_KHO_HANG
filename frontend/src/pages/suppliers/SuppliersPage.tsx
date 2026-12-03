import { useEffect, useState } from 'react';
import { Table, Button, Space, Input, Tag, Modal, Form, Switch, Popconfirm, App } from 'antd';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import type { SupplierResponse } from '../../types';
import { suppliersApi } from '../../api/services';
import { useAuth } from '../../contexts/AuthContext';
import { P } from '../../constants/permissions';
import EditableCell from '../../components/EditableCell';

export default function SuppliersPage() {
  const { message } = App.useApp();
  const canManage = useAuth().hasGlobalPermission(P.SupplierManage);
  const [data, setData] = useState<SupplierResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [params, setParams] = useState({ page: 1, pageSize: 20, keyword: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierResponse | null>(null);
  const [form] = Form.useForm();

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: res } = await suppliersApi.list(params);
      const rawList: SupplierResponse[] = Array.isArray(res) ? res : ((res as any)?.items || []);
      let filtered = rawList;
      if (params.keyword) {
        const kw = params.keyword.toLowerCase().trim();
        filtered = filtered.filter(s =>
          (s.code && s.code.toLowerCase().includes(kw)) ||
          (s.name && s.name.toLowerCase().includes(kw)) ||
          (s.phone && s.phone.includes(kw)) ||
          (s.email && s.email.toLowerCase().includes(kw))
        );
      }
      setData(filtered);
      setTotal(filtered.length);
    } catch {
      message.error('Không thể tải danh sách nhà cung cấp');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [params]);

  const handleSave = async (values: any) => {
    try {
      if (editing) { await suppliersApi.update(editing.id, { ...values, isActive: values.isActive ?? true }); }
      else { await suppliersApi.create(values); }
      message.success('Thành công'); setModalOpen(false); form.resetFields(); setEditing(null); fetchData();
    } catch (err: any) { message.error(err.response?.data?.message || 'Lỗi'); }
  };

  // Double-click a cell to edit it: save one field, keeping the others as they are.
  const saveField = async (r: SupplierResponse, patch: Partial<SupplierResponse>) => {
    const next = { ...r, ...patch };
    try {
      await suppliersApi.update(r.id, {
        code: next.code, name: next.name, phone: next.phone || undefined, email: next.email || undefined,
        address: next.address || undefined, isActive: next.isActive,
      });
      message.success(`Đã cập nhật NCC ${r.code}`);
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || err.response?.data?.title || 'Cập nhật thất bại');
      throw err;
    }
  };
  const textCol = (title: string, field: 'name' | 'phone' | 'email' | 'address',
    validate?: (v: any) => string | null) => ({
    title, dataIndex: field, ellipsis: field === 'address',
    render: (v: string, r: SupplierResponse) => (
      <EditableCell value={v} editable={canManage} validate={validate}
        onSave={value => saveField(r, { [field]: value })} />
    ),
  });

  const columns = [
    {
      title: 'Mã',
      dataIndex: 'code',
      width: 100,
      sorter: (a: SupplierResponse, b: SupplierResponse) => (a.code || '').localeCompare(b.code || ''),
    },
    {
      ...textCol('Tên NCC', 'name', v => (v ? null : 'Nhập tên NCC')),
      sorter: (a: SupplierResponse, b: SupplierResponse) => (a.name || '').localeCompare(b.name || ''),
    },
    textCol('SĐT', 'phone'),
    textCol('Email', 'email', v => (!v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : 'Email không hợp lệ')),
    textCol('Địa chỉ', 'address'),
    {
      title: 'Trạng thái',
      dataIndex: 'isActive',
      sorter: (a: SupplierResponse, b: SupplierResponse) => Number(a.isActive) - Number(b.isActive),
      render: (v: boolean, r: SupplierResponse) => (
        <EditableCell value={v} editable={canManage} editor="switch" onSave={isActive => saveField(r, { isActive })}>
          <Tag color={v ? 'green' : 'red'}>{v ? 'Hoạt động' : 'Ngừng'}</Tag>
        </EditableCell>
      ),
    },
    {
      title: 'Thao tác', render: (_: any, r: SupplierResponse) => (
        <Space>
          {canManage && <Popconfirm title="Xóa?" onConfirm={async () => { await suppliersApi.delete(r.id); message.success('Đã xóa'); fetchData(); }}>
            <Button size="small" danger>Xóa</Button>
          </Popconfirm>}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Space>
          <Input.Search placeholder="Tìm kiếm..." allowClear onSearch={(v) => setParams(p => ({ ...p, keyword: v, page: 1 }))} style={{ width: 300 }} />
          <Button icon={<ReloadOutlined />} onClick={fetchData} />
        </Space>
        {canManage && <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setModalOpen(true); }}>Thêm NCC</Button>}
      </div>
      <Table rowKey="id" columns={canManage ? columns : columns.filter(c => c.title !== 'Thao tác')} dataSource={data} loading={loading}
        pagination={{ current: params.page, pageSize: params.pageSize, total, showSizeChanger: true, showTotal: (t) => `Tổng ${t}` }}
        onChange={(p) => setParams(prev => ({ ...prev, page: p.current || 1, pageSize: p.pageSize || 20 }))} />
      <Modal title={editing ? 'Sửa NCC' : 'Thêm NCC'} open={modalOpen} onCancel={() => { setModalOpen(false); setEditing(null); }} onOk={() => form.submit()} okText="Lưu">
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item name="code" label="Mã NCC" rules={[{ required: true }]}><Input disabled={!!editing} /></Form.Item>
          <Form.Item name="name" label="Tên" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="phone" label="SĐT"><Input /></Form.Item>
          <Form.Item name="email" label="Email"><Input /></Form.Item>
          <Form.Item name="address" label="Địa chỉ"><Input /></Form.Item>
          {editing && <Form.Item name="isActive" label="Hoạt động" valuePropName="checked"><Switch /></Form.Item>}
        </Form>
      </Modal>
    </div>
  );
}
