import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as db from './db';
import { emptyData, migrate } from './defaults';
import type { AppData, Card, Category, ID, Person, Settings, Settlement, Transaction } from './types';
import { buildViews, outstandingForCard, type TxView } from './selectors';
import { todayISO, uid } from './util';

interface StoreValue {
  data: AppData;
  views: TxView[];
  ready: boolean;
  /**
   * Set when the saved ledger could not be read. The app must not be usable in
   * this state: what it holds is the empty starting document, not the user's data.
   */
  loadError: string | null;
  /** Tries reading the saved ledger again after a failure. */
  retryLoad: () => void;
  /**
   * The ledger as it is right now, including edits React has not rendered yet.
   * For async work (an upload) that must not act on a copy captured earlier.
   */
  snapshot: () => AppData;
  /** Applies a pure update to the ledger and persists it. */
  update: (fn: (draft: AppData) => AppData) => void;

  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Transaction;
  updateTransaction: (id: ID, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => void;
  deleteTransaction: (id: ID) => void;

  markPaid: (id: ID, date?: string) => void;
  unmarkPaid: (id: ID) => void;

  addSettlement: (s: Omit<Settlement, 'id' | 'createdAt'>) => Settlement;
  deleteSettlement: (id: ID) => void;

  addPerson: (p: Omit<Person, 'id'>) => Person;
  updatePerson: (id: ID, patch: Partial<Person>) => void;
  deletePerson: (id: ID) => void;

  addCard: (c: Omit<Card, 'id'>) => Card;
  updateCard: (id: ID, patch: Partial<Card>) => void;
  deleteCard: (id: ID) => void;

  addCategory: (c: Omit<Category, 'id'>) => Category;
  updateCategory: (id: ID, patch: Partial<Category>) => void;
  deleteCategory: (id: ID) => void;

  setSettings: (patch: Partial<Settings>) => void;
  replaceAll: (next: AppData) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => emptyData());
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const dirty = useRef(false);

  /**
   * The authoritative current document, updated synchronously the moment a
   * mutation happens rather than on the next render.
   *
   * Persistence must never read `data` from a closure or from render state. A
   * `visibilitychange` can fire between a mutation and React re-rendering, and a
   * handler reading stale state would write the *older* document over the newer
   * one — on a fresh install, the empty starting document over a real ledger.
   */
  const latest = useRef(data);

  /**
   * True only once the saved ledger has actually been read, or confirmed not to
   * exist yet. Nothing may be written before that, and a failed read never sets
   * it: the app would be holding the empty starting document, and saving any
   * edit on top of that would erase the real ledger it failed to read.
   */
  const loaded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    // One quiet retry first. The database layer drops a failed connection, so the
    // second attempt starts fresh — enough to ride out a connection iOS closed
    // while the app sat in the background.
    const read = () => db.loadDoc<AppData>().catch(() => db.loadDoc<AppData>());
    read()
      .then((stored) => {
        if (cancelled) return;
        if (stored) {
          const migrated = migrate(stored);
          latest.current = migrated;
          setData(migrated);
        }
        loaded.current = true;
        setLoadError(null);
        setReady(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('THE CARD could not read its saved data:', err);
        setLoadError(err instanceof Error ? `${err.name}: ${err.message}` : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [loadAttempt]);

  const retryLoad = useCallback(() => {
    setLoadError(null);
    setLoadAttempt((n) => n + 1);
  }, []);

  const snapshot = useCallback(() => latest.current, []);

  const persist = useCallback(() => {
    // The guard is the safety net: until the stored document has been read,
    // writing would replace it with whatever this session happens to hold.
    if (!loaded.current || !dirty.current) return;
    dirty.current = false;
    void db.saveDoc(latest.current);
  }, []);

  /**
   * Applies the change to the ref first, then writes, then tells React. Doing it
   * in that order means the document on disk is correct before control returns to
   * the caller, so there is no window in which the phone can background or kill
   * the app and lose the edit. Consecutive calls in one tick chain correctly
   * because each reads the ref rather than React state.
   */
  const update = useCallback(
    (fn: (draft: AppData) => AppData) => {
      // Before the ledger is loaded there is nothing real to change, and keeping
      // an edit in memory would only queue it to be written over the saved data.
      if (!loaded.current) return;
      const next = fn(latest.current);
      latest.current = next;
      dirty.current = true;
      persist();
      setData(next);
    },
    [persist],
  );

  /**
   * Registered exactly once, and both listeners are removed on teardown. These
   * are a backstop for anything a future change might leave unflushed; the write
   * itself already happened inside `update`.
   */
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') persist();
    };
    window.addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', persist);
      document.removeEventListener('visibilitychange', onVisibility);
      persist();
    };
  }, [persist]);

  const value = useMemo<StoreValue>(() => {
    const views = buildViews(data);

    const addTransaction: StoreValue['addTransaction'] = (input) => {
      const now = new Date().toISOString();
      const tx: Transaction = { ...input, id: uid('tx_'), createdAt: now, updatedAt: now };
      update((d) => ({ ...d, transactions: [tx, ...d.transactions] }));
      return tx;
    };

    const updateTransaction: StoreValue['updateTransaction'] = (id, patch) => {
      update((d) => ({
        ...d,
        transactions: d.transactions.map((t) =>
          t.id === id ? { ...t, ...patch, id: t.id, updatedAt: new Date().toISOString() } : t,
        ),
      }));
    };

    /** Drops every allocation pointing at these transactions, pruning emptied settlements. */
    const stripAllocations = (settlements: Settlement[], txIds: Set<ID>): Settlement[] =>
      settlements
        .map((s) => {
          if (!s.allocations.some((a) => txIds.has(a.txId))) return s;
          const allocations = s.allocations.filter((a) => !txIds.has(a.txId));
          const amountMinor = allocations.reduce((n, a) => n + a.amountMinor, 0);
          return { ...s, allocations, amountMinor };
        })
        .filter((s) => s.allocations.length > 0);

    const deleteTransaction: StoreValue['deleteTransaction'] = (id) => {
      update((d) => ({
        ...d,
        transactions: d.transactions.filter((t) => t.id !== id),
        settlements: stripAllocations(d.settlements, new Set([id])),
      }));
    };

    const markPaid: StoreValue['markPaid'] = (id, date) => {
      const view = views.find((v) => v.tx.id === id);
      if (!view || view.outstanding <= 0) return;
      const settlement: Settlement = {
        id: uid('set_'),
        date: date ?? todayISO(),
        cardId: view.tx.cardId,
        currency: view.tx.currency,
        amountMinor: view.outstanding,
        note: '',
        allocations: [{ txId: id, amountMinor: view.outstanding }],
        auto: true,
        createdAt: new Date().toISOString(),
      };
      update((d) => ({ ...d, settlements: [settlement, ...d.settlements] }));
    };

    const unmarkPaid: StoreValue['unmarkPaid'] = (id) => {
      update((d) => ({ ...d, settlements: stripAllocations(d.settlements, new Set([id])) }));
    };

    const addSettlement: StoreValue['addSettlement'] = (input) => {
      const settlement: Settlement = { ...input, id: uid('set_'), createdAt: new Date().toISOString() };
      update((d) => ({ ...d, settlements: [settlement, ...d.settlements] }));
      return settlement;
    };

    const deleteSettlement: StoreValue['deleteSettlement'] = (id) => {
      update((d) => ({ ...d, settlements: d.settlements.filter((s) => s.id !== id) }));
    };

    const addPerson: StoreValue['addPerson'] = (p) => {
      const person: Person = { ...p, id: uid('per_') };
      update((d) => ({ ...d, people: [...d.people, person] }));
      return person;
    };
    const updatePerson: StoreValue['updatePerson'] = (id, patch) =>
      update((d) => ({ ...d, people: d.people.map((p) => (p.id === id ? { ...p, ...patch, id } : p)) }));
    const deletePerson: StoreValue['deletePerson'] = (id) =>
      update((d) => ({
        ...d,
        people: d.people.filter((p) => p.id !== id),
        // Their cards go too, along with anything recorded against them.
        cards: d.cards.filter((c) => c.ownerId !== id),
        transactions: d.transactions.filter((t) => {
          const card = d.cards.find((c) => c.id === t.cardId);
          return !card || card.ownerId !== id;
        }),
        settlements: d.settlements.filter((s) => {
          const card = d.cards.find((c) => c.id === s.cardId);
          return !card || card.ownerId !== id;
        }),
      }));

    const addCard: StoreValue['addCard'] = (c) => {
      const card: Card = { ...c, id: uid('card_') };
      update((d) => ({
        ...d,
        cards: [...d.cards, card],
        settings: { ...d.settings, defaultCardId: d.settings.defaultCardId ?? card.id },
      }));
      return card;
    };
    const updateCard: StoreValue['updateCard'] = (id, patch) =>
      update((d) => ({ ...d, cards: d.cards.map((c) => (c.id === id ? { ...c, ...patch, id } : c)) }));
    const deleteCard: StoreValue['deleteCard'] = (id) =>
      update((d) => ({
        ...d,
        cards: d.cards.filter((c) => c.id !== id),
        transactions: d.transactions.filter((t) => t.cardId !== id),
        settlements: d.settlements.filter((s) => s.cardId !== id),
        settings: { ...d.settings, defaultCardId: d.settings.defaultCardId === id ? null : d.settings.defaultCardId },
      }));

    const addCategory: StoreValue['addCategory'] = (c) => {
      const category: Category = { ...c, id: uid('cat_') };
      update((d) => ({ ...d, categories: [...d.categories, category] }));
      return category;
    };
    const updateCategory: StoreValue['updateCategory'] = (id, patch) =>
      update((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, ...patch, id } : c)) }));
    const deleteCategory: StoreValue['deleteCategory'] = (id) =>
      update((d) => ({
        ...d,
        categories: d.categories.filter((c) => c.id !== id),
        // Past transactions keep the name as a free-text label so history stays readable.
        transactions: d.transactions.map((t) =>
          t.lines.some((l) => l.categoryId === id)
            ? {
                ...t,
                lines: t.lines.map((l) =>
                  l.categoryId === id
                    ? { ...l, categoryId: null, customLabel: d.categories.find((c) => c.id === id)?.name ?? 'Other' }
                    : l,
                ),
              }
            : t,
        ),
      }));

    const setSettings: StoreValue['setSettings'] = (patch) =>
      update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));

    const replaceAll: StoreValue['replaceAll'] = (next) => update(() => migrate(next));

    return {
      data,
      views,
      ready,
      loadError,
      retryLoad,
      snapshot,
      update,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      markPaid,
      unmarkPaid,
      addSettlement,
      deleteSettlement,
      addPerson,
      updatePerson,
      deletePerson,
      addCard,
      updateCard,
      deleteCard,
      addCategory,
      updateCategory,
      deleteCategory,
      setSettings,
      replaceAll,
    };
  }, [data, ready, loadError, retryLoad, snapshot, update]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>');
  return ctx;
}

/** Convenience lookups that several screens need. */
export function useLookups() {
  const { data } = useStore();
  return useMemo(
    () => ({
      cardById: new Map(data.cards.map((c) => [c.id, c])),
      personById: new Map(data.people.map((p) => [p.id, p])),
      categoryById: new Map(data.categories.map((c) => [c.id, c])),
    }),
    [data.cards, data.people, data.categories],
  );
}

export { outstandingForCard };
