import type { DatabaseSync } from 'node:sqlite'
import type {
  Filters,
  Inventory,
  Item,
  Lot,
  Metrics,
  Overview,
  Receipt,
  Sale,
  SaleDetail,
} from '../../packages/contracts'

const dimensions = {
  products: ['p.id, p.name,', 'GROUP BY p.id, p.name', 'ORDER BY id'],
  marketplaces: ['m.id, m.name,', 'GROUP BY m.id, m.name', 'ORDER BY id'],
  daily: ['s.occurred_at date,', 'GROUP BY s.occurred_at', 'ORDER BY date'],
  sales: [
    `s.id, s.occurred_at date, s.product_id productId, s.marketplace_id marketplaceId,
           s.quantity, s.unit_price_kopecks unitPrice,`,
    'GROUP BY s.id',
    'ORDER BY date DESC, id DESC',
  ],
  totals: ['', '', ''],
}

type Dimensions = {
  products: Metrics & Item
  marketplaces: Metrics & Item
  daily: Metrics & { date: string }
  sales: Sale
  totals: Metrics
}

// Only static SQL fragments from dimensions are interpolated. Each join contributes
// at most one row per sale, even with several FIFO lots and several expenses.
export function report<D extends keyof Dimensions>(
  db: DatabaseSync,
  dimension: D,
  filters: Filters,
  saleId?: number,
): Dimensions[D][] {
  const [columns, grouping, ordering] = dimensions[dimension]
  const { dateFrom, dateTo, productId, marketplaceId } = filters
  return db
    .prepare(
      `
    WITH costs AS (
      SELECT sale_id, SUM(quantity * unit_cost_kopecks) cogs
      FROM fifo_allocations GROUP BY sale_id
    ), fees AS (
      SELECT sale_id,
        SUM(amount_kopecks) FILTER (WHERE operation_type = 'commission') commission,
        SUM(amount_kopecks) FILTER (WHERE operation_type = 'advertising') advertising,
        SUM(amount_kopecks) FILTER (WHERE operation_type = 'logistics') logistics,
        SUM(amount_kopecks) expenses
      FROM financial_operations GROUP BY sale_id
    ), grouped AS (
      SELECT ${columns}
        COALESCE(SUM(s.quantity),0) unitsSold,
        COALESCE(SUM(s.quantity * s.unit_price_kopecks),0) revenue,
        COALESCE(SUM(c.cogs),0) cogs,
        COALESCE(SUM(f.commission),0) commission,
        COALESCE(SUM(f.logistics),0) logistics,
        COALESCE(SUM(f.advertising),0) advertising,
        COALESCE(SUM(f.expenses),0) expenses
      FROM sales s
      JOIN products p ON p.id = s.product_id
      JOIN marketplaces m ON m.id = s.marketplace_id
      JOIN costs c ON c.sale_id = s.id
      LEFT JOIN fees f ON f.sale_id = s.id
      WHERE s.occurred_at BETWEEN ? AND ?
        AND s.product_id = COALESCE(?,s.product_id)
        AND s.marketplace_id = COALESCE(?,s.marketplace_id)
        AND s.id = COALESCE(?,s.id)
      ${grouping}
    )
    SELECT *, cogs + expenses totalCosts, revenue - cogs - expenses profit,
           (revenue - cogs - expenses) * 100.0 / NULLIF(revenue,0) margin
    FROM grouped ${ordering}
  `,
    )
    .all(
      dateFrom ?? '',
      dateTo ?? '9999-12-31',
      productId ?? null,
      marketplaceId ?? null,
      saleId ?? null,
    ) as unknown as Dimensions[D][]
}

export function saleDetail(db: DatabaseSync, id: number): SaleDetail | undefined {
  const sale = report(db, 'sales', {}, id)[0]
  if (!sale) return
  const allocations = db
    .prepare(
      `
    SELECT r.id receiptId, r.occurred_at date, a.quantity, a.unit_cost_kopecks unitCost,
           a.quantity * a.unit_cost_kopecks total
    FROM fifo_allocations a JOIN receipts r ON r.id = a.receipt_id
    WHERE a.sale_id = ? ORDER BY date, receiptId
  `,
    )
    .all(id) as unknown as Lot[]
  return { ...sale, allocations }
}

export function receipts(db: DatabaseSync, { dateFrom, dateTo, productId }: Filters) {
  return db
    .prepare(
      `
    SELECT id, product_id productId, occurred_at date, quantity, unit_cost_kopecks unitCost,
           quantity * unit_cost_kopecks total
    FROM receipts WHERE occurred_at BETWEEN ? AND ? AND product_id = COALESCE(?,product_id)
    ORDER BY date DESC, id DESC
  `,
    )
    .all(dateFrom ?? '', dateTo ?? '9999-12-31', productId ?? null) as unknown as Receipt[]
}

export function inventory(db: DatabaseSync, { dateTo, productId }: Filters): Inventory {
  const end = dateTo ?? '9999-12-31'
  const products = db
    .prepare('SELECT id, name FROM products WHERE id = COALESCE(?,id) ORDER BY id')
    .all(productId ?? null) as unknown as Item[]
  const lots = db
    .prepare(
      `
    WITH consumed AS (
      SELECT a.receipt_id, SUM(a.quantity) used FROM fifo_allocations a
      JOIN sales s ON a.sale_id = s.id WHERE s.occurred_at <= ? GROUP BY a.receipt_id
    ), remaining AS (
      SELECT r.product_id productId, r.id receiptId, r.occurred_at date, r.unit_cost_kopecks unitCost,
             r.quantity - COALESCE(c.used,0) quantity
      FROM receipts r LEFT JOIN consumed c ON c.receipt_id = r.id
      WHERE r.occurred_at <= ? AND r.product_id = COALESCE(?,r.product_id)
    )
    SELECT *, quantity * unitCost total FROM remaining WHERE quantity > 0 ORDER BY date, receiptId
  `,
    )
    .all(end, end, productId ?? null) as unknown as (Lot & { productId: number })[]
  const result: Inventory = { quantity: 0, value: 0, products: [] }
  const byProduct = new Map<number, Inventory['products'][number]>()
  for (const item of products) byProduct.set(item.id, { ...item, lots: [], quantity: 0, value: 0 })
  for (const { productId, ...lot } of lots) {
    const product = byProduct.get(productId)!
    product.lots.push(lot)
    product.quantity += lot.quantity
    product.value += lot.total
    result.quantity += lot.quantity
    result.value += lot.total
  }
  result.products = [...byProduct.values()]
  return result
}

export function overview(db: DatabaseSync, filters: Filters): Overview {
  return {
    totals: report(db, 'totals', filters)[0]!,
    products: report(db, 'products', filters),
    marketplaces: report(db, 'marketplaces', filters),
    daily: report(db, 'daily', filters),
    inventory: inventory(db, filters),
  }
}
