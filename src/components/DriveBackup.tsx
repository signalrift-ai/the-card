import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useStore } from '../lib/store';
import { importBackup } from '../lib/backup';
import {
  DriveError,
  accountEmail,
  contentHash,
  currentToken,
  downloadBackup,
  driveAvailable,
  googleReady,
  isEmptyLedger,
  listBackups,
  loadGoogle,
  requestToken,
  revokeAccess,
  uploadBackup,
  type DriveBackupFile,
} from '../lib/drive';
import type { AppData } from '../lib/types';
import { friendlyDate, todayISO } from '../lib/util';
import { Sheet, useConfirm, useToast } from './ui';
import { ShareIcon } from './Icons';

/* ── Upload status, shared by every screen ────────────────────────────────── */

export type DriveState = 'idle' | 'uploading' | 'pending' | 'error';

interface DriveStatus {
  state: DriveState;
  message: string | null;
}

let status: DriveStatus = { state: 'idle', message: null };
const listeners = new Set<() => void>();

function setStatus(state: DriveState, message: string | null = null) {
  if (status.state === state && status.message === message) return;
  status = { state, message };
  listeners.forEach((l) => l());
}

export function useDriveStatus(): DriveStatus {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    () => status,
  );
}

/* ── Upload ───────────────────────────────────────────────────────────────── */

type Update = ReturnType<typeof useStore>['update'];

let running: Promise<void> | null = null;
let again = false;

/**
 * Uploads the current ledger if it changed since the last upload. Only one runs
 * at a time; a call made while one is running makes it go round once more, so
 * the newest state always ends up on Drive.
 */
function runUpload(snapshot: () => AppData, update: Update): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      const data = snapshot();
      const drive = data.settings.drive;
      if (!drive.connected || isEmptyLedger(data)) {
        setStatus('idle');
        return;
      }
      const hash = contentHash(data);
      if (hash === drive.lastSyncHash) {
        setStatus('idle');
        continue;
      }
      const token = currentToken();
      if (!token) {
        setStatus('pending');
        return;
      }
      setStatus('uploading');
      try {
        const { folderId, at } = await uploadBackup(token, data, drive.folderId);
        update((d) =>
          d.settings.drive.connected
            ? {
                ...d,
                settings: {
                  ...d.settings,
                  // A Drive upload is a backup, so the reminder stands down too.
                  lastBackupAt: at,
                  backupSnoozedUntil: null,
                  drive: { ...d.settings.drive, folderId, lastSyncAt: at, lastSyncHash: hash },
                },
              }
            : d,
        );
        setStatus('idle');
      } catch (err) {
        if (err instanceof DriveError && err.kind === 'expired') setStatus('pending');
        else setStatus('error', err instanceof Error ? err.message : 'Backup to Google Drive failed.');
        return;
      }
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

const userIsTapping = (): boolean =>
  Boolean((navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive);

/**
 * Mounted once. Uploads a few seconds after each change while Google access is
 * valid. When it has lapsed, the tap that made the change is used to renew it
 * (Google's window flashes and closes); if that is not possible, the change is
 * left pending and Home offers a one-tap "Back up to Drive".
 */
export function DriveAutoBackup() {
  const { data, ready, snapshot, update } = useStore();
  const { connected, email, lastSyncHash } = data.settings.drive;
  /** Set once the user closes Google's window, so it does not reappear on every tap. */
  const declined = useRef(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (connected && driveAvailable()) void loadGoogle().catch(() => undefined);
  }, [connected]);

  useEffect(() => {
    if (!ready || !connected || !driveAvailable()) return;
    if (isEmptyLedger(data) || contentHash(data) === lastSyncHash) {
      if (status.state === 'pending') setStatus('idle');
      return;
    }
    if (currentToken()) {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void runUpload(snapshot, update), 2000);
      return;
    }
    if (!declined.current && googleReady() && userIsTapping()) {
      requestToken('quiet', email).then(
        () => void runUpload(snapshot, update),
        (err: unknown) => {
          if (err instanceof DriveError && err.kind !== 'network' && err.kind !== 'unavailable') declined.current = true;
          setStatus('pending');
        },
      );
      return;
    }
    setStatus('pending');
  }, [data, ready, connected, email, lastSyncHash, snapshot, update]);

  useEffect(() => {
    const onOnline = () => {
      if (currentToken()) void runUpload(snapshot, update);
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [snapshot, update]);

  return null;
}

/* ── Actions behind the buttons ───────────────────────────────────────────── */

/** "21 Dec, 14:32" for an ISO timestamp. */
export function driveWhen(iso: string): string {
  const d = new Date(iso);
  const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(d);
  return `${friendlyDate(todayISO(d))}, ${time}`;
}

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong with Google Drive.');

/**
 * Every action that may need fresh Google access starts with a synchronous
 * `requestToken` inside the tap's handler: the browser only lets Google's window
 * open during a tap.
 */
export function useDrive() {
  const { snapshot, update, replaceAll } = useStore();
  const toast = useToast();
  const confirm = useConfirm();

  const token = (): Promise<string> => {
    const t = currentToken();
    return t ? Promise.resolve(t) : requestToken('quiet', snapshot().settings.drive.email);
  };

  const backupNow = () => {
    if (isEmptyLedger(snapshot())) {
      toast('Nothing to back up yet');
      return;
    }
    token()
      .then(() => runUpload(snapshot, update))
      .then(() => toast(status.state === 'idle' ? 'Backed up to Google Drive' : status.message ?? 'Not backed up yet'))
      .catch((err) => {
        setStatus('pending');
        toast(message(err));
      });
  };

  const restore = async (file: DriveBackupFile) => {
    try {
      const text = await downloadBackup(await token(), file.id);
      const current = snapshot();
      const replace =
        isEmptyLedger(current) ||
        (await confirm({
          title: 'Replace everything?',
          message:
            'Choose Replace to wipe what is here and restore this backup exactly. Cancel to merge instead: keep what is here and only add what is missing.',
          confirmLabel: 'Replace',
          danger: true,
        }));
      const { data: next, result } = await importBackup(text, current, replace ? 'replace' : 'merge');
      // A full restore now matches a file already on Drive: no need to send it straight back.
      replaceAll(
        replace
          ? { ...next, settings: { ...next.settings, drive: { ...next.settings.drive, lastSyncHash: contentHash(next) } } }
          : next,
      );
      toast(`${replace ? 'Restored' : 'Merged'} ${result.transactions} transactions from Google Drive`);
    } catch (err) {
      toast(message(err));
    }
  };

  const connect = () => {
    requestToken('consent', null)
      .then(async (t) => {
        const email = await accountEmail(t);
        update((d) => ({
          ...d,
          settings: {
            ...d.settings,
            // A fresh start: possibly a different account, so forget the old folder.
            drive: { connected: true, email, folderId: null, lastSyncAt: null, lastSyncHash: null },
          },
        }));
        if (isEmptyLedger(snapshot())) {
          // An empty phone with backups on Drive is almost certainly a lost
          // ledger, so offer the newest one before anything else.
          const files = await listBackups(t, null);
          if (files.length > 0) {
            const ok = await confirm({
              title: 'Restore from Google Drive?',
              message: `Your Drive has ${files.length} ${files.length === 1 ? 'backup' : 'backups'}. The newest was saved ${driveWhen(files[0].modifiedTime)}. Restore it to this phone?`,
              confirmLabel: 'Restore',
            });
            if (ok) await restore(files[0]);
            else toast('Google Drive connected');
            return;
          }
          toast('Google Drive connected');
          return;
        }
        await runUpload(snapshot, update);
        toast(status.state === 'idle' ? 'Google Drive connected and backed up' : status.message ?? 'Google Drive connected');
      })
      .catch((err) => toast(message(err)));
  };

  const disconnect = async () => {
    const ok = await confirm({
      title: 'Stop backing up to Google Drive?',
      message: 'Backups already in your Drive are kept. You can connect again at any time.',
      confirmLabel: 'Disconnect',
    });
    if (!ok) return;
    revokeAccess();
    update((d) => ({
      ...d,
      settings: {
        ...d.settings,
        drive: { connected: false, email: null, folderId: null, lastSyncAt: null, lastSyncHash: null },
      },
    }));
    setStatus('idle');
    toast('Disconnected from Google Drive');
  };

  const loadBackups = (): Promise<DriveBackupFile[]> =>
    token().then((t) => listBackups(t, snapshot().settings.drive.folderId));

  return { backupNow, connect, disconnect, restore, loadBackups };
}

/* ── Screens ──────────────────────────────────────────────────────────────── */

/** Home: shown only when changes are waiting for a tap to reach Drive. */
export function DriveBanner() {
  const { data } = useStore();
  const { state, message: detail } = useDriveStatus();
  const { backupNow } = useDrive();
  if (!data.settings.drive.connected || !driveAvailable()) return null;
  if (state !== 'pending' && state !== 'error') return null;
  return (
    <div className="banner banner--info" style={{ marginTop: 14 }} role="status">
      <ShareIcon />
      <div style={{ flex: 1 }}>
        <strong>Not on Google Drive yet</strong>
        <div className="small muted">
          {state === 'error' ? detail : 'Your latest changes need one tap to reach Google Drive.'}
        </div>
        <div className="btn-row" style={{ marginTop: 10 }}>
          <button className="btn btn--primary btn--sm" onClick={backupNow}>
            Back up to Drive
          </button>
        </div>
      </div>
    </div>
  );
}

/** Settings: connect, see what happened last, back up, restore, disconnect. */
export function DriveSection() {
  const { data } = useStore();
  const drive = data.settings.drive;
  const { state, message: detail } = useDriveStatus();
  const { backupNow, connect, disconnect, restore, loadBackups } = useDrive();
  const toast = useToast();
  const [files, setFiles] = useState<DriveBackupFile[] | null>(null);
  const [loading, setLoading] = useState(false);

  // Loaded ahead of the Connect tap, which must open Google's window at once.
  useEffect(() => {
    if (driveAvailable()) void loadGoogle().catch(() => undefined);
  }, []);

  if (!driveAvailable()) return null;

  const openRestore = () => {
    setLoading(true);
    loadBackups()
      .then(setFiles, (err) => toast(message(err)))
      .finally(() => setLoading(false));
  };

  const line = (() => {
    if (state === 'uploading') return 'Saving to Google Drive…';
    if (state === 'pending') return 'Your latest changes are not on Google Drive yet.';
    if (state === 'error') return detail;
    return drive.lastSyncAt ? `Last saved ${driveWhen(drive.lastSyncAt)}.` : 'Nothing saved yet.';
  })();

  return (
    <>
      <div className="section-title">Google Drive</div>
      <div className="stack">
        {drive.connected ? (
          <>
            <div className="panel small">
              <strong>Backing up to {drive.email ?? 'your Google Drive'}</strong>
              <div className="muted">{line}</div>
              <div className="tiny dim" style={{ marginTop: 6 }}>
                Each change is saved by itself, one file per day, in the “THE CARD backups” folder. Google’s access lasts
                about an hour, so after a break a Google window may flash for a moment when you save.
              </div>
            </div>
            <div className="btn-row">
              <button className="btn" onClick={backupNow}>
                Back up now
              </button>
              <button className="btn" onClick={openRestore} disabled={loading}>
                {loading ? 'Loading…' : 'Restore'}
              </button>
            </div>
            <button className="btn btn--ghost" onClick={() => void disconnect()}>
              Disconnect Google Drive
            </button>
          </>
        ) : (
          <>
            <div className="panel small">
              <strong>Back up automatically to Google Drive</strong>
              <div className="muted">
                Every change is saved to a “THE CARD backups” folder in your own Drive, one file per day. The app can only
                see the files it creates there.
              </div>
            </div>
            <button className="btn btn--primary" onClick={connect}>
              Connect Google Drive
            </button>
          </>
        )}
      </div>

      <Sheet open={files !== null} onClose={() => setFiles(null)} title="Restore from Google Drive">
        {files && files.length === 0 && <div className="empty small">No backups in your Google Drive yet.</div>}
        <div className="list">
          {files?.map((f) => (
            <button
              key={f.id}
              className="item"
              onClick={() => {
                setFiles(null);
                void restore(f);
              }}
            >
              <div className="item__body">
                <div className="item__title">{driveWhen(f.modifiedTime)}</div>
                <div className="item__meta">
                  {f.name} · {Math.max(1, Math.round(f.size / 1024))} KB
                </div>
              </div>
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
