import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import {
  currencyKeys,
  summariseCards,
  summarisePeople,
  totalsByCurrency,
  type CurrencyTotals,
} from '../lib/selectors';
import { overdueViews } from '../lib/reminders';
import { formatMoney } from '../lib/money';
import { daysBetween, friendlyDate, initials, todayISO } from '../lib/util';
import { CardFace, Totals, TransactionRow } from '../components/common';
import { Segmented } from '../components/ui';
import { BackupReminder } from '../components/BackupReminder';
import { DriveBanner } from '../components/DriveBackup';
import { LogoMark, Wordmark } from '../components/Logo';
import { ClockIcon } from '../components/Icons';
import { itemVariants, listVariants, spring } from '../lib/motion';
import { motion } from 'framer-motion';
import type { Route } from '../lib/router';

export function Home({ go, onOpenTx }: { go: (r: Route) => void; onOpenTx: (id: string) => void }) {
  const { data, views } = useStore();
  const [grouping, setGrouping] = useState<'card' | 'person'>('card');

  const cardSummaries = useMemo(() => summariseCards(data, views), [data, views]);
  const peopleSummaries = useMemo(() => summarisePeople(data, cardSummaries), [data, cardSummaries]);

  const outstanding: CurrencyTotals = useMemo(() => totalsByCurrency(views), [views]);
  const outstandingKeys = currencyKeys(outstanding);
  const unpaidCount = views.filter((v) => v.outstanding > 0).length;

  const overdue = useMemo(
    () => overdueViews(views, data.settings.reminderDays),
    [views, data.settings.reminderDays],
  );

  const thisMonth = todayISO().slice(0, 7);
  const monthSpend = useMemo(() => {
    const totals: CurrencyTotals = {};
    for (const v of views) {
      if (v.tx.date.startsWith(thisMonth)) totals[v.tx.currency] = (totals[v.tx.currency] ?? 0) + v.owed;
    }
    return totals;
  }, [views, thisMonth]);

  const recent = useMemo(
    () =>
      [...views]
        .sort((a, b) => (b.tx.date === a.tx.date ? b.tx.createdAt.localeCompare(a.tx.createdAt) : b.tx.date.localeCompare(a.tx.date)))
        .slice(0, 6),
    [views],
  );

  const categoryById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const cardById = useMemo(() => new Map(data.cards.map((c) => [c.id, c])), [data.cards]);
  const personById = useMemo(() => new Map(data.people.map((p) => [p.id, p])), [data.people]);

  const labelForTx = (lines: { categoryId: string | null; customLabel: string | null }[]) =>
    lines.length > 1
      ? `${lines.length} items`
      : lines[0].categoryId
        ? categoryById.get(lines[0].categoryId)?.name ?? 'Category'
        : lines[0].customLabel || 'Other';

  if (data.cards.length === 0) {
    return (
      <div className="screen">
        <div className="topbar">
          <LogoMark size={30} />
          <Wordmark />
        </div>
        <motion.div className="hero" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
          <div className="label">Welcome</div>
          <div className="figure" style={{ fontSize: 26 }}>
            Nothing owed yet
          </div>
          <div className="foot">Add the card you borrow, then start logging what you spend on it.</div>
        </motion.div>
        <div className="panel stack" style={{ marginTop: 16 }}>
          <h3>How it works</h3>
          <ol className="small muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
            <li>Add a card and say who owns it.</li>
            <li>Log each payment you make on it.</li>
            <li>When you hand the money back, settle up — in full or part.</li>
          </ol>
          <button className="btn btn--primary" onClick={() => go({ name: 'cards' })}>
            Add your first card
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="topbar">
        <LogoMark size={30} />
        <Wordmark />
      </div>

      <motion.div className="hero" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
        <div className="label">You still owe</div>
        {outstandingKeys.length === 0 ? (
          <div className="figure">All settled</div>
        ) : (
          <div className="hero__figures">
            {outstandingKeys.map((c) => (
              <motion.div
                className="figure"
                key={c}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring, delay: 0.06 }}
              >
                {formatMoney(outstanding[c], c)}
              </motion.div>
            ))}
          </div>
        )}
        <div className="foot">
          <span>
            {unpaidCount} open {unpaidCount === 1 ? 'transaction' : 'transactions'}
          </span>
          <span>
            This month: <Totals totals={monthSpend} zero="nothing" />
          </span>
        </div>
      </motion.div>

      <BackupReminder />
      <DriveBanner />

      {overdue.length > 0 && (
        <div className="banner" style={{ marginTop: 14 }} role="status">
          <ClockIcon />
          <div>
            <strong>
              {overdue.length} {overdue.length === 1 ? 'transaction is' : 'transactions are'} over{' '}
              {data.settings.reminderDays} days old
            </strong>
            <div className="small muted">
              The oldest is from {friendlyDate(overdue[0].tx.date)} —{' '}
              {daysBetween(overdue[0].tx.date, todayISO())} days ago.
            </div>
          </div>
        </div>
      )}

      <div className="section-title">Outstanding by</div>
      <Segmented
        value={grouping}
        onChange={setGrouping}
        options={[
          { value: 'card', label: 'Card' },
          { value: 'person', label: 'Person' },
        ]}
      />

      {grouping === 'card' ? (
        <motion.div
          className="stack"
          style={{ marginTop: 12 }}
          variants={listVariants}
          initial="initial"
          animate="animate"
        >
          {data.cards
            .filter((c) => !c.archived)
            .map((card) => {
              const s = cardSummaries.get(card.id);
              return (
                <motion.div key={card.id} variants={itemVariants}>
                <CardFace
                  key={card.id}
                  card={card}
                  owner={personById.get(card.ownerId)}
                  outstanding={s?.outstanding ?? {}}
                  caption={
                    s && s.unpaidCount > 0
                      ? `${s.unpaidCount} unpaid · oldest ${friendlyDate(s.oldestUnpaidDate ?? todayISO())}`
                      : 'Nothing outstanding'
                  }
                  onClick={() => go({ name: 'card', id: card.id })}
                />
                </motion.div>
              );
            })}
        </motion.div>
      ) : (
        <motion.div className="list" style={{ marginTop: 12 }} variants={listVariants} initial="initial" animate="animate">
          {data.people.map((person) => {
            const s = peopleSummaries.get(person.id);
            return (
              <motion.button
                key={person.id}
                variants={itemVariants}
                className="item"
                onClick={() => go({ name: 'person', id: person.id })}
              >
                <div className="avatar" style={{ background: person.colour }}>
                  {initials(person.name)}
                </div>
                <div className="item__body">
                  <div className="item__title">{person.name}</div>
                  <div className="item__meta">
                    {s?.cardCount ?? 0} {s?.cardCount === 1 ? 'card' : 'cards'} · {s?.unpaidCount ?? 0} unpaid
                  </div>
                </div>
                <div className="item__right">
                  <div className="item__amount">
                    <Totals totals={s?.outstanding ?? {}} zero="Settled" />
                  </div>
                </div>
              </motion.button>
            );
          })}
          {data.people.length === 0 && <div className="empty small">No card owners yet.</div>}
        </motion.div>
      )}

      <div className="row-between" style={{ marginTop: 22, marginBottom: 10 }}>
        <div className="section-title" style={{ margin: 0 }}>
          Recent
        </div>
        <button className="btn btn--ghost btn--sm" onClick={() => go({ name: 'ledger' })}>
          See all
        </button>
      </div>

      <motion.div className="list" variants={listVariants} initial="initial" animate="animate">
        {recent.map((v) => {
          const card = cardById.get(v.tx.cardId);
          const firstLine = v.tx.lines[0];
          return (
            <TransactionRow
              key={v.tx.id}
              view={v}
              label={labelForTx(v.tx.lines)}
              cardLabel={card?.label ?? 'Deleted card'}
              colour={card?.colour}
              emoji={v.tx.lines.length === 1 && firstLine.categoryId ? categoryById.get(firstLine.categoryId)?.emoji : undefined}
              onClick={() => onOpenTx(v.tx.id)}
            />
          );
        })}
        {recent.length === 0 && (
          <div className="empty small">
            Nothing logged yet. Tap <strong>+</strong> to add your first transaction.
          </div>
        )}
      </motion.div>
    </div>
  );
}
