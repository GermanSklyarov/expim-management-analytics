import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { ReceiptInput, SaleInput } from '../../packages/contracts'
import { allocate, InvalidOperation } from '../../packages/domain/fifo.ts'

function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function replay(db: DatabaseSync, productId: number) {
  const receipts = db
    .prepare(
      `SELECT id, occurred_at date, quantity, unit_cost_kopecks unitCost
    FROM receipts WHERE product_id = ?`,
    )
    .all(productId)
  const sales = db
    .prepare(`SELECT id, occurred_at date, quantity FROM sales WHERE product_id = ?`)
    .all(productId)
  const allocations = allocate(
    receipts as unknown as Parameters<typeof allocate>[0],
    sales as unknown as Parameters<typeof allocate>[1],
  )
  db.prepare(
    'DELETE FROM fifo_allocations WHERE sale_id IN (SELECT id FROM sales WHERE product_id = ?)',
  ).run(productId)
  const insert = db.prepare(
    'INSERT INTO fifo_allocations(sale_id, receipt_id, quantity, unit_cost_kopecks) VALUES (?,?,?,?)',
  )
  for (const a of allocations) insert.run(a.saleId, a.receiptId, a.quantity, a.unitCost)
}

function insertOperation(db: DatabaseSync, op: ReceiptInput | SaleInput) {
  const { productId, date, quantity } = op
  if ('unitCost' in op) {
    return Number(
      db
        .prepare(
          `INSERT INTO receipts(product_id, occurred_at, quantity, unit_cost_kopecks)
      VALUES (?,?,?,?)`,
        )
        .run(productId, date, quantity, op.unitCost).lastInsertRowid,
    )
  }
  const saleId = Number(
    db
      .prepare(
        `INSERT INTO sales(product_id, occurred_at, quantity, marketplace_id, unit_price_kopecks)
    VALUES (?,?,?,?,?)`,
      )
      .run(productId, date, quantity, op.marketplaceId, op.unitPrice).lastInsertRowid,
  )
  const addExpense =
    db.prepare(`INSERT INTO financial_operations(sale_id, occurred_at, operation_type, amount_kopecks)
    VALUES (?,?,?,?)`)
  for (const type of ['commission', 'logistics', 'advertising'] as const) {
    addExpense.run(saleId, date, type, op[type])
  }
  return saleId
}

export function record(db: DatabaseSync, op: ReceiptInput | SaleInput) {
  return transaction(db, () => {
    const id = insertOperation(db, op)
    // Nonnegative totals bound every filtered subset, including inventory and COGS.
    const overflow = db
      .prepare(
        `
      SELECT COALESCE((SELECT SUM(quantity * unit_cost_kopecks) FROM receipts),0)
           + COALESCE((SELECT SUM(amount_kopecks) FROM financial_operations),0) > ? OR
             COALESCE((SELECT SUM(quantity * unit_price_kopecks) FROM sales),0) > ? AS exceeded
    `,
      )
      .get(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)
    if (overflow?.exceeded)
      throw new InvalidOperation('Превышен допустимый объём денежных операций')
    replay(db, op.productId)
    return { id }
  })
}

export function openDatabase(path: string) {
  const db = new DatabaseSync(path)
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  transaction(db, () => {
    if (db.prepare('SELECT 1 FROM products LIMIT 1').get()) return
    db.exec(`
      INSERT INTO products (id, sku, name) VALUES (1,'A','Товар А'), (2,'B','Товар Б');
      INSERT INTO marketplaces VALUES (1,'Ozon'), (2,'Wildberries');
      INSERT INTO marketplace_listings (product_id, marketplace_id, external_product_id, external_sku)
        VALUES (1,1,'101','OZ-A'),(1,2,'201','WB-A'),(2,1,'102','OZ-B'),(2,2,'202','WB-B');
    `)
    const operations: (ReceiptInput | SaleInput)[] = [
      { date: '2026-12-01', productId: 1, quantity: 1, unitCost: 80000 },
      { date: '2026-12-03', productId: 1, quantity: 3, unitCost: 100000 },
      { date: '2026-12-04', productId: 2, quantity: 5, unitCost: 60000 },
      {
        date: '2026-12-05',
        productId: 1,
        marketplaceId: 1,
        quantity: 2,
        unitPrice: 150000,
        commission: 30000,
        logistics: 10000,
        advertising: 15000,
      },
      {
        date: '2026-12-06',
        productId: 1,
        marketplaceId: 2,
        quantity: 1,
        unitPrice: 150000,
        commission: 15000,
        logistics: 5000,
        advertising: 10000,
      },
      {
        date: '2026-12-07',
        productId: 2,
        marketplaceId: 1,
        quantity: 2,
        unitPrice: 120000,
        commission: 24000,
        logistics: 12000,
        advertising: 8000,
      },
    ]
    for (const op of operations) insertOperation(db, op)
    for (const product of [1, 2]) replay(db, product)
  })
  return db
}
