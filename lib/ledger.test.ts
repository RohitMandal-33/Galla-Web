// Run with `npm test` (Node's built-in test runner; Node strips the TypeScript types).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  affectsPartyBalance, buildChartData, cashDelta, computeKPIs, computeReport,
  invoiceTotals, localDateKey, nextInvoiceNumber, parseAmountToMinor, partyBalanceDelta,
} from './ledger.ts'
import { formatCompactMinor, formatMoney } from './format.ts'

const at = (iso = '2026-11-26T10:00:00') => new Date(iso).toISOString()
const P = 'party-1'

test('udhaar given (credit sale) raises what the party owes and moves no cash', () => {
  const t = { direction: 'money_in', amount_minor: 10000, is_credit: true, party_id: P, category: 'Udhaar Given' }
  assert.equal(partyBalanceDelta(t), 10000)
  assert.equal(cashDelta(t), 0)
})

test('payment received lowers what the party owes and adds cash', () => {
  const t = { direction: 'money_in', amount_minor: 4000, is_credit: false, party_id: P, category: 'Payment Received' }
  assert.equal(partyBalanceDelta(t), -4000)
  assert.equal(cashDelta(t), 4000)
})

test('supplier credit purchase and payment', () => {
  const buy = { direction: 'money_out', amount_minor: 50000, is_credit: true, party_id: P, category: 'Inventory' }
  const pay = { direction: 'money_out', amount_minor: 20000, is_credit: false, party_id: P, category: 'Payment Made' }
  assert.equal(partyBalanceDelta(buy), -50000)
  assert.equal(partyBalanceDelta(pay), 20000)
  assert.equal(cashDelta(buy), 0)
  assert.equal(cashDelta(pay), -20000)
})

test('a cash sale that merely names a party leaves the khata alone', () => {
  const t = { direction: 'money_in', amount_minor: 1200, is_credit: false, party_id: P, category: 'Sales' }
  assert.equal(affectsPartyBalance(t), false)
  assert.equal(partyBalanceDelta(t), 0)
  assert.equal(cashDelta(t), 1200)
})

test('entries without a party never touch a balance', () => {
  assert.equal(partyBalanceDelta({ direction: 'money_in', amount_minor: 500, is_credit: true, party_id: null, category: 'Sales' }), 0)
})

test('KPIs: cash excludes credit; today counts sales but not repayments', () => {
  const now = new Date('2026-11-26T18:00:00')
  const txns = [
    { direction: 'money_in', amount_minor: 10000, is_credit: false, category: 'Sales', occurred_at: at() },
    { direction: 'money_in', amount_minor: 30000, is_credit: true, party_id: P, category: 'Udhaar Given', occurred_at: at() },
    { direction: 'money_in', amount_minor: 5000, is_credit: false, party_id: P, category: 'Payment Received', occurred_at: at() },
    { direction: 'money_out', amount_minor: 2000, is_credit: false, category: 'Utilities', occurred_at: at() },
    { direction: 'money_out', amount_minor: 999, is_credit: false, category: 'Operations', occurred_at: at('2026-11-20T10:00:00') },
  ]
  const k = computeKPIs(txns, [{ balance_minor: 25000 }, { balance_minor: -7000 }, { balance_minor: 0 }], now)
  assert.equal(k.cashInHand, 10000 + 5000 - 2000 - 999)
  assert.equal(k.salesToday, 10000 + 30000)
  assert.equal(k.expensesToday, 2000)
  assert.equal(k.udhaar, 25000)
  assert.equal(k.toPay, 7000)
  assert.equal(k.activeDebtors, 1)
  assert.equal(k.activeCreditors, 1)
})

test('chart buckets use local dates, not UTC', () => {
  // 00:30 local time on 26 Nov is still 25 Nov in UTC for any zone east of UTC
  const lateNight = new Date(2026, 10, 26, 0, 30)
  const data = buildChartData([{ direction: 'money_in', amount_minor: 700, is_credit: false, category: 'Sales', occurred_at: lateNight.toISOString() }], 30, new Date(2026, 10, 26, 12))
  const today = data.daily[data.daily.length - 1]
  assert.equal(today.date, localDateKey(new Date(2026, 10, 26)))
  assert.equal(today.inflow, 700)
  assert.equal(data.daily.length, 30)
})

test('chart ignores entries outside the window and credit entries for cash', () => {
  const now = new Date(2026, 10, 26, 12)
  const data = buildChartData([
    { direction: 'money_out', amount_minor: 100, is_credit: false, category: 'Rent', occurred_at: new Date(2026, 8, 1).toISOString() },
    { direction: 'money_out', amount_minor: 300, is_credit: true, party_id: P, category: 'Inventory', occurred_at: new Date(2026, 10, 25).toISOString() },
  ], 30, now)
  assert.equal(data.daily.reduce((s, d) => s + d.outflow, 0), 0)
  assert.deepEqual(data.categories, [{ name: 'Inventory', total: 300 }])
})

test('report separates profit from cash and does not double count repayments', () => {
  const r = computeReport([
    { direction: 'money_in', amount_minor: 30000, is_credit: true, party_id: P, category: 'Udhaar Given', occurred_at: at() },
    { direction: 'money_in', amount_minor: 30000, is_credit: false, party_id: P, category: 'Payment Received', occurred_at: at() },
    { direction: 'money_in', amount_minor: 10000, is_credit: false, category: 'Sales', occurred_at: at() },
    { direction: 'money_out', amount_minor: 4000, is_credit: false, category: 'Utilities', occurred_at: at() },
    { direction: 'money_in', amount_minor: 500, is_credit: false, is_adjustment: true, category: 'Cash Adjustment', occurred_at: at() },
  ], [{ balance_minor: 1000 }, { balance_minor: -300 }], [{ total_minor: 2000, paid_amount_minor: 500 }], 13)
  assert.equal(r.salesMinor, 40000)
  assert.equal(r.expensesMinor, 4000)
  assert.equal(r.profitMinor, 36000)
  assert.equal(r.cashInMinor, 30000 + 10000 + 500)
  assert.equal(r.cashOutMinor, 4000)
  assert.equal(r.udhaarGivenMinor, 30000)
  assert.equal(r.udhaarCollectedMinor, 30000)
  assert.equal(r.taxMinor, 5200)
  assert.equal(r.outstandingReceivableMinor, 1000)
  assert.equal(r.outstandingPayableMinor, 300)
})

test('invoice totals and numbering', () => {
  assert.deepEqual(invoiceTotals([{ quantity: 2, unit_price_minor: 12550 }, { quantity: 1.5, unit_price_minor: 1000 }], 13), { subtotal: 26600, tax: 3458, total: 30058 })
  assert.equal(nextInvoiceNumber([]), 'INV-1001')
  assert.equal(nextInvoiceNumber(['INV-1042', 'INV-0999', 'INV-7', null, 'INV-1234-old']), 'INV-1043')
})

test('amount parsing is strict', () => {
  assert.equal(parseAmountToMinor('1,250.5'), 125050)
  assert.equal(parseAmountToMinor('12'), 1200)
  assert.equal(parseAmountToMinor('0'), null)
  assert.equal(parseAmountToMinor('12abc'), null)
  assert.equal(parseAmountToMinor('1.234'), null)
  assert.equal(parseAmountToMinor('-5'), null)
})

test('money formatting keeps paisa only when present', () => {
  assert.equal(formatMoney(125000), 'NPR 1,250')
  assert.equal(formatMoney(125050), 'NPR 1,250.50')
  assert.equal(formatMoney(-125000), 'NPR 1,250')
  assert.equal(formatMoney(125000, 'NPR', 'always'), 'NPR 1,250.00')
  assert.equal(formatMoney(1250000000), 'NPR 1,25,00,000')
})

test('compact chart labels convert paisa to rupees', () => {
  assert.equal(formatCompactMinor(1935000), '19.4k')
  assert.equal(formatCompactMinor(12000000), '1.2L')
  assert.equal(formatCompactMinor(95000), '950')
})
