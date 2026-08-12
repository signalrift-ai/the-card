import type { AppData, ID, Settlement, Transaction, TxStatus } from './types';
import { sum } from './util';

/** What *you* owe on a transaction: your own lines only, ignoring other people's shares. */
export function owedMinor(tx: Transaction): number {
  return sum(tx.lines.filter((l) => l.mine).map((l) => l.amountMinor));
}

/** How much of each transaction has been handed back, keyed by transaction id. */
export function buildPaidIndex(settlements: Settlement[]): Map<ID, number> {
  const paid = new Map<ID, number>();
  for (const s of settlements) {
    for (const a of s.allocations) {
      paid.set(a.txId, (paid.get(a.txId) ?? 0) + a.amountMinor);
    }
  }
  return paid;
}

export interface TxView {
  tx: Transaction;
  owed: number;
  paid: number;
  outstanding: number;
  status: TxStatus;
}

export function viewOf(tx: Transaction, paidIndex: Map<ID, number>): TxView {
  const owed = owedMinor(tx);
  const paid = Math.min(paidIndex.get(tx.id) ?? 0, owed);
  const outstanding = Math.max(owed - paid, 0);
  const status: TxStatus = outstanding <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
  return { tx, owed, paid, outstanding, status };
}

export function buildViews(data: AppData): TxView[] {
  const paidIndex = buildPaidIndex(data.settlements);
  return data.transactions.map((tx) => viewOf(tx, paidIndex));
}

/** Outstanding totals per currency — cards in different currencies never get mixed. */
export type CurrencyTotals = Record<string, number>;

export function totalsByCurrency(views: TxView[]): CurrencyTotals {
  const out: CurrencyTotals = {};
  for (const v of views) {
    if (v.outstanding <= 0) continue;
    out[v.tx.currency] = (out[v.tx.currency] ?? 0) + v.outstanding;
  }
  return out;
}

export function spendByCurrency(views: TxView[]): CurrencyTotals {
  const out: CurrencyTotals = {};
  for (const v of views) {
    out[v.tx.currency] = (out[v.tx.currency] ?? 0) + v.owed;
  }
  return out;
}

export function isEmptyTotals(totals: CurrencyTotals): boolean {
  return Object.values(totals).every((v) => v === 0);
}

export function addTotals(a: CurrencyTotals, b: CurrencyTotals): CurrencyTotals {
  const out: CurrencyTotals = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + v;
  return out;
}

export interface CardSummary {
  cardId: ID;
  outstanding: CurrencyTotals;
  spend: CurrencyTotals;
  unpaidCount: number;
  txCount: number;
  oldestUnpaidDate: string | null;
}

export function summariseCards(data: AppData, views: TxView[]): Map<ID, CardSummary> {
  const map = new Map<ID, CardSummary>();
  for (const card of data.cards) {
    map.set(card.id, {
      cardId: card.id,
      outstanding: {},
      spend: {},
      unpaidCount: 0,
      txCount: 0,
      oldestUnpaidDate: null,
    });
  }
  for (const v of views) {
    let s = map.get(v.tx.cardId);
    if (!s) {
      // Transaction pointing at a deleted card — keep it visible rather than losing it.
      s = { cardId: v.tx.cardId, outstanding: {}, spend: {}, unpaidCount: 0, txCount: 0, oldestUnpaidDate: null };
      map.set(v.tx.cardId, s);
    }
    s.txCount += 1;
    s.spend[v.tx.currency] = (s.spend[v.tx.currency] ?? 0) + v.owed;
    if (v.outstanding > 0) {
      s.outstanding[v.tx.currency] = (s.outstanding[v.tx.currency] ?? 0) + v.outstanding;
      s.unpaidCount += 1;
      if (!s.oldestUnpaidDate || v.tx.date < s.oldestUnpaidDate) s.oldestUnpaidDate = v.tx.date;
    }
  }
  return map;
}

export function summarisePeople(
  data: AppData,
  cardSummaries: Map<ID, CardSummary>,
): Map<ID, { personId: ID; outstanding: CurrencyTotals; unpaidCount: number; cardCount: number }> {
  const out = new Map<ID, { personId: ID; outstanding: CurrencyTotals; unpaidCount: number; cardCount: number }>();
  for (const person of data.people) {
    out.set(person.id, { personId: person.id, outstanding: {}, unpaidCount: 0, cardCount: 0 });
  }
  for (const card of data.cards) {
    const entry = out.get(card.ownerId);
    const s = cardSummaries.get(card.id);
    if (!entry || !s) continue;
    entry.cardCount += 1;
    entry.outstanding = addTotals(entry.outstanding, s.outstanding);
    entry.unpaidCount += s.unpaidCount;
  }
  return out;
}

/** Spend grouped by category, for the breakdown views. Custom "other" labels group under their own text. */
export interface CategorySlice {
  key: string;
  label: string;
  emoji?: string;
  isCustom: boolean;
  spend: CurrencyTotals;
  outstanding: CurrencyTotals;
  count: number;
}

export function summariseCategories(data: AppData, views: TxView[]): CategorySlice[] {
  const byKey = new Map<string, CategorySlice>();
  const catById = new Map(data.categories.map((c) => [c.id, c]));

  for (const v of views) {
    const owed = v.owed;
    // Outstanding is tracked at transaction level, so apportion it across the
    // transaction's own lines in proportion to their share of what you owe.
    for (const line of v.tx.lines) {
      if (!line.mine) continue;
      const cat = line.categoryId ? catById.get(line.categoryId) : undefined;
      const key = cat ? `cat:${cat.id}` : `custom:${(line.customLabel ?? 'Other').toLowerCase()}`;
      const label = cat ? cat.name : line.customLabel || 'Other';
      let slice = byKey.get(key);
      if (!slice) {
        slice = { key, label, emoji: cat?.emoji, isCustom: !cat, spend: {}, outstanding: {}, count: 0 };
        byKey.set(key, slice);
      }
      slice.count += 1;
      slice.spend[v.tx.currency] = (slice.spend[v.tx.currency] ?? 0) + line.amountMinor;
      const share = owed > 0 ? Math.round((v.outstanding * line.amountMinor) / owed) : 0;
      if (share > 0) slice.outstanding[v.tx.currency] = (slice.outstanding[v.tx.currency] ?? 0) + share;
    }
  }

  return [...byKey.values()].sort((a, b) => {
    const at = sum(Object.values(a.spend));
    const bt = sum(Object.values(b.spend));
    return bt - at;
  });
}

/** Transactions still owed on a card, oldest first — the order settle-up pays them off in. */
export function outstandingForCard(views: TxView[], cardId: ID, currency: string): TxView[] {
  return views
    .filter((v) => v.tx.cardId === cardId && v.tx.currency === currency && v.outstanding > 0)
    .sort((a, b) => (a.tx.date === b.tx.date ? a.tx.createdAt.localeCompare(b.tx.createdAt) : a.tx.date.localeCompare(b.tx.date)));
}

/** Spreads a repayment across transactions, oldest first, never over-paying one. */
export function allocateOldestFirst(candidates: TxView[], amountMinor: number): { txId: ID; amountMinor: number }[] {
  let left = amountMinor;
  const out: { txId: ID; amountMinor: number }[] = [];
  for (const v of candidates) {
    if (left <= 0) break;
    const take = Math.min(left, v.outstanding);
    if (take > 0) {
      out.push({ txId: v.tx.id, amountMinor: take });
      left -= take;
    }
  }
  return out;
}

export function currencyKeys(totals: CurrencyTotals): string[] {
  return Object.keys(totals)
    .filter((k) => totals[k] !== 0)
    .sort();
}
