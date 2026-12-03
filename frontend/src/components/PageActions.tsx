import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export const PAGE_ACTIONS_ID = 'wms-page-actions';

/** Đặt nút thao tác của trang lên vùng tiêu đề trang (góc phải) do AppLayout dựng sẵn. */
export default function PageActions({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => setTarget(document.getElementById(PAGE_ACTIONS_ID)), []);
  return target ? createPortal(children, target) : null;
}
