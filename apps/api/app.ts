import Fastify from 'fastify'
import { z } from 'zod'
import { InvalidOperation } from '../../packages/domain/fifo'
import { openDatabase, record } from './database'
import { inventory, overview, receipts, report, saleDetail } from './reports'

const id = z.int().positive()
const queryId = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(id)
const date = z.iso.date()
const money = z.int().min(0).max(1_000_000_000)
const operation = { date, productId: id, quantity: z.int().min(1).max(1_000_000) }
const receipt = z.strictObject({ ...operation, unitCost: money })
const sale = z.strictObject({
  ...operation,
  marketplaceId: id,
  unitPrice: money,
  commission: money,
  logistics: money,
  advertising: money,
})
const filters = z.strictObject({
  dateFrom: date.optional(),
  dateTo: date.optional(),
  productId: queryId.optional(),
  marketplaceId: queryId.optional(),
})

const hints: Record<string, string> = {
  dateFrom: 'Некорректная начальная дата',
  dateTo: 'Некорректная конечная дата',
  date: 'Укажите дату в формате ГГГГ-ММ-ДД',
  quantity: 'Количество от 1 до 1 000 000 целых единиц',
  productId: 'Выберите товар',
  marketplaceId: 'Выберите площадку',
  unitCost: 'Проверьте закупочную цену',
  unitPrice: 'Проверьте цену продажи',
  commission: 'Проверьте комиссию',
  logistics: 'Проверьте логистику',
  advertising: 'Проверьте рекламу',
}

export function createApp(path: string) {
  const db = openDatabase(path)
  const app = Fastify()
  app.addHook('onClose', async () => db.close())
  app.setErrorHandler((error, _, reply) => {
    if (error instanceof z.ZodError) {
      const field = String(error.issues[0].path[0])
      return reply.code(400).send({ message: hints[field] ?? 'Некорректные параметры запроса' })
    }
    if (error instanceof InvalidOperation) return reply.code(400).send({ message: error.message })
    if (
      error instanceof Error &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      error.statusCode < 500
    ) {
      return reply.code(error.statusCode).send({ message: 'Проверьте формат запроса' })
    }
    console.error(error)
    return reply.code(500).send({ message: 'Не удалось выполнить запрос' })
  })

  function validate<T extends { productId?: number; marketplaceId?: number }>(input: T): T {
    if (input.productId && !db.prepare('SELECT id FROM products WHERE id=?').get(input.productId))
      throw new InvalidOperation('Товар не найден')
    if (
      input.marketplaceId &&
      !db.prepare('SELECT id FROM marketplaces WHERE id=?').get(input.marketplaceId)
    )
      throw new InvalidOperation('Площадка не найдена')
    return input
  }
  function parseFilters(query: unknown) {
    const f = validate(filters.parse(query))
    if (f.dateFrom && f.dateTo && f.dateFrom > f.dateTo)
      throw new InvalidOperation('Дата начала позже даты окончания')
    return f
  }

  app.get('/api/health', async () => ({ status: 'ok' }))
  app.get('/api/products', async () =>
    db.prepare('SELECT id, sku, name FROM products ORDER BY id').all(),
  )
  app.get('/api/marketplaces', async () =>
    db.prepare('SELECT id, name FROM marketplaces ORDER BY id').all(),
  )
  app.get('/api/reports/overview', async (req) => overview(db, parseFilters(req.query)))
  app.get('/api/reports/inventory', async (req) => inventory(db, parseFilters(req.query)))
  app.get('/api/receipts', async (req) => receipts(db, parseFilters(req.query)))
  app.get('/api/sales', async (req) => report(db, 'sales', parseFilters(req.query)))
  app.get('/api/sales/:id', async (req, reply) => {
    const { id } = z.object({ id: queryId }).parse(req.params)
    return saleDetail(db, id) ?? reply.code(404).send({ message: 'Продажа не найдена' })
  })
  app.post('/api/receipts', async (req, reply) => {
    const result = record(db, validate(receipt.parse(req.body)))
    return reply.code(201).send(result)
  })
  app.post('/api/sales', async (req, reply) => {
    const result = record(db, validate(sale.parse(req.body)))
    return reply.code(201).send(result)
  })
  return app
}
