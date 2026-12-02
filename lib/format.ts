/**
 * Money for display, lakh-grouped: "NPR 1,25,000" or "NPR 1,250.50".
 * Amounts are minor units (paisa). Paisa are shown only when there are some, unless
 * `decimals` is 'always' (documents like invoices). Returns the absolute value; callers
 * show the sign (+/−) or the meaning ("to collect") themselves.
 */
export function formatMoney(minor: number, currency = 'NPR', decimals: 'auto' | 'always' = 'auto'): string {
  const abs = Math.abs(minor)
  const digits = decimals === 'always' || abs % 100 !== 0 ? 2 : 0
  const amount = (abs / 100).toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return `${currency} ${amount}`
}

/** Kept for existing callers: same as formatMoney with automatic decimals. */
export function minorToDisplay(minor: number, currency = 'NPR'): string {
  return formatMoney(minor, currency)
}

/** "2026-11-26" or a full ISO timestamp → "26 Nov 2026" */
export function formatLongDate(iso: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase()
}

const AVATAR_COLORS = ['blue', 'sand', 'rose', 'green', 'forest']
export function avatarColor(name: string): string {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffffff
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length]
}

export function formatOccurred(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

/**
 * Short amount for chart labels, Nepali/Indian style: 950, 9.7k, 1.2L, 3.4Cr.
 * Takes minor units (paisa), like every amount stored in the app.
 */
export function formatCompactMinor(minor: number): string {
  const rupees = minor / 100
  const abs = Math.abs(rupees)
  const oneDecimal = (n: number) => String(Math.round(n * 10) / 10)
  if (abs >= 1e7) return `${oneDecimal(rupees / 1e7)}Cr`
  if (abs >= 1e5) return `${oneDecimal(rupees / 1e5)}L`
  if (abs >= 1e3) return `${oneDecimal(rupees / 1e3)}k`
  return String(Math.round(rupees))
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}