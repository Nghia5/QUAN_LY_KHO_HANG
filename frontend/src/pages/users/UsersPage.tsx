import { useEffect, useState, type ReactNode } from 'react';
import { Table, Button, Space, Input, Tag, Modal, Form, Select, Popconfirm, App, Avatar, Tooltip } from 'antd';
import EditableCell from '../../components/EditableCell';
import { PlusOutlined, ReloadOutlined, UserOutlined } from '@ant-design/icons';
import type { UserResponse, RoleSummary } from '../../types';
import { usersApi, rolesApi } from '../../api/services';
import { useNavigate } from 'react-router-dom';
import ImageInput from '../../components/ImageInput';
import { imageSrc } from '../../utils/image';

export default function UsersPage() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<UserResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [params, setParams] = useState({ page: 1, pageSize: 20, keyword: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [form] = Form.useForm();

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: res } = await usersApi.list(params);
      setData(res.items); setTotal(res.totalCount);
    } catch { message.error('Lỗi tải danh sách'); }
    finally { setLoading(false); }
  };

  const fetchRoles = async () => {
    try { const { data } = await rolesApi.list(); setRoles(data.map((r: any) => ({ id: r.id, code: r.code, name: r.name }))); } catch {}
  };

  useEffect(() => { fetchData(); }, [params]);
  useEffect(() => { fetchRoles(); }, []);

  const handleSave = async (values: any) => {
    try {
      if (editingUser) {
        await usersApi.update(editingUser.id, { ...values, avatarUrl: values.avatarUrl || undefined });
        message.success('Cập nhật thành công');
      } else {
        await usersApi.create({ ...values, avatarUrl: values.avatarUrl || undefined });
        message.success('Tạo người dùng thành công');
      }
      setModalOpen(false); form.resetFields(); setEditingUser(null); fetchData();
    } catch (err: any) {
      const body = err.response?.data;
      // ASP.NET validation ProblemDetails: { errors: { Password: ["..."], ... } } → show on the fields.
      if (body?.errors && typeof body.errors === 'object') {
        const known = ['username', 'fullName', 'email', 'password', 'phoneNumber', 'roleIds'];
        const fields: { name: string; errors: string[] }[] = [];
        const other: string[] = [];
        for (const [key, msgs] of Object.entries(body.errors as Record<string, string[]>)) {
          const name = key.charAt(0).toLowerCase() + key.slice(1);
          if (known.includes(name)) fields.push({ name, errors: msgs });
          else other.push(...msgs);
        }
        form.setFields(fields);
        message.error(other[0] || 'Dữ liệu không hợp lệ, vui lòng kiểm tra lại các trường');
      } else {
        message.error(body?.message || body?.detail || body?.title || 'Lỗi');
      }
    }
  };

  // Edit: load the user's current system roles, so saving does not require picking them again.
  const openEdit = async (record: UserResponse) => {
    setEditingUser(record);
    form.setFieldsValue({ ...record, roleIds: [] });
    setModalOpen(true);
    try {
      const { data } = await usersApi.detail(record.id);
      form.setFieldsValue({ roleIds: data.roles.map(r => r.id), avatarUrl: data.avatarUrl ?? null });
    } catch { /* the form stays usable; roles must then be picked */ }
  };

  // Double-click a cell to edit it. The API needs the full user, roles included, so read them first.
  const saveField = async (r: UserResponse, patch: Partial<UserResponse>) => {
    const next = { ...r, ...patch };
    try {
      const { data: detail } = await usersApi.detail(r.id);
      await usersApi.update(r.id, {
        fullName: next.fullName, email: next.email, phoneNumber: next.phoneNumber || undefined,
        avatarUrl: detail.avatarUrl || undefined, roleIds: detail.roles.map(x => x.id),
      });
      message.success(`Đã cập nhật ${r.username}`);
      fetchData();
    } catch (err: any) {
      const body = err.response?.data;
      const firstFieldError = body?.errors && Object.values(body.errors as Record<string, string[]>)[0]?.[0];
      message.error(firstFieldError || body?.message || body?.detail || body?.title || 'Cập nhật thất bại');
      throw err;
    }
  };
  // Opens the full form for what cannot be edited in a cell (picture, roles).
  const openFormCell = (record: UserResponse, content: ReactNode) => (
    <Tooltip title="Nhấp đúp để sửa" mouseEnterDelay={0.8}>
      <div className="editable-cell" style={{ cursor: 'pointer', minHeight: 22 }} onDoubleClick={() => openEdit(record)}>
        {content}
      </div>
    </Tooltip>
  );

  const columns = [
    { title: 'ID', dataIndex: 'id', width: 60 },
    {
      title: 'Hình ảnh', dataIndex: 'avatarUrl', width: 80,
      render: (url: string | undefined, r: UserResponse) => openFormCell(r,
        <Avatar size={44} src={imageSrc(url)} icon={<UserOutlined />}>{r.fullName?.[0]}</Avatar>),
    },
    { title: 'Username', dataIndex: 'username' },
    {
      title: 'Họ tên', dataIndex: 'fullName',
      render: (v: string, r: UserResponse) => (
        <EditableCell value={v} validate={x => (x ? null : 'Nhập họ tên')} onSave={fullName => saveField(r, { fullName })} />
      ),
    },
    {
      title: 'Email', dataIndex: 'email',
      render: (v: string, r: UserResponse) => (
        <EditableCell value={v} onSave={email => saveField(r, { email })}
          validate={x => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x || '') ? null : 'Email không hợp lệ')} />
      ),
    },
    {
      title: 'SĐT', dataIndex: 'phoneNumber',
      render: (v: string, r: UserResponse) => (
        <EditableCell value={v} onSave={phoneNumber => saveField(r, { phoneNumber })}
          validate={x => (!x || /^\+?[0-9]{9,15}$/.test(x) ? null : 'SĐT gồm 9–15 chữ số')} />
      ),
    },
    { title: 'Vai trò', dataIndex: 'roles', render: (roles: string[], r: UserResponse) => openFormCell(r, roles?.map(v => <Tag key={v}>{v}</Tag>)) },
    { title: 'Trạng thái', dataIndex: 'isActive', render: (v: boolean) => <Tag color={v ? 'green' : 'red'}>{v ? 'Hoạt động' : 'Vô hiệu'}</Tag> },
    {
      title: 'Thao tác', render: (_: any, record: UserResponse) => (
        <Space>
          <Button size="small" onClick={() => navigate(`/permissions?user=${record.id}`)}>Phân quyền</Button>
          <Popconfirm title="Xác nhận xóa?" onConfirm={async () => { await usersApi.delete(record.id); message.success('Đã xóa'); fetchData(); }}>
            <Button size="small" danger>Xóa</Button>
          </Popconfirm>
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
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingUser(null); form.resetFields(); setModalOpen(true); }}>Thêm người dùng</Button>
      </div>
      <Table rowKey="id" columns={columns} dataSource={data} loading={loading}
        pagination={{ current: params.page, pageSize: params.pageSize, total, showSizeChanger: true, showTotal: (t) => `Tổng ${t}` }}
        onChange={(p) => setParams(prev => ({ ...prev, page: p.current || 1, pageSize: p.pageSize || 20 }))} />

      <Modal title={editingUser ? 'Sửa người dùng' : 'Thêm người dùng'} open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditingUser(null); }} onOk={() => form.submit()} okText="Lưu">
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item name="avatarUrl" label="Ảnh đại diện"><ImageInput /></Form.Item>
          {!editingUser && <Form.Item name="username" label="Username" rules={[
            { required: true, message: 'Nhập username' },
            { min: 3, max: 50, message: 'Username dài 3–50 ký tự' },
            { pattern: /^[A-Za-z0-9][A-Za-z0-9._-]*$/, message: 'Chỉ gồm chữ không dấu, số, dấu . _ - và bắt đầu bằng chữ/số' },
          ]}><Input /></Form.Item>}
          <Form.Item name="fullName" label="Họ tên" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}><Input /></Form.Item>
          {!editingUser && <Form.Item name="password" label="Mật khẩu" rules={[
            { required: true, message: 'Nhập mật khẩu' },
            { min: 8, max: 100, message: 'Mật khẩu dài 8–100 ký tự' },
            { pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).+$/, message: 'Phải có chữ hoa, chữ thường, số và ký tự đặc biệt (vd: Abc@1234)' },
          ]}><Input.Password /></Form.Item>}
          <Form.Item name="phoneNumber" label="SĐT" rules={[
            { pattern: /^\+?[0-9]{9,15}$/, message: 'SĐT gồm 9–15 chữ số, có thể bắt đầu bằng +' },
          ]}><Input /></Form.Item>
          <Form.Item name="roleIds" label="Vai trò" rules={[{ required: true }]}>
            <Select mode="multiple" placeholder="Chọn vai trò">{roles.map(r => <Select.Option key={r.id} value={r.id}>{r.name}</Select.Option>)}</Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

