import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import {
  Boxes,
  Check,
  LayoutDashboard,
  PackageOpen,
  Plus,
  RotateCcw,
  ShoppingCart,
  Store,
  Package,
  X,
} from 'lucide-react'
import type {
  Filters,
  Inventory,
  Item,
  Overview,
  Receipt,
  ReceiptInput,
  Sale,
  SaleInput,
} from '../../packages/contracts'
import { OperationForm, SaleDialog, type Catalog, type Kind } from './Dialogs'
import Dashboard from './Dashboard'
import { Receipts, Sales, Stock } from './Registers'
import { request, errorText } from './common'
import '@fontsource-variable/inter'
import './style.css'

const pages = {
  overview: { title: 'Обзор', icon: LayoutDashboard },
  receipts: { title: 'Поступления', icon: PackageOpen },
  sales: { title: 'Продажи', icon: ShoppingCart },
  inventory: { title: 'Остатки', icon: Boxes },
}
type Page = keyof typeof pages
const defaults = { dateFrom: '2026-12-01', dateTo: '2026-12-31' }
type Range = Filters & typeof defaults

async function load(page: Page, filters: Range, signal: AbortSignal) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value == null || (key === 'dateFrom' && page === 'inventory')) continue
    if (key === 'marketplaceId' && (page === 'inventory' || page === 'receipts')) continue
    params.set(key, String(value))
  }
  const query = '?' + params
  switch (page) {
    case 'overview':
      return { page, data: await request<Overview>('reports/overview' + query, { signal }) } as const
    case 'inventory':
      return { page, data: await request<Inventory>('reports/inventory' + query, { signal }) } as const
    case 'receipts':
      return { page, data: await request<Receipt[]>('receipts' + query, { signal }) } as const
    case 'sales':
      return { page, data: await request<Sale[]>('sales' + query, { signal }) } as const
  }
}

function App() {
  const [page, setPage] = useState<Page>('overview')
  const [filters, setFilters] = useState<Range>(defaults)
  const [catalog, setCatalog] = useState<Catalog>()
  const [result, setResult] = useState<Awaited<ReturnType<typeof load>>>()
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [dialog, setDialog] = useState<Kind | number>()
  const [notice, setNotice] = useState('')
  const stock = page === 'inventory'
  const byMarket = page === 'overview' || page === 'sales'

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setError('')
    setResult(undefined)
    if (!filters.dateTo || (!stock && !filters.dateFrom)) {
      setError('Выберите дату отчёта.')
      return
    }
    if (!stock && filters.dateFrom > filters.dateTo) {
      setError('Начало периода должно быть не позже даты окончания.')
      return
    }
    Promise.all([
      catalog ? Promise.resolve(catalog.products) : request<Item[]>('products', { signal }),
      catalog ? Promise.resolve(catalog.marketplaces) : request<Item[]>('marketplaces', { signal }),
      load(page, filters, signal),
    ])
      .then(([products, marketplaces, report]) => {
        if (signal.aborted) return
        setCatalog({ products, marketplaces })
        setResult(report)
      })
      .catch((e) => {
        if (!signal.aborted) setError(errorText(e))
      })
    return () => controller.abort()
  }, [page, filters, version])

  function apply(patch: Partial<Range>) {
    const next = { ...filters, ...patch }
    // On the stock page the start date is hidden. Keep the range usable on return.
    if (stock && next.dateTo && (!next.dateFrom || next.dateFrom > next.dateTo)) {
      next.dateFrom = next.dateTo
    }
    setFilters(next)
    setNotice('')
  }
  function saved(row: ReceiptInput | SaleInput) {
    setDialog(undefined)
    setVersion((v) => v + 1)
    const outside = row.date > filters.dateTo || (!stock && row.date < filters.dateFrom)
    const excluded =
      (filters.productId && row.productId !== filters.productId) ||
      (byMarket &&
        'marketplaceId' in row &&
        filters.marketplaceId &&
        row.marketplaceId !== filters.marketplaceId)
    const text = 'marketplaceId' in row ? 'Продажа добавлена.' : 'Поступление добавлено.'
    setNotice(
      text +
        (outside
          ? ' Дата вне выбранного периода. Итоги могут не измениться.'
          : excluded
            ? ' Операция вне выбранных фильтров.'
            : ''),
    )
  }

  return (
    <>
      <div className="top">
        <div className="wrap">
          <div className="brand">
            <img src="/brand.svg" alt="" width={34} />
            <strong>EXPIM</strong> Analytics
          </div>
          <nav>
            {(Object.keys(pages) as Page[]).map((key) => {
              const { title, icon: Icon } = pages[key]
              return (
                <button
                  key={key}
                  aria-current={page === key ? 'page' : undefined}
                  onClick={() => {
                    setPage(key)
                    setNotice('')
                  }}
                >
                  <Icon size={18} />
                  {title}
                </button>
              )
            })}
          </nav>
          <span className="status">
            <b style={{ background: error ? '#e79e38' : result ? '#13ad83' : '#8f9eb3' }} />
            {error ? 'Ошибка' : result ? 'Данные загружены' : 'Загрузка…'}
          </span>
        </div>
      </div>
      <main className="wrap">
        <header>
          <h1>{pages[page].title}</h1>
          <div className="actions">
            <button disabled={!catalog} className="btn" onClick={() => setDialog('receipts')}>
              <Plus size={17} />
              Поступление
            </button>
            <button disabled={!catalog} className="btn primary" onClick={() => setDialog('sales')}>
              <Plus size={17} />
              Продажа
            </button>
          </div>
        </header>
        <div className="filters">
          {!stock && (
            <label>
              С
              <input
                type="date"
                max="9999-12-31"
                aria-label="Начало периода"
                value={filters.dateFrom}
                onChange={(e) => apply({ dateFrom: e.target.value })}
              />
            </label>
          )}
          <label>
            {stock ? 'На' : 'По'}
            <input
              type="date"
              max="9999-12-31"
              aria-label={stock ? 'Дата остатков' : 'Конец периода'}
              value={filters.dateTo}
              onChange={(e) => apply({ dateTo: e.target.value })}
            />
          </label>
          {byMarket && (
            <label>
              <Store size={16} />
              <select
                aria-label="Маркетплейс"
                value={filters.marketplaceId ?? ''}
                onChange={(e) => apply({ marketplaceId: Number(e.target.value) || undefined })}
              >
                <option value="">Все маркетплейсы</option>
                {catalog?.marketplaces.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            <Package size={16} />
            <select
              aria-label="Товар"
              value={filters.productId ?? ''}
              onChange={(e) => apply({ productId: Number(e.target.value) || undefined })}
            >
              <option value="">Все товары</option>
              {catalog?.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => {
              setFilters(defaults)
              setNotice('')
            }}
          >
            <RotateCcw size={15} />
            Сбросить
          </button>
        </div>
        {notice && (
          <div className="notice" role="status">
            <Check size={18} />
            {notice}
            <button aria-label="Скрыть" onClick={() => setNotice('')}>
              <X size={18} />
            </button>
          </div>
        )}
        {error ? (
          <div role="alert">
            {error}
            <button onClick={() => setVersion((v) => v + 1)}>Повторить</button>
          </div>
        ) : !catalog || !result || page !== result.page ? (
          <p role="status">Загрузка…</p>
        ) : result.page === 'overview' ? (
          <Dashboard
            data={result.data}
            end={filters.dateTo}
            drill={(key, id) => {
              apply({ [key]: id })
              setPage('sales')
            }}
          />
        ) : result.page === 'sales' ? (
          <Sales rows={result.data} catalog={catalog} open={setDialog} />
        ) : result.page === 'inventory' ? (
          <Stock inventory={result.data} end={filters.dateTo} />
        ) : (
          <Receipts rows={result.data} catalog={catalog} />
        )}
        {catalog &&
          dialog !== undefined &&
          (typeof dialog === 'number' ? (
            <SaleDialog id={dialog} catalog={catalog} close={() => setDialog(undefined)} />
          ) : (
            <OperationForm
              kind={dialog}
              catalog={catalog}
              filters={filters}
              close={() => setDialog(undefined)}
              saved={saved}
            />
          ))}
      </main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
