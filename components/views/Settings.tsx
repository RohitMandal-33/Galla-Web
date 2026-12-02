'use client'

import { Bell, Store, UserRound, Pen, GitBranch, Users, Plus, CheckCircle2, Shield, Moon, Sun, Monitor, Check } from 'lucide-react'
import { useState } from 'react'
import { useSupabase } from '@/lib/supabase-provider'
import { useTheme, type Theme } from '@/lib/theme-provider'
import { useSettingsViewModel } from '@/lib/viewmodels/useSettings'
import type { Business } from '@/lib/types'

type SettingsTab = 'profile' | 'appearance' | 'notifications' | 'branches' | 'staff' | 'account'

export function Settings({
  business,
  onBusinessUpdate,
}: {
  business: Business | null
  onBusinessUpdate: (b: Business) => void
}) {
  const { user, signOut } = useSupabase()
  const { theme, resolvedTheme, setTheme } = useTheme()
  const {
    name, setName,
    currency, setCurrency,
    taxRate, setTaxRate,
    locale, setLocale,
    lowCashThreshold, setLowCashThreshold,
    notifyPaymentDue, setNotifyPaymentDue,
    notifyLowCash, setNotifyLowCash,
    notifyLowStock, setNotifyLowStock,
    saving, saved, save,
    branches, staff,
    addBranch, addStaff,
  } = useSettingsViewModel(business, onBusinessUpdate)

  const [tab, setTab] = useState<SettingsTab>('profile')

  // Branch creation modal state
  const [showAddBranch, setShowAddBranch] = useState(false)
  const [newBranchName, setNewBranchName] = useState('')
  const [newBranchAddress, setNewBranchAddress] = useState('')
  const [newBranchPhone, setNewBranchPhone] = useState('')
  const [addingBranch, setAddingBranch] = useState(false)

  // Staff creation modal state
  const [showAddStaff, setShowAddStaff] = useState(false)
  const [newStaffName, setNewStaffName] = useState('')
  const [newStaffPhone, setNewStaffPhone] = useState('')
  const [newStaffRole, setNewStaffRole] = useState<'owner' | 'manager' | 'staff'>('staff')
  const [addingStaff, setAddingStaff] = useState(false)

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newBranchName.trim()) return
    setAddingBranch(true)
    try {
      await addBranch({
        name: newBranchName.trim(),
        address: newBranchAddress.trim() || null,
        phone: newBranchPhone.trim() || null,
      })
      setNewBranchName('')
      setNewBranchAddress('')
      setNewBranchPhone('')
      setShowAddBranch(false)
    } finally {
      setAddingBranch(false)
    }
  }

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newStaffName.trim()) return
    setAddingStaff(true)
    try {
      await addStaff({
        name: newStaffName.trim(),
        phone: newStaffPhone.trim() || null,
        role: newStaffRole,
      })
      setNewStaffName('')
      setNewStaffPhone('')
      setNewStaffRole('staff')
      setShowAddStaff(false)
    } finally {
      setAddingStaff(false)
    }
  }

  return (
    <div className="page-content">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">Make it yours</span>
          <h1>Settings<span className="title-dot">.</span></h1>
          <p className="page-subtitle">Configure business settings, alerts, branches &amp; staff.</p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="settings-nav card">
          <button
            className={tab === 'profile' ? 'active' : ''}
            onClick={() => setTab('profile')}
          >
            <Store size={17} /> Business profile
          </button>
          <button
            className={tab === 'appearance' ? 'active' : ''}
            onClick={() => setTab('appearance')}
          >
            <Moon size={17} /> Appearance &amp; theme
          </button>
          <button
            className={tab === 'notifications' ? 'active' : ''}
            onClick={() => setTab('notifications')}
          >
            <Bell size={17} /> Notifications
          </button>
          <button
            className={tab === 'branches' ? 'active' : ''}
            onClick={() => setTab('branches')}
          >
            <GitBranch size={17} /> Branches ({branches.length})
          </button>
          <button
            className={tab === 'staff' ? 'active' : ''}
            onClick={() => setTab('staff')}
          >
            <Users size={17} /> Staff &amp; Team ({staff.length})
          </button>
          <button
            className={tab === 'account' ? 'active' : ''}
            onClick={() => setTab('account')}
          >
            <UserRound size={17} /> Account &amp; session
          </button>
        </div>

        {tab === 'profile' && (
          <div className="card settings-card">
            <span className="eyebrow">Business profile</span>
            <h3>Shop details &amp; preferences</h3>
            <div className="settings-form">
              <label>
                Store / Business name
                <div style={{ position: 'relative', marginTop: '6px' }}>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="e.g. Shree Ganesh Kirana Store"
                    style={{ paddingRight: '32px', width: '100%' }}
                  />
                  <Pen size={14} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', opacity: 0.4, pointerEvents: 'none' }} />
                </div>
              </label>

              <label>Email
                <input value={user?.email ?? ''} disabled style={{ opacity: 0.6 }} />
              </label>

              <label>Currency
                <select value={currency} onChange={e => setCurrency(e.target.value)}>
                  <option value="NPR">NPR — Nepalese Rupee</option>
                  <option value="INR">INR — Indian Rupee</option>
                  <option value="USD">USD — US Dollar</option>
                </select>
              </label>

              <label>Language / Locale
                <select value={locale} onChange={e => setLocale(e.target.value)}>
                  <option value="ne">Nepali (नेपाली)</option>
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
              </label>

              <label>Default Tax rate (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={taxRate}
                  onChange={e => setTaxRate(e.target.value)}
                  placeholder="13.00"
                />
              </label>

              <label>Low Cash Alert Threshold ({currency})
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={lowCashThreshold}
                  onChange={e => setLowCashThreshold(e.target.value)}
                  placeholder="5000"
                />
              </label>
            </div>

            <div className="settings-save">
              <span>{saved ? '✓ Saved & synced with mobile!' : 'Changes sync automatically across devices.'}</span>
              <button className="primary-button" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        )}

        {tab === 'appearance' && (
          <div className="card settings-card">
            <span className="eyebrow">Visual Preferences</span>
            <h3>Theme &amp; display mode</h3>
            <p style={{ color: 'inherit', opacity: 0.75, fontSize: '14px', margin: '0 0 24px' }}>
              Choose your preferred interface theme. You can also press <kbd className="popover-kbd" style={{ verticalAlign: 'middle', margin: '0 2px' }}>T</kbd> anywhere to quickly toggle between dark and light mode.
            </p>

            <div className="theme-options-grid">
              {/* Light Mode Card */}
              <div
                className={`theme-option-card ${theme === 'light' ? 'selected' : ''}`}
                onClick={() => setTheme('light')}
                role="button"
                tabIndex={0}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setTheme('light') }}
              >
                <div className="theme-option-header">
                  <div className="theme-option-icon light-icon">
                    <Sun size={20} />
                  </div>
                  <div className="theme-option-info">
                    <strong>Light Mode</strong>
                    <small>Warm ivory &amp; forest green</small>
                  </div>
                  {theme === 'light' && (
                    <span className="theme-check-badge">
                      <Check size={14} /> Active
                    </span>
                  )}
                </div>
                <div className="theme-preview-box light-preview">
                  <div className="preview-top" />
                  <div className="preview-body">
                    <div className="preview-sidebar" />
                    <div className="preview-cards">
                      <div className="preview-card" />
                      <div className="preview-card" />
                    </div>
                  </div>
                </div>
                <p className="theme-option-desc">
                  Optimized for brightly lit shops, daytime sales counters, and outdoor billing.
                </p>
              </div>

              {/* Dark Mode Card */}
              <div
                className={`theme-option-card ${theme === 'dark' ? 'selected' : ''}`}
                onClick={() => setTheme('dark')}
                role="button"
                tabIndex={0}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setTheme('dark') }}
              >
                <div className="theme-option-header">
                  <div className="theme-option-icon dark-icon">
                    <Moon size={20} />
                  </div>
                  <div className="theme-option-info">
                    <strong>Dark Mode</strong>
                    <small>Obsidian slate &amp; emerald</small>
                  </div>
                  {theme === 'dark' && (
                    <span className="theme-check-badge">
                      <Check size={14} /> Active
                    </span>
                  )}
                </div>
                <div className="theme-preview-box dark-preview">
                  <div className="preview-top" />
                  <div className="preview-body">
                    <div className="preview-sidebar" />
                    <div className="preview-cards">
                      <div className="preview-card" />
                      <div className="preview-card" />
                    </div>
                  </div>
                </div>
                <p className="theme-option-desc">
                  Low-light interface reducing eye fatigue during evening reconciliation and late shifts.
                </p>
              </div>

              {/* System Card */}
              <div
                className={`theme-option-card ${theme === 'system' ? 'selected' : ''}`}
                onClick={() => setTheme('system')}
                role="button"
                tabIndex={0}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setTheme('system') }}
              >
                <div className="theme-option-header">
                  <div className="theme-option-icon system-icon">
                    <Monitor size={20} />
                  </div>
                  <div className="theme-option-info">
                    <strong>System Default</strong>
                    <small>Matches OS ({resolvedTheme === 'dark' ? 'currently Dark' : 'currently Light'})</small>
                  </div>
                  {theme === 'system' && (
                    <span className="theme-check-badge">
                      <Check size={14} /> Active
                    </span>
                  )}
                </div>
                <div className="theme-preview-box system-preview">
                  <div className="preview-split-left">
                    <div className="preview-card" />
                  </div>
                  <div className="preview-split-right">
                    <div className="preview-card" />
                  </div>
                </div>
                <p className="theme-option-desc">
                  Automatically adapts whenever your operating system switches between light and dark.
                </p>
              </div>
            </div>

            <div className="settings-save" style={{ marginTop: '28px' }}>
              <span>Theme switches instantly across all screens and remembers your choice.</span>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              >
                {resolvedTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                Quick Switch to {resolvedTheme === 'dark' ? 'Light' : 'Dark'}
              </button>
            </div>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="card settings-card">
            <span className="eyebrow">Alerts &amp; Reminders</span>
            <h3>Automated notifications</h3>
            <p style={{ color: 'var(--text-subtle)', fontSize: '14px', margin: '0 0 24px' }}>
              These rules govern alerts both in Galla Web and push notifications on your mobile device.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px', background: 'var(--surface-sunken)', borderRadius: '8px' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: '14px', color: 'var(--foreground)' }}>Udhaar &amp; Payment Due Reminders</strong>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Alert when customer debts are overdue or require scheduled WhatsApp follow-ups.</span>
                </div>
                <input
                  type="checkbox"
                  checked={notifyPaymentDue}
                  onChange={e => setNotifyPaymentDue(e.target.checked)}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px', background: 'var(--surface-sunken)', borderRadius: '8px' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: '14px', color: 'var(--foreground)' }}>Low Cash Drawer Warning</strong>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Trigger alert when cash in hand falls below {currency} {lowCashThreshold || '0'}.</span>
                </div>
                <input
                  type="checkbox"
                  checked={notifyLowCash}
                  onChange={e => setNotifyLowCash(e.target.checked)}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px', background: 'var(--surface-sunken)', borderRadius: '8px' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: '14px', color: 'var(--foreground)' }}>Low Stock Warnings</strong>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Notify when inventory item quantities drop below their reorder threshold.</span>
                </div>
                <input
                  type="checkbox"
                  checked={notifyLowStock}
                  onChange={e => setNotifyLowStock(e.target.checked)}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
              </div>
            </div>

            <div className="settings-save">
              <span>{saved ? '✓ Saved & synced with mobile!' : 'Save changes to sync notification rules.'}</span>
              <button className="primary-button" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        )}

        {tab === 'branches' && (
          <div className="card settings-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <span className="eyebrow">Multi-Location</span>
                <h3 style={{ margin: 0 }}>Branches</h3>
              </div>
              <button className="primary-button" onClick={() => setShowAddBranch(true)}>
                <Plus size={15} /> Add Branch
              </button>
            </div>

            {branches.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '36px 0', color: 'var(--text-subtle)' }}>
                <GitBranch size={32} style={{ margin: '0 auto 10px', opacity: 0.5 }} />
                <p style={{ margin: '0 0 6px', fontWeight: 600 }}>Main Store (Default)</p>
                <p style={{ fontSize: '13px', margin: 0 }}>Add branches to track inventory and sales across multiple store locations.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {branches.map(b => (
                  <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px', background: 'var(--surface-alt)', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <strong style={{ fontSize: '14px' }}>{b.name}</strong>
                        {b.is_default && (
                          <span style={{ fontSize: '12px', background: 'var(--positive-bg)', color: 'var(--positive)', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                            Default
                          </span>
                        )}
                      </div>
                      {b.address && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{b.address}</div>}
                      {b.phone && <div style={{ fontSize: '12px', color: 'var(--text-subtle)' }}>{b.phone}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'staff' && (
          <div className="card settings-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <span className="eyebrow">Role-based access</span>
                <h3 style={{ margin: 0 }}>Staff &amp; Team</h3>
              </div>
              <button className="primary-button" onClick={() => setShowAddStaff(true)}>
                <Plus size={15} /> Add Team Member
              </button>
            </div>

            {staff.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '36px 0', color: 'var(--text-subtle)' }}>
                <Users size={32} style={{ margin: '0 auto 10px', opacity: 0.5 }} />
                <p style={{ margin: '0 0 6px', fontWeight: 600 }}>Owner (You)</p>
                <p style={{ fontSize: '13px', margin: 0 }}>Add managers and staff to attribute transactions and control drawer access.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {staff.map(s => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px', background: 'var(--surface-alt)', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <strong style={{ fontSize: '14px' }}>{s.name}</strong>
                        <span style={{
                          fontSize: '12px',
                          textTransform: 'uppercase',
                          fontWeight: 600,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          background: s.role === 'owner' ? '#faedd1' : s.role === 'manager' ? '#e2edf7' : '#eeeae4',
                          color: s.role === 'owner' ? '#916a1b' : s.role === 'manager' ? '#1d5786' : '#555',
                        }}>
                          {s.role}
                        </span>
                      </div>
                      {s.phone && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{s.phone}</div>}
                    </div>
                    <div>
                      <span style={{ fontSize: '12px', color: s.is_active ? 'var(--positive)' : 'var(--text-subtle)', fontWeight: 500 }}>
                        {s.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'account' && (
          <div className="card settings-card">
            <span className="eyebrow">Security &amp; Session</span>
            <h3>Account details</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '20px 0' }}>
              <div className="session-icon"><UserRound size={22} /></div>
              <div>
                <strong style={{ fontSize: '16px' }}>{user?.email}</strong>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                  Authenticated with Supabase. Role: Authenticated Merchant.
                </p>
              </div>
            </div>
            <div className="settings-save">
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--positive)' }}>
                <Shield size={14} /> Encrypted SSL Connection
              </span>
              <button className="secondary-button" onClick={signOut}>
                Sign out of Galla
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Branch Modal */}
      {showAddBranch && (
        <div className="modal-backdrop" onClick={() => setShowAddBranch(false)}>
          <div className="quick-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Add Branch</h2>
              <button className="icon-button" onClick={() => setShowAddBranch(false)}>✕</button>
            </div>
            <form onSubmit={handleSaveBranch}>
              <label>
                Branch Name
                <input
                  required
                  placeholder="e.g. New Road Branch"
                  value={newBranchName}
                  onChange={e => setNewBranchName(e.target.value)}
                />
              </label>
              <label>
                Address (Optional)
                <input
                  placeholder="e.g. New Road, Pokhara"
                  value={newBranchAddress}
                  onChange={e => setNewBranchAddress(e.target.value)}
                />
              </label>
              <label>
                Phone (Optional)
                <input
                  placeholder="e.g. 061-523456"
                  value={newBranchPhone}
                  onChange={e => setNewBranchPhone(e.target.value)}
                />
              </label>
              <button type="submit" disabled={addingBranch} className="primary-button full-button" style={{ marginTop: '16px' }}>
                {addingBranch ? 'Adding...' : 'Create Branch'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Staff Modal */}
      {showAddStaff && (
        <div className="modal-backdrop" onClick={() => setShowAddStaff(false)}>
          <div className="quick-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Add Team Member</h2>
              <button className="icon-button" onClick={() => setShowAddStaff(false)}>✕</button>
            </div>
            <form onSubmit={handleSaveStaff}>
              <label>
                Full Name
                <input
                  required
                  placeholder="e.g. Bikash Thapa"
                  value={newStaffName}
                  onChange={e => setNewStaffName(e.target.value)}
                />
              </label>
              <label>
                Phone Number
                <input
                  placeholder="e.g. 9801234567"
                  value={newStaffPhone}
                  onChange={e => setNewStaffPhone(e.target.value)}
                />
              </label>
              <label>
                Role
                <select
                  value={newStaffRole}
                  onChange={e => setNewStaffRole(e.target.value as 'owner' | 'manager' | 'staff')}
                >
                  <option value="staff">Staff / Cashier</option>
                  <option value="manager">Manager</option>
                  <option value="owner">Co-Owner</option>
                </select>
              </label>
              <button type="submit" disabled={addingStaff} className="primary-button full-button" style={{ marginTop: '16px' }}>
                {addingStaff ? 'Adding...' : 'Add Team Member'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}