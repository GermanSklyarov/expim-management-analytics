import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../apps/api/app'
import type { Overview, SaleDetail, SaleInput } from '../packages/contracts'

const dir = mkdtempSync(join(tmpdir(), 'expim-'))
const path = join(dir, 'test.sqlite')

async function withServer(
  run: (request: <T>(route: string, body?: object, status?: number) => Promise<T>) => Promise<void>,
) {
  const app = createApp(path)
  try {
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await run(async (route, body, status = body ? 201 : 200) => {
      const response = await fetch(
        url + '/api/' + route,
        body && {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        },
      )
      const data = await response.json()
      assert.equal(response.status, status, route + ' ' + JSON.stringify(data))
      return data
    })
  } finally {
    await app.close()
  }
}

try {
  await withServer(async (request) => {
    assert.deepEqual(await request('health'), { status: 'ok' })
    const report = 'reports/overview'
    const { totals, inventory } = await request<Overview>(report)
    console.log(totals, inventory)
    assert.equal(totals.profit, 161000)
    assert.equal(inventory.value, 280000)
    const sale = await request<SaleDetail>('sales/1')
    assert.deepEqual(
      sale.allocations.map((l) => l.total),
      [80000, 100000],
    )
    const wb = await request<Overview>(
      report + '?dateFrom=2026-12-06&dateTo=2026-12-06&marketplaceId=2',
    )
    assert.equal(wb.totals.profit, 20000)
    assert.equal(wb.inventory.value, 400000)
    await request('receipts', { date: '2026-12-02', productId: 1, quantity: 1, unitCost: 70000 })
    assert.equal((await request<SaleDetail>('sales/1')).cogs, 150000)
    const order: SaleInput = {
      date: '2026-12-08',
      productId: 1,
      marketplaceId: 2,
      quantity: 2,
      unitPrice: 120001,
      commission: 5000,
      advertising: 200,
      logistics: 100,
    }
    await request('sales', order)
    await request('sales', { ...order, date: '2026-12-01', quantity: 1 }, 400)
    await request(report + '?dateFrom=2026-12-10&dateTo=2026-12-09', undefined, 400)
  })
  await withServer(async (request) => {
    const { totals, inventory } = await request<Overview>('reports/overview')
    assert.equal(totals.profit, 225702)
    assert.equal(inventory.value, 180000)
    assert.equal((await request<unknown[]>('sales')).length, 4)
    assert.equal((await request<unknown[]>('receipts')).length, 4)
    console.log('HTTP, FIFO, filters, rollback and persistence OK')
  })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
