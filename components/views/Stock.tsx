'use client'

import { useEffect, useState } from 'react'
import { Package, PencilLine, Plus, Search } from 'lucide-react'
import { useStockViewModel } from '@/lib/viewmodels/useStock'
import { formatMoney } from '@/lib/format'
import type { Business, InventoryItem } from '@/lib/types'
import { Spinner } from '@/components/ui/Spinner'
import { LoadError } from '@/components/ui/LoadError'
import { RowMenu } from '@/components/ui/RowMenu'
import { AddItemModal } from '@/components/modals/AddItemModal'
import { EditStockModal } from '@/components/modals/EditStockModal'

export function Stock({ business, initialSearch }: { business: Business | null; initialSearch?: string | null }) {
  const currency = business?.currency ?? 'NPR'
  const minorToDisplay = (minor: number) => formatMoney(minor, currency)
  const [showAddItem, setShowAddItem] = useState(false)
  const [editing, setEditing] = useState<InventoryItem | null>(null)
  const { items, loading, error, reload, search, setSearch, filterLow, setFilterLow, filtered, totalValue, lowCount, outCount, handleItemAdded } = useStockViewModel()

  // Opened from global search: show that item
  useEffect(() => {
    if (initialSearch) { setFilterLow(false); setSearch(initialSearch) }
  }, [initialSearch]) // eslint-disable-line react-hooks/exhaustive-deps

  const stockStatus = (item: InventoryItem) => {
    if (item.current_quantity <= 0) return 'Out of stock'
    if (item.current_quantity <= item.low_stock_threshold) return 'Low stock'
    return 'Healthy'
  }

  if (loading) return <div className="page-content"><Spinner /></div>
  // Nothing loaded yet: don't render "0 items worth NPR 0" as if it were true
  if (error && items.length === 0) return <div className="page-content"><LoadError onRetry={reload} /></div>

  return (
    <div className="page-content">
      {error && <LoadError onRetry={reload} />}
      <div className="page-title-row">
        <div>
          <span className="eyebrow">Know what is moving</span>
          <h1>Stock<span className="title-dot">.</span></h1>
          <p className="page-subtitle">{items.length} items in your inventory, worth {minorToDisplay(totalValue)} at cost.</p>
        </div>
        <button className="primary-button" onClick={() => setShowAddItem(true)}>
          <Plus size={17} /> Add item
        </button>
      </div>

      <div className="stock-summary">
        <div><span>Stock value (at cost)</span><strong>{minorToDisplay(totalValue)}</strong></div>
        <div><span>Items</span><strong>{items.length}</strong></div>
        <div><span>Low stock alerts</span><strong className="amber-text">{lowCount}</strong></div>
        <div><span>Out of stock</span><strong className="negative">{outCount}</strong></div>
      </div>

      <div className="card stock-card">
        <div className="stock-toolbar">
          <div className="small-search">
            <Search size={15} />
            <input placeholder="Search inventory" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="stock-filters">
            <button className={`filter-chip ${!filterLow ? 'active' : ''}`} onClick={() => setFilterLow(false)}>All items</button>
            <button className={`filter-chip ${filterLow ? 'active' : ''}`} onClick={() => setFilterLow(true)}>Low stock</button>
          </div>
        </div>
        <div className="stock-table">
          <div className="stock-row stock-head">
            <span>Item</span><span>Current stock</span><span>Cost price</span><span>Sale price</span><span>Value at cost</span><span>Status</span><span />
          </div>
          {filtered.length === 0 && (
            <div style={{ padding: '32px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <p style={{ margin: 0, color: 'var(--text-subtle)', fontStyle: 'italic', fontSize: '13px' }}>
                {search ? `No items match "${search}"` : filterLow ? 'No low-stock items.' : 'No items yet. Add your first inventory item.'}
              </p>
              {!search && !filterLow && (
                <button className="secondary-button" onClick={() => setShowAddItem(true)} style={{ fontSize: '12px', padding: '7px 11px' }}>
                  <Plus size={14} /> Add first item
                </button>
              )}
            </div>
          )}
          {filtered.map(item => {
            const status = stockStatus(item)
            const valuation = item.current_quantity * item.cost_price_minor
            return (
              <div className="stock-row" key={item.id}>
                <div className="stock-item">
                  <span className="item-icon"><Package size={16} /></span>
                  <strong>{item.name}</strong>
                </div>
                <span><strong>{item.current_quantity}</strong> <small>{item.unit}</small></span>
                <span>{minorToDisplay(item.cost_price_minor)}</span>
                <span>{minorToDisplay(item.sale_price_minor)}</span>
                <strong>{minorToDisplay(valuation)}</strong>
                <span className={`stock-status ${status === 'Healthy' ? 'healthy' : status === 'Low stock' ? 'low' : 'critical'}`}>
                  <i />{status}
                </span>
                <RowMenu
                  label={`Actions for ${item.name}`}
                  items={[{ label: 'Update stock & prices', icon: <PencilLine size={15} />, onSelect: () => setEditing(item) }]}
                />
              </div>
            )
          })}
        </div>
      </div>

      {editing && (
        <EditStockModal item={editing} close={() => setEditing(null)} onSaved={reload} currency={currency} />
      )}

      {showAddItem && (
        <AddItemModal
          close={() => setShowAddItem(false)}
          onSaved={handleItemAdded}
          currency={currency}
        />
      )}
    </div>
  )
}