import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { COMMON_CURRENCIES } from '../lib/money';
import { exportCsv, importBackup } from '../lib/backup';
import { BACKUP_DUE_CHANGES, BACKUP_DUE_DAYS, backupStatus } from '../lib/backupReminder';
import { backupDate, useBackupNow } from '../components/BackupReminder';
import { DriveSection } from '../components/DriveBackup';
import { storageEstimate, requestPersistence } from '../lib/db';
import {
  biometricsAvailable,
  hashPin,
  registerBiometric,
  verifyPin,
} from '../lib/lock';
import { notificationsSupported, requestNotificationPermission } from '../lib/reminders';
import { Field, Segmented, Sheet, SwitchRow, useConfirm, useToast } from '../components/ui';
import { CategoryPickerSheet } from '../components/CategoryPickerSheet';
import { BellIcon, FaceIdIcon, LockIcon, TrashIcon } from '../components/Icons';
import type { Settings as SettingsType } from '../lib/types';

const EMOJI_CHOICES = ['🛒', '🍽️', '⛽', '🚕', '🛍️', '🧾', '💊', '🔁', '✈️', '🎬', '🏠', '🎁', '📱', '🐾', '🎓', '☕'];

export function Settings() {
  const { data, views, setSettings, updateCategory, deleteCategory, replaceAll } = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [pinSheet, setPinSheet] = useState(false);
  const [categorySheet, setCategorySheet] = useState(false);
  const [currencySheet, setCurrencySheet] = useState(false);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [biometricsOk, setBiometricsOk] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    notificationsSupported() ? Notification.permission : 'unsupported',
  );

  useEffect(() => {
    void storageEstimate().then(setStorage);
    void biometricsAvailable().then(setBiometricsOk);
  }, []);

  const { lock } = data.settings;
  const usedCurrencies = useMemo(() => {
    const set = new Set(data.settings.currencies);
    for (const t of data.transactions) set.add(t.currency);
    return [...set].sort();
  }, [data.settings.currencies, data.transactions]);

  const doExport = useBackupNow();
  const backup = useMemo(() => backupStatus(data), [data]);

  const doImport = async (file: File) => {
    const text = await file.text();
    const mode = (await confirm({
      title: 'Replace everything?',
      message:
        'Choose Replace to wipe what is here and restore the backup exactly. Cancel and use Merge if you want to keep current data and only add what is missing.',
      confirmLabel: 'Replace',
      danger: true,
    }))
      ? 'replace'
      : 'merge';

    try {
      const { data: next, result } = await importBackup(text, data, mode as 'replace' | 'merge');
      replaceAll(next);
      toast(
        `${mode === 'replace' ? 'Restored' : 'Merged'} ${result.transactions} transactions` +
          (result.photos ? `, ${result.photos} photos` : ''),
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'That file could not be read');
    }
  };

  const wipe = async () => {
    const ok = await confirm({
      title: 'Erase all data?',
      message: 'Every card, transaction, repayment and photo will be deleted from this device. This cannot be undone.',
      confirmLabel: 'Erase everything',
      danger: true,
    });
    if (!ok) return;
    const reallyOk = await confirm({
      title: 'Last chance',
      message: 'Export a backup first if there is anything you want to keep.',
      confirmLabel: 'Yes, erase',
      danger: true,
    });
    if (!reallyOk) return;
    indexedDB.deleteDatabase('the-card');
    window.location.reload();
  };

  const toggleReminders = async (on: boolean) => {
    if (!on) {
      setSettings({ remindersEnabled: false });
      return;
    }
    if (notificationsSupported() && Notification.permission !== 'granted') {
      const perm = await requestNotificationPermission();
      setNotifPermission(perm);
    }
    setSettings({ remindersEnabled: true });
    void requestPersistence();
  };

  const setupBiometrics = async () => {
    const credentialId = await registerBiometric('THE CARD');
    if (credentialId) {
      setSettings({ lock: { ...lock, credentialIdB64: credentialId } });
      toast('Biometric unlock enabled');
    } else {
      toast('Could not set that up on this device');
    }
  };

  const overdueCount = views.filter((v) => v.outstanding > 0).length;

  return (
    <div className="screen">
      <div className="topbar">
        <h1>Settings</h1>
      </div>

      <div className="section-title">Appearance</div>
      <Segmented
        value={data.settings.theme}
        onChange={(theme) => setSettings({ theme: theme as SettingsType['theme'] })}
        options={[
          { value: 'system', label: 'Automatic' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
      />

      <div className="section-title">Money</div>
      <div className="list">
        <div className="switch-row">
          <div className="switch-row__body">
            <div style={{ fontWeight: 550 }}>Default currency</div>
            <div className="small muted">Used for new transactions.</div>
          </div>
          <button className="btn btn--sm" onClick={() => setCurrencySheet(true)}>
            {data.settings.defaultCurrency}
          </button>
        </div>
        <div className="switch-row">
          <div className="switch-row__body">
            <div style={{ fontWeight: 550 }}>Currencies in use</div>
            <div className="small muted">{usedCurrencies.join(' · ')}</div>
          </div>
        </div>
      </div>

      <div className="row-between" style={{ marginTop: 22, marginBottom: 10 }}>
        <div className="section-title" style={{ margin: 0 }}>
          Categories
        </div>
        <button className="btn btn--ghost btn--sm" onClick={() => setCategorySheet(true)}>
          + Add
        </button>
      </div>
      <div className="list">
        {data.categories.map((c) => (
          <CategoryRow
            key={c.id}
            id={c.id}
            name={c.name}
            emoji={c.emoji}
            onRename={(name, emoji) => updateCategory(c.id, { name, emoji })}
            onDelete={async () => {
              const ok = await confirm({
                title: `Delete “${c.name}”?`,
                message: 'Transactions already using it keep the name as a one-off label, so no history is lost.',
                confirmLabel: 'Delete',
                danger: true,
              });
              if (ok) deleteCategory(c.id);
            }}
          />
        ))}
      </div>

      <div className="section-title">Reminders</div>
      <div className="list">
        <SwitchRow
          title="Nudge me about old balances"
          description={
            notifPermission === 'denied'
              ? 'Notifications are blocked for this app in your browser settings — the in-app banner still works.'
              : 'Shows a banner in the app, and sends a notification the first time you open it each day.'
          }
          checked={data.settings.remindersEnabled}
          onChange={(v) => void toggleReminders(v)}
        />
        <div className="switch-row">
          <div className="switch-row__body">
            <div style={{ fontWeight: 550 }}>Flag anything older than</div>
            <div className="small muted">
              {overdueCount} open {overdueCount === 1 ? 'transaction' : 'transactions'} right now.
            </div>
          </div>
          <select
            className="select"
            style={{ width: 110 }}
            value={data.settings.reminderDays}
            onChange={(e) => setSettings({ reminderDays: Number(e.target.value) })}
          >
            {[3, 7, 14, 21, 30, 60].map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="banner banner--info small" style={{ marginTop: 10 }}>
        <BellIcon />
        <div>
          A web app can’t wake itself in the background, so reminders arrive when you open THE CARD rather than at a
          fixed time. The overdue banner on the home screen never depends on permissions.
        </div>
      </div>

      <div className="section-title">Privacy</div>
      <div className="list">
        <SwitchRow
          title="Require a PIN to open"
          description={lock.enabled ? 'A 4–8 digit PIN is set.' : 'Nobody can read your balances without it.'}
          checked={lock.enabled}
          onChange={async (v) => {
            if (v) setPinSheet(true);
            else {
              const ok = await confirm({ title: 'Turn off the app lock?', confirmLabel: 'Turn off' });
              if (ok) setSettings({ lock: { ...lock, enabled: false, credentialIdB64: null } });
            }
          }}
        />
        {lock.enabled && (
          <div className="switch-row">
            <div className="switch-row__body">
              <div style={{ fontWeight: 550 }}>Face ID / Touch ID</div>
              <div className="small muted">
                {!biometricsOk
                  ? 'Not available on this device or browser.'
                  : lock.credentialIdB64
                    ? 'Enabled — your PIN still works as a fallback.'
                    : 'Unlock without typing the PIN.'}
              </div>
            </div>
            {lock.credentialIdB64 ? (
              <button
                className="btn btn--sm"
                onClick={() => setSettings({ lock: { ...lock, credentialIdB64: null } })}
              >
                Remove
              </button>
            ) : (
              <button className="btn btn--sm" disabled={!biometricsOk} onClick={setupBiometrics}>
                <FaceIdIcon size={18} /> Set up
              </button>
            )}
          </div>
        )}
        {lock.enabled && (
          <div className="switch-row">
            <div className="switch-row__body">
              <div style={{ fontWeight: 550 }}>Change PIN</div>
            </div>
            <button className="btn btn--sm" onClick={() => setPinSheet(true)}>
              <LockIcon size={18} /> Change
            </button>
          </div>
        )}
      </div>
      <div className="banner small" style={{ marginTop: 10 }}>
        <span aria-hidden>🔒</span>
        <div>
          Everything stays on this phone — there is no account and no server. The lock hides the app; it does not
          encrypt the stored data, so keep a backup and keep your phone locked.
        </div>
      </div>

      <DriveSection />

      <div className="section-title">Backup</div>
      <div className="stack">
        <div className={backup.due ? 'banner banner--info small' : 'panel small'}>
          <div>
            <strong>
              {backup.lastBackupAt ? `Last backup: ${backupDate(backup.lastBackupAt)}` : 'No backup made on this phone yet'}
            </strong>
            <div className="muted">
              {backup.changes === 0
                ? backup.lastBackupAt
                  ? 'Nothing added or changed since.'
                  : 'Nothing to back up yet.'
                : `${backup.changes} ${backup.changes === 1 ? 'entry' : 'entries'} added or changed since${backup.lastBackupAt ? '' : ' you started'}.`}{' '}
              Your data is only stored on this phone, so keep the backup file somewhere else, like Google Drive. Home
              reminds you after {BACKUP_DUE_DAYS} days or {BACKUP_DUE_CHANGES} new entries.
            </div>
          </div>
        </div>
        <div className="btn-row">
          <button className="btn" onClick={() => void doExport(false)}>
            Export data
          </button>
          <button className="btn" onClick={() => void doExport(true)}>
            Export + photos
          </button>
        </div>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          Restore from a backup file
        </button>
        <button className="btn" onClick={() => exportCsv(data, views)}>
          Export CSV for a spreadsheet
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void doImport(file);
            e.target.value = '';
          }}
        />
        {storage && (
          <div className="tiny dim">
            Using {(storage.usage / 1_048_576).toFixed(1)} MB of about{' '}
            {(storage.quota / 1_048_576 / 1024).toFixed(1)} GB available on this device.
          </div>
        )}
      </div>

      <div className="section-title">Danger zone</div>
      <button className="btn btn--danger btn--block" onClick={wipe}>
        <TrashIcon /> Erase all data on this device
      </button>

      <div className="tiny dim" style={{ textAlign: 'center', marginTop: 26 }}>
        THE CARD · v1.0 · {data.transactions.length} transactions · {data.cards.length} cards
      </div>
      <div className="tiny dim" style={{ textAlign: 'center', marginTop: 6 }}>
        <a href="./privacy.html" target="_blank" rel="noopener">
          Privacy policy
        </a>{' '}
        ·{' '}
        <a href="./terms.html" target="_blank" rel="noopener">
          Terms
        </a>
      </div>

      <PinSheet
        open={pinSheet}
        lock={lock}
        onClose={() => setPinSheet(false)}
        onSave={(hashed) => {
          setSettings({ lock: { ...lock, ...hashed, enabled: true } });
          toast('App lock is on');
        }}
      />

      <CategoryPickerSheet open={categorySheet} onClose={() => setCategorySheet(false)} onPick={() => setCategorySheet(false)} />

      <Sheet open={currencySheet} onClose={() => setCurrencySheet(false)} title="Default currency">
        <div className="chips">
          {[...new Set([...usedCurrencies, ...COMMON_CURRENCIES])].map((c) => (
            <button
              key={c}
              className="chip"
              aria-pressed={data.settings.defaultCurrency === c}
              onClick={() => {
                setSettings({
                  defaultCurrency: c,
                  currencies: [...new Set([...data.settings.currencies, c])],
                });
                setCurrencySheet(false);
              }}
            >
              {c}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

/* Defined at module scope: nesting these inside Settings would give them a new
   component identity on every render, remounting them mid-keystroke. */

function CategoryRow({
    name,
    emoji,
    onRename,
    onDelete,
  }: {
    id: string;
    name: string;
    emoji?: string;
    onRename: (name: string, emoji?: string) => void;
    onDelete: () => void;
  }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(name);
    const [draftEmoji, setDraftEmoji] = useState(emoji);

    if (!editing) {
      return (
        <div className="switch-row">
          <div className="switch-row__body row" style={{ gap: 10 }}>
            <span style={{ fontSize: 18 }}>{emoji ?? '•'}</span>
            <span style={{ fontWeight: 550 }}>{name}</span>
          </div>
          <button
            className="btn btn--sm btn--ghost"
            onClick={() => {
              setDraft(name);
              setDraftEmoji(emoji);
              setEditing(true);
            }}
          >
            Edit
          </button>
        </div>
      );
    }

    return (
      <div className="switch-row" style={{ display: 'block' }}>
        <div className="stack-sm">
          <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
          <div className="chips">
            {EMOJI_CHOICES.map((e) => (
              <button key={e} className="chip" aria-pressed={draftEmoji === e} onClick={() => setDraftEmoji(e)}>
                {e}
              </button>
            ))}
          </div>
          <div className="btn-row">
            <button className="btn btn--sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button className="btn btn--sm btn--danger" onClick={onDelete}>
              Delete
            </button>
            <button
              className="btn btn--sm btn--primary"
              disabled={!draft.trim()}
              onClick={() => {
                onRename(draft.trim(), draftEmoji);
                setEditing(false);
              }}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    );
  }

function PinSheet({
    open,
    lock,
    onClose,
    onSave,
  }: {
    open: boolean;
    lock: SettingsType['lock'];
    onClose: () => void;
    onSave: (hashed: { saltB64: string; hashB64: string; iterations: number }) => void;
  }) {
    const [stage, setStage] = useState<'current' | 'new' | 'confirm'>(lock.enabled ? 'current' : 'new');
    const [entry, setEntry] = useState('');
    const [firstPin, setFirstPin] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
      if (open) {
        setStage(lock.enabled ? 'current' : 'new');
        setEntry('');
        setFirstPin('');
        setError('');
      }
    }, [open]);

    const submit = async () => {
      setError('');
      if (stage === 'current') {
        const ok = await verifyPin(entry, lock.saltB64, lock.hashB64, lock.iterations);
        if (!ok) {
          setError('That PIN is not right.');
          setEntry('');
          return;
        }
        setStage('new');
        setEntry('');
        return;
      }
      if (stage === 'new') {
        if (entry.length < 4) {
          setError('Use at least 4 digits.');
          return;
        }
        setFirstPin(entry);
        setEntry('');
        setStage('confirm');
        return;
      }
      if (entry !== firstPin) {
        setError('The two PINs do not match.');
        setEntry('');
        setStage('new');
        return;
      }
      onSave(await hashPin(entry));
      onClose();
    };

    const titles = {
      current: 'Enter your current PIN',
      new: 'Choose a PIN',
      confirm: 'Confirm your PIN',
    } as const;

    return (
      <Sheet open={open} onClose={onClose} title={titles[stage]}>
        <div className="stack">
          <Field label="PIN" hint="4 to 8 digits.">
            <input
              className="input num"
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={8}
              value={entry}
              onChange={(e) => setEntry(e.target.value.replace(/\D/g, ''))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void submit();
              }}
            />
          </Field>
          {error && <div className="small" style={{ color: 'var(--danger)' }}>{error}</div>}
          <button className="btn btn--primary btn--block" onClick={() => void submit()} disabled={entry.length < 4}>
            Continue
          </button>
        </div>
    </Sheet>
  );
}
