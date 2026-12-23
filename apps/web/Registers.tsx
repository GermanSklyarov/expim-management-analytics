import { ChevronRight } from 'lucide-react'
import type { Sale, Receipt, Inventory } from '../../packages/contracts'
import type { Catalog } from './Dialogs'
import { date, Empty, itemName, Lots, percent, rub, Table, tone } from './common'

export function Sales({
  rows,
  catalog,
  open,
}: {
  rows: Sale[]
  catalog: Catalog
  open: (id: number) => void
}) {
  return (
    <section className="panel">
      <h2>Продажи · {rows.length}</h2>
      {rows.length ? (
        <Table
          headers={[
            'Дата',
            'Площадка',
            'Товар',
            'Кол-во',
            'Цена за шт.',
            'Выручка',
            'Себест. FIFO',
            'Расходы',
            'Прибыль',
            'Маржа',
            '',
          ]}
        >
          {rows.map((s) => (
            <tr key={s.id} onClick={() => open(s.id)} className="interactive">
              <td>{date(s.date)}</td>
              <td>{itemName(catalog.marketplaces, s.marketplaceId)}</td>
              <td>{itemName(catalog.products, s.productId)}</td>
              <td>{s.quantity} шт.</td>
              <td>{rub(s.unitPrice)}</td>
              <td>{rub(s.revenue)}</td>
              <td>{rub(s.cogs)}</td>
              <td>{rub(s.expenses)}</td>
              <td className={tone(s.profit)}>{rub(s.profit)}</td>
              <td>{percent(s.margin)}</td>
              <td>
                <button aria-label={'Расчёт продажи №' + s.id}>
                  <ChevronRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty />
      )}
      <p className="note">Выберите продажу, чтобы увидеть списание партий по FIFO и расчёт прибыли.</p>
    </section>
  )
}

export function Receipts({ rows, catalog }: { rows: Receipt[]; catalog: Catalog }) {
  return (
    <section className="panel">
      <h2>Поступления · {rows.length}</h2>
      {rows.length ? (
        <Table headers={['Дата', 'Партия', 'Товар', 'Количество', 'Цена закупки за шт.', 'Сумма']}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{date(r.date)}</td>
              <td>№{r.id}</td>
              <td>{itemName(catalog.products, r.productId)}</td>
              <td>{r.quantity} шт.</td>
              <td>{rub(r.unitCost)}</td>
              <td>{rub(r.total)}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty />
      )}
      <p className="note">Поступления пополняют общий склад для всех площадок.</p>
    </section>
  )
}

export function Stock({ inventory, end }: { inventory: Inventory; end: string }) {
  return (
    <>
      <div className="panel stock">
        <div>Общий склад всех площадок на {date(end)}</div>
        <strong>
          {inventory.quantity} шт. · {rub(inventory.value)}
        </strong>
      </div>
      <div className="reports">
        {inventory.products.map((p) => (
          <section key={p.id} className="panel">
            <header>
              <h2>{p.name}</h2>
              <strong>
                {p.quantity} шт. · {rub(p.value)}
              </strong>
            </header>
            {p.lots.length ? <Lots lots={p.lots} /> : <p className="empty">Нет остатка</p>}
          </section>
        ))}
      </div>
    </>
  )
}
