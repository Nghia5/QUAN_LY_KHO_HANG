import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Input, InputNumber, Select, Switch, Spin, Tooltip } from 'antd';

type Option = { value: any; label: ReactNode };

export interface EditableCellProps {
  /** Current stored value of the cell. */
  value: any;
  /** What the cell shows when not being edited; defaults to the value itself. */
  children?: ReactNode;
  /** false = read-only (no permission, locked row, ...). */
  editable?: boolean;
  editor?: 'text' | 'textarea' | 'number' | 'select' | 'switch';
  options?: Option[];
  /** Return an error message to block saving, or null when the value is valid. */
  validate?: (value: any) => string | null;
  /** Persist the new value. Throw to keep the cell in edit mode. */
  onSave: (value: any) => Promise<void>;
  placeholder?: string;
  allowClear?: boolean;
  min?: number;
}

const normalize = (v: any) => (typeof v === 'string' ? v.trim() : v ?? null);

/**
 * Table cell edited in place: double-click to edit, Enter / click outside to save, Esc to cancel.
 */
export default function EditableCell({
  value, children, editable = true, editor = 'text', options, validate, onSave,
  placeholder, allowClear, min,
}: EditableCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<any>(value);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<any>(null);

  useEffect(() => { if (editing) inputRef.current?.focus?.(); }, [editing]);

  const startEdit = () => { setDraft(value); setError(null); setEditing(true); };

  const cancel = () => { setEditing(false); setDraft(value); setError(null); };

  const commit = async (next: any = draft) => {
    if (saving) return;
    const clean = normalize(next);
    if (clean === normalize(value)) { cancel(); return; }
    const err = validate?.(clean) ?? null;
    if (err) { setError(err); return; }
    setSaving(true);
    try {
      await onSave(clean);
      setEditing(false);
      setError(null);
    } catch {
      // The page reports the failure; stay in edit mode so the user can fix it.
    } finally {
      setSaving(false);
    }
  };

  const display = children ?? (value === null || value === undefined || value === ''
    ? <span style={{ color: '#bbb' }}>—</span>
    : String(value));

  if (!editable) return <>{display}</>;

  if (!editing) {
    return (
      <Tooltip title="Nhấp đúp để sửa" mouseEnterDelay={0.8}>
        <div
          onDoubleClick={startEdit}
          style={{ cursor: 'text', minHeight: 22, borderRadius: 4, padding: '0 2px' }}
          className="editable-cell"
        >
          {display}
        </div>
      </Tooltip>
    );
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    if (e.key === 'Enter' && editor !== 'textarea' && editor !== 'select') { e.preventDefault(); commit(); }
  };
  const status = error ? 'error' as const : undefined;

  let input: ReactNode;
  switch (editor) {
    case 'number':
      input = <InputNumber ref={inputRef} size="small" min={min} status={status} style={{ width: '100%' }}
        value={draft} onChange={setDraft} onBlur={() => commit()} onKeyDown={onKeyDown} />;
      break;
    case 'textarea':
      input = <Input.TextArea ref={inputRef} size="small" autoSize={{ minRows: 1, maxRows: 4 }} status={status}
        value={draft ?? ''} placeholder={placeholder} onChange={e => setDraft(e.target.value)}
        onBlur={() => commit()} onKeyDown={onKeyDown} />;
      break;
    case 'select':
      input = <Select ref={inputRef} size="small" showSearch optionFilterProp="label" defaultOpen status={status}
        allowClear={allowClear} placeholder={placeholder} options={options as any} style={{ width: '100%' }}
        value={draft ?? undefined} onKeyDown={onKeyDown}
        onChange={v => { setDraft(v ?? null); commit(v ?? null); }}
        onBlur={cancel} />;
      break;
    case 'switch':
      input = (
        <span onBlur={() => { if (!saving) cancel(); }} onKeyDown={onKeyDown}>
          <Switch size="small" checked={!!draft} loading={saving} autoFocus
            checkedChildren="Bật" unCheckedChildren="Tắt" onChange={v => { setDraft(v); commit(v); }} />
        </span>
      );
      break;
    default:
      input = <Input ref={inputRef} size="small" status={status} value={draft ?? ''} placeholder={placeholder}
        onChange={e => setDraft(e.target.value)} onBlur={() => commit()} onKeyDown={onKeyDown} />;
  }

  return (
    <Spin spinning={saving} size="small">
      <Tooltip open={!!error} title={error} color="red" placement="bottomLeft">
        <div>{input}</div>
      </Tooltip>
    </Spin>
  );
}
