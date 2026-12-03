import { useState } from 'react';
import { Form, Input, Button, Card, Typography, App } from 'antd';
import { UserOutlined, LockOutlined, HomeOutlined } from '@ant-design/icons';
import { colors } from '../../theme';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../../api/services';
import { useAuth } from '../../contexts/AuthContext';

const { Title } = Typography;

export default function LoginPage() {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const onFinish = async (values: { usernameOrEmail: string; password: string }) => {
    setLoading(true);
    try {
      const { data } = await authApi.login(values);
      await login(data.accessToken, data.refreshToken, data.user);
      message.success('Đăng nhập thành công!');
      navigate('/');
    } catch (err: any) {
      const body = err.response?.data;
      message.error(body?.detail || body?.message || 'Sai tài khoản hoặc mật khẩu');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh',
      background: `radial-gradient(1200px 600px at 15% 10%, #16304A 0%, ${colors.sidebar} 55%)`,
    }}>
      <Card style={{ width: 400, borderRadius: 14, boxShadow: '0 24px 60px rgba(0,0,0,0.35)', border: 'none' }} styles={{ body: { padding: 32 } }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div className="wms-brand-logo" style={{ width: 44, height: 44, fontSize: 22, borderRadius: 12, margin: '0 auto 14px' }}>
            <HomeOutlined />
          </div>
          <Title level={3} style={{ margin: 0, fontWeight: 700 }}>WMS Workspace</Title>
          <Typography.Text type="secondary">Đăng nhập hệ thống quản lý kho để tiếp tục</Typography.Text>
        </div>
        <Form onFinish={onFinish} size="large">
          <Form.Item name="usernameOrEmail" rules={[{ required: true, message: 'Nhập tên đăng nhập hoặc email' }]}>
            <Input prefix={<UserOutlined />} placeholder="Tên đăng nhập / Email" autoComplete="username" autoFocus />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, message: 'Nhập mật khẩu' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="Mật khẩu" autoComplete="current-password" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={loading} block>Đăng nhập</Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
