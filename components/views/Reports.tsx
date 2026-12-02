'use client'

import { Download, FileText, Sparkles, TrendingDown, TrendingUp, WalletCards } from 'lucide-react'
import { useReportsViewModel, PERIOD_LABELS, type ReportPeriod } from '@/lib/viewmodels/useReports'
import { formatMoney } from '@/lib/format'
import { printSection } from '@/lib/print'
import type { Business } from '@/lib/types'
import { Spinner } from '@/components/ui/Spinner'
import { LoadError } from '@/components/ui/LoadError'

const PERIOD_TABS: { key: ReportPeriod; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: 'month', label: 'This month' },
]

/** One CSV cell: quoted when it contains a comma, quote or newline */
const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

export function Reports({ business }: { business?: Business | null }) {
  const currency = business?.currency ?? 'NPR'
  const taxRate = business?.tax_rate_pct ?? 0
  const { period, setPeriod, data, loading, error, reload, periodLabel } = useReportsViewModel()
  const money = (minor: number) => formatMoney(minor, currency)

  const handleDownloadCSV = () => {
    if (!data) return
    const amount = (minor: number) => (minor / 100).toFixed(2)
    const rows: string[][] = [
      ['Metric', `Amount (${currency})`],
      ['Period', PERIOD_LABELS[period]],
      ['Sales (cash and credit)', amount(data.salesMinor)],
      ['Expenses', amount(data.expensesMinor)],
      ['Net profit', amount(data.profitMinor)],
      ['Cash in', amount(data.cashInMinor)],
      ['Cash out', amount(data.cashOutMinor)],
      ['Net cash flow', amount(data.cashInMinor - data.cashOutMinor)],
      ['Udhaar given', amount(data.udhaarGivenMinor)],
      ['Udhaar collected', amount(data.udhaarCollectedMinor)],
      ['To collect (all customers, now)', amount(data.outstandingReceivableMinor)],
      ['To pay (all suppliers, now)', amount(data.outstandingPayableMinor)],
      [`Estimated VAT (${taxRate}% of sales)`, amount(data.taxMinor)],
      ...data.topCategories.map(c => [`Expense: ${c.name}`, amount(c.total)]),
    ]
    const csv = rows.map(r => r.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `galla-report-${period}-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const profit = data?.profitMinor ?? 0
  const netCash = (data?.cashInMinor ?? 0) - (data?.cashOutMinor ?? 0)

  return (
    <div className="page-content print-area-report">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">A clearer view of growth</span>
          <h1>Reports<span className="title-dot">.</span></h1>
          <p className="page-subtitle">Profit, cash flow and udhaar for the period you choose.</p>
        </div>
        <div className="title-actions no-print">
          <button className="secondary-button" onClick={() => printSection('report')} disabled={!data}>
            <FileText size={15} /> Print / PDF
          </button>
          <button className="primary-button" onClick={handleDownloadCSV} disabled={!data}>
            <Download size={15} /> Download CSV
          </button>
        </div>
      </div>

      <div className="report-controls card no-print">
        <div className="report-tabs" role="tablist" aria-label="Report period">
          {PERIOD_TABS.map(p => (
            <button
              key={p.key}
              role="tab"
              aria-selected={period === p.key}
              className={period === p.key ? 'active' : ''}
              onClick={() => setPeriod(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <span className="report-date">{periodLabel}</span>
      </div>

      {error && <LoadError onRetry={reload} />}
      {loading && !data ? <Spinner /> : data && (
        <>
          <div className="report-grid">
            <div className="card pl-card">
              <div className="card-heading">
                <div>
                  <span className="eyebrow">Profit &amp; loss</span>
                  <h3>{periodLabel}</h3>
                </div>
              </div>

              <div className="pl-rows">
                <div>
                  <span>Sales <small className="muted-text">(cash and credit)</small></span>
                  <strong className="positive">{money(data.salesMinor)}</strong>
                </div>
                <div>
                  <span>Expenses <small className="muted-text">(purchases and running costs)</small></span>
                  <strong className="negative">{money(data.expensesMinor)}</strong>
                </div>
                <div>
                  <span>Udhaar given <small className="muted-text">(sales on credit)</small></span>
                  <strong className="amber-text">{money(data.udhaarGivenMinor)}</strong>
                </div>
                <div>
                  <span>Udhaar collected <small className="muted-text">(repayments)</small></span>
                  <strong className="positive">{money(data.udhaarCollectedMinor)}</strong>
                </div>
                <div>
                  <span>Estimated VAT <small className="muted-text">({taxRate}% of sales)</small></span>
                  <strong className="muted-text">{money(data.taxMinor)}</strong>
                </div>
                <div className="net-row">
                  <span>Net profit</span>
                  <strong className={profit >= 0 ? 'positive' : 'negative'}>
                    {profit < 0 ? '− ' : ''}{money(profit)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="card insight-card">
              <div className="insight-icon"><Sparkles size={18} /></div>
              <span className="eyebrow">Summary</span>
              <h3>{profit >= 0 ? 'Making a profit' : 'Spending more than earning'}</h3>
              <p className="insight-text">
                {profit >= 0
                  ? `You made ${money(profit)} more than you spent ${periodLabel.toLowerCase()}.`
                  : `You spent ${money(profit)} more than you earned ${periodLabel.toLowerCase()}. Check the top expenses below.`}
                {data.outstandingReceivableMinor > 0 && ` Customers still owe you ${money(data.outstandingReceivableMinor)}.`}
              </p>

              <div className="insight-categories">
                <div className="insight-categories-title">Top expenses</div>
                {data.topCategories.length > 0 ? data.topCategories.map(cat => (
                  <div key={cat.name} className="insight-category-row">
                    <span>{cat.name}</span>
                    <strong>{money(cat.total)}</strong>
                  </div>
                )) : (
                  <p className="muted-text">No expenses in this period.</p>
                )}
              </div>
            </div>
          </div>

          <div className="card monthly-card">
            <div className="card-heading">
              <div>
                <span className="eyebrow">Cash flow</span>
                <h3>Money through the drawer</h3>
              </div>
              <span className={`chart-total ${netCash >= 0 ? 'positive' : 'negative'}`}>
                Net {netCash < 0 ? '− ' : '+ '}{money(netCash)}
              </span>
            </div>

            <div className="report-tiles">
              <div className="report-tile">
                <div className="report-tile-label positive"><TrendingUp size={16} /> Cash in</div>
                <strong className="positive">{money(data.cashInMinor)}</strong>
                <small>Cash sales, repayments and invoice payments</small>
              </div>
              <div className="report-tile">
                <div className="report-tile-label negative"><TrendingDown size={16} /> Cash out</div>
                <strong className="negative">{money(data.cashOutMinor)}</strong>
                <small>Expenses and supplier payments made in cash</small>
              </div>
              <div className="report-tile">
                <div className="report-tile-label amber-text"><WalletCards size={16} /> To collect</div>
                <strong className="amber-text">{money(data.outstandingReceivableMinor)}</strong>
                <small>
                  Owed to you by customers now
                  {data.outstandingPayableMinor > 0 && ` · you owe suppliers ${money(data.outstandingPayableMinor)}`}
                </small>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
