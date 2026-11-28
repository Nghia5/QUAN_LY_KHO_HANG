import { Checkbox, Table, Tag, Typography } from 'antd';
import type { PermissionResponse } from '../types';
import { PERMISSION_MODULES } from '../constants/permissions';

interface Props {
  permissions: PermissionResponse[];
  value?: number[];
  onChange?: (ids: number[]) => void;
}

/** Permission picker for a role: one row per module, one checkbox per action. */
export default function PermissionMatrix({ permissions, value = [], onChange }: Props) {
  const idByCode = new Map(permissions.map(p => [p.code, p.id]));
  const selected = new Set(value);
  const known = new Set(PERMISSION_MODULES.flatMap(m => m.permissions.map(p => p.code)));
  const others = permissions.filter(p => !known.has(p.code));

  const set = (ids: number[], on: boolean) => {
    const next = new Set(selected);
    ids.forEach(id => (on ? next.add(id) : next.delete(id)));
    onChange?.([...next]);
  };

  const rows = [
    ...PERMISSION_MODULES.map(m => ({
      key: m.key, label: m.label, scope: m.scope,
      items: m.permissions.filter(p => idByCode.has(p.code)).map(p => ({ id: idByCode.get(p.code)!, code: p.code, label: p.label })),
    })),
    ...(others.length ? [{ key: 'other', label: 'Khác', scope: 'system' as const,
      items: others.map(p => ({ id: p.id, code: p.code, label: p.description || p.code })) }] : []),
  ].filter(r => r.items.length > 0);

  return (
    <Table size="small" rowKey="key" pagination={false} dataSource={rows}
      columns={[
        { title: 'Chức năng', width: 190, render: (_: unknown, r) => {
          const ids = r.items.map(i => i.id);
          const count = ids.filter(id => selected.has(id)).length;
          return (
            <Checkbox checked={count === ids.length} indeterminate={count > 0 && count < ids.length}
              onChange={e => set(ids, e.target.checked)}>
              <Typography.Text strong>{r.label}</Typography.Text>{' '}
              <Tag bordered={false} style={{ fontSize: 11 }}>{r.scope === 'system' ? 'Hệ thống' : 'Theo kho'}</Tag>
            </Checkbox>
          );
        } },
        { title: 'Quyền', render: (_: unknown, r) => r.items.map(i => (
          <Checkbox key={i.id} checked={selected.has(i.id)} onChange={e => set([i.id], e.target.checked)} title={i.code}>
            {i.label}
          </Checkbox>
        )) },
      ]}
    />
  );
}
