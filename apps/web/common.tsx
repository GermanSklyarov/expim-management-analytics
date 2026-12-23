import type { ReactNode } from 'react'
import type { Item, Lot } from '../../packages/contracts'

const integers = new Intl.NumberFormat('ru-RU')

export function rub(value: number) {
  const amount = Math.abs(value)
  const kopecks = amount % 100
  const whole = (amount - kopecks) / 100
  const fraction = kopecks ? ',' + String(kopecks).padStart(2, '0') : ''
  return (value < 0 ? '-' : '') + integers.format(whole) + fraction + ' ₽'
}

export const percent = (value: number | null) =>
  value == null ? '—' : value.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' %'
export const date = (iso: string) => iso.split('-').reverse().join('.')
export const itemName = (items: Item[], id: number) => items.find((i) => i.id === id)?.name
export const tone = (value: number | null) => (!value ? '' : value > 0 ? 'positive' : 'negative')
export const errorText = (e: unknown) =>
  e instanceof TypeError
    ? 'Сервер недоступен. Проверьте подключение.'
    : e instanceof Error
      ? e.message
      : 'Не удалось получить данные'

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/' + path, options)
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error(data?.message || 'Ошибка сервера. Попробуйте ещё раз.')
  return data
}

export function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function Lots({ lots }: { lots: Lot[] }) {
  return (
    <Table headers={['Поступление', 'Кол-во', 'Цена', 'Сумма']}>
      {lots.map((l) => (
        <tr key={l.receiptId}>
          <td>
            {date(l.date)} · №{l.receiptId}
          </td>
          <td>{l.quantity} шт.</td>
          <td>{rub(l.unitCost)}</td>
          <td>{rub(l.total)}</td>
        </tr>
      ))}
    </Table>
  )
}

export function Empty() {
  return <p className="empty">Нет данных по выбранным фильтрам</p>
}
