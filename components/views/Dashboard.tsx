'use client'

import Image from 'next/image'
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Plus,
  Trash2,
  Truck,
  WalletCards,
} from 'lucide-react'
import { useDashboardViewModel, type ChartRange } from '@/lib/viewmodels/useDashboard'
import { avatarColor, formatCompactMinor, formatMoney, formatOccurred, initials } from '@/lib/format'
import type { Business, Transaction } from '@/lib/types'
import type { ChartData } from '@/lib/queries'
import { Avatar } from '@/components/ui/Avatar'
import { Spinner } from '@/components/ui/Spinner'
import { LoadError } from '@/components/ui/LoadError'
import { RowMenu } from '@/components/ui/RowMenu'
import { useTransactionDelete } from '@/components/ui/useTransactionDelete'
import { InteractiveRupeeCrest } from '@/components/ui/InteractiveRupeeCrest'

const CAT_COLORS = ['#2d6b4d', '#4a9a72', '#c67462', '#e8a06e', '#8b9e8a']

function RangeToggle({ range, onRange }: { range: ChartRange; onRange: (r: ChartRange) => void }) {
  return (
    <div className="range-toggle" role="group" aria-label="Chart period">
      {([7, 30] as ChartRange[]).map(r => (
        <button key={r} type="button" className={range === r ? 'active' : ''} aria-pressed={range === r} onClick={() => onRange(r)}>
          {r} days
        </button>
      ))}
    </div>
  )
}

function CashPulse({ daily, range, onRange, currency }: { daily: ChartData['daily']; range: ChartRange; onRange: (r: ChartRange) => void; currency: string }) {
  const W = 96
  const H = 104

  const maxVal = Math.max(...daily.flatMap(d => [d.inflow, d.outflow]), 1)
  const step = W / (daily.length - 1 || 1)
  const toY = (v: number) => H - (v / maxVal) * (H - 4) - 2
  const inflowPts = daily.map((d, i) => `${i * step},${toY(d.inflow)}`).join(' ')
  const outflowPts = daily.map((d, i) => `${i * step},${toY(d.outflow)}`).join(' ')
  const net = daily.reduce((s, d) => s + d.inflow - d.outflow, 0)

  // 7 days: every weekday; 30 days: day of month roughly weekly, then "Today"
  const labelAt = (idx: number) => {
    const d = daily[idx]
    if (!d) return ''
    if (idx === daily.length - 1) return 'Today'
    const date = new Date(`${d.date}T00:00:00`)
    return range === 7 ? date.toLocaleDateString('en-IN', { weekday: 'short' }) : String(date.getDate())
  }
  const xIdx = range === 7 ? daily.map((_, i) => i) : [0, 7, 14, 21, daily.length - 1]

  return (
    <div className="card pulse-chart">
      <div className="card-heading">
        <div><span className="eyebrow">Cash pulse</span><h3>Cash in &amp; out</h3></div>
        <RangeToggle range={range} onRange={onRange} />
      </div>
      <div className="chart-legend">
        <span><i className="legend-in" /> Cash in</span>
        <span><i className="legend-out" /> Cash out</span>
        <span className={`chart-total ${net >= 0 ? 'positive' : 'negative'}`}>
          Net {net < 0 ? '−' : '+'} {formatMoney(net, currency)}
        </span>
      </div>
      <div className="line-chart">
        <div className="chart-y"><span>{formatCompactMinor(maxVal)}</span><span>{formatCompactMinor(maxVal / 2)}</span><span>0</span></div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Cash in and out over the last ${range} days`}>
          <defs>
            <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#2d6b4d" stopOpacity=".2" />
              <stop offset="1" stopColor="#2d6b4d" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={`0,${H} ${inflowPts} ${W},${H}`} fill="url(#area)" />
          <polyline points={inflowPts} fill="none" stroke="#2d6b4d" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
          <polyline points={outflowPts} fill="none" stroke="#c67462" strokeWidth="1.2" strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className="chart-x">
        {xIdx.map(i => <span key={i}>{labelAt(i)}</span>)}
      </div>
    </div>
  )
}

function EmptyDonut() {
  return (
    <svg viewBox="0 0 100 100" width="110" height="110" aria-hidden="true">
      <circle cx="50" cy="50" r="36" fill="none" stroke="var(--border-strong)" strokeWidth="14" strokeDasharray="6 4" />
      <circle cx="50" cy="50" r="16" fill="var(--muted)" />
      <circle cx="44" cy="46" r="2.2" fill="var(--text-subtle)" />
      <circle cx="56" cy="46" r="2.2" fill="var(--text-subtle)" />
      <path d="M 43 54 Q 50 60 57 54" fill="none" stroke="var(--text-subtle)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function CategoryChart({ categories, range }: { categories: ChartData['categories']; range: ChartRange }) {
  const total = categories.reduce((s, c) => s + c.total, 0)
  const R = 36, CX = 50, CY = 50
  const circumference = 2 * Math.PI * R
  const GAP = 2

  let offset = 0
  const segments = categories.map((cat, i) => {
    const pct = total > 0 ? cat.total / total : 0
    const dash = Math.max(pct * circumference - GAP, 0)
    const seg = (
      <circle key={cat.name} cx={CX} cy={CY} r={R} fill="none" stroke={CAT_COLORS[i % CAT_COLORS.length]}
        strokeWidth={14} strokeDasharray={`${dash} ${circumference - dash}`} strokeDashoffset={-offset} />
    )
    offset += pct * circumference
    return seg
  })

  // Full figure up to 1 lakh rupees, then compact (1.2L) so it fits inside the donut
  const totalDisplay = total < 1e7 ? (total / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 }) : formatCompactMinor(total)

  return (
    <div className="card category-card">
      <div className="card-heading">
        <div><span className="eyebrow">Expenses · last {range} days</span><h3>Where money goes</h3></div>
      </div>
      <div className="donut-wrap">
        {categories.length === 0 ? (
          <div className="donut-empty">
            <EmptyDonut />
            <p>No expenses in the last {range} days.<br />Add an expense to see the breakdown.</p>
          </div>
        ) : (
          <>
            <div className="donut-figure">
              <svg viewBox="0 0 100 100" width="110" height="110" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
                <circle cx={CX} cy={CY} r={R} fill="none" stroke="var(--muted)" strokeWidth={14} />
                {segments}
              </svg>
              <div className="donut-center">
                <strong>{totalDisplay}</strong>
                <span>spent</span>
              </div>
            </div>
            <div className="category-list">
              {categories.map((cat, i) => (
                <div key={cat.name}>
                  <i style={{ background: CAT_COLORS[i % CAT_COLORS.length] }} />
                  <span>{cat.name}</span>
                  <b>{total > 0 ? Math.round((cat.total / total) * 100) : 0}%</b>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Sign, colour and subtitle for a ledger row. Credit entries aren't cash, so they get their own look. */
export function describeTxn(t: Transaction) {
  const isIn = t.direction === 'money_in'
  if (t.is_credit) {
    return { sign: isIn ? '+' : '−', tone: 'credit', subtitle: isIn ? 'On credit (udhaar)' : 'Bought on credit' }
  }
  return { sign: isIn ? '+' : '−', tone: isIn ? 'in' : 'out', subtitle: isIn ? 'Money in' : 'Money out' }
}

function ActivityTable({
  transactions, currency, hasMore, showAll, setShowAll, onDelete,
}: {
  transactions: Transaction[]
  currency: string
  hasMore: boolean
  showAll: boolean
  setShowAll: (v: boolean) => void
  onDelete: (t: Transaction) => void
}) {
  return (
    <div className="card activity-card">
      <div className="card-heading">
        <div><span className="eyebrow">Live ledger</span><h3>Recent activity</h3></div>
        {(hasMore || showAll) && (
          <button className="text-button" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show less' : 'Show more'} <ChevronRight size={15} className={showAll ? 'rotate-up' : ''} />
          </button>
        )}
      </div>
      <div className="activity-table">
        <div className="table-row table-head">
          <span>Transaction</span><span>Category</span><span>Time</span><span className="align-right">Amount</span><span />
        </div>
        {transactions.length === 0 && (
          <div className="table-row table-empty">
            <span>No transactions yet. Add your first entry with the button above.</span>
          </div>
        )}
        {transactions.map(item => {
          const name = item.parties?.name ?? item.note ?? 'Manual entry'
          const { sign, tone, subtitle } = describeTxn(item)
          return (
            <div className="table-row" key={item.id}>
              <div className="transaction-name">
                <Avatar initials={initials(name)} color={avatarColor(name)} />
                <div>
                  <strong>{name}</strong>
                  <small>{subtitle}{item.parties?.name && item.note ? ` · ${item.note}` : ''}</small>
                </div>
              </div>
              <span className="muted-text">{item.category ?? '—'}</span>
              <span className="muted-text">{formatOccurred(item.occurred_at)}</span>
              <strong className={`amount ${tone}`}>{sign} {formatMoney(item.amount_minor, currency)}</strong>
              <RowMenu
                label={`Actions for ${name}`}
                items={[{
                  label: 'Delete entry',
                  icon: <Trash2 size={15} />,
                  danger: true,
                  disabled: !!item.invoice_id,
                  hint: item.invoice_id ? 'Mark the invoice unpaid instead' : 'You can undo this',
                  onSelect: () => onDelete(item),
                }]}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function Dashboard({
  onAdd,
  onReconcile,
  onNavigate,
  business,
}: {
  onAdd: () => void
  onReconcile?: () => void
  onNavigate?: (key: string) => void
  business: Business | null
}) {
  const currency = business?.currency ?? 'NPR'
  const { kpis, transactions, hasMore, showAll, setShowAll, chartData, range, setRange, loading, error, reload } = useDashboardViewModel(currency)
  const { remove, element: undoToast } = useTransactionDelete(currency)
  const money = (minor: number) => formatMoney(minor, currency)

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const h = new Date().getHours()
  const greeting = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'

  const lowCashThreshold = business?.low_cash_threshold_minor ?? 500000
  // Only warn about real numbers, not the 0 we'd have if the KPIs failed to load
  const isLowCash = kpis !== null && kpis.cashInHand < lowCashThreshold && business?.notify_low_cash !== false
  const showDebtors = kpis !== null && kpis.activeDebtors > 0 && business?.notify_payment_due !== false

  return (
    <div className="page-content">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">{today}</span>
          <h1>{greeting}<span className="title-dot">.</span></h1>
          <p className="page-subtitle">Here is what is happening in your business today.</p>
        </div>
        <div className="title-actions">
          <button className="secondary-button" onClick={onReconcile}><Activity size={16} /> Count cash</button>
          <button className="primary-button" onClick={onAdd}><Plus size={17} /> Add transaction</button>
        </div>
      </div>

      {(showDebtors || isLowCash) && (
        <div className="alert-row">
          {showDebtors && (
            <div className="alert-banner warning">
              <WalletCards size={17} />
              <span><strong>{kpis!.activeDebtors} {kpis!.activeDebtors === 1 ? 'customer owes' : 'customers owe'}</strong> you {money(kpis!.udhaar)}</span>
              <button onClick={() => onNavigate?.('Khata')}>View Khata</button>
            </div>
          )}
          {isLowCash && (
            <div className="alert-banner negative">
              <AlertTriangle size={17} />
              <span>Cash in drawer is low: <strong>{kpis!.cashInHand < 0 ? '− ' : ''}{money(kpis!.cashInHand)}</strong></span>
              <button onClick={onReconcile}>Count cash</button>
            </div>
          )}
        </div>
      )}

      {error && <LoadError onRetry={reload} />}

      {loading ? <Spinner /> : !kpis ? null : (
        <>
          <section className="hero-grid">
            <div className="cash-hero">
              <div className="cash-hero-bg-wrap" aria-hidden="true">
                <Image src="/himalaya.jpg" alt="" fill priority sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 450px" className="cash-hero-bg-img" />
                <div className="cash-hero-overlay" />
              </div>
              <div className="hero-top">
                <div>
                  <span className="hero-eyebrow">Cash in hand</span>
                  <h2>{kpis.cashInHand < 0 ? '− ' : ''}{money(kpis.cashInHand)}</h2>
                  <div className="hero-change">Cash entries only · udhaar isn&apos;t cash</div>
                </div>
                <InteractiveRupeeCrest />
              </div>
              <div className="hero-footer">
                <span>Does the drawer match? Count it to correct any difference.</span>
                <button className="hero-action" onClick={onReconcile}>Count cash <ChevronRight size={14} /></button>
              </div>
            </div>

            <div className="kpi-grid">
              <div className="mini-kpi">
                <div className="kpi-icon kpi-green"><ArrowDownLeft size={17} /></div>
                <span>Sales today</span>
                <strong>{money(kpis.salesToday)}</strong>
                <small className="positive">Cash and credit</small>
              </div>
              <div className="mini-kpi">
                <div className="kpi-icon kpi-red"><ArrowUpRight size={17} /></div>
                <span>Expenses today</span>
                <strong>{money(kpis.expensesToday)}</strong>
                <small className="negative">Money out</small>
              </div>
              <button className="mini-kpi mini-kpi-link" onClick={() => onNavigate?.('Khata')}>
                <div className="kpi-icon kpi-amber"><WalletCards size={17} /></div>
                <span>To collect</span>
                <strong>{money(kpis.udhaar)}</strong>
                <small className="amber-text">{kpis.activeDebtors} {kpis.activeDebtors === 1 ? 'customer' : 'customers'}</small>
              </button>
              <button className="mini-kpi mini-kpi-link" onClick={() => onNavigate?.('Khata')}>
                <div className="kpi-icon kpi-ink"><Truck size={17} /></div>
                <span>To pay</span>
                <strong>{money(kpis.toPay)}</strong>
                <small className="muted-text">{kpis.activeCreditors} {kpis.activeCreditors === 1 ? 'supplier' : 'suppliers'}</small>
              </button>
            </div>
          </section>

          <section className="charts-grid">
            <CashPulse daily={chartData?.daily ?? []} range={range} onRange={setRange} currency={currency} />
            <CategoryChart categories={chartData?.categories ?? []} range={range} />
          </section>

          <ActivityTable
            transactions={transactions}
            currency={currency}
            hasMore={hasMore}
            showAll={showAll}
            setShowAll={setShowAll}
            onDelete={remove}
          />
        </>
      )}
      {undoToast}
    </div>
  )
}
