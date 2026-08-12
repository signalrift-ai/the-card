import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { currencyKeys, summariseCards } from '../lib/selectors';
import { formatMoney } from '../lib/money';
import { daysBetween, formatDate, friendlyDate, todayISO } from '../lib/util';
import { CardFace, Totals, TransactionRow } from '../components/common';
import { CardEditorSheet } from '../components/CardEditorSheet';
import { Segmented, useConfirm, useToast } from '../components/ui';
import { BackIcon, HandshakeIcon, ShareIcon, TrashIcon } from '../components/Icons';
import { buildStatementText } from '../lib/backup';
import type { Route } from '../lib/router';

export function CardDetail({
  id,
  go,
  back,
  onOpenTx,
}: {
  id: string;
  go: (r: Route) => void;
  back: () => void;
  onOpenTx: (txId: string) => void;
}) {
  const { data, views, updateCard, deleteCard, deleteSettlement } = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const [tab, setTab] = useState<'open' | 'all' | 'repayments'>('open');
  const [editSheet, setEditSheet] = useState(false);

  const card = data.cards.find((c) => c.id === id);
  const owner = card ? data.people.find((p) => p.id === card.ownerId) : undefined;
  const summary = useMemo(() => summariseCards(data, views).get(id), [data, views, id]);

  const categoryById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  const cardViews = useMemo(
    () =>
      views
        .filter((v) => v.tx.cardId === id)
        .sort((a, b) => (b.tx.date === a.tx.date ? b.tx.createdAt.localeCompare(a.tx.createdAt) : b.tx.date.localeCompare(a.tx.date))),
    [views, id],
  );

  const open = cardViews.filter((v) => v.outstanding > 0);
  const settlements = useMemo(
    () => data.settlements.filter((s) => s.cardId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [data.settlements, id],
  );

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

  const labelForTx = (lines: { categoryId: string | null; customLabel: string | null }[]) =>
    lines.length > 1
      ? `${lines.length} items`
      : lines[0].categoryId
        ? categoryById.get(lines[0].categoryId)?.name ?? 'Category'
        : lines[0].customLabel || 'Other';

  const shareStatement = async () => {
    const text = buildStatementText(
      owner?.name ?? 'the card owner',
      card.label,
      open.map((v) => ({
        date: formatDate(v.tx.date, { day: '2-digit', month: 'short' }),
        label: labelForTx(v.tx.lines),
        amountMinor: v.outstanding,
        currency: v.tx.currency,
      })),
      summary?.outstanding ?? {},
    );
    if (navigator.share) {
      try {
        await navigator.share({ title: `Owed to ${owner?.name ?? ''}`, text });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('Statement copied to clipboard');
    } catch {
      toast('Could not share the statement');
    }
  };

  const removeCard = async () => {
    const ok = await confirm({
      title: `Delete ${card.label}?`,
      message: `This also deletes its ${summary?.txCount ?? 0} transactions and every repayment recorded against it. Export a backup first if you want to keep the history.`,
      confirmLabel: 'Delete card',
      danger: true,
    });
    if (!ok) return;
    deleteCard(card.id);
    toast('Card deleted');
    back();
  };

  const removeSettlement = async (settlementId: string, amount: number, currency: string) => {
    const ok = await confirm({
      title: 'Undo this repayment?',
      message: `${formatMoney(amount, currency)} will go back onto the outstanding balance.`,
      confirmLabel: 'Undo',
      danger: true,
    });
    if (!ok) return;
    deleteSettlement(settlementId);
    toast('Repayment removed');
  };

  const hasOutstanding = currencyKeys(summary?.outstanding ?? {}).length > 0;

  return (
    <div className="screen screen--plain">
      <div className="topbar">
        <button className="icon-btn" onClick={back} aria-label="Back">
          <BackIcon />
        </button>
        <h1 style={{ fontSize: 20 }} className="truncate">
          {card.label}
        </h1>
        <button className="btn btn--sm" onClick={() => setEditSheet(true)}>
          Edit
        </button>
      </div>

      <CardFace
        card={card}
        owner={owner}
        outstanding={summary?.outstanding ?? {}}
        caption={owner ? `You owe ${owner.name}` : 'Outstanding'}
      />

      <div className="stat-grid" style={{ marginTop: 12 }}>
        <div className="stat">
          <div className="k">Total spent</div>
          <div className="v">
            <Totals totals={summary?.spend ?? {}} zero="—" />
          </div>
        </div>
        <div className="stat">
          <div className="k">Open items</div>
          <div className="v">{summary?.unpaidCount ?? 0}</div>
        </div>
      </div>

      <div className="btn-row" style={{ marginTop: 12 }}>
        <button className="btn btn--primary" onClick={() => go({ name: 'settle', id: card.id })} disabled={!hasOutstanding}>
          <HandshakeIcon /> Settle up
        </button>
        <button className="btn" onClick={shareStatement} disabled={open.length === 0}>
          <ShareIcon /> Share
        </button>
      </div>

      <div style={{ marginTop: 16 }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'open', label: `Open (${open.length})` },
            { value: 'all', label: `All (${cardViews.length})` },
            { value: 'repayments', label: `Paid (${settlements.length})` },
          ]}
        />
      </div>

      {tab !== 'repayments' && (
        <div className="list" style={{ marginTop: 12 }}>
          {(tab === 'open' ? open : cardViews).map((v) => {
            const first = v.tx.lines[0];
            const age = daysBetween(v.tx.date, todayISO());
            return (
              <TransactionRow
                key={v.tx.id}
                view={v}
                label={labelForTx(v.tx.lines)}
                cardLabel={friendlyDate(v.tx.date)}
                colour={card.colour}
                emoji={v.tx.lines.length === 1 && first.categoryId ? categoryById.get(first.categoryId)?.emoji : undefined}
                overdueDays={v.outstanding > 0 && age >= data.settings.reminderDays ? age : undefined}
                onClick={() => onOpenTx(v.tx.id)}
              />
            );
          })}
          {(tab === 'open' ? open : cardViews).length === 0 && (
            <div className="empty small">
              {tab === 'open' ? 'Nothing outstanding on this card.' : 'No transactions on this card yet.'}
            </div>
          )}
        </div>
      )}

      {tab === 'repayments' && (
        <div className="list" style={{ marginTop: 12 }}>
          {settlements.map((s) => (
            <div className="item" key={s.id} style={{ cursor: 'default' }}>
              <div className="item__body">
                <div className="item__title">{formatMoney(s.amountMinor, s.currency)}</div>
                <div className="item__meta">
                  {formatDate(s.date)} · {s.allocations.length} {s.allocations.length === 1 ? 'transaction' : 'transactions'}
                  {s.note ? ` · ${s.note}` : s.auto ? ' · marked paid' : ''}
                </div>
              </div>
              <button
                className="icon-btn"
                onClick={() => removeSettlement(s.id, s.amountMinor, s.currency)}
                aria-label="Undo repayment"
              >
                <TrashIcon size={17} />
              </button>
            </div>
          ))}
          {settlements.length === 0 && <div className="empty small">No repayments recorded yet.</div>}
        </div>
      )}

      <div className="stack" style={{ marginTop: 22 }}>
        <button
          className="btn btn--block"
          onClick={() => {
            updateCard(card.id, { archived: !card.archived });
            toast(card.archived ? 'Card restored' : 'Card archived');
          }}
        >
          {card.archived ? 'Restore card' : 'Archive card'}
        </button>
        <button className="btn btn--danger btn--block" onClick={removeCard}>
          <TrashIcon /> Delete card and its history
        </button>
      </div>

      <CardEditorSheet open={editSheet} cardId={card.id} onClose={() => setEditSheet(false)} />
    </div>
  );
}
