/**
 * Print one part of the app (the browser's "Save as PDF" works from the same dialog).
 * Sets body[data-print] so the print stylesheet hides everything else, and prints in
 * the light theme so dark mode doesn't waste ink. Both are restored after printing.
 */
export type PrintSection = 'invoice' | 'statement' | 'report'

export function printSection(section: PrintSection): void {
  const html = document.documentElement
  const body = document.body
  const wasDark = html.classList.contains('dark')

  body.dataset.print = section
  if (wasDark) {
    html.classList.remove('dark')
    html.classList.add('light')
  }

  const restore = () => {
    delete body.dataset.print
    if (wasDark) {
      html.classList.add('dark')
      html.classList.remove('light')
    }
    window.removeEventListener('afterprint', restore)
  }
  window.addEventListener('afterprint', restore)
  window.print()
}
