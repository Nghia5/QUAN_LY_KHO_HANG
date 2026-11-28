import { useEffect, useMemo, useState } from 'react';
import {
  App, Alert, Avatar, Button, Card, Checkbox, Col, Empty, Input, List, Row, Space, Spin, Table, Tabs, Tag, Tooltip, Typography,
} from 'antd';
import { CheckOutlined, ReloadOutlined, SafetyCertificateOutlined, UserOutlined } from '@ant-design/icons';
import type { RoleResponse, UserDetail, UserResponse, WarehouseResponse } from '../../types';
import { extractItems, rolesApi, usersApi, warehousesApi } from '../../api/services';
import { PERMISSION_MODULES } from '../../constants/permissions';
import { useAuth } from '../../contexts/AuthContext';
import { imageSrc } from '../../utils/image';
import { useSearchParams } from 'react-router-dom';

const errorText = (err: any) =>
  err?.response?.data?.message || err?.response?.data?.detail || err?.response?.data?.title || 'Thao tác thất bại';

/**
 * Phân quyền người dùng: vai trò hệ thống, vai trò theo từng kho và bảng quyền hiệu lực
 * (quyền nào, có ở đâu) của tài khoản được chọn.
 */
export default function PermissionsPage() {
  const { message } = App.useApp();
  const { user: me, refreshProfile } = useAuth();

  const [users, setUsers] = useState<UserResponse[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [userParams, setUserParams] = useState({ page: 1, pageSize: 12, keyword: '' });
  const [usersLoading, setUsersLoading] = useState(false);

  const [roles, setRoles] = useState<RoleResponse[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseResponse[]>([]);

  const [searchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<number | null>(() => Number(searchParams.get('user')) || null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [systemRoleIds, setSystemRoleIds] = useState<number[]>([]);
  const [savingSystem, setSavingSystem] = useState(false);
  const [busyCell, setBusyCell] = useState<string | null>(null);

  useEffect(() => {
    rolesApi.list().then(r => setRoles(r.data)).catch(() => message.error('Không tải được danh sách vai trò'));
    warehousesApi.list({ page: 1, pageSize: 100 }).then(r => setWarehouses(extractItems<WarehouseResponse>(r.data))).catch(() => {});
  }, []);

  useEffect(() => {
    setUsersLoading(true);
    usersApi.list({ ...userParams, isActive: true })
      .then(({ data }) => { setUsers(data.items); setUsersTotal(data.totalCount); })
      .catch(() => message.error('Không tải được danh sách người dùng'))
      .finally(() => setUsersLoading(false));
  }, [userParams]);

  const loadDetail = async (id: number) => {
    setDetailLoading(true);
    try {
      const { data } = await usersApi.detail(id);
      setDetail(data);
      setSystemRoleIds(data.roles.map(r => r.id));
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => { if (selectedId) loadDetail(selectedId); else setDetail(null); }, [selectedId]);

  const afterChange = async () => {
    if (selectedId) await loadDetail(selectedId);
    if (selectedId === me?.id) await refreshProfile().catch(() => {});
  };

  const activeRoles = roles.filter(r => r.isActive);
  const warehouseRoles = activeRoles.filter(r => r.code !== 'ADMIN');
  const roleById = useMemo(() => new Map(roles.map(r => [r.id, r])), [roles]);
  const isAdminUser = !!detail?.roles.some(r => r.code === 'ADMIN');

  /* ── System roles ── */
  const systemDirty = !!detail &&
    (systemRoleIds.length !== detail.roles.length || systemRoleIds.some(id => !detail.roles.some(r => r.id === id)));

  const saveSystemRoles = async () => {
    if (!detail) return;
    setSavingSystem(true);
    try {
      await usersApi.update(detail.id, {
        fullName: detail.fullName, email: detail.email,
        phoneNumber: detail.phoneNumber || undefined, avatarUrl: detail.avatarUrl || undefined,
        roleIds: systemRoleIds,
      });
      message.success('Đã cập nhật vai trò hệ thống');
      await afterChange();
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setSavingSystem(false);
    }
  };

  /* ── Warehouse roles ── */
  const hasAssignment = (warehouseId: number, roleId: number) =>
    !!detail?.warehouseRoles.some(a => a.warehouseId === warehouseId && a.roleId === roleId);

  const toggleAssignment = async (warehouseId: number, roleId: number, assign: boolean) => {
    if (!detail) return;
    const key = `${warehouseId}:${roleId}`;
    setBusyCell(key);
    try {
      if (assign) await usersApi.assignWarehouseRole(detail.id, warehouseId, roleId);
      else await usersApi.removeWarehouseRole(detail.id, warehouseId, roleId);
      await afterChange();
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setBusyCell(null);
    }
  };

  const assignRoleToAll = async (roleId: number) => {
    if (!detail) return;
    setBusyCell(`all:${roleId}`);
    try {
      for (const w of warehouses) {
        if (!hasAssignment(w.id, roleId)) await usersApi.assignWarehouseRole(detail.id, w.id, roleId);
      }
      message.success('Đã gán vai trò cho tất cả kho');
      await afterChange();
    } catch (err) {
      message.error(errorText(err));
    } finally {
      setBusyCell(null);
    }
  };

  /* ── Effective permissions: code → 'system' | warehouse codes ── */
  const effective = useMemo(() => {
    const map = new Map<string, { system: boolean; warehouses: Set<string> }>();
    if (!detail) return map;
    const entry = (code: string) => {
      if (!map.has(code)) map.set(code, { system: false, warehouses: new Set() });
      return map.get(code)!;
    };
    detail.permissions.forEach(code => { entry(code).system = true; });
    for (const a of detail.warehouseRoles) {
      const role = roleById.get(a.roleId);
      if (!role?.isActive) continue;
      role.permissions.forEach(p => entry(p.code).warehouses.add(a.warehouseCode));
    }
    return map;
  }, [detail, roleById]);

  const renderEffective = () => {
    if (isAdminUser) {
      return <Alert type="success" showIcon icon={<SafetyCertificateOutlined />}
        message="Quản trị viên (ADMIN) có toàn quyền trên mọi kho và mọi chức năng." />;
    }
    return (
      <Table
        size="small" rowKey="key" pagination={false} dataSource={PERMISSION_MODULES}
        columns={[
          { title: 'Chức năng', dataIndex: 'label', width: 170,
            render: (label: string, m) => <Space direction="vertical" size={0}>
              <Typography.Text strong>{label}</Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>{m.scope === 'system' ? 'Toàn hệ thống' : 'Theo kho'}</Typography.Text>
            </Space> },
          { title: 'Quyền được cấp', render: (_: unknown, m) => (
            <Space size={[6, 6]} wrap>
              {m.permissions.map(p => {
                const e = effective.get(p.code);
                if (!e || (!e.system && e.warehouses.size === 0)) {
                  return <Tag key={p.code} style={{ opacity: 0.45 }}>{p.label}</Tag>;
                }
                const where = e.system ? 'Toàn hệ thống' : `Kho: ${[...e.warehouses].join(', ')}`;
                return (
                  <Tooltip key={p.code} title={<>{p.code}<br />{where}</>}>
                    <Tag color={e.system ? 'blue' : 'green'} icon={<CheckOutlined />}>
                      {p.label}{!e.system && <span style={{ opacity: 0.75 }}> · {e.warehouses.size} kho</span>}
                    </Tag>
                  </Tooltip>
                );
              })}
            </Space>
          ) },
        ]}
      />
    );
  };

  return (
    <Row gutter={16}>
      <Col xs={24} lg={8}>
        <Card size="small" title="Người dùng"
          extra={<Button size="small" icon={<ReloadOutlined />} onClick={() => setUserParams(p => ({ ...p }))} />}>
          <Input.Search placeholder="Tìm theo tên, username, email" allowClear style={{ marginBottom: 12 }}
            onSearch={keyword => setUserParams(p => ({ ...p, keyword, page: 1 }))} />
          <List
            loading={usersLoading} dataSource={users}
            pagination={{ current: userParams.page, pageSize: userParams.pageSize, total: usersTotal, size: 'small',
              onChange: page => setUserParams(p => ({ ...p, page })) }}
            renderItem={u => (
              <List.Item onClick={() => setSelectedId(u.id)}
                style={{ cursor: 'pointer', paddingInline: 8, borderRadius: 6, background: u.id === selectedId ? '#e6f4ff' : undefined }}>
                <List.Item.Meta
                  avatar={<Avatar src={imageSrc(u.avatarUrl)} icon={<UserOutlined />} />}
                  title={u.fullName}
                  description={<Space size={4} wrap>
                    <Typography.Text type="secondary">{u.username}</Typography.Text>
                    {u.roles.map(r => <Tag key={r} style={{ marginInlineEnd: 0 }}>{r}</Tag>)}
                  </Space>}
                />
              </List.Item>
            )}
          />
        </Card>
      </Col>

      <Col xs={24} lg={16}>
        <Card size="small" title={detail ? `Phân quyền: ${detail.fullName} (${detail.username})` : 'Phân quyền'}>
          {!selectedId && <Empty description="Chọn một người dùng để phân quyền" />}
          {selectedId && (detailLoading && !detail ? <Spin /> : detail && (
            <Tabs items={[
              {
                key: 'warehouse', label: 'Vai trò theo kho',
                children: (
                  <>
                    <Typography.Paragraph type="secondary">
                      Quyền nghiệp vụ kho (nhập, xuất, chuyển, kiểm kê, tồn kho…) chỉ có hiệu lực tại kho được gán. Tích vào ô để gán, bỏ tích để thu hồi.
                    </Typography.Paragraph>
                    {isAdminUser && <Alert type="info" showIcon style={{ marginBottom: 12 }}
                      message="Tài khoản này là ADMIN nên đã có toàn quyền ở mọi kho." />}
                    <Table
                      size="small" rowKey="id" dataSource={warehouses} pagination={false} scroll={{ x: true }}
                      columns={[
                        { title: 'Kho', render: (_: unknown, w: WarehouseResponse) => <><b>{w.code}</b> — {w.name}</> },
                        ...warehouseRoles.map(role => ({
                          title: (
                            <Space direction="vertical" size={0} align="center">
                              <Tooltip title={role.description || role.code}>{role.name}</Tooltip>
                              <Button size="small" type="link" style={{ padding: 0, height: 'auto' }}
                                loading={busyCell === `all:${role.id}`} disabled={!!busyCell}
                                onClick={() => assignRoleToAll(role.id)}>Gán tất cả</Button>
                            </Space>
                          ),
                          align: 'center' as const, width: 130,
                          render: (_: unknown, w: WarehouseResponse) => {
                            const key = `${w.id}:${role.id}`;
                            return busyCell === key ? <Spin size="small" /> : (
                              <Checkbox checked={hasAssignment(w.id, role.id)} disabled={!!busyCell}
                                onChange={e => toggleAssignment(w.id, role.id, e.target.checked)} />
                            );
                          },
                        })),
                      ]}
                    />
                  </>
                ),
              },
              {
                key: 'system', label: 'Vai trò hệ thống',
                children: (
                  <>
                    <Typography.Paragraph type="secondary">
                      Vai trò hệ thống cấp quyền dùng chung (quản trị, danh mục sản phẩm/nhà cung cấp). Không cấp quyền tác nghiệp tại kho.
                    </Typography.Paragraph>
                    <Checkbox.Group value={systemRoleIds} onChange={v => setSystemRoleIds(v as number[])} style={{ width: '100%' }}>
                      <Space direction="vertical" style={{ width: '100%' }}>
                        {activeRoles.map(r => (
                          <Checkbox key={r.id} value={r.id}>
                            <b>{r.name}</b> <Typography.Text type="secondary">({r.code}{r.description ? ` — ${r.description}` : ''})</Typography.Text>
                          </Checkbox>
                        ))}
                      </Space>
                    </Checkbox.Group>
                    <Space style={{ marginTop: 16 }}>
                      <Button type="primary" disabled={!systemDirty} loading={savingSystem} onClick={saveSystemRoles}>Lưu vai trò</Button>
                      <Button disabled={!systemDirty} onClick={() => setSystemRoleIds(detail.roles.map(r => r.id))}>Hoàn tác</Button>
                    </Space>
                  </>
                ),
              },
              { key: 'effective', label: 'Quyền hiệu lực', children: renderEffective() },
            ]} />
          ))}
        </Card>
      </Col>
    </Row>
  );
}

