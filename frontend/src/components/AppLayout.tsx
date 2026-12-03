import { useMemo, useState } from 'react';
import { Layout, Menu, Avatar, Dropdown, AutoComplete, Input, Tooltip } from 'antd';
import type { MenuProps } from 'antd';
import {
  AppstoreOutlined, InboxOutlined, BarChartOutlined, UserOutlined,
  TeamOutlined, SafetyOutlined, ImportOutlined, ExportOutlined,
  SyncOutlined, FileSearchOutlined, ToolOutlined, ExperimentOutlined,
  LogoutOutlined, SettingOutlined, MenuFoldOutlined, MenuUnfoldOutlined,
  ThunderboltOutlined, FileTextOutlined, KeyOutlined,
  SearchOutlined, RightOutlined, DownOutlined, QuestionCircleOutlined,
  HomeOutlined, EnvironmentOutlined, HistoryOutlined,
} from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ROUTE_ACCESS } from '../constants/permissions';
import { imageSrc } from '../utils/image';
import { colors } from '../theme';
import { PAGE_ACTIONS_ID } from './PageActions';
import NotificationBell, { useLowStockCount } from './NotificationBell';

const { Header, Sider, Content } = Layout;

type PageEntry = { key: string; icon: React.ReactNode; label: string; subtitle: string };
type Section = { key: string; label: string | null; pages: PageEntry[] };

/** Điều hướng + tiêu đề / mô tả từng trang (theo bố cục Figma). */
const SECTIONS: Section[] = [
  {
    key: 'home', label: null, pages: [
      { key: '/', icon: <AppstoreOutlined />, label: 'Dashboard', subtitle: 'Theo dõi tồn kho và điều phối vận hành trên cùng một không gian.' },
    ],
  },
  {
    key: 'master', label: 'Danh mục', pages: [
      { key: '/products', icon: <InboxOutlined />, label: 'Sản phẩm', subtitle: 'Quản lý danh mục, mã SKU và quy cách đóng gói của toàn bộ hàng hóa.' },
      { key: '/suppliers', icon: <TeamOutlined />, label: 'Nhà cung cấp', subtitle: 'Tập trung hồ sơ đối tác, đầu mối liên hệ và lịch sử cung ứng.' },
    ],
  },
  {
    key: 'warehouse', label: 'Kho hàng', pages: [
      { key: '/warehouses', icon: <HomeOutlined />, label: 'Danh sách kho', subtitle: 'Quản lý thông tin, trạng thái và người phụ trách của từng kho.' },
      { key: '/locations', icon: <EnvironmentOutlined />, label: 'Vị trí kho', subtitle: 'Cấu trúc vị trí lưu trữ theo Zone › Rack › Shelf › Bin.' },
      { key: '/inventory', icon: <BarChartOutlined />, label: 'Tồn kho', subtitle: 'Số lượng thực tế, đặt giữ và khả dụng theo từng vị trí.' },
    ],
  },
  {
    key: 'operations', label: 'Nghiệp vụ kho', pages: [
      { key: '/goods-receipts', icon: <ImportOutlined />, label: 'Nhập kho', subtitle: 'Tạo, duyệt và hoàn tất phiếu nhập hàng vào kho.' },
      { key: '/goods-issues', icon: <ExportOutlined />, label: 'Xuất kho', subtitle: 'Lập phiếu xuất, lấy hàng và theo dõi tiến trình giao.' },
      { key: '/stock-transfers', icon: <SyncOutlined />, label: 'Chuyển kho', subtitle: 'Điều chuyển hàng giữa các kho hoặc giữa các vị trí trong kho.' },
      { key: '/stocktakes', icon: <FileSearchOutlined />, label: 'Kiểm kê', subtitle: 'Chốt số tồn, ghi nhận số đếm thực tế và cân bằng chênh lệch.' },
      { key: '/stock-adjustments', icon: <ToolOutlined />, label: 'Điều chỉnh', subtitle: 'Điều chỉnh tồn kho có kiểm soát, lý do rõ ràng và phê duyệt.' },
    ],
  },
  {
    key: 'reports', label: 'Báo cáo', pages: [
      { key: '/stock-movements', icon: <HistoryOutlined />, label: 'Lịch sử kho', subtitle: 'Toàn bộ biến động nhập, xuất, chuyển và điều chỉnh tồn kho.' },
      { key: '/batches', icon: <ExperimentOutlined />, label: 'Lô / Hạn dùng', subtitle: 'Theo dõi lô hàng, ngày sản xuất và hạn sử dụng.' },
    ],
  },
  {
    key: 'automation', label: 'Tự động hóa', pages: [
      { key: '/n8n-alerts', icon: <ThunderboltOutlined />, label: 'Cảnh báo N8N', subtitle: 'Kết nối webhook N8N để tự động gửi cảnh báo tồn kho.' },
    ],
  },
  {
    key: 'admin', label: 'Quản trị', pages: [
      { key: '/users', icon: <UserOutlined />, label: 'Người dùng', subtitle: 'Quản lý tài khoản, trạng thái và vai trò của người dùng.' },
      { key: '/roles', icon: <SafetyOutlined />, label: 'Vai trò', subtitle: 'Định nghĩa vai trò và tập quyền tương ứng.' },
      { key: '/permissions', icon: <KeyOutlined />, label: 'Phân quyền', subtitle: 'Cấp quyền theo người dùng và theo từng kho.' },
      { key: '/files', icon: <FileTextOutlined />, label: 'Quản lý tệp tin', subtitle: 'Tệp đính kèm và chứng từ đã lưu trữ trong hệ thống.' },
    ],
  },
];

const EXTRA_PAGES: Record<string, { label: string; subtitle: string; section: string }> = {
  '/profile': { label: 'Hồ sơ cá nhân', subtitle: 'Thông tin tài khoản và bảo mật đăng nhập.', section: 'Tài khoản' },
};

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, canAccess } = useAuth();

  // Only the pages the account may open; sections left without any page are dropped.
  const visibleSections = useMemo(
    () => SECTIONS
      .map(s => ({ ...s, pages: s.pages.filter(p => canAccess(ROUTE_ACCESS[p.key] ?? 'admin')) }))
      .filter(s => s.pages.length > 0),
    [canAccess]
  );

  const lowStock = useLowStockCount();

  const menuItems: MenuProps['items'] = visibleSections.flatMap<NonNullable<MenuProps['items']>[number]>(section => {
    const items = section.pages.map(p => ({
      key: p.key,
      icon: p.icon,
      label: p.key === '/inventory' && lowStock > 0
        ? (
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            {p.label}
            <span className="wms-menu-badge">{lowStock > 99 ? '99+' : lowStock}</span>
          </span>
        )
        : p.label,
    }));
    if (!section.label) return items;
    return collapsed
      ? [{ type: 'divider' as const, key: `d-${section.key}` }, ...items]
      : [{ type: 'group' as const, key: section.key, label: section.label.toUpperCase(), children: items }];
  });

  // Tiêu đề trang hiện tại
  const current = useMemo(() => {
    for (const s of SECTIONS) {
      const page = s.pages.find(p => p.key === location.pathname);
      if (page) return { ...page, section: s.label ?? 'Không gian làm việc' };
    }
    const extra = EXTRA_PAGES[location.pathname];
    return extra ? { key: location.pathname, icon: null, ...extra } : null;
  }, [location.pathname]);

  const searchOptions = visibleSections
    .flatMap(s => s.pages.map(p => ({ ...p, section: s.label ?? 'Tổng quan' })))
    .filter(p => !search || `${p.label} ${p.section}`.toLowerCase().includes(search.toLowerCase()))
    .map(p => ({
      value: p.key,
      label: (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ color: colors.primary }}>{p.icon}</span>
          <span>{p.label}</span>
          <span style={{ marginLeft: 'auto', color: colors.textMuted, fontSize: 12 }}>{p.section}</span>
        </div>
      ),
    }));

  const userMenu = {
    items: [
      { key: 'profile', icon: <SettingOutlined />, label: 'Hồ sơ' },
      { type: 'divider' as const },
      { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true },
    ],
    onClick: ({ key }: { key: string }) => {
      if (key === 'logout') { logout(); navigate('/login'); }
      if (key === 'profile') navigate('/profile');
    },
  };

  const roleLabel = (user as any)?.roles?.[0] || (user as any)?.roleCodes?.[0] || 'Người dùng hệ thống';

  return (
    <Layout className="wms-shell">
      <Sider
        className="wms-sider"
        trigger={null}
        collapsible
        collapsed={collapsed}
        width={248}
        collapsedWidth={72}
      >
        <div className="wms-sider-inner">
          <div className="wms-brand">
            <div className="wms-brand-logo"><HomeOutlined /></div>
            {!collapsed && (
              <div className="wms-brand-text">
                <span className="wms-brand-name">WMS</span>
                <span className="wms-brand-tag">WORKSPACE</span>
              </div>
            )}
          </div>

          {!collapsed && (
            <div className="wms-workspace">
              <div className="wms-workspace-icon"><HomeOutlined /></div>
              <div style={{ minWidth: 0 }}>
                <div className="wms-workspace-title">Hệ thống kho hàng</div>
                <div className="wms-workspace-sub">Không gian quản trị</div>
              </div>
            </div>
          )}

          <div className="wms-menu-scroll">
            <Menu
              theme="dark"
              mode="inline"
              selectedKeys={[location.pathname]}
              items={menuItems}
              onClick={({ key }) => navigate(key)}
              style={{ borderInlineEnd: 0, background: 'transparent' }}
            />
          </div>

          <div className="wms-sider-footer">
            <div className="wms-sider-help">
              <QuestionCircleOutlined />
              {!collapsed && <span>Trung tâm hỗ trợ</span>}
            </div>
            {!collapsed && <div className="wms-sider-version">WMS v2.0 • Quản trị thông minh</div>}
          </div>
        </div>
      </Sider>

      <Layout style={{ marginInlineStart: collapsed ? 72 : 248, transition: 'margin 0.2s' }}>
        <Header className="wms-header">
          <div className="wms-header-left">
            <Tooltip title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}>
              <span className="wms-icon-btn" onClick={() => setCollapsed(!collapsed)}>
                {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              </span>
            </Tooltip>
            <div className="wms-breadcrumb">
              <span>{current?.section ?? 'Không gian làm việc'}</span>
              <RightOutlined style={{ fontSize: 10 }} />
              <b>{current?.label ?? 'Trang'}</b>
            </div>
          </div>

          <div className="wms-header-right">
            <AutoComplete
              className="wms-search"
              options={searchOptions}
              value={search}
              onChange={setSearch}
              onSelect={(key: string) => { setSearch(''); navigate(key); }}
              popupMatchSelectWidth={320}
            >
              <Input
                prefix={<SearchOutlined style={{ color: colors.textMuted }} />}
                placeholder="Tìm nhanh trang, chức năng..."
                allowClear
              />
            </AutoComplete>

            <NotificationBell />

            <Dropdown menu={userMenu} placement="bottomRight" trigger={['click']}>
              <div className="wms-user">
                <Avatar
                  size={34}
                  icon={<UserOutlined />}
                  src={imageSrc(user?.avatarUrl)}
                  style={{ background: colors.primarySoft, color: colors.primary }}
                />
                <div className="wms-user-text">
                  <div className="wms-user-name">{user?.fullName || user?.username}</div>
                  <div className="wms-user-role">{roleLabel}</div>
                </div>
                <DownOutlined style={{ fontSize: 10, color: colors.textMuted }} />
              </div>
            </Dropdown>
          </div>
        </Header>

        <Content className="wms-content">
          {current && (
            <div className="wms-page-head">
              <div>
                <h1>{current.label === 'Dashboard' ? 'Tổng quan kho hàng' : current.label}</h1>
                <p>{current.subtitle}</p>
              </div>
              <div id={PAGE_ACTIONS_ID} key={location.pathname} className="wms-page-actions" />
            </div>
          )}
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
