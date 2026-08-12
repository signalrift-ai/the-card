import { useMemo } from 'react';
import { useStore } from '../lib/store';
import { formatMoney } from '../lib/money';
import type { ID } from '../lib/types';
import { daysBetween, formatDate, haptic, todayISO } from '../lib/util';
import { ReceiptImage, StatusBadge } from './common';
import { Sheet, useConfirm, useToast } from './ui';
import { CheckIcon, TrashIcon } from './Icons';
import { removeReceipt } from '../lib/receipts';

/** Tap a transaction anywhere in the app and this is what opens. */
export function TransactionSheet({
  txId,
  onClose,
  onEdit,
}: {
  txId: ID | null;
  onClose: () => void;
  onEdit: (id: ID) => void;
}) {
  const { data, views, markPaid, unmarkPaid, deleteTransaction } = useStore();
  const confirm = useConfirm();
  const toast = useToast();

  const view = txId ? views.find((v) => v.tx.id === txId) : undefined;

  const lookups = useMemo(
    () => ({
      card: view ? data.cards.find((c) => c.id === view.tx.cardId) : undefined,
      categories: new Map(data.categories.map((c) => [c.id, c])),
    }),
    [view, data.cards, data.categories],
  );

  const owner = lookups.card ? data.people.find((p) => p.id === lookups.card?.ownerId) : undefined;

  const settlements = useMemo(
    () =>
      txId
        ? data.settlements
            .filter((s) => s.allocations.some((a) => a.txId === txId))
            .map((s) => ({ s, amount: s.allocations.filter((a) => a.txId === txId).reduce((n, a) => n + a.amountMinor, 0) }))
            .sort((a, b) => b.s.date.localeCompare(a.s.date))
        : [],
    [data.settlements, txId],
  );

  if (!view) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;

  const { tx, owed, paid, outstanding, status } = view;
  const age = daysBetween(tx.date, todayISO());

  const togglePaid = () => {
    haptic(12);
    if (status === 'paid') {
      unmarkPaid(tx.id);
      toast('Marked as still owed');
    } else {
      markPaid(tx.id);
      toast(`${formatMoney(outstanding, tx.currency)} marked paid back`);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this transaction?',
      message: 'It will be removed from every balance and from any repayment it was part of.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    if (tx.receiptId) await removeReceipt(tx.receiptId);
    deleteTransaction(tx.id);
    toast('Transaction deleted');
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={formatDate(tx.date)}>
      <div className="stack">
        <div className="row-between">
          <div>
            <div className="num" style={{ fontSize: 32, fontWeight: 750, letterSpacing: '-0.02em' }}>
              {formatMoney(owed, tx.currency)}
            </div>
            <div className="small muted">
              {lookups.card?.label ?? 'Deleted card'}
              {owner ? ` · owed to ${owner.name}` : ''}
            </div>
          </div>
          <StatusBadge status={status} overdueDays={outstanding > 0 && age >= data.settings.reminderDays ? age : undefined} />
        </div>

        {owed !== tx.amountMinor && (
          <div className="small muted">
            Full transaction was {formatMoney(tx.amountMinor, tx.currency)} — the rest is someone else’s share.
          </div>
        )}

        <div className="list">
          {tx.lines.map((l) => {
            const cat = l.categoryId ? lookups.categories.get(l.categoryId) : undefined;
            return (
              <div className="item" key={l.id} style={{ cursor: 'default' }}>
                <div className="item__body">
                  <div className="item__title">
                    {cat?.emoji ? `${cat.emoji} ` : ''}
                    {cat?.name ?? l.customLabel ?? 'Other'}
                  </div>
                  {!cat && l.customLabel && <div className="item__meta">One-off label, not saved to your list</div>}
                  {!l.mine && <div className="item__meta">Someone else’s share</div>}
                </div>
                <div className="item__right">
                  <div className={`item__amount${l.mine ? '' : ' dim'}`}>{formatMoney(l.amountMinor, tx.currency)}</div>
                </div>
              </div>
            );
          })}
        </div>

        {paid > 0 && status !== 'paid' && (
          <div>
            <div className="row-between small">
              <span className="muted">Paid back {formatMoney(paid, tx.currency)}</span>
              <span className="muted">{formatMoney(outstanding, tx.currency)} left</span>
            </div>
            <div className="progress" style={{ marginTop: 6 }}>
              <span style={{ width: `${Math.round((paid / Math.max(owed, 1)) * 100)}%` }} />
            </div>
          </div>
        )}

        {tx.note && <div className="panel small">{tx.note}</div>}

        {tx.receiptId && <ReceiptImage id={tx.receiptId} />}

        {settlements.length > 0 && (
          <div>
            <div className="section-title" style={{ marginTop: 4 }}>
              Repayments
            </div>
            <div className="list">
              {settlements.map(({ s, amount }) => (
                <div className="item" key={s.id} style={{ cursor: 'default' }}>
                  <div className="item__body">
                    <div className="item__title">{formatDate(s.date)}</div>
                    <div className="item__meta">{s.auto ? 'Marked paid' : s.note || 'Settle up'}</div>
                  </div>
                  <div className="item__right">
                    <div className="item__amount">{formatMoney(amount, s.currency)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="btn-row">
          <button className={status === 'paid' ? 'btn' : 'btn btn--primary'} onClick={togglePaid}>
            <CheckIcon /> {status === 'paid' ? 'Mark unpaid' : 'Mark paid back'}
          </button>
          <button className="btn" onClick={() => onEdit(tx.id)}>
            Edit
          </button>
        </div>
        <button className="btn btn--danger btn--block" onClick={remove}>
          <TrashIcon /> Delete
        </button>
      </div>
    </Sheet>
  );
}
