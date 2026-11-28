/**
 * Permission codes (mirror of src/WMS.Api/Constants/Permissions.cs) with Vietnamese labels,
 * grouped by module for the role/permission screens, plus the access rule of every page.
 */

export const P = {
  UserView: 'USER_VIEW', UserCreate: 'USER_CREATE', UserUpdate: 'USER_UPDATE', UserDelete: 'USER_DELETE',
  RoleManage: 'ROLE_MANAGE', FileUpload: 'FILE_UPLOAD',
  ProductView: 'PRODUCT_VIEW', ProductManage: 'PRODUCT_MANAGE',
  SupplierView: 'SUPPLIER_VIEW', SupplierManage: 'SUPPLIER_MANAGE',
  WarehouseView: 'WAREHOUSE_VIEW', WarehouseCreate: 'WAREHOUSE_CREATE', WarehouseUpdate: 'WAREHOUSE_UPDATE', WarehouseDelete: 'WAREHOUSE_DELETE',
  LocationView: 'LOCATION_VIEW', LocationCreate: 'LOCATION_CREATE', LocationUpdate: 'LOCATION_UPDATE', LocationDelete: 'LOCATION_DELETE',
  InventoryView: 'INVENTORY_VIEW', StockMovementView: 'STOCK_MOVEMENT_VIEW',
  GoodsReceiptView: 'GOODS_RECEIPT_VIEW', GoodsReceiptCreate: 'GOODS_RECEIPT_CREATE', GoodsReceiptApprove: 'GOODS_RECEIPT_APPROVE', GoodsReceiptComplete: 'GOODS_RECEIPT_COMPLETE',
  GoodsIssueView: 'GOODS_ISSUE_VIEW', GoodsIssueCreate: 'GOODS_ISSUE_CREATE', GoodsIssueApprove: 'GOODS_ISSUE_APPROVE', GoodsIssueComplete: 'GOODS_ISSUE_COMPLETE',
  StockTransferView: 'STOCK_TRANSFER_VIEW', StockTransferCreate: 'STOCK_TRANSFER_CREATE', StockTransferApprove: 'STOCK_TRANSFER_APPROVE',
  StockTransferPick: 'STOCK_TRANSFER_PICK', StockTransferShip: 'STOCK_TRANSFER_SHIP', StockTransferReceive: 'STOCK_TRANSFER_RECEIVE', StockTransferComplete: 'STOCK_TRANSFER_COMPLETE',
  StocktakeView: 'STOCKTAKE_VIEW', StocktakeCreate: 'STOCKTAKE_CREATE', StocktakeApprove: 'STOCKTAKE_APPROVE',
  StocktakeCount: 'STOCKTAKE_COUNT', StocktakeAdjust: 'STOCKTAKE_ADJUST', StocktakeComplete: 'STOCKTAKE_COMPLETE',
  StockAdjustmentView: 'STOCK_ADJUSTMENT_VIEW', StockAdjustmentCreate: 'STOCK_ADJUSTMENT_CREATE', StockAdjustmentApprove: 'STOCK_ADJUSTMENT_APPROVE',
  BatchView: 'BATCH_VIEW', BatchManage: 'BATCH_MANAGE',
} as const;

export interface PermissionModule {
  key: string;
  label: string;
  /** Where the permission takes effect: system-wide roles or roles assigned per warehouse. */
  scope: 'system' | 'warehouse';
  permissions: { code: string; label: string }[];
}

export const PERMISSION_MODULES: PermissionModule[] = [
  { key: 'user', label: 'Người dùng & hệ thống', scope: 'system', permissions: [
    { code: P.UserView, label: 'Xem' }, { code: P.UserCreate, label: 'Tạo' }, { code: P.UserUpdate, label: 'Sửa' },
    { code: P.UserDelete, label: 'Xóa' }, { code: P.RoleManage, label: 'Quản lý vai trò' }, { code: P.FileUpload, label: 'Tải tệp' },
  ] },
  { key: 'product', label: 'Sản phẩm', scope: 'system', permissions: [
    { code: P.ProductView, label: 'Xem' }, { code: P.ProductManage, label: 'Quản lý' },
  ] },
  { key: 'supplier', label: 'Nhà cung cấp', scope: 'system', permissions: [
    { code: P.SupplierView, label: 'Xem' }, { code: P.SupplierManage, label: 'Quản lý' },
  ] },
  { key: 'warehouse', label: 'Kho', scope: 'warehouse', permissions: [
    { code: P.WarehouseView, label: 'Xem' }, { code: P.WarehouseCreate, label: 'Tạo' },
    { code: P.WarehouseUpdate, label: 'Sửa' }, { code: P.WarehouseDelete, label: 'Xóa' },
  ] },
  { key: 'location', label: 'Vị trí kho', scope: 'warehouse', permissions: [
    { code: P.LocationView, label: 'Xem' }, { code: P.LocationCreate, label: 'Tạo' },
    { code: P.LocationUpdate, label: 'Sửa' }, { code: P.LocationDelete, label: 'Xóa' },
  ] },
  { key: 'inventory', label: 'Tồn kho & lịch sử', scope: 'warehouse', permissions: [
    { code: P.InventoryView, label: 'Xem tồn' }, { code: P.StockMovementView, label: 'Xem lịch sử' },
  ] },
  { key: 'receipt', label: 'Nhập kho', scope: 'warehouse', permissions: [
    { code: P.GoodsReceiptView, label: 'Xem' }, { code: P.GoodsReceiptCreate, label: 'Lập phiếu' },
    { code: P.GoodsReceiptApprove, label: 'Duyệt' }, { code: P.GoodsReceiptComplete, label: 'Hoàn tất' },
  ] },
  { key: 'issue', label: 'Xuất kho', scope: 'warehouse', permissions: [
    { code: P.GoodsIssueView, label: 'Xem' }, { code: P.GoodsIssueCreate, label: 'Lập phiếu' },
    { code: P.GoodsIssueApprove, label: 'Duyệt' }, { code: P.GoodsIssueComplete, label: 'Hoàn tất' },
  ] },
  { key: 'transfer', label: 'Chuyển kho', scope: 'warehouse', permissions: [
    { code: P.StockTransferView, label: 'Xem' }, { code: P.StockTransferCreate, label: 'Lập phiếu' },
    { code: P.StockTransferApprove, label: 'Duyệt' }, { code: P.StockTransferPick, label: 'Soạn hàng' },
    { code: P.StockTransferShip, label: 'Giao' }, { code: P.StockTransferReceive, label: 'Nhận' },
    { code: P.StockTransferComplete, label: 'Hoàn tất' },
  ] },
  { key: 'stocktake', label: 'Kiểm kê', scope: 'warehouse', permissions: [
    { code: P.StocktakeView, label: 'Xem' }, { code: P.StocktakeCreate, label: 'Lập đợt' },
    { code: P.StocktakeCount, label: 'Kiểm đếm' }, { code: P.StocktakeApprove, label: 'Duyệt' },
    { code: P.StocktakeAdjust, label: 'Điều chỉnh' }, { code: P.StocktakeComplete, label: 'Hoàn tất' },
  ] },
  { key: 'adjustment', label: 'Điều chỉnh tồn', scope: 'warehouse', permissions: [
    { code: P.StockAdjustmentView, label: 'Xem' }, { code: P.StockAdjustmentCreate, label: 'Lập phiếu' },
    { code: P.StockAdjustmentApprove, label: 'Duyệt' },
  ] },
  { key: 'batch', label: 'Lô / hạn dùng', scope: 'warehouse', permissions: [
    { code: P.BatchView, label: 'Xem' }, { code: P.BatchManage, label: 'Quản lý' },
  ] },
];

const LABELS = new Map(PERMISSION_MODULES.flatMap(m => m.permissions.map(p => [p.code, `${m.label}: ${p.label}`] as const)));
export const permissionLabel = (code: string) => LABELS.get(code) ?? code;

/**
 * Access rule of a page or button.
 * - 'all': any signed-in user. - 'admin': ADMIN role only.
 * - { any: [...] }: at least one of the permissions, granted system-wide or at any warehouse.
 * - { global: [...] }: at least one of the permissions through a system-wide role (catalog management).
 */
export type AccessRule = 'all' | 'admin' | { any: string[] } | { global: string[] };

export const ROUTE_ACCESS: Record<string, AccessRule> = {
  '/': 'all',
  '/products': { any: [P.ProductView] },
  '/suppliers': { any: [P.SupplierView] },
  '/warehouses': { any: [P.WarehouseView] },
  '/locations': { any: [P.LocationView] },
  '/inventory': { any: [P.InventoryView] },
  '/goods-receipts': { any: [P.GoodsReceiptView] },
  '/goods-issues': { any: [P.GoodsIssueView] },
  '/stock-transfers': { any: [P.StockTransferView] },
  '/stocktakes': { any: [P.StocktakeView] },
  '/stock-adjustments': { any: [P.StockAdjustmentView] },
  '/stock-movements': { any: [P.StockMovementView] },
  '/batches': { any: [P.BatchView] },
  '/n8n-alerts': 'admin',
  '/users': 'admin',
  '/roles': 'admin',
  '/permissions': 'admin',
  '/files': 'admin',
  '/profile': 'all',
};
