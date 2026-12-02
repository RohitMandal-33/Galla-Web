/**
 * Galla ledger model: the one place that decides what a transaction *means*.
 *
 * Pure functions only (no Supabase, no DOM), so the money rules are unit-tested
 * (`npm test`) and every screen, query and report agrees with every other.
 *
 * Encoding (the same one the mobile app writes):
 *
 *   direction   is_credit  meaning (with a party)            party balance   cash drawer
 *   money_in    true       sale on credit / udhaar given     + amount        no change
 *   money_in    false      payment received *                − amount        + amount
 *   money_out   true       purchase on credit (you owe)      − amount        no change
 *   money_out   false      payment made to the party *       + amount        − amount
 *
 *   * Only when the category says it settles a khata balance (see SETTLEMENT).
 *     A plain cash sale or cash expense that just names a party leaves the balance alone.
 *
 * party.balance_minor > 0 means the party owes you ("to collect");
 * < 0 means you owe them ("to pay"). All amounts are integer minor units (paisa).
 */

export type Direction = 'money_in' | 'money_out'

export const CATEGORY = {
  SALES: 'Sales',
  EXPENSE: 'Expense',
  UDHAAR_GIVEN: 'Udhaar Given',
  PAYMENT_RECEIVED: 'Payment Received',
  PAYMENT_MADE: 'Payment Made',
  PURCHASES: 'Purchases',
  OPENING_BALANCE: 'Opening Balance',
  INVOICE_PAYMENT: 'Invoice Payment',
  CASH_ADJUSTMENT: 'Cash Adjustment',
} as const

/** Cash that settles a khata balance: not new income or new spending. */
const SETTLEMENT = new Set<string>([
  CATEGORY.PAYMENT_RECEIVED,
  CATEGORY.PAYMENT_MADE,
  'Khata Payment', // written by earlier web builds for "payment received"
])

export interface LedgerEntry {
  direction: Direction | string
  amount_minor: number
  is_credit?: boolean | null
  is_adjustment?: boolean | null
  party_id?: string | null
  category?: string | null
  occurred_at: string
}

type Entry = Pick<LedgerEntry, 'direction' | 'amount_minor' | 'is_credit' | 'party_id' | 'category'>

export function isSettlement(t: Pick<LedgerEntry, 'category'>): boolean {
  return SETTLEMENT.has(t.category ?? '')
}

/** Whether this entry changes the linked party's khata balance. */
export function affectsPartyBalance(t: Entry): boolean {
  return !!t.party_id && (!!t.is_credit || isSettlement(t))
}

/** The change this entry makes to its party's balance_minor (0 if it doesn't touch the khata). */
export function partyBalanceDelta(t: Entry): number {
  if (!affectsPartyBalance(t)) return 0
  const a = t.amount_minor
  if (t.is_credit) return t.direction === 'money_in' ? a : -a
  return t.direction === 'money_in' ? -a : a
}

/** Signed effect on the cash drawer. Credit (udhaar) entries move no cash. */
export function cashDelta(t: Pick<LedgerEntry, 'direction' | 'amount_minor' | 'is_credit'>): number {
  if (t.is_credit) return 0
  return t.direction === 'money_in' ? t.amount_minor : -t.amount_minor
}

/** Counts toward income/spending (profit): not a settlement, opening balance or drawer adjustment. */
export function isOperating(t: Pick<LedgerEntry, 'is_adjustment' | 'category'>): boolean {
  return !t.is_adjustment && !isSettlement(t) && t.category !== CATEGORY.OPENING_BALANCE
}

/** YYYY-MM-DD in the device's local time zone (Nepal is UTC+5:45; UTC dates shift late-night entries). */
export function localDateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

// ── Dashboard KPIs ──────────────────────────────────────────────────────────

export interface KPIs {
  cashInHand: number
  salesToday: number
  expensesToday: number
  /** Sum of positive party balances: what customers owe you */
  udhaar: number
  /** Sum of negative party balances, as a positive number: what you owe suppliers */
  toPay: number
  activeDebtors: number
  activeCreditors: number
}

export function computeKPIs(
  txns: LedgerEntry[],
  activeParties: { balance_minor: number }[],
  now: Date = new Date()
): KPIs {
  const startOfDay = new Date(now)
  startOfDay.setHours(0, 0, 0, 0)

  let cashInHand = 0
  let salesToday = 0
  let expensesToday = 0
  for (const t of txns) {
    cashInHand += cashDelta(t)
    if (new Date(t.occurred_at) >= startOfDay && isOperating(t)) {
      if (t.direction === 'money_in') salesToday += t.amount_minor
      else expensesToday += t.amount_minor
    }
  }

  let udhaar = 0, toPay = 0, activeDebtors = 0, activeCreditors = 0
  for (const p of activeParties) {
    if (p.balance_minor > 0) { udhaar += p.balance_minor; activeDebtors++ }
    else if (p.balance_minor < 0) { toPay -= p.balance_minor; activeCreditors++ }
  }
  return { cashInHand, salesToday, expensesToday, udhaar, toPay, activeDebtors, activeCreditors }
}

// ── Cash pulse chart ────────────────────────────────────────────────────────

export interface DailyBucket { date: string; inflow: number; outflow: number }
export interface CategoryBreakdown { name: string; total: number }
export interface ChartData { daily: DailyBucket[]; categories: CategoryBreakdown[] }

/** Daily cash in/out for the last `days` days (local dates) and where operating spend went. */
export function buildChartData(txns: LedgerEntry[], days = 30, now: Date = new Date()): ChartData {
  const buckets = new Map<string, DailyBucket>()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const key = localDateKey(d)
    buckets.set(key, { date: key, inflow: 0, outflow: 0 })
  }

  const byCategory = new Map<string, number>()
  for (const t of txns) {
    const bucket = buckets.get(localDateKey(new Date(t.occurred_at)))
    if (!bucket) continue
    const c = cashDelta(t)
    if (c > 0) bucket.inflow += c
    else if (c < 0) bucket.outflow -= c
    if (t.direction === 'money_out' && isOperating(t)) {
      const name = t.category || 'Other'
      byCategory.set(name, (byCategory.get(name) ?? 0) + t.amount_minor)
    }
  }

  const sorted = [...byCategory].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total)
  const categories = sorted.length > 5
    ? [...sorted.slice(0, 4), { name: 'Other', total: sorted.slice(4).reduce((s, c) => s + c.total, 0) }]
    : sorted
  return { daily: [...buckets.values()], categories }
}

// ── Profit & loss report ────────────────────────────────────────────────────

export interface ReportData {
  /** Income: sales (cash or credit) and invoice payments; excludes repayments of old udhaar */
  salesMinor: number
  /** Spending: expenses and purchases (cash or credit); excludes payments that settle a balance */
  expensesMinor: number
  /** salesMinor − expensesMinor */
  profitMinor: number
  /** Cash that actually came in / went out of the drawer, including repayments */
  cashInMinor: number
  cashOutMinor: number
  /** Sales made on credit in the period */
  udhaarGivenMinor: number
  /** Repayments received against khata balances in the period */
  udhaarCollectedMinor: number
  /** Estimated VAT on sales at the business tax rate */
  taxMinor: number
  topCategories: CategoryBreakdown[]
  outstandingReceivableMinor: number
  outstandingPayableMinor: number
  invoicedTotalMinor: number
  invoicePaidMinor: number
}

export function computeReport(
  txns: LedgerEntry[],
  activeParties: { balance_minor: number }[],
  invoices: { total_minor: number; paid_amount_minor: number }[],
  taxRatePct: number
): ReportData {
  let salesMinor = 0, expensesMinor = 0, cashInMinor = 0, cashOutMinor = 0
  let udhaarGivenMinor = 0, udhaarCollectedMinor = 0
  const byCategory = new Map<string, number>()

  for (const t of txns) {
    const a = t.amount_minor ?? 0
    const c = cashDelta(t)
    if (c > 0) cashInMinor += c
    else cashOutMinor -= c

    if (isOperating(t)) {
      if (t.direction === 'money_in') {
        salesMinor += a
        if (t.is_credit) udhaarGivenMinor += a
      } else {
        expensesMinor += a
        const name = t.category || 'Other'
        byCategory.set(name, (byCategory.get(name) ?? 0) + a)
      }
    } else if (t.direction === 'money_in' && isSettlement(t)) {
      udhaarCollectedMinor += a
    }
  }

  return {
    salesMinor,
    expensesMinor,
    profitMinor: salesMinor - expensesMinor,
    cashInMinor,
    cashOutMinor,
    udhaarGivenMinor,
    udhaarCollectedMinor,
    taxMinor: Math.round((salesMinor * taxRatePct) / 100),
    topCategories: [...byCategory].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total).slice(0, 5),
    outstandingReceivableMinor: activeParties.reduce((s, p) => s + Math.max(p.balance_minor, 0), 0),
    outstandingPayableMinor: activeParties.reduce((s, p) => s + Math.max(-p.balance_minor, 0), 0),
    invoicedTotalMinor: invoices.reduce((s, i) => s + (i.total_minor ?? 0), 0),
    invoicePaidMinor: invoices.reduce((s, i) => s + (i.paid_amount_minor ?? 0), 0),
  }
}

// ── Invoices ────────────────────────────────────────────────────────────────

export interface InvoiceTotals { subtotal: number; tax: number; total: number }

export function invoiceTotals(lines: { quantity: number; unit_price_minor: number }[], taxRatePct: number): InvoiceTotals {
  const subtotal = lines.reduce((s, l) => s + Math.round(l.quantity * l.unit_price_minor), 0)
  const tax = Math.round((subtotal * taxRatePct) / 100)
  return { subtotal, tax, total: subtotal + tax }
}

/**
 * Next sequential invoice number after the existing ones, e.g. INV-1042 → INV-1043.
 * Starts at INV-1001. Non-numeric legacy numbers are ignored.
 */
export function nextInvoiceNumber(existing: (string | null | undefined)[]): string {
  let max = 1000
  for (const n of existing) {
    const m = /^INV-(\d+)$/.exec(n ?? '')
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `INV-${max + 1}`
}

/** Parse a typed amount ("1,250.5") into minor units; null if it isn't a positive amount. */
export function parseAmountToMinor(input: string): number | null {
  const s = input.replace(/,/g, '').trim()
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const minor = Math.round(Number(s) * 100)
  return minor > 0 ? minor : null
}
