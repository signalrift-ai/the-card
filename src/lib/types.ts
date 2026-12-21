export type ID = string;

/** Whoever actually owns the plastic — the person you have to pay back. */
export interface Person {
  id: ID;
  name: string;
  colour: string;
  archived?: boolean;
}

export interface Card {
  id: ID;
  label: string;
  ownerId: ID;
  last4?: string;
  network?: string;
  colour: string;
  archived?: boolean;
}

/** A saved spending category. Free-typed "other" labels never become one of these. */
export interface Category {
  id: ID;
  name: string;
  emoji?: string;
  archived?: boolean;
}

/**
 * One line of a transaction. A plain transaction has exactly one line; splitting
 * adds more. `mine: false` marks a share somebody else is covering, so it counts
 * toward the total but not toward what you owe.
 */
export interface TxLine {
  id: ID;
  categoryId: ID | null;
  /** Set when the line was entered as "Other" — kept on the record only. */
  customLabel: string | null;
  amountMinor: number;
  mine: boolean;
}

export interface Transaction {
  id: ID;
  /** ISO date, no time component: YYYY-MM-DD. */
  date: string;
  cardId: ID;
  currency: string;
  /** Always equals the sum of the lines. */
  amountMinor: number;
  lines: TxLine[];
  note: string;
  receiptId: ID | null;
  createdAt: string;
  updatedAt: string;
}

export interface Allocation {
  txId: ID;
  amountMinor: number;
}

/** Money handed back to a card owner, spread across one or more transactions. */
export interface Settlement {
  id: ID;
  date: string;
  cardId: ID;
  currency: string;
  amountMinor: number;
  note: string;
  allocations: Allocation[];
  /** True when created by the one-tap "mark paid" toggle rather than settle-up. */
  auto: boolean;
  createdAt: string;
}

export interface LockConfig {
  enabled: boolean;
  saltB64: string;
  hashB64: string;
  iterations: number;
  /** Base64url credential id of a registered passkey, when biometrics are set up. */
  credentialIdB64: string | null;
}

/** Automatic backup to the user's own Google Drive. No access token is kept here. */
export interface DriveSettings {
  connected: boolean;
  /** The Google account backups go to, shown in Settings and used to skip the account picker. */
  email: string | null;
  /** The "THE CARD backups" folder, remembered so it need not be searched for each time. */
  folderId: string | null;
  /** ISO timestamp of the last successful upload. */
  lastSyncAt: string | null;
  /** Fingerprint of the ledger as last uploaded, so unchanged data is never sent twice. */
  lastSyncHash: string | null;
}

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  defaultCurrency: string;
  currencies: string[];
  defaultCardId: ID | null;
  remindersEnabled: boolean;
  reminderDays: number;
  lastReminderAt: string | null;
  /**
   * When the ledger was last saved to a backup file (or restored from one), as
   * an ISO timestamp. The ledger only exists in this browser's storage, which the
   * phone can clear, so this drives the reminder to back up.
   */
  lastBackupAt: string | null;
  /** The backup reminder stays hidden until this ISO timestamp after "Later". */
  backupSnoozedUntil: string | null;
  drive: DriveSettings;
  lock: LockConfig;
  onboarded: boolean;
}

export interface AppData {
  schemaVersion: number;
  people: Person[];
  cards: Card[];
  categories: Category[];
  transactions: Transaction[];
  settlements: Settlement[];
  settings: Settings;
}

export type TxStatus = 'unpaid' | 'partial' | 'paid';
