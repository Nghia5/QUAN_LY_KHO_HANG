import type { InventoryResponse } from '../types';
import { inventoryApi } from '../api/services';

/** Tải toàn bộ tồn kho còn hàng của một kho (API giới hạn 100 dòng/trang). */
export async function loadWarehouseStock(warehouseId: number): Promise<InventoryResponse[]> {
  const rows: InventoryResponse[] = [];
  for (let page = 1; ; page++) {
    const { data } = await inventoryApi.list({ warehouseId, hasStock: true, page, pageSize: 100 });
    rows.push(...data.items);
    if (page >= data.totalPages || data.items.length === 0) return rows;
  }
}

/** Sản phẩm có tồn khả dụng > 0 trong kho, kèm tổng khả dụng trong nhãn. */
export function stockProductOptions(stock: InventoryResponse[]) {
  const byProduct = new Map<number, { sku: string; name: string; uom: string; available: number }>();
  for (const row of stock) {
    const p = byProduct.get(row.productId)
      ?? { sku: row.productSku, name: row.productName, uom: row.unitOfMeasure, available: 0 };
    p.available += row.availableQuantity;
    byProduct.set(row.productId, p);
  }
  return [...byProduct.entries()]
    .filter(([, p]) => p.available > 0)
    .map(([id, p]) => ({
      value: id,
      label: `${p.sku} - ${p.name} (khả dụng: ${p.available.toLocaleString()} ${p.uom})`,
    }));
}

/** Các Bin trong kho đang có hàng khả dụng của sản phẩm này. */
export function stockBinsFor(stock: InventoryResponse[], productId?: number) {
  return productId ? stock.filter(r => r.productId === productId && r.availableQuantity > 0) : [];
}
