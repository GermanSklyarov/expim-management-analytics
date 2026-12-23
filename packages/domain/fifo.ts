interface Event {
  id: number
  date: string
  quantity: number
}
interface Batch extends Event {
  unitCost: number
}
interface Allocation {
  saleId: number
  receiptId: number
  quantity: number
  unitCost: number
}

export class InvalidOperation extends Error {}

const compare = (a: Event, b: Event) => a.date.localeCompare(b.date) || a.id - b.id

// One product across all marketplaces. All same-day receipts are available before sales.
export function allocate(receipts: Batch[], sales: Event[]): Allocation[] {
  const lots = receipts.map((r) => ({ ...r })).sort(compare)
  const allocations: Allocation[] = []
  let head = 0
  for (const sale of [...sales].sort(compare)) {
    let needed = sale.quantity
    while (needed > 0) {
      const lot = lots[head]
      if (!lot || lot.date > sale.date) {
        throw new InvalidOperation(
          `Недостаточно товара для продажи №${sale.id} на ${sale.date}. Не хватает ${needed} шт.`,
        )
      }
      const quantity = Math.min(needed, lot.quantity)
      allocations.push({ saleId: sale.id, receiptId: lot.id, unitCost: lot.unitCost, quantity })
      lot.quantity -= quantity
      needed -= quantity
      if (!lot.quantity) head++
    }
  }
  return allocations
}
