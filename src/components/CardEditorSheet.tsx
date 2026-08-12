import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import type { Card, ID } from '../lib/types';
import { PALETTE, nextColour } from '../lib/util';
import { Field, Sheet } from './ui';

const NETWORKS = ['', 'Visa', 'Mastercard', 'Amex', 'Discover', 'UnionPay', 'Mada', 'Other'];

/**
 * Add or edit a card. A card always belongs to a person — that's what makes
 * "how much do I owe Dad in total" answerable across all their cards.
 */
export function CardEditorSheet({
  open,
  cardId,
  onClose,
  onSaved,
}: {
  open: boolean;
  cardId?: ID | null;
  onClose: () => void;
  onSaved?: (card: Card) => void;
}) {
  const { data, addCard, updateCard, addPerson } = useStore();
  const existing = cardId ? data.cards.find((c) => c.id === cardId) : undefined;

  const [label, setLabel] = useState('');
  const [ownerId, setOwnerId] = useState<ID | 'new'>('new');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [last4, setLast4] = useState('');
  const [network, setNetwork] = useState('');
  const [colour, setColour] = useState(PALETTE[0]);

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setLabel(existing.label);
      setOwnerId(existing.ownerId);
      setLast4(existing.last4 ?? '');
      setNetwork(existing.network ?? '');
      setColour(existing.colour);
      setNewOwnerName('');
    } else {
      setLabel('');
      setOwnerId(data.people[0]?.id ?? 'new');
      setNewOwnerName('');
      setLast4('');
      setNetwork('');
      setColour(nextColour(data.cards.length));
    }
  }, [open, cardId]); // eslint-disable-line react-hooks/exhaustive-deps

  const ownerReady = ownerId !== 'new' || newOwnerName.trim().length > 0;
  const canSave = label.trim().length > 0 && ownerReady;

  const save = () => {
    if (!canSave) return;
    let owner = ownerId;
    if (owner === 'new') {
      owner = addPerson({ name: newOwnerName.trim(), colour: nextColour(data.people.length) }).id;
    }
    const payload = {
      label: label.trim(),
      ownerId: owner,
      last4: last4.trim() || undefined,
      network: network || undefined,
      colour,
    };
    const card = existing ? ({ ...existing, ...payload } as Card) : addCard(payload);
    if (existing) updateCard(existing.id, payload);
    onSaved?.(card);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={existing ? 'Edit card' : 'New card'}
      footer={
        <button className="btn btn--primary btn--block" onClick={save} disabled={!canSave}>
          {existing ? 'Save changes' : 'Add card'}
        </button>
      }
    >
      <div className="stack">
        <Field label="Card name" hint="However you refer to it — “Dad’s Visa”, “Mum HSBC”.">
          <input
            className="input"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Dad’s Visa"
            autoCapitalize="words"
          />
        </Field>

        <Field label="Card owner — the person you pay back">
          <select className="select" value={ownerId} onChange={(e) => setOwnerId(e.target.value as ID | 'new')}>
            {data.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="new">+ New person…</option>
          </select>
        </Field>

        {ownerId === 'new' && (
          <Field label="Their name">
            <input
              className="input"
              value={newOwnerName}
              onChange={(e) => setNewOwnerName(e.target.value)}
              placeholder="Dad"
              autoCapitalize="words"
            />
          </Field>
        )}

        <div className="row" style={{ gap: 10 }}>
          <div className="field" style={{ flex: 1 }}>
            <label>Last 4 digits</label>
            <input
              className="input"
              value={last4}
              inputMode="numeric"
              maxLength={4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Optional"
            />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label>Network</label>
            <select className="select" value={network} onChange={(e) => setNetwork(e.target.value)}>
              {NETWORKS.map((n) => (
                <option key={n} value={n}>
                  {n || 'None'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Field label="Colour">
          <div className="chips">
            {PALETTE.map((c) => (
              <button
                key={c}
                className="chip"
                aria-pressed={colour === c}
                onClick={() => setColour(c)}
                style={{ background: c, borderColor: 'transparent', width: 44, height: 38, padding: 0 }}
                aria-label={`Colour ${c}`}
              >
                {colour === c ? '✓' : ''}
              </button>
            ))}
          </div>
        </Field>
      </div>
    </Sheet>
  );
}
