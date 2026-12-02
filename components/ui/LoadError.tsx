import { AlertCircle, RotateCw } from 'lucide-react'

/** Shown when a screen's data fails to load, instead of rendering zeros as if they were real. */
export function LoadError({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  return (
    <div className="load-error" role="alert">
      <AlertCircle size={16} />
      <span>{message ?? "Couldn't load your data. Check your connection and try again."}</span>
      {onRetry && (
        <button type="button" className="secondary-button" onClick={onRetry}>
          <RotateCw size={14} /> Retry
        </button>
      )}
    </div>
  )
}
