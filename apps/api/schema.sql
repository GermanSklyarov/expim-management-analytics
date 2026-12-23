PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE TABLE IF NOT EXISTS marketplaces (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
) STRICT;
CREATE TABLE IF NOT EXISTS marketplace_listings (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products,
  marketplace_id INTEGER NOT NULL REFERENCES marketplaces,
  external_product_id TEXT NOT NULL,
  external_sku TEXT NOT NULL,
  UNIQUE(marketplace_id, external_product_id),
  UNIQUE(marketplace_id, external_sku)
) STRICT;
CREATE TABLE IF NOT EXISTS receipts (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products,
  occurred_at TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  unit_cost_kopecks INTEGER NOT NULL CHECK(unit_cost_kopecks >= 0)
) STRICT;
CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products,
  marketplace_id INTEGER NOT NULL REFERENCES marketplaces,
  occurred_at TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  unit_price_kopecks INTEGER NOT NULL CHECK(unit_price_kopecks >= 0),
  external_operation_id TEXT,
  UNIQUE(marketplace_id, external_operation_id)
) STRICT;
CREATE TABLE IF NOT EXISTS financial_operations (
  id INTEGER PRIMARY KEY,
  sale_id INTEGER NOT NULL REFERENCES sales,
  operation_type TEXT NOT NULL CHECK(operation_type IN ('commission','logistics','advertising')),
  amount_kopecks INTEGER NOT NULL CHECK(amount_kopecks >= 0),
  occurred_at TEXT NOT NULL,
  external_operation_id TEXT,
  UNIQUE(sale_id, operation_type, external_operation_id)
) STRICT;
CREATE TABLE IF NOT EXISTS fifo_allocations (
  id INTEGER PRIMARY KEY,
  sale_id INTEGER NOT NULL REFERENCES sales,
  receipt_id INTEGER NOT NULL REFERENCES receipts,
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  unit_cost_kopecks INTEGER NOT NULL CHECK(unit_cost_kopecks >= 0),
  UNIQUE(sale_id, receipt_id)
) STRICT;
CREATE INDEX IF NOT EXISTS receipts_history ON receipts(product_id, occurred_at);
CREATE INDEX IF NOT EXISTS sales_history ON sales(product_id, occurred_at);
CREATE INDEX IF NOT EXISTS sales_period ON sales(occurred_at);
CREATE INDEX IF NOT EXISTS sales_market ON sales(marketplace_id, occurred_at);
CREATE INDEX IF NOT EXISTS allocations_lot ON fifo_allocations(receipt_id);
