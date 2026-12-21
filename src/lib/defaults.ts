import type { AppData, Category, Settings } from './types';
import { uid } from './util';

export const SCHEMA_VERSION = 1;

function guessCurrency(): string {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region;
    const byRegion: Record<string, string> = {
      AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD', BH: 'BHD', OM: 'OMR',
      GB: 'GBP', US: 'USD', CA: 'CAD', AU: 'AUD', NZ: 'NZD', IN: 'INR',
      PK: 'PKR', LK: 'LKR', SG: 'SGD', MY: 'MYR', JP: 'JPY', CN: 'CNY',
      CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', ZA: 'ZAR', EG: 'EGP',
      TR: 'TRY', TH: 'THB', PH: 'PHP', ID: 'IDR', HK: 'HKD',
    };
    if (region && byRegion[region]) return byRegion[region];
    const euro = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK', 'HR'];
    if (region && euro.includes(region)) return 'EUR';
  } catch {
    /* fall through */
  }
  return 'USD';
}

const SEED_CATEGORIES: Array<[string, string]> = [
  ['Groceries', '🛒'],
  ['Food & drink', '🍽️'],
  ['Fuel', '⛽'],
  ['Transport', '🚕'],
  ['Shopping', '🛍️'],
  ['Bills & utilities', '🧾'],
  ['Health', '💊'],
  ['Subscriptions', '🔁'],
  ['Travel', '✈️'],
  ['Entertainment', '🎬'],
];

export function defaultCategories(): Category[] {
  return SEED_CATEGORIES.map(([name, emoji]) => ({ id: uid('cat_'), name, emoji }));
}

export function defaultSettings(): Settings {
  const currency = guessCurrency();
  return {
    theme: 'system',
    defaultCurrency: currency,
    currencies: [currency],
    defaultCardId: null,
    remindersEnabled: false,
    reminderDays: 14,
    lastReminderAt: null,
    lastBackupAt: null,
    backupSnoozedUntil: null,
    drive: { connected: false, email: null, folderId: null, lastSyncAt: null, lastSyncHash: null },
    lock: { enabled: false, saltB64: '', hashB64: '', iterations: 250_000, credentialIdB64: null },
    onboarded: false,
  };
}

export function emptyData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    people: [],
    cards: [],
    categories: defaultCategories(),
    transactions: [],
    settlements: [],
    settings: defaultSettings(),
  };
}

/** Fills in anything missing so an older or hand-edited document still loads. */
export function migrate(raw: unknown): AppData {
  const base = emptyData();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Partial<AppData>;
  return {
    schemaVersion: SCHEMA_VERSION,
    people: Array.isArray(d.people) ? d.people : [],
    cards: Array.isArray(d.cards) ? d.cards : [],
    categories: Array.isArray(d.categories) && d.categories.length > 0 ? d.categories : base.categories,
    transactions: Array.isArray(d.transactions) ? d.transactions : [],
    settlements: Array.isArray(d.settlements) ? d.settlements : [],
    settings: {
      ...base.settings,
      ...(d.settings ?? {}),
      lock: { ...base.settings.lock, ...(d.settings?.lock ?? {}) },
      drive: { ...base.settings.drive, ...(d.settings?.drive ?? {}) },
      currencies:
        Array.isArray(d.settings?.currencies) && d.settings.currencies.length > 0
          ? d.settings.currencies
          : base.settings.currencies,
    },
  };
}
