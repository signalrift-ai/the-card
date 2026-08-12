import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { addTotals, summariseCards, type CurrencyTotals } from '../lib/selectors';
import { daysBetween, friendlyDate, todayISO } from '../lib/util';
import { CardFace, Totals, TransactionRow } from '../components/common';
import { Field, Sheet, useConfirm, useToast } from '../components/ui';
import { BackIcon, TrashIcon } from '../components/Icons';
import type { Route } from '../lib/router';

export function PersonDetail({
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
  const { data, views, updatePerson, deletePerson } = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const [editSheet, setEditSheet] = useState(false);
  const [name, setName] = useState('');

  const person = data.people.find((p) => p.id === id);
  const cards = useMemo(() => data.cards.filter((c) => c.ownerId === id), [data.cards, id]);
  const cardIds = useMemo(() => new Set(cards.map((c) => c.id)), [cards]);
  const cardSummaries = useMemo(() => summariseCards(data, views), [data, views]);
  const categoryById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

  const outstanding: CurrencyTotals = useMemo(
    () => cards.reduce<CurrencyTotals>((acc, c) => addTotals(acc, cardSummaries.get(c.id)?.outstanding ?? {}), {}),
    [cards, cardSummaries],
  );

  const personViews = useMemo(
    () =>
      views
        .filter((v) => cardIds.has(v.tx.cardId))
        .sort((a, b) => (b.tx.date === a.tx.date ? b.tx.createdAt.localeCompare(a.tx.createdAt) : b.tx.date.localeCompare(a.tx.date))),
    [views, cardIds],
  );

  if (!person) {
    return (
      <div className="screen screen--plain">
        <div className="topbar">
          <button className="icon-btn" onClick={back} aria-label="Back">
            <BackIcon />
          </button>
          <h1>Person not found</h1>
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

  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${person.name}?`,
      message: `Their ${cards.length} ${cards.length === 1 ? 'card' : 'cards'} and all associated transactions will be deleted too.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    deletePerson(person.id);
    toast('Person deleted');
    back();
  };

  const open = personViews.filter((v) => v.outstanding > 0);

  return (
    <div className="screen screen--plain">
      <div className="topbar">
        <button className="icon-btn" onClick={back} aria-label="Back">
          <BackIcon />
        </button>
        <h1 style={{ fontSize: 20 }} className="truncate">
          {person.name}
        </h1>
        <button
          className="btn btn--sm"
          onClick={() => {
            setName(person.name);
            setEditSheet(true);
          }}
        >
          Edit
        </button>
      </div>

      <div className="hero">
        <div className="label">You owe {person.name}</div>
        <Totals totals={outstanding} className="figure" zero="Nothing — all settled" />
        <div className="foot">
          <span>
            {cards.length} {cards.length === 1 ? 'card' : 'cards'}
          </span>
          <span>
            {open.length} open {open.length === 1 ? 'item' : 'items'}
          </span>
        </div>
      </div>

      <div className="section-title">Their cards</div>
      <div className="stack">
        {cards.map((card) => {
          const s = cardSummaries.get(card.id);
          return (
            <CardFace
              key={card.id}
              card={card}
              owner={person}
              outstanding={s?.outstanding ?? {}}
              caption={
                s && s.unpaidCount > 0
                  ? `${s.unpaidCount} unpaid · oldest ${friendlyDate(s.oldestUnpaidDate ?? todayISO())}`
                  : 'Nothing outstanding'
              }
              onClick={() => go({ name: 'card', id: card.id })}
            />
          );
        })}
        {cards.length === 0 && <div className="empty small">No cards for this person yet.</div>}
      </div>

      <div className="section-title">Still owed</div>
      <div className="list">
        {open.map((v) => {
          const card = data.cards.find((c) => c.id === v.tx.cardId);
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
              overdueDays={age >= data.settings.reminderDays ? age : undefined}
              onClick={() => onOpenTx(v.tx.id)}
            />
          );
        })}
        {open.length === 0 && <div className="empty small">Nothing outstanding with {person.name}.</div>}
      </div>

      <button className="btn btn--danger btn--block" style={{ marginTop: 22 }} onClick={remove}>
        <TrashIcon /> Delete person
      </button>

      <Sheet
        open={editSheet}
        onClose={() => setEditSheet(false)}
        title="Edit person"
        footer={
          <button
            className="btn btn--primary btn--block"
            disabled={!name.trim()}
            onClick={() => {
              updatePerson(person.id, { name: name.trim() });
              setEditSheet(false);
            }}
          >
            Save
          </button>
        }
      >
        <Field label="Name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="words" />
        </Field>
      </Sheet>
    </div>
  );
}
