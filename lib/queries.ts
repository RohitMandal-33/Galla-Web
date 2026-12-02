import { createClient } from './supabase'
import type { Branch, Business, InventoryItem, Invoice, InvoiceItem, Party, Reconciliation, StaffMember, Transaction } from './types'
import { getDemoStore, isDemoMode, saveDemoStore } from './demo'
import {
  CATEGORY, buildChartData, computeKPIs, computeReport, invoiceTotals, nextInvoiceNumber, partyBalanceDelta,
  type ChartData, type Direction, type KPIs, type LedgerEntry, type ReportData,
} from './ledger'

export { minorToDisplay } from './format'
export type { CategoryBreakdown, ChartData, DailyBucket, ReportData } from './ledger'

// Rules for this file:
//  - Demo data is served only in demo mode. For a real user a failed query throws, so the
//    UI shows an error instead of someone else's (fake) numbers.
//  - What a transaction means (cash, khata balance, profit) is decided in ./ledger, never here.
//  - Writes that touch two tables undo the first write if the second fails, so the ledger
//    and the khata balances can't drift apart.

const DEMO_BUSINESS_ID = 'demo-user-id'
const PAGE_SIZE = 1000 // Supabase returns at most 1000 rows per request

const nowIso = () => new Date().toISOString()

async function requireUserId(): Promise<string> {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) throw new Error('You are signed out. Please sign in again.')
  return user.id
}

/** Page through a query until every row is loaded. The query must have a stable order. */
async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...((data ?? []) as T[]))
    if (!data || data.length < PAGE_SIZE) return rows
  }
}

const liveDemoTxns = () => getDemoStore().transactions.filter(t => !t.deleted_at)
const LEDGER_COLUMNS = 'direction, amount_minor, occurred_at, is_credit, is_adjustment, party_id, category'

// ─────────────────────────────────────────────────────────────
// BUSINESS
// ─────────────────────────────────────────────────────────────

/** Business profile for the signed-in user (null if signed out or no profile yet) */
export async function getBusiness(userId?: string): Promise<Business | null> {
  if (isDemoMode()) return getDemoStore().business

  const supabase = createClient()
  let currentUserId = userId
  if (!currentUserId) {
    const { data: { user } } = await supabase.auth.getUser()
    currentUserId = user?.id
  }
  if (!currentUserId) return null

  const { data, error } = await supabase
    .from('businesses')
    .select('*')
    .eq('id', currentUserId) // the business row id IS the user id
    .maybeSingle()
  if (error) throw error
  return (data as unknown as Business | null) ?? null
}

/** Update business profile: the same fields the mobile app syncs */
export async function updateBusiness(updates: {
  name?: string
  currency?: string
  tax_rate_pct?: number
  locale?: string
  low_cash_threshold_minor?: number
  notify_payment_due?: boolean
  notify_low_cash?: boolean
  notify_low_stock?: boolean
}) {
  if (isDemoMode()) {
    const store = getDemoStore()
    store.business = { ...store.business, ...updates, updated_at: nowIso() }
    saveDemoStore(store)
    return
  }

  const userId = await requireUserId()
  const { error } = await createClient()
    .from('businesses')
    .update({ ...updates, updated_at: nowIso() })
    .eq('id', userId)
  if (error) throw error
}

// ─────────────────────────────────────────────────────────────
// READS
// ─────────────────────────────────────────────────────────────

export type DashboardKPIs = KPIs & { currency: string }

/** Dashboard KPIs over every transaction (paged, so it stays right past 1000 rows) */
export async function getDashboardKPIs(currency = 'NPR'): Promise<DashboardKPIs> {
  if (isDemoMode()) {
    const { parties } = getDemoStore()
    return { ...computeKPIs(liveDemoTxns(), parties.filter(p => !p.settled_at)), currency }
  }

  const supabase = createClient()
  const [txns, partyRes] = await Promise.all([
    fetchAllRows<LedgerEntry>((from, to) =>
      supabase.from('transactions').select(LEDGER_COLUMNS).is('deleted_at', null).order('id').range(from, to)
    ),
    supabase.from('parties').select('balance_minor').is('settled_at', null),
  ])
  if (partyRes.error) throw partyRes.error
  return { ...computeKPIs(txns, (partyRes.data ?? []) as { balance_minor: number }[]), currency }
}

/** Most recent transactions, with the party name joined */
export async function getRecentTransactions(limit = 20): Promise<Transaction[]> {
  if (isDemoMode()) {
    return liveDemoTxns()
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
      .slice(0, limit)
  }

  const { data, error } = await createClient()
    .from('transactions')
    .select('*, parties(name)')
    .is('deleted_at', null)
    .order('occurred_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as unknown as Transaction[]
}

/** Parties that haven't been settled/archived, by name */
export async function getParties(): Promise<Party[]> {
  if (isDemoMode()) {
    return getDemoStore().parties
      .filter(p => !p.settled_at)
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  const { data, error } = await createClient()
    .from('parties')
    .select('*')
    .is('settled_at', null)
    .order('name')
  if (error) throw error
  return (data ?? []) as unknown as Party[]
}

/** A party's statement: their latest transactions */
export async function getPartyTransactions(partyId: string, limit = 100): Promise<Transaction[]> {
  if (isDemoMode()) {
    return liveDemoTxns()
      .filter(t => t.party_id === partyId)
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
      .slice(0, limit)
  }

  const { data, error } = await createClient()
    .from('transactions')
    .select('*')
    .eq('party_id', partyId)
    .is('deleted_at', null)
    .order('occurred_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as unknown as Transaction[]
}

export async function getInventoryItems(): Promise<InventoryItem[]> {
  if (isDemoMode()) {
    return getDemoStore().items
      .filter(i => !i.deleted_at)
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  const { data, error } = await createClient()
    .from('inventory_items')
    .select('*')
    .is('deleted_at', null)
    .order('name')
  if (error) throw error
  return (data ?? []) as unknown as InventoryItem[]
}

export async function getInvoices(): Promise<Invoice[]> {
  if (isDemoMode()) {
    return getDemoStore().invoices.filter(i => !i.deleted_at)
  }

  const { data, error } = await createClient()
    .from('invoices')
    .select('*, parties(name)')
    .is('deleted_at', null)
    .order('issue_date', { ascending: false })
  if (error) throw error
  return (data ?? []) as unknown as Invoice[]
}

/** Cash pulse chart: daily cash in/out for `days` days, plus where operating spend went */
export async function getChartData(days = 30): Promise<ChartData> {
  if (isDemoMode()) return buildChartData(liveDemoTxns(), days)

  const since = new Date()
  since.setDate(since.getDate() - days)
  since.setHours(0, 0, 0, 0)

  const supabase = createClient()
  const txns = await fetchAllRows<LedgerEntry>((from, to) =>
    supabase.from('transactions').select(LEDGER_COLUMNS)
      .is('deleted_at', null)
      .gte('occurred_at', since.toISOString())
      .order('id')
      .range(from, to)
  )
  return buildChartData(txns, days)
}

// ─────────────────────────────────────────────────────────────
// KHATA BALANCES
// ─────────────────────────────────────────────────────────────

/**
 * Add `delta` to a party's balance with compare-and-set: the write only lands if the
 * balance is still what we read, so the web and mobile apps updating at the same moment
 * can't overwrite each other. Retries a few times if it lost the race.
 */
async function applyPartyBalanceDelta(partyId: string, delta: number): Promise<void> {
  if (delta === 0) return
  const supabase = createClient()
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: party, error } = await supabase
      .from('parties').select('balance_minor').eq('id', partyId).single()
    if (error) throw error
    const current = (party as { balance_minor: number | null }).balance_minor

    let update = supabase
      .from('parties')
      .update({ balance_minor: (current ?? 0) + delta, updated_at: nowIso() })
      .eq('id', partyId)
    update = current === null ? update.is('balance_minor', null) : update.eq('balance_minor', current)
    const { data: written, error: writeError } = await update.select('id')
    if (writeError) throw writeError
    if (written && written.length > 0) return
  }
  throw new Error('The khata balance was changing on another device. Please try again.')
}

function applyDemoPartyDelta(partyId: string | null | undefined, delta: number, store = getDemoStore()) {
  if (!partyId || delta === 0) return
  const party = store.parties.find(p => p.id === partyId)
  if (party) {
    party.balance_minor += delta
    party.updated_at = nowIso()
  }
}

// ─────────────────────────────────────────────────────────────
// TRANSACTIONS
// ─────────────────────────────────────────────────────────────

export interface NewTransaction {
  direction: Direction
  amountMinor: number
  partyId?: string | null
  inventoryItemId?: string | null
  invoiceId?: string | null
  category?: string | null
  note?: string | null
  isCredit?: boolean
  isAdjustment?: boolean
  occurredAt?: string
}

/**
 * Record a transaction. If (per the ledger rules) it changes a party's khata balance,
 * the balance is updated too, and the transaction is rolled back if that fails.
 */
export async function addTransaction(entry: NewTransaction): Promise<Transaction> {
  if (!Number.isInteger(entry.amountMinor) || entry.amountMinor <= 0) {
    throw new Error('Enter an amount greater than zero.')
  }
  const row = {
    direction: entry.direction,
    amount_minor: entry.amountMinor,
    party_id: entry.partyId || null,
    inventory_item_id: entry.inventoryItemId || null,
    invoice_id: entry.invoiceId || null,
    category: entry.category || null,
    note: entry.note?.trim() || null,
    is_credit: entry.isCredit ?? false,
    is_adjustment: entry.isAdjustment ?? false,
    is_write_off: false,
    occurred_at: entry.occurredAt || nowIso(),
    deleted_at: null,
  }
  const delta = partyBalanceDelta(row)

  if (isDemoMode()) {
    const store = getDemoStore()
    const party = row.party_id ? store.parties.find(p => p.id === row.party_id) : null
    const now = nowIso()
    const txn: Transaction = {
      ...row,
      id: crypto.randomUUID(),
      business_id: DEMO_BUSINESS_ID,
      photo_url: null,
      created_at: now,
      updated_at: now,
      parties: party ? { name: party.name } : null,
    }
    store.transactions.unshift(txn)
    applyDemoPartyDelta(row.party_id, delta, store)
    saveDemoStore(store)
    return txn
  }

  const userId = await requireUserId()
  const supabase = createClient()
  const { data, error } = await supabase
    .from('transactions')
    .insert({ ...row, business_id: userId })
    .select('*, parties(name)')
    .single()
  if (error) throw error
  const txn = data as unknown as Transaction

  if (delta !== 0) {
    try {
      await applyPartyBalanceDelta(row.party_id!, delta)
    } catch (e) {
      await supabase.from('transactions').update({ deleted_at: nowIso() }).eq('id', txn.id)
      throw e
    }
  }
  return txn
}

export type KhataEntryKind = 'udhaar' | 'payment' | 'purchase' | 'pay'

/**
 * Khata modal entries.
 *  udhaar   - sale on credit to a customer (they owe you more)
 *  payment  - cash received from a customer (they owe you less)
 *  purchase - bought from a supplier on credit (you owe them more)
 *  pay      - cash paid to a supplier (you owe them less)
 */
export async function addKhataTransaction(params: {
  partyId: string
  kind: KhataEntryKind
  amountMinor: number
  note?: string | null
}): Promise<Transaction> {
  const spec = {
    udhaar:   { direction: 'money_in',  isCredit: true,  category: CATEGORY.UDHAAR_GIVEN,     note: 'Udhaar given' },
    payment:  { direction: 'money_in',  isCredit: false, category: CATEGORY.PAYMENT_RECEIVED, note: 'Payment received' },
    purchase: { direction: 'money_out', isCredit: true,  category: CATEGORY.PURCHASES,        note: 'Bought on credit' },
    pay:      { direction: 'money_out', isCredit: false, category: CATEGORY.PAYMENT_MADE,     note: 'Payment made' },
  }[params.kind] as { direction: Direction; isCredit: boolean; category: string; note: string }
  return addTransaction({
    direction: spec.direction,
    amountMinor: params.amountMinor,
    partyId: params.partyId,
    isCredit: spec.isCredit,
    category: spec.category,
    note: params.note?.trim() || spec.note,
  })
}

/** Soft-delete a transaction and undo its effect on the party's khata balance. */
export async function deleteTransaction(t: Transaction): Promise<void> {
  const delta = partyBalanceDelta(t)

  if (isDemoMode()) {
    const store = getDemoStore()
    const stored = store.transactions.find(x => x.id === t.id)
    if (!stored || stored.deleted_at) return
    stored.deleted_at = nowIso()
    applyDemoPartyDelta(t.party_id, -delta, store)
    saveDemoStore(store)
    return
  }

  const supabase = createClient()
  const { data, error } = await supabase
    .from('transactions')
    .update({ deleted_at: nowIso() })
    .eq('id', t.id)
    .is('deleted_at', null)
    .select('id')
  if (error) throw error
  if (!data || data.length === 0) return // already deleted (e.g. on another device)

  if (delta !== 0) {
    try {
      await applyPartyBalanceDelta(t.party_id!, -delta)
    } catch (e) {
      await supabase.from('transactions').update({ deleted_at: null }).eq('id', t.id)
      throw e
    }
  }
}

/** Undo deleteTransaction: bring the entry back and re-apply its balance effect. */
export async function restoreTransaction(t: Transaction): Promise<void> {
  const delta = partyBalanceDelta(t)

  if (isDemoMode()) {
    const store = getDemoStore()
    const stored = store.transactions.find(x => x.id === t.id)
    if (!stored || !stored.deleted_at) return
    stored.deleted_at = null
    applyDemoPartyDelta(t.party_id, delta, store)
    saveDemoStore(store)
    return
  }

  const supabase = createClient()
  const { data, error } = await supabase
    .from('transactions')
    .update({ deleted_at: null })
    .eq('id', t.id)
    .not('deleted_at', 'is', null)
    .select('id')
  if (error) throw error
  if (!data || data.length === 0) return

  if (delta !== 0) {
    try {
      await applyPartyBalanceDelta(t.party_id!, delta)
    } catch (e) {
      await supabase.from('transactions').update({ deleted_at: nowIso() }).eq('id', t.id)
      throw e
    }
  }
}

// ─────────────────────────────────────────────────────────────
// PARTIES & STOCK
// ─────────────────────────────────────────────────────────────

/**
 * Add a party. An opening balance is recorded as a credit entry, so it shows on their
 * statement and the balance comes from the same rule as every other entry.
 * Positive = they owe you; negative = you owe them.
 */
export async function addParty(entry: { name: string; phone?: string | null; balance_minor?: number }): Promise<Party> {
  const opening = Math.round(entry.balance_minor ?? 0)
  const now = nowIso()
  const base = {
    name: entry.name.trim(),
    phone: entry.phone?.trim() || null,
    balance_minor: 0,
    remind_enabled: false,
    remind_every_days: 14,
  }

  let party: Party
  if (isDemoMode()) {
    const store = getDemoStore()
    party = {
      ...base,
      id: crypto.randomUUID(),
      business_id: DEMO_BUSINESS_ID,
      last_reminded_at: null,
      settled_at: null,
      created_at: now,
      updated_at: now,
    }
    store.parties.push(party)
    saveDemoStore(store)
  } else {
    const userId = await requireUserId()
    const { data, error } = await createClient()
      .from('parties')
      .insert({ ...base, business_id: userId })
      .select()
      .single()
    if (error) throw error
    party = data as unknown as Party
  }

  if (opening !== 0) {
    try {
      await addTransaction({
        direction: opening > 0 ? 'money_in' : 'money_out',
        amountMinor: Math.abs(opening),
        partyId: party.id,
        isCredit: true,
        category: CATEGORY.OPENING_BALANCE,
        note: 'Opening balance',
      })
    } catch (e) {
      // Don't leave a party without the balance the user typed: remove it and report the error
      if (isDemoMode()) {
        const store = getDemoStore()
        store.parties = store.parties.filter(p => p.id !== party.id)
        saveDemoStore(store)
      } else {
        await createClient().from('parties').delete().eq('id', party.id)
      }
      throw e
    }
  }
  return { ...party, balance_minor: opening }
}

export async function addInventoryItem(entry: {
  name: string
  sku?: string | null
  unit: string
  current_quantity: number
  low_stock_threshold: number
  cost_price_minor: number
  sale_price_minor: number
}): Promise<InventoryItem> {
  const fields = {
    name: entry.name.trim(),
    sku: entry.sku?.trim() || null,
    unit: entry.unit.trim() || 'pcs',
    current_quantity: entry.current_quantity,
    low_stock_threshold: entry.low_stock_threshold,
    cost_price_minor: entry.cost_price_minor,
    sale_price_minor: entry.sale_price_minor,
    deleted_at: null,
  }

  if (isDemoMode()) {
    const store = getDemoStore()
    const now = nowIso()
    const item: InventoryItem = { ...fields, id: crypto.randomUUID(), business_id: DEMO_BUSINESS_ID, created_at: now, updated_at: now }
    store.items.push(item)
    saveDemoStore(store)
    return item
  }

  const userId = await requireUserId()
  const { data, error } = await createClient()
    .from('inventory_items')
    .insert({ ...fields, business_id: userId })
    .select()
    .single()
  if (error) throw error
  return data as unknown as InventoryItem
}

/** Edit an item's stock level, alert threshold or prices */
export async function updateInventoryItem(
  id: string,
  updates: Partial<Pick<InventoryItem, 'current_quantity' | 'low_stock_threshold' | 'cost_price_minor' | 'sale_price_minor'>>
): Promise<void> {
  if (isDemoMode()) {
    const store = getDemoStore()
    const item = store.items.find(i => i.id === id)
    if (item) Object.assign(item, updates, { updated_at: nowIso() })
    saveDemoStore(store)
    return
  }
  const { error } = await createClient()
    .from('inventory_items')
    .update({ ...updates, updated_at: nowIso() })
    .eq('id', id)
  if (error) throw error
}

// ─────────────────────────────────────────────────────────────
// BRANCHES & STAFF
// ─────────────────────────────────────────────────────────────

export async function getBranches(): Promise<Branch[]> {
  if (isDemoMode()) return []
  try {
    const { data, error } = await createClient()
      .from('branches').select('*').is('deleted_at', null).order('name')
    if (error) throw error
    return (data ?? []) as unknown as Branch[]
  } catch { return [] }
}

export async function createBranch(entry: { name: string; address?: string | null; phone?: string | null }): Promise<Branch> {
  const userId = await requireUserId()
  const now = nowIso()
  const { data, error } = await createClient().from('branches').insert({
    id: crypto.randomUUID(), business_id: userId,
    name: entry.name.trim(), address: entry.address ?? null, phone: entry.phone ?? null,
    is_default: false, created_at: now, updated_at: now,
  }).select().single()
  if (error) throw error
  return data as unknown as Branch
}

export async function getStaffMembers(): Promise<StaffMember[]> {
  if (isDemoMode()) return []
  try {
    const { data, error } = await createClient()
      .from('staff_members').select('*').is('deleted_at', null).order('name')
    if (error) throw error
    return (data ?? []) as unknown as StaffMember[]
  } catch { return [] }
}

export async function createStaffMember(entry: { name: string; phone?: string | null; role?: 'owner' | 'manager' | 'staff' }): Promise<StaffMember> {
  const userId = await requireUserId()
  const now = nowIso()
  const { data, error } = await createClient().from('staff_members').insert({
    id: crypto.randomUUID(), business_id: userId,
    name: entry.name.trim(), phone: entry.phone ?? null,
    role: entry.role ?? 'staff', is_active: true, created_at: now, updated_at: now,
  }).select().single()
  if (error) throw error
  return data as unknown as StaffMember
}

// ─────────────────────────────────────────────────────────────
// INVOICES
// ─────────────────────────────────────────────────────────────

export async function getInvoiceItems(invoiceId: string): Promise<InvoiceItem[]> {
  if (isDemoMode()) {
    // Demo invoices keep their lines on the invoice itself (there's no items table offline)
    const inv = getDemoStore().invoices.find(i => i.id === invoiceId)
    const lines = (inv?.demo_lines ?? []) as InvoiceLineInput[]
    return lines.map((l, i) => ({
      id: `${invoiceId}-${i}`,
      invoice_id: invoiceId,
      inventory_item_id: l.inventory_item_id ?? null,
      description: l.description,
      quantity: l.quantity,
      unit_price_minor: l.unit_price_minor,
      total_minor: Math.round(l.quantity * l.unit_price_minor),
    }))
  }
  const { data, error } = await createClient()
    .from('invoice_items').select('*').eq('invoice_id', invoiceId)
  if (error) throw error
  return (data ?? []) as unknown as InvoiceItem[]
}

export interface InvoiceLineInput {
  description: string
  quantity: number
  unit_price_minor: number
  inventory_item_id?: string | null
}

/**
 * Create an invoice and its line items, numbered after the business's latest invoice.
 * If `isPaidNow`, the payment is recorded through markInvoicePaid, so cash and status agree.
 */
export async function createInvoice(params: {
  partyId?: string | null
  partyName?: string | null
  issueDate: string
  dueDate?: string | null
  taxRatePct: number
  notes?: string | null
  lines: InvoiceLineInput[]
  isPaidNow?: boolean
}): Promise<Invoice> {
  const { subtotal, tax, total } = invoiceTotals(params.lines, params.taxRatePct)
  if (total <= 0) throw new Error('Add at least one item with a price.')
  const now = nowIso()
  const base = {
    party_id: params.partyId ?? null,
    party_name: params.partyName ?? null,
    issue_date: params.issueDate,
    due_date: params.dueDate ?? null,
    subtotal_minor: subtotal,
    tax_rate_pct: params.taxRatePct,
    tax_minor: tax,
    total_minor: total,
    paid_amount_minor: 0,
    status: 'unpaid' as Invoice['status'],
    notes: params.notes ?? null,
    branch_id: null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  }

  let invoice: Invoice
  if (isDemoMode()) {
    const store = getDemoStore()
    invoice = {
      ...base,
      id: crypto.randomUUID(),
      business_id: DEMO_BUSINESS_ID,
      invoice_number: nextInvoiceNumber(store.invoices.map(i => i.invoice_number)),
      parties: params.partyName ? { name: params.partyName } : null,
      demo_lines: params.lines,
    }
    store.invoices.unshift(invoice)
    saveDemoStore(store)
  } else {
    const userId = await requireUserId()
    const supabase = createClient()
    const numbers = await fetchAllRows<{ invoice_number: string | null }>((from, to) =>
      supabase.from('invoices').select('invoice_number').order('id').range(from, to)
    )
    const id = crypto.randomUUID()
    const { data, error } = await supabase.from('invoices').insert({
      ...base, id, business_id: userId,
      invoice_number: nextInvoiceNumber(numbers.map(n => n.invoice_number)),
    }).select('*, parties(name)').single()
    if (error) throw error
    invoice = data as unknown as Invoice

    if (params.lines.length > 0) {
      const { error: lineError } = await supabase.from('invoice_items').insert(params.lines.map(l => ({
        id: crypto.randomUUID(),
        invoice_id: id,
        inventory_item_id: l.inventory_item_id ?? null,
        description: l.description.trim(),
        quantity: l.quantity,
        unit_price_minor: l.unit_price_minor,
        total_minor: Math.round(l.quantity * l.unit_price_minor),
      })))
      if (lineError) {
        await supabase.from('invoices').update({ deleted_at: nowIso() }).eq('id', id)
        throw lineError
      }
    }
  }

  if (params.isPaidNow) {
    try {
      return await markInvoicePaid(invoice)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      throw new Error(`Invoice ${invoice.invoice_number} was saved as unpaid, but recording the payment failed: ${msg}`)
    }
  }
  return invoice
}

/** Record the outstanding amount as an invoice payment (cash in) and mark the invoice paid. */
export async function markInvoicePaid(invoice: Invoice): Promise<Invoice> {
  const outstanding = invoice.total_minor - (invoice.paid_amount_minor ?? 0)
  const payment = outstanding > 0
    ? await addTransaction({
        direction: 'money_in',
        amountMinor: outstanding,
        partyId: invoice.party_id,
        invoiceId: invoice.id,
        category: CATEGORY.INVOICE_PAYMENT,
        note: `Payment for ${invoice.invoice_number}`,
      })
    : null
  const updated: Invoice = { ...invoice, status: 'paid', paid_amount_minor: invoice.total_minor, updated_at: nowIso() }

  if (isDemoMode()) {
    const store = getDemoStore()
    const stored = store.invoices.find(i => i.id === invoice.id)
    if (stored) Object.assign(stored, { status: 'paid', paid_amount_minor: invoice.total_minor, updated_at: updated.updated_at })
    saveDemoStore(store)
    return updated
  }

  const { error } = await createClient().from('invoices')
    .update({ status: 'paid', paid_amount_minor: invoice.total_minor, updated_at: updated.updated_at })
    .eq('id', invoice.id)
  if (error) {
    if (payment) await deleteTransaction(payment)
    throw error
  }
  return updated
}

/** Undo a payment: remove the invoice's payment entries (cash out of the drawer again) and mark it unpaid. */
export async function markInvoiceUnpaid(invoice: Invoice): Promise<Invoice> {
  const updated: Invoice = { ...invoice, status: 'unpaid', paid_amount_minor: 0, updated_at: nowIso() }

  if (isDemoMode()) {
    const store = getDemoStore()
    for (const t of store.transactions) {
      if (t.invoice_id === invoice.id && t.category === CATEGORY.INVOICE_PAYMENT && !t.deleted_at) t.deleted_at = nowIso()
    }
    const stored = store.invoices.find(i => i.id === invoice.id)
    if (stored) Object.assign(stored, { status: 'unpaid', paid_amount_minor: 0, updated_at: updated.updated_at })
    saveDemoStore(store)
    return updated
  }

  const supabase = createClient()
  const { error: txnError } = await supabase.from('transactions')
    .update({ deleted_at: nowIso() })
    .eq('invoice_id', invoice.id)
    .eq('category', CATEGORY.INVOICE_PAYMENT)
    .is('deleted_at', null)
  if (txnError) throw txnError
  const { error } = await supabase.from('invoices')
    .update({ status: 'unpaid', paid_amount_minor: 0, updated_at: updated.updated_at })
    .eq('id', invoice.id)
  if (error) throw error
  return updated
}

// ─────────────────────────────────────────────────────────────
// RECONCILIATIONS
// ─────────────────────────────────────────────────────────────

export async function getReconciliations(): Promise<Reconciliation[]> {
  if (isDemoMode()) return []
  const { data, error } = await createClient()
    .from('reconciliations').select('*').order('occurred_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as unknown as Reconciliation[]
}

/** Save a cash count. Any difference from the expected cash is booked as a cash adjustment. */
export async function createReconciliation(params: {
  countedCashMinor: number
  bankBalanceMinor?: number | null
  expectedCashMinor: number
  note?: string | null
  occurredAt?: string
}): Promise<Reconciliation> {
  const now = params.occurredAt ?? nowIso()
  const discrepancy = params.countedCashMinor - params.expectedCashMinor
  const id = crypto.randomUUID()
  const rec = {
    id,
    occurred_at: now,
    counted_cash_minor: params.countedCashMinor,
    bank_balance_minor: params.bankBalanceMinor ?? null,
    expected_cash_minor: params.expectedCashMinor,
    discrepancy_minor: discrepancy,
    note: params.note ?? null,
    adjustment_txn_id: null as string | null,
    branch_id: null,
    created_at: now,
    updated_at: now,
  }

  const adjust = () => addTransaction({
    direction: discrepancy > 0 ? 'money_in' : 'money_out',
    amountMinor: Math.abs(discrepancy),
    category: CATEGORY.CASH_ADJUSTMENT,
    note: `Reconciliation adjustment${params.note ? ': ' + params.note : ''}`,
    isAdjustment: true,
    occurredAt: now,
  })

  if (isDemoMode()) {
    if (discrepancy !== 0) rec.adjustment_txn_id = (await adjust()).id
    return { ...rec, business_id: DEMO_BUSINESS_ID } as Reconciliation
  }

  const userId = await requireUserId()
  const supabase = createClient()
  const { data, error } = await supabase.from('reconciliations').insert({ ...rec, business_id: userId }).select().single()
  if (error) throw error
  if (discrepancy !== 0) {
    const txn = await adjust()
    const { error: linkError } = await supabase.from('reconciliations').update({ adjustment_txn_id: txn.id }).eq('id', id)
    if (linkError) throw linkError
    return { ...(data as unknown as Reconciliation), adjustment_txn_id: txn.id }
  }
  return data as unknown as Reconciliation
}

// ─────────────────────────────────────────────────────────────
// REPORTS
// ─────────────────────────────────────────────────────────────

/** Profit & loss and cash flow for a period. Throws on failure, so errors aren't shown as zeros. */
export async function getReportData(start: Date, end: Date): Promise<ReportData> {
  if (isDemoMode()) {
    const { parties, invoices, business } = getDemoStore()
    const inRange = liveDemoTxns().filter(t => {
      const d = new Date(t.occurred_at)
      return d >= start && d <= end
    })
    return computeReport(inRange, parties.filter(p => !p.settled_at), invoices.filter(i => !i.deleted_at), business?.tax_rate_pct ?? 0)
  }

  const userId = await requireUserId()
  const supabase = createClient()
  const [txns, partyRes, invRes, bizRes] = await Promise.all([
    fetchAllRows<LedgerEntry>((from, to) =>
      supabase.from('transactions').select(LEDGER_COLUMNS)
        .is('deleted_at', null)
        .gte('occurred_at', start.toISOString())
        .lte('occurred_at', end.toISOString())
        .order('id')
        .range(from, to)
    ),
    supabase.from('parties').select('balance_minor').is('settled_at', null),
    supabase.from('invoices').select('total_minor, paid_amount_minor').is('deleted_at', null),
    supabase.from('businesses').select('tax_rate_pct').eq('id', userId).maybeSingle(),
  ])
  for (const res of [partyRes, invRes, bizRes]) if (res.error) throw res.error

  return computeReport(
    txns,
    (partyRes.data ?? []) as { balance_minor: number }[],
    (invRes.data ?? []) as { total_minor: number; paid_amount_minor: number }[],
    (bizRes.data as { tax_rate_pct: number } | null)?.tax_rate_pct ?? 0
  )
}
