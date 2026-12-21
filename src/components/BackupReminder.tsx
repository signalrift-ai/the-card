import { useMemo } from 'react';
import { useStore } from '../lib/store';
import { exportBackup } from '../lib/backup';
import { backupStatus, snoozeUntil } from '../lib/backupReminder';
import { driveAvailable } from '../lib/drive';
import { friendlyDate, todayISO } from '../lib/util';
import { useToast } from './ui';
import { ShareIcon } from './Icons';

/**
 * Makes a backup and, once the file has actually been handed over, records it
 * as the latest one. A cancelled share sheet records nothing, so the reminder
 * keeps showing until a backup really exists.
 */
export function useBackupNow() {
  const { data, setSettings } = useStore();
  const toast = useToast();
  return async (withPhotos: boolean) => {
    const at = new Date().toISOString();
    try {
      if (!(await exportBackup(data, withPhotos))) return;
      setSettings({ lastBackupAt: at, backupSnoozedUntil: null });
      toast('Backup ready — keep it somewhere off this phone');
    } catch {
      toast('Export failed');
    }
  };
}

/** "21 Dec" style date for an ISO timestamp. */
export function backupDate(iso: string): string {
  return friendlyDate(todayISO(new Date(iso)));
}

const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

/** Home-screen nudge, shown only while a backup is due. */
export function BackupReminder() {
  const { data, setSettings } = useStore();
  const backupNow = useBackupNow();
  const status = useMemo(() => backupStatus(data), [data]);

  // With Drive connected, backups happen by themselves; Drive's own banner
  // covers the case where they are stuck.
  if (!status.due || (data.settings.drive.connected && driveAvailable())) return null;

  return (
    <div className="banner banner--info" style={{ marginTop: 14 }} role="status">
      <ShareIcon />
      <div style={{ flex: 1 }}>
        <strong>Time to back up</strong>
        <div className="small muted">
          {status.lastBackupAt
            ? `${entries(status.changes)} added or changed since your last backup on ${backupDate(status.lastBackupAt)}.`
            : `You haven’t made a backup yet, and you have ${entries(status.changes)}.`}{' '}
          They are only stored on this phone. Save the backup somewhere else, like Google Drive.
        </div>
        <div className="btn-row" style={{ marginTop: 10 }}>
          <button className="btn btn--primary btn--sm" onClick={() => void backupNow(false)}>
            Back up now
          </button>
          <button className="btn btn--ghost btn--sm" onClick={() => setSettings({ backupSnoozedUntil: snoozeUntil() })}>
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
