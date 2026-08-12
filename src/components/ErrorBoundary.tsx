import React from 'react';
import { BrandLockup } from './Logo';

interface State {
  error: Error | null;
}

/**
 * A render crash must never leave a blank screen on a ledger the user cannot
 * otherwise reach — the recovery path always offers a data export first.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('THE CARD crashed:', error, info.componentStack);
  }

  private exportRaw = async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('the-card', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const doc = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction('kv', 'readonly');
      const q = tx.objectStore('kv').get('app-data');
      q.onsuccess = () => resolve(q.result);
      q.onerror = () => reject(q.error);
    });
    const blob = new Blob([JSON.stringify({ app: 'THE CARD', format: 1, data: doc })], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'the-card-recovery.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="lock-screen">
        <BrandLockup />
        <h2 style={{ textAlign: 'center', marginTop: 20 }}>Something went wrong</h2>
        <p className="muted small" style={{ textAlign: 'center' }}>
          Your data is still saved on this device. Export a copy before reloading if you want to be certain.
        </p>
        <pre
          className="panel tiny dim"
          style={{ whiteSpace: 'pre-wrap', overflowX: 'auto', marginTop: 8 }}
        >
          {this.state.error.message}
        </pre>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button className="btn" onClick={() => void this.exportRaw()}>
            Export data
          </button>
          <button className="btn btn--primary" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}
