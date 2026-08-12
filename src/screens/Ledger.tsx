import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import {
  currencyKeys,
  spendByCurrency,
  summariseCategories,
  totalsByCurrency,
  type TxView,
} from '../lib/selectors';
import { formatMoney } from '../lib/money';
import { addDaysISO, daysBetween, groupBy, monthKey, monthLabel, todayISO } from '../lib/util';
import { motion } from 'framer-motion';
import { listVariants } from '../lib/motion';
import { Totals, TransactionRow } from '../components/common';
import { Field, Segmented, Sheet } from '../components/ui';
import { FilterIcon, SearchIcon } from '../components/Icons';

type StatusFilter = 'all' | 'unpaid' | 'paid';
type RangeFilter = 'all' | 'thisMonth' | 'lastMonth' | 'last90' | 'custom';

export interface LedgerFilters {
  status: StatusFilter;
  cardId: string | 'all';
  personId: string | 'all';
  categoryKey: string | 'all';
  range: RangeFilter;
  from: string;
  to: string;
}

export const DEFAULT_FILTERS: LedgerFilters = {
  status: 'all',
  cardId: 'all',
  personId: 'all',
  categoryKey: 'all',
  range: 'all',
  from: addDaysISO(todayISO(), -30),
  to: todayISO(),
};

function rangeBounds(f: LedgerFilters): { from: string; to: string } | null {
  const today = todayISO();
  switch (f.range) {
    case 'thisMonth':
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'lastMonth': {
      const d = new Date();
      const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      const last = new Date(d.getFullYear(), d.getMonth(), 0);
      return { from: todayISO(first), to: todayISO(last) };
    }
    case 'last90':
      return { from: addDaysISO(today, -90), to: today };
    case 'custom':
      return { from: f.from, to: f.to };
    default:
      return null;
  }
}

export function applyFilters(
  views: TxView[],
  filters: LedgerFilters,
  query: string,
  ctx: {
    cardOwner: Map<string, string>;
    categoryName: Map<string, string>;
    cardLabel: Map<string, string>;
  },
): TxView[] {
  const bounds = rangeBounds(filters);
  const q = query.trim().toLowerCase();

  return views.filter((v) => {
    const { tx } = v;
    if (filters.status === 'unpaid' && v.outstanding <= 0) return false;
    if (filters.status === 'paid' && v.outstanding > 0) return false;
    if (filters.cardId !== 'all' && tx.cardId !== filters.cardId) return false;
    if (filters.personId !== 'all' && ctx.cardOwner.get(tx.cardId) !== filters.personId) return false;
    if (bounds && (tx.date < bounds.from || tx.date > bounds.to)) return false;

    if (filters.categoryKey !== 'all') {
      const match = tx.lines.some((l) =>
        filters.categoryKey.startsWith('cat:')
          ? l.categoryId === filters.categoryKey.slice(4)
          : !l.categoryId && (l.customLabel ?? 'Other').toLowerCase() === filters.categoryKey.slice(7),
      );
      if (!match) return false;
    }

    if (q) {
      const haystack = [
        tx.note,
        ctx.cardLabel.get(tx.cardId) ?? '',
        ...tx.lines.map((l) => (l.categoryId ? ctx.categoryName.get(l.categoryId) ?? '' : l.customLabel ?? '')),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export function Ledger({ onOpenTx }: { onOpenTx: (id: string) => void }) {
  const { data, views } = useStore();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<LedgerFilters>(DEFAULT_FILTERS);
  const [filterSheet, setFilterSheet] = useState(false);
  const [mode, setMode] = useState<'list' | 'breakdown'>('list');

  const ctx = useMemo(
    () => ({
      cardOwner: new Map(data.cards.map((c) => [c.id, c.ownerId])),
      cardLabel: new Map(data.cards.map((c) => [c.id, c.label])),
      categoryName: new Map(data.categories.map((c) => [c.id, c.name])),
    }),
    [data.cards, data.categories],
  );

  const categoryById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const cardById = useMemo(() => new Map(data.cards.map((c) => [c.id, c])), [data.cards]);

  const filtered = useMemo(() => applyFilters(views, filters, query, ctx), [views, filters, query, ctx]);

  const sorted = useMemo(
    () =>
      [...filtered].sort((a, b) =>
        b.tx.date === a.tx.date ? b.tx.createdAt.localeCompare(a.tx.createdAt) : b.tx.date.localeCompare(a.tx.date),
      ),
    [filtered],
  );

  const byMonth = useMemo(() => groupBy(sorted, (v) => monthKey(v.tx.date)), [sorted]);
  const spend = useMemo(() => spendByCurrency(filtered), [filtered]);
  const owing = useMemo(() => totalsByCurrency(filtered), [filtered]);
  const slices = useMemo(() => summariseCategories(data, filtered), [data, filtered]);

  const activeFilterCount =
    (filters.status !== 'all' ? 1 : 0) +
    (filters.cardId !== 'all' ? 1 : 0) +
    (filters.personId !== 'all' ? 1 : 0) +
    (filters.categoryKey !== 'all' ? 1 : 0) +
    (filters.range !== 'all' ? 1 : 0);

  const labelForTx = (lines: { categoryId: string | null; customLabel: string | null }[]) =>
    lines.length > 1
      ? `${lines.length} items`
      : lines[0].categoryId
        ? categoryById.get(lines[0].categoryId)?.name ?? 'Category'
        : lines[0].customLabel || 'Other';

  // Bars in the breakdown are scaled against the largest slice in the primary currency.
  const primaryCurrency = currencyKeys(spend)[0] ?? data.settings.defaultCurrency;
  const maxSlice = Math.max(1, ...slices.map((s) => s.spend[primaryCurrency] ?? 0));

  return (
    <div className="screen">
      <div className="topbar">
        <h1>Ledger</h1>
      </div>

      <div className="filter-bar">
        <div className="search" style={{ flex: 1 }}>
          <SearchIcon />
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, categories, cards"
            type="search"
          />
        </div>
        <button className="icon-btn" onClick={() => setFilterSheet(true)} aria-label="Filters">
          <FilterIcon />
          {activeFilterCount > 0 && (
            <span
              style={{
                position: 'absolute',
                marginLeft: 26,
                marginTop: -22,
                background: 'var(--accent)',
                color: '#fff',
                borderRadius: 999,
                fontSize: 10,
                fontWeight: 700,
                padding: '1px 5px',
              }}
            >
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      <div className="stat-grid">
        <div className="stat">
          <div className="k">Total spent</div>
          <div className="v">
            <Totals totals={spend} zero="—" />
          </div>
        </div>
        <div className="stat">
          <div className="k">Still owed</div>
          <div className="v">
            <Totals totals={owing} zero="—" />
          </div>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'list', label: `Transactions (${filtered.length})` },
            { value: 'breakdown', label: 'Breakdown' },
          ]}
        />
      </div>

      {mode === 'list' ? (
        <>
          {[...byMonth.entries()].map(([key, items]) => (
            <div key={key}>
              <div className="section-title">{monthLabel(key)}</div>
              <motion.div className="list" variants={listVariants} initial="initial" animate="animate">
                {items.map((v) => {
                  const card = cardById.get(v.tx.cardId);
                  const first = v.tx.lines[0];
                  const age = daysBetween(v.tx.date, todayISO());
                  return (
                    <TransactionRow
                      key={v.tx.id}
                      view={v}
                      label={labelForTx(v.tx.lines)}
                      cardLabel={card?.label ?? 'Deleted card'}
                      colour={card?.colour}
                      emoji={v.tx.lines.length === 1 && first.categoryId ? categoryById.get(first.categoryId)?.emoji : undefined}
                      overdueDays={
                        v.outstanding > 0 && age >= data.settings.reminderDays ? age : undefined
                      }
                      onClick={() => onOpenTx(v.tx.id)}
                    />
                  );
                })}
              </motion.div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="empty">
              <h3>Nothing matches</h3>
              <p>Try clearing the search or widening the filters.</p>
              <button
                className="btn"
                onClick={() => {
                  setQuery('');
                  setFilters(DEFAULT_FILTERS);
                }}
              >
                Reset
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="list" style={{ marginTop: 12 }}>
          {slices.map((s) => {
            const value = s.spend[primaryCurrency] ?? 0;
            return (
              <div className="bar-row" key={s.key}>
                <div className="row-between">
                  <div className="row" style={{ gap: 8, minWidth: 0 }}>
                    {s.emoji && <span>{s.emoji}</span>}
                    <span className="truncate" style={{ fontWeight: 550 }}>
                      {s.label}
                    </span>
                    {s.isCustom && <span className="badge badge--neutral">one-off</span>}
                  </div>
                  <span className="num small">
                    <Totals totals={s.spend} />
                  </span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${Math.round((value / maxSlice) * 100)}%` }} />
                </div>
                <div className="tiny dim">
                  {s.count} {s.count === 1 ? 'entry' : 'entries'}
                  {currencyKeys(s.outstanding).length > 0 && (
                    <>
                      {' · '}
                      <Totals totals={s.outstanding} /> still owed
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {slices.length === 0 && <div className="empty small">Nothing to break down yet.</div>}
        </div>
      )}

      <FilterSheet
        open={filterSheet}
        filters={filters}
        onChange={setFilters}
        onClose={() => setFilterSheet(false)}
      />
    </div>
  );
}

function FilterSheet({
  open,
  filters,
  onChange,
  onClose,
}: {
  open: boolean;
  filters: LedgerFilters;
  onChange: (f: LedgerFilters) => void;
  onClose: () => void;
}) {
  const { data, views } = useStore();
  const slices = useMemo(() => summariseCategories(data, views), [data, views]);
  const set = (patch: Partial<LedgerFilters>) => onChange({ ...filters, ...patch });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filters"
      footer={
        <div className="btn-row">
          <button className="btn" onClick={() => onChange(DEFAULT_FILTERS)}>
            Clear all
          </button>
          <button className="btn btn--primary" onClick={onClose}>
            Done
          </button>
        </div>
      }
    >
      <div className="stack">
        <Field label="Status">
          <Segmented
            value={filters.status}
            onChange={(status) => set({ status })}
            options={[
              { value: 'all', label: 'All' },
              { value: 'unpaid', label: 'Still owed' },
              { value: 'paid', label: 'Paid back' },
            ]}
          />
        </Field>

        <Field label="Card">
          <div className="chips">
            <button className="chip" aria-pressed={filters.cardId === 'all'} onClick={() => set({ cardId: 'all' })}>
              Any card
            </button>
            {data.cards.map((c) => (
              <button key={c.id} className="chip" aria-pressed={filters.cardId === c.id} onClick={() => set({ cardId: c.id })}>
                <span className="dot" style={{ background: c.colour }} />
                {c.label}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Card owner">
          <div className="chips">
            <button className="chip" aria-pressed={filters.personId === 'all'} onClick={() => set({ personId: 'all' })}>
              Anyone
            </button>
            {data.people.map((p) => (
              <button
                key={p.id}
                className="chip"
                aria-pressed={filters.personId === p.id}
                onClick={() => set({ personId: p.id })}
              >
                {p.name}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Category">
          <div className="chips">
            <button
              className="chip"
              aria-pressed={filters.categoryKey === 'all'}
              onClick={() => set({ categoryKey: 'all' })}
            >
              Anything
            </button>
            {slices.map((s) => (
              <button
                key={s.key}
                className="chip"
                aria-pressed={filters.categoryKey === s.key}
                onClick={() => set({ categoryKey: s.key })}
              >
                {s.emoji && <span>{s.emoji}</span>}
                {s.label}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Date range">
          <div className="chips">
            {(
              [
                ['all', 'All time'],
                ['thisMonth', 'This month'],
                ['lastMonth', 'Last month'],
                ['last90', 'Last 90 days'],
                ['custom', 'Custom'],
              ] as [RangeFilter, string][]
            ).map(([value, label]) => (
              <button key={value} className="chip" aria-pressed={filters.range === value} onClick={() => set({ range: value })}>
                {label}
              </button>
            ))}
          </div>
        </Field>

        {filters.range === 'custom' && (
          <div className="row" style={{ gap: 10 }}>
            <div className="field" style={{ flex: 1 }}>
              <label>From</label>
              <input className="input" type="date" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>To</label>
              <input className="input" type="date" value={filters.to} onChange={(e) => set({ to: e.target.value })} />
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export { formatMoney };
