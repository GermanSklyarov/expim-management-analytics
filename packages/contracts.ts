// Dates are inclusive YYYY-MM-DD. Money is in integer kopecks. IDs are numeric.
export interface Item {
  id: number
  name: string
}
export interface Product extends Item {
  sku: string
}
export interface Filters {
  dateFrom?: string
  dateTo?: string
  productId?: number
  marketplaceId?: number
}
export interface Operation {
  date: string
  productId: number
  quantity: number
}
export interface ReceiptInput extends Operation {
  unitCost: number
}
export interface Receipt extends ReceiptInput {
  id: number
  total: number
}
export interface Expenses {
  commission: number
  logistics: number
  advertising: number
}
export interface SaleInput extends Operation, Expenses {
  marketplaceId: number
  unitPrice: number
}
export interface Metrics extends Expenses {
  revenue: number
  cogs: number
  expenses: number
  totalCosts: number
  profit: number
  margin: number | null
  unitsSold: number
}
export interface Sale extends SaleInput, Metrics {
  id: number
}
export interface Lot {
  receiptId: number
  date: string
  quantity: number
  unitCost: number
  total: number
}
export interface SaleDetail extends Sale {
  allocations: Lot[]
}
export interface Stock {
  quantity: number
  value: number
}
export interface Inventory extends Stock {
  products: (Stock & Item & { lots: Lot[] })[]
}
export interface Overview {
  totals: Metrics
  products: (Metrics & Item)[]
  marketplaces: (Metrics & Item)[]
  daily: (Metrics & { date: string })[]
  inventory: Inventory
}
// GET /api/{products,marketplaces,receipts,sales} -> Product[], Item[], Receipt[], Sale[]
// GET /api/sales/:id -> SaleDetail; GET /api/reports/{overview,inventory} -> Overview, Inventory
// POST /api/{receipts,sales} takes ReceiptInput or SaleInput -> 201 { id: number }
// Errors { message: string }. Filters for reports and operations. Receipts/inventory ignore marketplace.
