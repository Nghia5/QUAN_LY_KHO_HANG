import { useEffect, useState } from 'react';
import { App, Button, Card, Col, Descriptions, Form, Input, Row, Tag } from 'antd';
import { authApi } from '../../api/services';
import { useAuth } from '../../contexts/AuthContext';
import ImageInput from '../../components/ImageInput';

const errorText = (err: any) => {
  const body = err?.response?.data;
  const first = body?.errors && Object.values(body.errors as Record<string, string[]>)[0]?.[0];
  return first || body?.message || body?.detail || body?.title || 'Thao tác thất bại';
};

/** Hồ sơ cá nhân: người dùng tự đổi tên, số điện thoại, ảnh đại diện và mật khẩu. */
export default function ProfilePage() {
  const { message } = App.useApp();
  const { user, refreshProfile } = useAuth();
  const [form] = Form.useForm();
  const [pwForm] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [changingPw, setChangingPw] = useState(false);

  useEffect(() => {
    if (user) form.setFieldsValue({ fullName: user.fullName, phoneNumber: user.phoneNumber, avatarUrl: user.avatarUrl ?? null });
  }, [user, form]);

  const saveProfile = async (values: { fullName: string; phoneNumber?: string; avatarUrl?: string | null }) => {
    setSaving(true);
    try {
      await authApi.updateProfile({
        fullName: values.fullName,
        phoneNumber: values.phoneNumber || undefined,
        avatarUrl: values.avatarUrl || undefined,
      });
      await refreshProfile();
      message.success('Đã cập nhật hồ sơ');
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (values: { currentPassword: string; newPassword: string; confirmPassword: string }) => {
    setChangingPw(true);
    try {
      await authApi.changePassword(values);
      pwForm.resetFields();
      message.success('Đã đổi mật khẩu');
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setChangingPw(false);
    }
  };

  if (!user) return null;

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={14}>
        <Card title="Thông tin cá nhân">
          <Form form={form} layout="vertical" onFinish={saveProfile}>
            <Form.Item name="avatarUrl" label="Ảnh đại diện"><ImageInput size={96} /></Form.Item>
            <Form.Item name="fullName" label="Họ tên" rules={[
              { required: true, whitespace: true, message: 'Nhập họ tên' },
              { min: 2, max: 150, message: 'Họ tên dài 2–150 ký tự' },
            ]}><Input /></Form.Item>
            <Form.Item name="phoneNumber" label="Số điện thoại" rules={[
              { pattern: /^\+?[0-9]{9,15}$/, message: 'SĐT gồm 9–15 chữ số, có thể bắt đầu bằng +' },
            ]}><Input /></Form.Item>
            <Button type="primary" htmlType="submit" loading={saving}>Lưu thay đổi</Button>
          </Form>
        </Card>
      </Col>

      <Col xs={24} lg={10}>
        <Card title="Tài khoản" style={{ marginBottom: 16 }}>
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Username">{user.username}</Descriptions.Item>
            <Descriptions.Item label="Email">{user.email}</Descriptions.Item>
            <Descriptions.Item label="Vai trò">
              {user.isAdmin ? <Tag color="gold">Quản trị viên</Tag> : user.roles?.map(r => <Tag key={r}>{r}</Tag>)}
            </Descriptions.Item>
            {!!user.warehousePermissions?.length && (
              <Descriptions.Item label="Kho được giao">
                {user.warehousePermissions.map(w => <Tag key={w.warehouseId} color="green">{w.warehouseCode}</Tag>)}
              </Descriptions.Item>
            )}
          </Descriptions>
        </Card>

        <Card title="Đổi mật khẩu">
          <Form form={pwForm} layout="vertical" onFinish={changePassword}>
            <Form.Item name="currentPassword" label="Mật khẩu hiện tại" rules={[{ required: true, message: 'Nhập mật khẩu hiện tại' }]}>
              <Input.Password autoComplete="current-password" />
            </Form.Item>
            <Form.Item name="newPassword" label="Mật khẩu mới" rules={[
              { required: true, message: 'Nhập mật khẩu mới' },
              { min: 8, max: 100, message: 'Mật khẩu dài 8–100 ký tự' },
              { pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).+$/, message: 'Phải có chữ hoa, chữ thường, số và ký tự đặc biệt' },
            ]}>
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <Form.Item name="confirmPassword" label="Nhập lại mật khẩu mới" dependencies={['newPassword']} rules={[
              { required: true, message: 'Nhập lại mật khẩu mới' },
              ({ getFieldValue }) => ({
                validator: (_, v) => !v || v === getFieldValue('newPassword') ? Promise.resolve() : Promise.reject(new Error('Mật khẩu nhập lại không khớp')),
              }),
            ]}>
              <Input.Password autoComplete="new-password" />
            </Form.Item>
            <Button htmlType="submit" loading={changingPw}>Đổi mật khẩu</Button>
          </Form>
        </Card>
      </Col>
    </Row>
  );
}
