import { allReceiptIds } from './db';
import { migrate } from './defaults';
import { receiptAsDataUrl, restoreReceiptFromDataUrl } from './receipts';
import type { AppData, Transaction } from './types';
import { formatMoney, toMajor } from './money';
import { todayISO } from './util';

export interface BackupFile {
  app: 'THE CARD';
  format: 1;
  exportedAt: string;
  includesPhotos: boolean;
  data: AppData;
  receipts?: Record<string, string>;
}

export async function buildBackup(data: AppData, includePhotos: boolean): Promise<BackupFile> {
  const backup: BackupFile = {
    app: 'THE CARD',
    format: 1,
    exportedAt: new Date().toISOString(),
    includesPhotos: includePhotos,
    data,
  };
  if (includePhotos) {
    const ids = new Set(await allReceiptIds());
    const receipts: Record<string, string> = {};
    for (const tx of data.transactions) {
      if (tx.receiptId && ids.has(tx.receiptId)) {
        const url = await receiptAsDataUrl(tx.receiptId);
        if (url) receipts[tx.receiptId] = url;
      }
    }
    backup.receipts = receipts;
  }
  return backup;
}

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Resolves true once the file has been handed over, false if the user cancelled. */
export async function exportBackup(data: AppData, includePhotos: boolean): Promise<boolean> {
  const backup = await buildBackup(data, includePhotos);
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  const name = `the-card-backup-${todayISO()}${includePhotos ? '-with-photos' : ''}.json`;

  // On a phone a download link is awkward; the share sheet is the natural home
  // for it, and lets the file go straight to Drive or another app.
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'THE CARD backup' });
      return true;
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return false;
    }
  }
  download(name, blob);
  return true;
}

export interface ImportResult {
  mode: 'replace' | 'merge';
  transactions: number;
  settlements: number;
  cards: number;
  people: number;
  categories: number;
  photos: number;
}

function parseBackup(text: string): BackupFile {
  const parsed = JSON.parse(text) as Partial<BackupFile>;
  if (!parsed || typeof parsed !== 'object' || !parsed.data) {
    throw new Error('That file does not look like a THE CARD backup.');
  }
  return { ...(parsed as BackupFile), data: migrate(parsed.data) };
}

/** Union by id — anything already present keeps the existing copy. */
function mergeById<T extends { id: string }>(current: T[], incoming: T[]): { list: T[]; added: number } {
  const seen = new Set(current.map((x) => x.id));
  const added = incoming.filter((x) => !seen.has(x.id));
  return { list: [...current, ...added], added: added.length };
}

export async function importBackup(
  text: string,
  current: AppData,
  mode: 'replace' | 'merge',
): Promise<{ data: AppData; result: ImportResult }> {
  const backup = parseBackup(text);
  const incoming = backup.data;

  let data: AppData;
  const result: ImportResult = {
    mode,
    transactions: 0,
    settlements: 0,
    cards: 0,
    people: 0,
    categories: 0,
    photos: 0,
  };

  if (mode === 'replace') {
    // The ledger now matches the file exactly, so that file counts as its
    // latest backup: the reminder then tracks only what is added from here on.
    const exportedAt = typeof backup.exportedAt === 'string' && !Number.isNaN(Date.parse(backup.exportedAt))
      ? backup.exportedAt
      : incoming.settings.lastBackupAt;
    data = {
      ...incoming,
      settings: {
        ...incoming.settings,
        lastBackupAt: exportedAt,
        backupSnoozedUntil: null,
        // The Drive connection belongs to this phone, not to the file: restoring an
        // old backup must not disconnect Drive or point it at a stale folder.
        drive: current.settings.drive,
      },
    };
    result.transactions = incoming.transactions.length;
    result.settlements = incoming.settlements.length;
    result.cards = incoming.cards.length;
    result.people = incoming.people.length;
    result.categories = incoming.categories.length;
  } else {
    const people = mergeById(current.people, incoming.people);
    const cards = mergeById(current.cards, incoming.cards);
    const categories = mergeById(current.categories, incoming.categories);
    const transactions = mergeById(current.transactions, incoming.transactions);
    const settlements = mergeById(current.settlements, incoming.settlements);
    data = {
      ...current,
      people: people.list,
      cards: cards.list,
      categories: categories.list,
      transactions: transactions.list.sort((a, b) => b.date.localeCompare(a.date)),
      settlements: settlements.list,
    };
    result.people = people.added;
    result.cards = cards.added;
    result.categories = categories.added;
    result.transactions = transactions.added;
    result.settlements = settlements.added;
  }

  if (backup.receipts) {
    for (const [id, dataUrl] of Object.entries(backup.receipts)) {
      try {
        await restoreReceiptFromDataUrl(id, dataUrl);
        result.photos += 1;
      } catch {
        /* one bad photo shouldn't sink the whole restore */
      }
    }
  }

  return { data, result };
}

/** Spreadsheet-friendly dump of the ledger. */
export function exportCsv(data: AppData, views: { tx: Transaction; owed: number; paid: number; outstanding: number; status: string }[]): void {
  const cardById = new Map(data.cards.map((c) => [c.id, c]));
  const personById = new Map(data.people.map((p) => [p.id, p]));
  const catById = new Map(data.categories.map((c) => [c.id, c]));

  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const rows: string[] = [
    ['Date', 'Card', 'Owner', 'Category', 'Note', 'Currency', 'Total', 'You owe', 'Paid back', 'Outstanding', 'Status'].join(','),
  ];

  for (const v of [...views].sort((a, b) => b.tx.date.localeCompare(a.tx.date))) {
    const card = cardById.get(v.tx.cardId);
    const owner = card ? personById.get(card.ownerId) : undefined;
    const labels = v.tx.lines
      .map((l) => (l.categoryId ? catById.get(l.categoryId)?.name ?? 'Deleted category' : l.customLabel || 'Other'))
      .join(' + ');
    rows.push(
      [
        v.tx.date,
        esc(card?.label ?? 'Deleted card'),
        esc(owner?.name ?? ''),
        esc(labels),
        esc(v.tx.note),
        v.tx.currency,
        toMajor(v.tx.amountMinor, v.tx.currency).toFixed(2),
        toMajor(v.owed, v.tx.currency).toFixed(2),
        toMajor(v.paid, v.tx.currency).toFixed(2),
        toMajor(v.outstanding, v.tx.currency).toFixed(2),
        v.status,
      ].join(','),
    );
  }

  download(`the-card-${todayISO()}.csv`, new Blob([rows.join('\n')], { type: 'text/csv' }));
}

/** Plain-text summary for pasting into a chat with the card owner. */
export function buildStatementText(
  ownerName: string,
  cardLabel: string,
  rows: { date: string; label: string; amountMinor: number; currency: string }[],
  totals: Record<string, number>,
): string {
  const lines = [`Owed to ${ownerName} — ${cardLabel}`, ''];
  for (const r of rows) {
    lines.push(`${r.date}  ${r.label} — ${formatMoney(r.amountMinor, r.currency)}`);
  }
  lines.push('');
  for (const [currency, total] of Object.entries(totals)) {
    lines.push(`Total outstanding: ${formatMoney(total, currency)}`);
  }
  return lines.join('\n');
}
