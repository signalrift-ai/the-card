import { BrandLockup } from '../components/Logo';

/**
 * Shown instead of the app when the saved ledger could not be read. Showing the
 * normal screens here would present an empty ledger as if it were the real one,
 * and anything added to it would be saved over the entries that failed to load.
 */
export function LoadError({ detail, onRetry }: { detail: string; onRetry: () => void }) {
  return (
    <div className="lock-screen" role="alert">
      <BrandLockup />
      <h2 style={{ textAlign: 'center', marginTop: 20 }}>Couldn’t open your saved data</h2>
      <p className="muted small" style={{ textAlign: 'center' }}>
        Your entries have not been changed, and nothing will be saved until they open, so it is
        safe to try again.
      </p>
      <p className="muted small" style={{ textAlign: 'center' }}>
        If it keeps happening, close THE CARD completely (swipe it away) and open it again.
      </p>
      <pre className="panel tiny dim" style={{ whiteSpace: 'pre-wrap', overflowX: 'auto', marginTop: 8 }}>
        {detail}
      </pre>
      <button className="btn btn--primary btn--block" style={{ marginTop: 12 }} onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
