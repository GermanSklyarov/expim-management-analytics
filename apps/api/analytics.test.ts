import { afterEach, beforeEach, expect, it } from 'vitest'
import { createApp } from './app'
import { allocate } from '../../packages/domain/fifo'

let app: ReturnType<typeof createApp>
beforeEach(() => {
  app = createApp(':memory:')
})
afterEach(async () => {
  await app.close()
})

async function get(path: string) {
  const response = await app.inject('/api/' + path)
  expect(response.statusCode).toBe(200)
  return response.json()
}

const post = (path: string, payload: object) =>
  app.inject({ method: 'POST', url: '/api/' + path, payload })

it('считает исходный отчёт без умножения расходов на число партий', async () => {
  const { totals, inventory, products, marketplaces } = await get('reports/overview')
  expect(totals).toEqual({
    unitsSold: 5,
    revenue: 690000,
    cogs: 400000,
    commission: 69000,
    advertising: 33000,
    logistics: 27000,
    expenses: 129000,
    totalCosts: 529000,
    profit: 161000,
    margin: expect.closeTo(23.33333, 4),
  })
  expect(inventory).toMatchObject({
    quantity: 4,
    value: 280000,
    products: [
      { quantity: 1, value: 100000 },
      { quantity: 3, value: 180000 },
    ],
  })
  expect(products).toMatchObject([
    {
      revenue: 450000,
      cogs: 280000,
      expenses: 85000,
      profit: 85000,
      margin: expect.closeTo(18.88889, 4),
    },
    {
      revenue: 240000,
      cogs: 120000,
      expenses: 44000,
      profit: 76000,
      margin: expect.closeTo(31.66667, 4),
    },
  ])
  expect(marketplaces).toMatchObject([
    {
      revenue: 540000,
      cogs: 300000,
      expenses: 99000,
      profit: 141000,
      margin: expect.closeTo(26.11111, 4),
    },
    {
      revenue: 150000,
      cogs: 100000,
      expenses: 30000,
      profit: 20000,
      margin: expect.closeTo(13.33333, 4),
    },
  ])
  expect(await get('sales/1')).toMatchObject({
    revenue: 300000,
    cogs: 180000,
    expenses: 55000,
    profit: 65000,
    allocations: [
      { receiptId: 1, quantity: 1, unitCost: 80000 },
      { receiptId: 2, quantity: 1, unitCost: 100000 },
    ],
  })
  expect(await get('sales/2')).toMatchObject({
    profit: 20000,
    allocations: [{ receiptId: 2, quantity: 1 }],
  })
  expect(await get('sales/3')).toMatchObject({ profit: 76000, cogs: 120000, expenses: 44000 })
})

it('фильтрует после FIFO и оценивает общий остаток на конец дня', async () => {
  const result = await get('reports/overview?dateFrom=2026-12-06&dateTo=2026-12-06&marketplaceId=2')
  expect(result.totals).toMatchObject({ unitsSold: 1, cogs: 100000, profit: 20000 })
  expect(result.inventory).toMatchObject({ quantity: 6, value: 400000 })
  expect((await get('reports/overview?dateTo=2026-12-02')).totals.margin).toBeNull()
})

const input = {
  date: '2026-12-04',
  productId: 1,
  quantity: 2,
  marketplaceId: 1,
  unitPrice: 0,
  commission: 0,
  advertising: 0,
  logistics: 0,
}

it('откатывает продажу, создающую дефицит позднее, затем пересчитывает историю после поступления', async () => {
  const before = await get('reports/overview')
  expect((await post('sales', input)).statusCode).toBe(400)
  expect(await get('reports/overview')).toEqual(before)
  expect((await get('sales')).length).toBe(3)
  const receipt = await post('receipts', {
    date: '2026-12-02',
    productId: 1,
    quantity: 1,
    unitCost: 50001,
  })
  expect(receipt.statusCode).toBe(201)
  expect(await get('sales/1')).toMatchObject({ cogs: 130001, profit: 114999 })
  expect((await get('reports/overview')).totals.profit).toBe(210999)
  expect((await post('sales', input)).statusCode).toBe(201)
  expect(await get('sales/1')).toMatchObject({ cogs: 200000 })
  expect(await get('sales/4')).toMatchObject({ cogs: 130001, margin: null })
})

it('упорядочивает одновременные операции и исключает будущие партии', () => {
  const event = { date: '2026-12-01', quantity: 1 }
  const lots = [
    { ...event, id: 2, unitCost: 3 },
    { ...event, id: 1, unitCost: 5 },
  ]
  expect(
    allocate(lots, [
      { ...event, id: 2 },
      { ...event, id: 1 },
    ]),
  ).toMatchObject([
    { saleId: 1, receiptId: 1 },
    { saleId: 2, receiptId: 2 },
  ])
  expect(() => allocate(lots, [{ ...event, id: 1, date: '2026-11-30' }])).toThrow(/Недостаточно/)
})

it('отклоняет ошибочные дату, количество, стоимость, товар, площадку и период', async () => {
  for (const change of [
    { date: '2026-02-29' },
    { quantity: 0 },
    { quantity: 1.5 },
    { commission: -1 },
    { unitPrice: 1.5 },
    { productId: 99 },
    { marketplaceId: 99 },
  ]) {
    expect((await post('sales', { ...input, quantity: 1, ...change })).statusCode).toBe(400)
  }
  expect((await app.inject('/api/sales?dateFrom=2026-12-06&dateTo=2026-12-04')).statusCode).toBe(
    400,
  )
})

it('сохраняет стоимость партий до копейки при продаже в убыток и смене фильтров', async () => {
  const date = '2026-12-09'
  const receipt = { date, productId: 2, quantity: 2, unitCost: 40001 }
  expect((await post('receipts', receipt)).statusCode).toBe(201)
  const sale = {
    ...input,
    date,
    productId: 2,
    marketplaceId: 2,
    quantity: 4,
    unitPrice: 50000,
    commission: 99,
  }
  expect((await post('sales', sale)).statusCode).toBe(201)

  const day = await get('reports/overview?productId=2&dateFrom=' + date + '&marketplaceId=2')
  expect(day.totals).toMatchObject({
    revenue: 200000,
    cogs: 220001,
    expenses: 99,
    profit: -20100,
    margin: -10.05,
  })
  expect(day.inventory).toMatchObject({ quantity: 1, value: 40001 })
  const all = await get('reports/overview?productId=2')
  const lots = await get('receipts?productId=2')
  const bought = lots.reduce((sum: number, lot: { total: number }) => sum + lot.total, 0)
  expect(all.inventory.value + all.totals.cogs).toBe(bought)
  expect(all.daily.map((row: { date: string }) => row.date)).toEqual(['2026-12-07', date])
  expect((await get('reports/inventory?productId=2&dateTo=2026-12-08')).value).toBe(180000)
})
