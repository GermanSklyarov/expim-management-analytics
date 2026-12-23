import {
  ArrowUpRight,
  Boxes,
  CirclePercent,
  HandCoins,
  Layers,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import {
  Cell,
  BarChart,
  CartesianGrid,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  PieChart,
  Pie,
} from 'recharts'
import type { Item, Metrics, Overview } from '../../packages/contracts'
import { date, Empty, percent, rub, Table, tone } from './common'

const blue = '#3268ee'
const green = '#13ad83'

function Performance({
  rows,
  title,
  drill,
}: {
  rows: (Metrics & Item)[]
  title: string
  drill: (id: number) => void
}) {
  const max = Math.max(...rows.map((r) => r.revenue), 1)
  return (
    <section className="panel">
      <h2>{title}</h2>
      {rows.length ? (
        <Table
          headers={[
            title === 'Маркетплейсы' ? 'Площадка' : 'Товар',
            'Выручка',
            'Себест.',
            'Расходы',
            'Прибыль',
            'Маржа',
          ]}
        >
          {rows.map((r) => (
            <tr key={r.id} onClick={() => drill(r.id)} className="interactive">
              <td>
                <button title="Перейти к продажам">
                  {r.name}
                  <ArrowUpRight size={14} />
                </button>
              </td>
              <td>
                {rub(r.revenue)}
                <div className="track">
                  <span style={{ width: (r.revenue / max) * 100 + '%' }} />
                </div>
              </td>
              <td>{rub(r.cogs)}</td>
              <td>{rub(r.expenses)}</td>
              <td className={tone(r.profit)}>{rub(r.profit)}</td>
              <td>{percent(r.margin)}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty />
      )}
    </section>
  )
}

export default function Dashboard({
  data,
  end,
  drill,
}: {
  data: Overview
  end: string
  drill: (key: 'productId' | 'marketplaceId', id: number) => void
}) {
  const { totals: m, inventory } = data
  const cards: [string, string, string, LucideIcon, string][] = [
    ['Выручка', rub(m.revenue), 'Продано ' + m.unitsSold + ' шт.', Wallet, 'blue'],
    ['Себестоимость', rub(m.cogs), 'По методу FIFO', Layers, 'purple'],
    ['Расходы', rub(m.expenses), 'По продажам', HandCoins, 'orange'],
    ['Прибыль', rub(m.profit), 'После расходов', TrendingUp, tone(m.profit)],
    ['Маржинальность', percent(m.margin), 'Доля прибыли', CirclePercent, tone(m.margin)],
    [
      'Стоимость остатков',
      rub(inventory.value),
      inventory.quantity + ' шт. на ' + date(end),
      Boxes,
      'blue',
    ],
  ]
  const breakdown = [
    { name: 'Комиссия', value: m.commission, fill: blue },
    { name: 'Логистика', value: m.logistics, fill: '#36bad1' },
    { name: 'Реклама', value: m.advertising, fill: '#9271ed' },
  ]
  return (
    <>
      <div className="cards">
        {cards.map(([label, value, note, Icon, color]) => (
          <section key={label} className={'panel card ' + color}>
            <span>
              <i>
                <Icon size={17} />
              </i>
              {label}
            </span>
            <strong>{value}</strong>
            <small>{note}</small>
          </section>
        ))}
      </div>
      <div className="charts">
        <section className="panel">
          <header>
            <h2>Динамика по дням продаж</h2>
            <div className="legend">
              <span>
                <b style={{ background: blue }} />
                Выручка
              </span>
              <span>
                <b style={{ background: green }} />
                Прибыль
              </span>
            </div>
          </header>
          {data.daily.length ? (
            <div className="plot">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.daily}
                  margin={{ top: 8, left: 0, right: 10, bottom: 0 }}
                  barGap={5}
                >
                  <CartesianGrid stroke="#e4e9f2" strokeDasharray="4 4" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v) => date(v).slice(0, 5)}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickFormatter={rub}
                    width={80}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={12}
                  />
                  <Tooltip
                    cursor={{ fill: '#f6f8fc' }}
                    formatter={(v) => rub(Number(v))}
                    labelFormatter={(v) => date(String(v))}
                  />
                  <Bar
                    dataKey="revenue"
                    name="Выручка"
                    fill={blue}
                    maxBarSize={48}
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="profit"
                    name="Прибыль"
                    fill={green}
                    maxBarSize={48}
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  >
                    {data.daily.map((d) => (
                      <Cell key={d.date} fill={d.profit < 0 ? '#ce3845' : green} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty />
          )}
        </section>
        <section className="panel">
          <h2>Структура расходов</h2>
          <div className="breakdown">
            <div className="ring">
              <PieChart width={176} height={176}>
                <Pie
                  data={m.expenses ? breakdown : [{ value: 1, fill: '#e8edf5' }]}
                  dataKey="value"
                  innerRadius={62}
                  outerRadius={84}
                  paddingAngle={2}
                  isAnimationActive={false}
                />
              </PieChart>
              <div>
                <small>Всего</small>
                <strong>{rub(m.expenses)}</strong>
              </div>
            </div>
            <div className="parts">
              {breakdown.map((o) => (
                <div key={o.name}>
                  <span>
                    <b style={{ background: o.fill }} />
                    {o.name}
                  </span>
                  <strong>{rub(o.value)}</strong>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
      <div className="reports">
        <Performance rows={data.products} title="Товары" drill={(id) => drill('productId', id)} />
        <Performance
          rows={data.marketplaces}
          title="Маркетплейсы"
          drill={(id) => drill('marketplaceId', id)}
        />
      </div>
      <p className="note">
        Прибыль указана после вычета себестоимости и расходов по продажам, без налогов и накладных
        расходов. Остатки общие для всех площадок.
      </p>
    </>
  )
}
