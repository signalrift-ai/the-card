import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { itemVariants, tapSoft } from '../lib/motion';
import { formatMoney } from '../lib/money';
import type { CurrencyTotals } from '../lib/selectors';
import { currencyKeys } from '../lib/selectors';
import type { Card, Person, TxStatus } from '../lib/types';
import { friendlyDate, initials } from '../lib/util';
import { receiptUrl } from '../lib/receipts';
import type { TxView } from '../lib/selectors';
import { ChevronIcon, SplitIcon, TagIcon } from './Icons';

/** Renders one line per currency so amounts in different currencies never merge. */
export function Totals({
  totals,
  zero = '—',
  className = '',
  compact = false,
}: {
  totals: CurrencyTotals;
  zero?: string;
  className?: string;
  compact?: boolean;
}) {
  const keys = currencyKeys(totals);
  if (keys.length === 0) return <span className={className}>{zero}</span>;
  return (
    <>
      {keys.map((c, i) => (
        <span key={c} className={className} style={i > 0 ? { display: 'block' } : undefined}>
          {formatMoney(totals[c], c, { compact })}
        </span>
      ))}
    </>
  );
}

export function StatusBadge({ status, overdueDays }: { status: TxStatus; overdueDays?: number }) {
  if (status === 'paid') return <span className="badge badge--paid">Paid back</span>;
  if (overdueDays !== undefined && overdueDays > 0) {
    return <span className="badge badge--overdue">{overdueDays}d overdue</span>;
  }
  if (status === 'partial') return <span className="badge badge--partial">Part paid</span>;
  return <span className="badge badge--unpaid">Owed</span>;
}

export function Avatar({ person, card }: { person?: Person; card?: Card }) {
  const colour = card?.colour ?? person?.colour ?? '#6c5ce7';
  const text = card ? initials(card.label) : person ? initials(person.name) : '?';
  return (
    <div className="avatar" style={{ background: colour }}>
      {text}
    </div>
  );
}

/**
 * A saved category shows the emoji the user picked for it. Anything without one —
 * a split, or a one-off "Other" label — falls back to a vector glyph rather than
 * initials, which read as noise at this size.
 */
export function CategoryAvatar({
  emoji,
  colour,
  variant = 'tag',
}: {
  emoji?: string;
  colour?: string;
  variant?: 'tag' | 'split';
}) {
  if (emoji) return <div className="avatar avatar--emoji">{emoji}</div>;
  return (
    <div className="avatar" style={{ background: colour ?? 'var(--accent)' }}>
      {variant === 'split' ? <SplitIcon size={19} strokeWidth={2} /> : <TagIcon size={19} strokeWidth={2} />}
    </div>
  );
}

export function CardFace({
  card,
  owner,
  outstanding,
  caption,
  onClick,
}: {
  card: Card;
  owner?: Person;
  outstanding: CurrencyTotals;
  caption: string;
  onClick?: () => void;
}) {
  return (
    <motion.button
      className="card-face"
      style={{ background: `linear-gradient(145deg, ${card.colour} 0%, ${shade(card.colour, -28)} 100%)` }}
      whileTap={onClick ? tapSoft : undefined}
      onClick={onClick}
    >
      <div className="card-face__top">
        <div>
          <div className="card-face__label">{card.label}</div>
          <div className="card-face__owner">
            {owner ? owner.name : 'No owner'}
            {card.last4 ? ` · ···· ${card.last4}` : ''}
          </div>
        </div>
        {card.network && <div className="card-face__caption">{card.network}</div>}
      </div>
      <div>
        <div className="card-face__caption">{caption}</div>
        <div className="card-face__amount">
          <Totals totals={outstanding} zero="All settled" />
        </div>
      </div>
    </motion.button>
  );
}

/** Darkens (or lightens) a hex colour for the card gradient. */
export function shade(hex: string, percent: number): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!m) return hex;
  const adjust = (v: number) => Math.max(0, Math.min(255, Math.round(v + (percent / 100) * 255)));
  const [r, g, b] = [1, 2, 3].map((i) => adjust(Number.parseInt(m[i], 16)));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function TransactionRow({
  view,
  label,
  cardLabel,
  colour,
  emoji,
  overdueDays,
  onClick,
}: {
  view: TxView;
  label: string;
  cardLabel: string;
  colour?: string;
  emoji?: string;
  overdueDays?: number;
  onClick: () => void;
}) {
  const { tx, status, outstanding, owed } = view;
  const hasOtherShare = owed !== tx.amountMinor;

  // `variants` only fires when a motion parent drives it; in a plain list the row
  // simply renders as-is, so this is safe to apply everywhere. Press feedback is
  // the CSS background change — scaling a full-width row reads as a glitch.
  return (
    <motion.button className="item" variants={itemVariants} onClick={onClick}>
      <CategoryAvatar emoji={emoji} colour={colour} variant={tx.lines.length > 1 ? 'split' : 'tag'} />
      <div className="item__body">
        <div className="item__title truncate">{label}</div>
        <div className="item__meta">
          <span>{friendlyDate(tx.date)}</span>
          <span className="dim">·</span>
          <span className="truncate">{cardLabel}</span>
          {tx.receiptId && (
            <>
              <span className="dim">·</span>
              <span aria-label="Has a receipt photo">📎</span>
            </>
          )}
        </div>
        {tx.note && <div className="tiny dim truncate">{tx.note}</div>}
      </div>
      <div className="item__right">
        <div className={`item__amount${status === 'paid' ? ' strike' : ''}`}>
          {formatMoney(status === 'paid' ? owed : outstanding, tx.currency)}
        </div>
        <StatusBadge status={status} overdueDays={overdueDays} />
        {hasOtherShare && (
          <div className="tiny dim">of {formatMoney(tx.amountMinor, tx.currency)} total</div>
        )}
      </div>
    </motion.button>
  );
}

export function NavRow({
  title,
  meta,
  right,
  leading,
  onClick,
}: {
  title: string;
  meta?: React.ReactNode;
  right?: React.ReactNode;
  leading?: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button className="item" onClick={onClick} disabled={!onClick}>
      {leading}
      <div className="item__body">
        <div className="item__title">{title}</div>
        {meta && <div className="item__meta">{meta}</div>}
      </div>
      {right && <div className="item__right">{right}</div>}
      {onClick && <ChevronIcon />}
    </button>
  );
}

export function ReceiptImage({ id, alt = 'Receipt photo' }: { id: string; alt?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void receiptUrl(id).then((u) => {
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [id]);

  if (!url) {
    return (
      <div className="panel small muted" style={{ textAlign: 'center' }}>
        Photo not found
      </div>
    );
  }
  return <img className="receipt-thumb" src={url} alt={alt} />;
}
