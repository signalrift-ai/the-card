import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { summariseCards, summarisePeople } from '../lib/selectors';
import { friendlyDate, initials, todayISO } from '../lib/util';
import { motion } from 'framer-motion';
import { itemVariants, listVariants } from '../lib/motion';
import { CardFace, Totals } from '../components/common';
import { CardEditorSheet } from '../components/CardEditorSheet';
import { Field, Sheet } from '../components/ui';
import type { Route } from '../lib/router';
import { PALETTE, nextColour } from '../lib/util';
import { ChevronIcon } from '../components/Icons';

export function Cards({ go }: { go: (r: Route) => void }) {
  const { data, views, addPerson } = useStore();
  const [cardSheet, setCardSheet] = useState(false);
  const [personSheet, setPersonSheet] = useState(false);
  const [personName, setPersonName] = useState('');

  const cardSummaries = useMemo(() => summariseCards(data, views), [data, views]);
  const peopleSummaries = useMemo(() => summarisePeople(data, cardSummaries), [data, cardSummaries]);
  const personById = useMemo(() => new Map(data.people.map((p) => [p.id, p])), [data.people]);

  const active = data.cards.filter((c) => !c.archived);
  const archived = data.cards.filter((c) => c.archived);

  const savePerson = () => {
    const name = personName.trim();
    if (!name) return;
    addPerson({ name, colour: nextColour(data.people.length) });
    setPersonName('');
    setPersonSheet(false);
  };

  return (
    <div className="screen">
      <div className="topbar">
        <h1>Cards</h1>
        <button className="btn btn--primary btn--sm" onClick={() => setCardSheet(true)}>
          + Card
        </button>
      </div>

      {active.length === 0 ? (
        <div className="empty">
          <h3>No cards yet</h3>
          <p>Add the card you borrow and say who it belongs to. You can add as many as you like.</p>
          <button className="btn btn--primary" onClick={() => setCardSheet(true)}>
            Add a card
          </button>
        </div>
      ) : (
        <motion.div className="stack" variants={listVariants} initial="initial" animate="animate">
          {active.map((card) => {
            const s = cardSummaries.get(card.id);
            return (
              <motion.div key={card.id} variants={itemVariants}>
              <CardFace
                card={card}
                owner={personById.get(card.ownerId)}
                outstanding={s?.outstanding ?? {}}
                caption={
                  s && s.unpaidCount > 0
                    ? `${s.unpaidCount} unpaid · oldest ${friendlyDate(s.oldestUnpaidDate ?? todayISO())}`
                    : `${s?.txCount ?? 0} transactions · all settled`
                }
                onClick={() => go({ name: 'card', id: card.id })}
              />
              </motion.div>
            );
          })}
        </motion.div>
      )}

      <div className="row-between" style={{ marginTop: 24, marginBottom: 10 }}>
        <div className="section-title" style={{ margin: 0 }}>
          Card owners
        </div>
        <button className="btn btn--ghost btn--sm" onClick={() => setPersonSheet(true)}>
          + Person
        </button>
      </div>

      <div className="list">
        {data.people.map((p) => {
          const s = peopleSummaries.get(p.id);
          return (
            <button key={p.id} className="item" onClick={() => go({ name: 'person', id: p.id })}>
              <div className="avatar" style={{ background: p.colour }}>
                {initials(p.name)}
              </div>
              <div className="item__body">
                <div className="item__title">{p.name}</div>
                <div className="item__meta">
                  {s?.cardCount ?? 0} {s?.cardCount === 1 ? 'card' : 'cards'}
                </div>
              </div>
              <div className="item__right">
                <div className="item__amount">
                  <Totals totals={s?.outstanding ?? {}} zero="Settled" />
                </div>
              </div>
              <ChevronIcon />
            </button>
          );
        })}
        {data.people.length === 0 && <div className="empty small">Nobody added yet.</div>}
      </div>

      {archived.length > 0 && (
        <>
          <div className="section-title">Archived cards</div>
          <div className="list">
            {archived.map((c) => (
              <button key={c.id} className="item" onClick={() => go({ name: 'card', id: c.id })}>
                <div className="avatar" style={{ background: c.colour }}>
                  {initials(c.label)}
                </div>
                <div className="item__body">
                  <div className="item__title">{c.label}</div>
                  <div className="item__meta">Archived — hidden from new entries</div>
                </div>
                <ChevronIcon />
              </button>
            ))}
          </div>
        </>
      )}

      <CardEditorSheet open={cardSheet} onClose={() => setCardSheet(false)} />

      <Sheet
        open={personSheet}
        onClose={() => setPersonSheet(false)}
        title="New card owner"
        footer={
          <button className="btn btn--primary btn--block" onClick={savePerson} disabled={!personName.trim()}>
            Add person
          </button>
        }
      >
        <Field label="Name" hint="The person you hand the money back to.">
          <input
            className="input"
            autoFocus
            value={personName}
            onChange={(e) => setPersonName(e.target.value)}
            placeholder="Dad"
            autoCapitalize="words"
          />
        </Field>
      </Sheet>
    </div>
  );
}

export { PALETTE };
