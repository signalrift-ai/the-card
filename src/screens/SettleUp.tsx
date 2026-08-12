import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { allocateOldestFirst, outstandingForCard, summariseCards } from '../lib/selectors';
import { editableAmount, formatMoney, parseAmount } from '../lib/money';
import { formatDate, todayISO } from '../lib/util';
import { Field, Segmented, useToast } from '../components/ui';
import { BackIcon, CheckIcon } from '../components/Icons';

/**
 * Records money handed back to the card owner. A repayment is spread over the
 * chosen transactions oldest-first, so a partial payment clears the oldest debts
 * and leaves the rest outstanding.
 */
export function SettleUp({ id, back }: { id: string; back: () => void }) {
  const { data, views, addSettlement } = useStore();
  const toast = useToast();

  const card = data.cards.find((c) => c.id === id);
  const owner = card ? data.people.find((p) => p.id === card.ownerId) : undefined;
  const summary = useMemo(() => summariseCards(data, views).get(id), [data, views, id]);

  const currencies = useMemo(
    () => Object.keys(summary?.outstanding ?? {}).filter((c) => (summary?.outstanding[c] ?? 0) > 0).sort(),
    [summary],
  );

  const [currency, setCurrency] = useState(currencies[0] ?? data.settings.defaultCurrency);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [amountText, setAmountText] = useState('');
  const [touched, setTouched] = useState(false);

  const candidates = useMemo(() => outstandingForCard(views, id, currency), [views, id, currency]);

  const chosen = useMemo(
    () => candidates.filter((v) => selected === null || selected.has(v.tx.id)),
    [candidates, selected],
  );

  const maxMinor = chosen.reduce((n, v) => n + v.outstanding, 0);

  // Default the amount to everything selected, until the user types their own figure.
  useEffect(() => {
    if (!touched) setAmountText(editableAmount(maxMinor, currency));
  }, [maxMinor, currency, touched]);

  const requested = parseAmount(amountText || '0', currency);
  const amountMinor = Math.max(0, Math.min(requested, maxMinor));
  const allocations = useMemo(() => allocateOldestFirst(chosen, amountMinor), [chosen, amountMinor]);
  const allocatedIds = new Map(allocations.map((a) => [a.txId, a.amountMinor]));

  const categoryById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const labelForTx = (lines: { categoryId: string | null; customLabel: string | null }[]) =>
    lines.length > 1
      ? `${lines.length} items`
      : lines[0].categoryId
        ? categoryById.get(lines[0].categoryId)?.name ?? 'Category'
        : lines[0].customLabel || 'Other';

  const toggle = (txId: string) => {
    setSelected((prev) => {
      const next = new Set(prev ?? candidates.map((v) => v.tx.id));
      if (next.has(txId)) next.delete(txId);
      else next.add(txId);
      return next;
    });
  };

  const save = () => {
    if (allocations.length === 0) return;
    addSettlement({
      date,
      cardId: id,
      currency,
      amountMinor,
      note: note.trim(),
      allocations,
      auto: false,
    });
    toast(`${formatMoney(amountMinor, currency)} paid back${owner ? ` to ${owner.name}` : ''}`);
    back();
  };

  if (!card) {
    return (
      <div className="screen screen--plain">
        <div className="topbar">
          <button className="icon-btn" onClick={back} aria-label="Back">
            <BackIcon />
          </button>
          <h1>Card not found</h1>
        </div>
      </div>
    );
  }

  const fullyCleared = allocations.filter((a) => {
    const v = candidates.find((c) => c.tx.id === a.txId);
    return v && a.amountMinor >= v.outstanding;
  }).length;

  return (
    <div className="screen screen--plain">
      <div className="topbar">
        <button className="icon-btn" onClick={back} aria-label="Back">
          <BackIcon />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ fontSize: 20 }} className="truncate">
            Settle up
          </h1>
          <div className="tiny dim truncate">
            {card.label}
            {owner ? ` · ${owner.name}` : ''}
          </div>
        </div>
      </div>

      {currencies.length === 0 ? (
        <div className="empty">
          <h3>Nothing outstanding</h3>
          <p>This card is fully settled.</p>
          <button className="btn" onClick={back}>
            Go back
          </button>
        </div>
      ) : (
        <div className="stack">
          {currencies.length > 1 && (
            <Field label="Currency">
              <Segmented
                value={currency}
                onChange={(c) => {
                  setCurrency(c);
                  setSelected(null);
                  setTouched(false);
                }}
                options={currencies.map((c) => ({ value: c, label: c }))}
              />
            </Field>
          )}

          <Field
            label="Amount paid back"
            hint={`Up to ${formatMoney(maxMinor, currency)} across the transactions selected below.`}
          >
            <input
              className="input num"
              inputMode="decimal"
              value={amountText}
              onChange={(e) => {
                setTouched(true);
                setAmountText(e.target.value);
              }}
              onFocus={(e) => e.currentTarget.select()}
            />
          </Field>

          <div className="chips">
            <button
              className="chip"
              onClick={() => {
                setTouched(false);
                setSelected(null);
              }}
            >
              Everything
            </button>
            <button
              className="chip"
              onClick={() => {
                setTouched(true);
                setAmountText(editableAmount(Math.round(maxMinor / 2), currency));
              }}
            >
              Half
            </button>
            <button
              className="chip"
              onClick={() => {
                setTouched(true);
                setAmountText(editableAmount(maxMinor, currency));
              }}
            >
              {formatMoney(maxMinor, currency)}
            </button>
          </div>

          <div className="row" style={{ gap: 10 }}>
            <div className="field" style={{ flex: 1 }}>
              <label>Date paid</label>
              <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            </div>
          </div>

          <Field label="Note">
            <input
              className="input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Bank transfer, cash…"
            />
          </Field>

          <div className="section-title" style={{ marginBottom: 6 }}>
            Applies to
          </div>
          <div className="list">
            {candidates.map((v) => {
              const isSelected = selected === null || selected.has(v.tx.id);
              const applied = allocatedIds.get(v.tx.id) ?? 0;
              return (
                <button className="item" key={v.tx.id} onClick={() => toggle(v.tx.id)}>
                  <div
                    className="avatar"
                    style={{
                      background: isSelected ? 'var(--accent)' : 'var(--surface-2)',
                      color: isSelected ? '#fff' : 'var(--ink-3)',
                      width: 30,
                      height: 30,
                      borderRadius: 9,
                    }}
                  >
                    {isSelected ? <CheckIcon size={16} /> : ''}
                  </div>
                  <div className="item__body">
                    <div className="item__title truncate">{labelForTx(v.tx.lines)}</div>
                    <div className="item__meta">
                      {formatDate(v.tx.date)} · {formatMoney(v.outstanding, v.tx.currency)} owed
                    </div>
                  </div>
                  <div className="item__right">
                    {applied > 0 ? (
                      <>
                        <div className="item__amount">{formatMoney(applied, currency)}</div>
                        <span className={`badge ${applied >= v.outstanding ? 'badge--paid' : 'badge--partial'}`}>
                          {applied >= v.outstanding ? 'Cleared' : 'Part'}
                        </span>
                      </>
                    ) : (
                      <span className="badge badge--neutral">{isSelected ? 'Not covered' : 'Skipped'}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="panel small muted">
            {formatMoney(amountMinor, currency)} will clear {fullyCleared} of {allocations.length || 0}{' '}
            {allocations.length === 1 ? 'transaction' : 'transactions'} in full, oldest first.
            {requested > maxMinor && (
              <div style={{ marginTop: 6, color: 'var(--warn)' }}>
                Capped at {formatMoney(maxMinor, currency)} — that’s all that is outstanding on the selected items.
              </div>
            )}
          </div>

          <button className="btn btn--primary btn--block" onClick={save} disabled={allocations.length === 0}>
            Record {formatMoney(amountMinor, currency)} paid back
          </button>
        </div>
      )}
    </div>
  );
}
