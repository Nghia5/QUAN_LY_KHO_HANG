/**
 * Quyền cần có cho từng thao tác trên chứng từ kho — khớp 1:1 với các attribute
 * [WarehousePermission] trong src/WMS.Api/Controllers/*Controller.cs.
 * Dùng để ẩn nút trên giao diện; backend vẫn là nơi kiểm tra cuối cùng (403).
 */
import { P } from './permissions';

export type DocumentKind = 'Receipt' | 'Issue' | 'Transfer' | 'Stocktake' | 'Adjustment';

/** Kho dùng để xét quyền: kho của phiếu, riêng chuyển kho có kho nguồn / kho đích. */
type Scope = 'source' | 'destination';
type Rule = { perm: string; scope?: Scope };

const standard = (create: string, approve: string, complete?: string): Record<string, Rule> => ({
  edit: { perm: create },
  delete: { perm: create },
  submit: { perm: create },
  reopen: { perm: create },
  cancel: { perm: create },
  approve: { perm: approve },
  reject: { perm: approve },
  ...(complete ? { complete: { perm: complete } } : {}),
});

export const DOCUMENT_ACTION_RULES: Record<DocumentKind, Record<string, Rule>> = {
  Receipt: standard(P.GoodsReceiptCreate, P.GoodsReceiptApprove, P.GoodsReceiptComplete),
  Issue: standard(P.GoodsIssueCreate, P.GoodsIssueApprove, P.GoodsIssueComplete),
  Adjustment: standard(P.StockAdjustmentCreate, P.StockAdjustmentApprove),
  Stocktake: {
    ...standard(P.StocktakeCreate, P.StocktakeApprove, P.StocktakeComplete),
    snapshot: { perm: P.StocktakeCreate },
    count: { perm: P.StocktakeCount },
    adjust: { perm: P.StocktakeAdjust },
  },
  Transfer: {
    ...standard(P.StockTransferCreate, P.StockTransferApprove),
    pick: { perm: P.StockTransferPick },
    ship: { perm: P.StockTransferShip },
    receive: { perm: P.StockTransferReceive, scope: 'destination' },
    complete: { perm: P.StockTransferComplete, scope: 'destination' },
  },
};

/** Quyền "lập phiếu" / "duyệt" — dùng cho tệp đính kèm (khớp DocumentAttachmentAccess.cs). */
export const DOCUMENT_EDIT_PERMS: Record<DocumentKind, string[]> = {
  Receipt: [P.GoodsReceiptCreate, P.GoodsReceiptApprove],
  Issue: [P.GoodsIssueCreate, P.GoodsIssueApprove],
  Transfer: [P.StockTransferCreate, P.StockTransferApprove],
  Stocktake: [P.StocktakeCreate, P.StocktakeApprove],
  Adjustment: [P.StockAdjustmentCreate, P.StockAdjustmentApprove],
};

export interface DocumentScope {
  kind: DocumentKind;
  warehouseId: number;
  /** Chỉ cho phiếu chuyển kho. */
  destinationWarehouseId?: number;
}

type HasPermission = (perm: string, warehouseId?: number) => boolean;

/** Người dùng có được thực hiện thao tác `action` trên chứng từ này không. */
export function canDoDocumentAction(has: HasPermission, doc: DocumentScope, action: string): boolean {
  const rule = DOCUMENT_ACTION_RULES[doc.kind][action.toLowerCase()];
  if (!rule) return false; // thao tác lạ → ẩn, tránh lộ nút không được phép
  const warehouseId = rule.scope === 'destination' ? (doc.destinationWarehouseId ?? doc.warehouseId) : doc.warehouseId;
  return has(rule.perm, warehouseId);
}

/** Được thêm / xóa tệp đính kèm của chứng từ không. */
export function canEditAttachments(has: HasPermission, doc: DocumentScope): boolean {
  const onSource = DOCUMENT_EDIT_PERMS[doc.kind].some(p => has(p, doc.warehouseId));
  if (onSource) return true;
  // Kho đích của phiếu chuyển được đính kèm biên bản nhận hàng.
  return doc.kind === 'Transfer' && doc.destinationWarehouseId !== undefined && doc.destinationWarehouseId !== doc.warehouseId
    && [P.StockTransferReceive, P.StockTransferComplete].some(p => has(p, doc.destinationWarehouseId));
}
