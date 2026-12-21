import type { AppData } from './types';

/**
 * The ledger lives only in this browser's storage, which a phone can clear
 * without warning, so a backup file kept elsewhere is the only other copy.
 * These decide when to nudge the user to make a fresh one.
 */
export const BACKUP_DUE_DAYS = 14;
export const BACKUP_DUE_CHANGES = 10;
export const BACKUP_SNOOZE_DAYS = 3;

const DAY_MS = 86_400_000;

export interface BackupStatus {
  /** ISO timestamp of the last backup, or null if none was ever made here. */
  lastBackupAt: string | null;
  /** Transactions and repayments added or edited since that backup. */
  changes: number;
  /** Days the oldest of those changes has gone without a backup. */
  ageDays: number;
  /** Whether the reminder should show now. */
  due: boolean;
}

export function backupStatus(data: AppData, now: Date = new Date()): BackupStatus {
  const { lastBackupAt, backupSnoozedUntil } = data.settings;
  const since = lastBackupAt ? Date.parse(lastBackupAt) : Number.NEGATIVE_INFINITY;

  const changed = [
    ...data.transactions.map((t) => Date.parse(t.updatedAt || t.createdAt)),
    ...data.settlements.map((s) => Date.parse(s.createdAt)),
  ].filter((ms) => !Number.isNaN(ms) && ms > since);

  const changes = changed.length;
  // With a backup, the clock runs from it; without one, from the oldest entry
  // that has never been saved anywhere.
  const from = lastBackupAt ? since : changes > 0 ? Math.min(...changed) : now.getTime();
  const ageDays = Math.max(0, Math.floor((now.getTime() - from) / DAY_MS));

  const snoozed = backupSnoozedUntil !== null && Date.parse(backupSnoozedUntil) > now.getTime();
  const due = changes > 0 && !snoozed && (ageDays >= BACKUP_DUE_DAYS || changes >= BACKUP_DUE_CHANGES);

  return { lastBackupAt, changes, ageDays, due };
}

export function snoozeUntil(now: Date = new Date()): string {
  return new Date(now.getTime() + BACKUP_SNOOZE_DAYS * DAY_MS).toISOString();
}
