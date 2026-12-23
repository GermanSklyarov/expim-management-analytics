import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Filters, Item, ReceiptInput, SaleDetail, SaleInput } from '../../packages/contracts'
import { date, errorText, itemName, Lots, percent, request, rub, tone } from './common'

export type Catalog = { products: Item[]; marketplaces: Item[] }
export type Kind = 'receipts' | 'sales'

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Закрыть" onClick={close}>
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  )
}

function Money({
  name,
  children,
  optional = false,
}: {
  name: string
  children: string
  optional?: boolean
}) {
  return (
    <label>
      {children}, ₽
      <input
        name={name}
        type="text"
        inputMode="decimal"
        pattern="[0-9]+([.,][0-9]{1,2})?"
        title="Сумма от 0, максимум две цифры после запятой"
        defaultValue={optional ? '0' : ''}
        placeholder="0,00"
        required
      />
    </label>
  )
}

export function OperationForm({
  kind,
  catalog,
  filters,
  close,
  saved,
}: {
  kind: Kind
  catalog: Catalog
  filters: Filters
  close: () => void
  saved: (data: ReceiptInput | SaleInput) => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const sale = kind === 'sales'
  const now = new Date()
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const defaultDate =
    filters.dateFrom && today < filters.dateFrom
      ? filters.dateFrom
      : filters.dateTo && today > filters.dateTo
        ? filters.dateTo
        : today
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    function kopecks(name: string) {
      const [whole, decimal = ''] = String(form.get(name)).split(/[.,]/)
      return Number(whole + decimal.padEnd(2, '0'))
    }
    const operation = {
      date: String(form.get('date')),
      productId: Number(form.get('productId')),
      quantity: Number(form.get('quantity')),
    }
    const payload: SaleInput | ReceiptInput = sale
      ? {
          ...operation,
          marketplaceId: Number(form.get('marketplaceId')),
          unitPrice: kopecks('unitPrice'),
          commission: kopecks('commission'),
          logistics: kopecks('logistics'),
          advertising: kopecks('advertising'),
        }
      : { ...operation, unitCost: kopecks('unitCost') }
    setSaving(true)
    setError('')
    try {
      await request(kind, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      saved(payload)
    } catch (e) {
      setError(errorText(e))
      setSaving(false)
    }
  }
  return (
    <Dialog
      title={sale ? 'Новая продажа' : 'Новое поступление'}
      close={() => {
        if (!saving) close()
      }}
    >
      <form onSubmit={submit}>
        <fieldset disabled={saving}>
          <label>
            Дата
            <input type="date" name="date" defaultValue={defaultDate} required max="9999-12-31" />
          </label>
          <label>
            Товар
            <select name="productId" defaultValue={filters.productId}>
              {catalog.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {sale && (
            <label className="wide">
              Маркетплейс
              <select name="marketplaceId" defaultValue={filters.marketplaceId}>
                {catalog.marketplaces.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Количество, шт.
            <input name="quantity" type="number" min={1} step={1} defaultValue="1" required />
          </label>
          {sale ? (
            <Money name="unitPrice">Цена продажи за шт.</Money>
          ) : (
            <Money name="unitCost">Цена закупки за шт.</Money>
          )}
          {sale && (
            <>
              <h3 className="wide">Расходы на всю продажу</h3>
              <Money name="commission" optional>
                Комиссия
              </Money>
              <Money name="logistics" optional>
                Логистика
              </Money>
              <Money name="advertising" optional>
                Реклама
              </Money>
            </>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button disabled={saving} type="button" className="btn" onClick={close}>
            Отмена
          </button>
          <button disabled={saving} className="btn primary">
            {saving ? 'Сохранение…' : 'Сохранить'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}

export function SaleDialog({ id, catalog, close }: { id: number; catalog: Catalog; close: () => void }) {
  const [row, setRow] = useState<SaleDetail>()
  const [error, setError] = useState('')
  useEffect(() => {
    request<SaleDetail>('sales/' + id)
      .then(setRow)
      .catch((e) => setError(errorText(e)))
  }, [id])
  return (
    <Dialog title={'Продажа №' + id} close={close}>
      {error ? (
        <p role="alert">{error}</p>
      ) : !row ? (
        <p>Загрузка…</p>
      ) : (
        <>
          <p>
            {date(row.date)} · {itemName(catalog.marketplaces, row.marketplaceId)} ·{' '}
            {itemName(catalog.products, row.productId)}
          </p>
          <h3>Выручка</h3>
          <p>
            {row.quantity} шт. × {rub(row.unitPrice)} = <strong>{rub(row.revenue)}</strong>
          </p>
          <h3>Списание по FIFO</h3>
          <Lots lots={row.allocations} />
          <dl>
            <dt>Себестоимость</dt>
            <dd>{rub(row.cogs)}</dd>
            <dt>Комиссия</dt>
            <dd>{rub(row.commission)}</dd>
            <dt>Логистика</dt>
            <dd>{rub(row.logistics)}</dd>
            <dt>Реклама</dt>
            <dd>{rub(row.advertising)}</dd>
            <dt>Итого затрат</dt>
            <dd>{rub(row.totalCosts)}</dd>
            <dt>Маржинальность</dt>
            <dd>{percent(row.margin)}</dd>
          </dl>
          <h3>Прибыль после расходов</h3>
          <p>
            {rub(row.revenue)} − {rub(row.totalCosts)} ={' '}
            <strong className={tone(row.profit)}>{rub(row.profit)}</strong>
          </p>
        </>
      )}
    </Dialog>
  )
}
