import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import type { ID } from '../lib/types';
import { Field, Sheet } from './ui';

export interface CategoryChoice {
  categoryId: ID | null;
  customLabel: string | null;
}

const EMOJI_CHOICES = ['🛒', '🍽️', '⛽', '🚕', '🛍️', '🧾', '💊', '🔁', '✈️', '🎬', '🏠', '🎁', '📱', '🐾', '🎓', '💇', '🏋️', '☕'];

/**
 * Pick a saved category, add a new one to the list, or record a one-off "Other"
 * label. A one-off label is stored on the transaction only — it never joins the
 * saved list, which is the behaviour the ledger was specified with.
 */
export function CategoryPickerSheet({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (choice: CategoryChoice) => void;
}) {
  const { data, addCategory } = useStore();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'pick' | 'new' | 'other'>('pick');
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(EMOJI_CHOICES[0]);
  const [otherLabel, setOtherLabel] = useState('');

  const categories = useMemo(() => {
    const active = data.categories.filter((c) => !c.archived);
    const q = query.trim().toLowerCase();
    return q ? active.filter((c) => c.name.toLowerCase().includes(q)) : active;
  }, [data.categories, query]);

  const reset = () => {
    setQuery('');
    setMode('pick');
    setName('');
    setOtherLabel('');
    setEmoji(EMOJI_CHOICES[0]);
  };

  const close = () => {
    reset();
    onClose();
  };

  const pickSaved = (id: ID) => {
    onPick({ categoryId: id, customLabel: null });
    close();
  };

  const createAndPick = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const created = addCategory({ name: trimmed, emoji });
    onPick({ categoryId: created.id, customLabel: null });
    close();
  };

  const pickOther = () => {
    const trimmed = otherLabel.trim();
    if (!trimmed) return;
    onPick({ categoryId: null, customLabel: trimmed });
    close();
  };

  return (
    <Sheet open={open} onClose={close} title="What was it for?">
      {mode === 'pick' && (
        <div className="stack">
          <input
            className="input"
            placeholder="Search categories"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="chips">
            {categories.map((c) => (
              <button key={c.id} className="chip" onClick={() => pickSaved(c.id)}>
                {c.emoji && <span>{c.emoji}</span>}
                {c.name}
              </button>
            ))}
            {categories.length === 0 && <div className="small muted">No matching category.</div>}
          </div>

          <div className="btn-row" style={{ marginTop: 6 }}>
            <button
              className="btn"
              onClick={() => {
                setName(query);
                setMode('new');
              }}
            >
              + Add to list
            </button>
            <button
              className="btn"
              onClick={() => {
                setOtherLabel(query);
                setMode('other');
              }}
            >
              Other (one-off)
            </button>
          </div>
        </div>
      )}

      {mode === 'new' && (
        <div className="stack">
          <Field label="Category name" hint="Saved to your list and reusable next time.">
            <input
              className="input"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Pharmacy"
              autoCapitalize="sentences"
            />
          </Field>
          <Field label="Icon">
            <div className="chips">
              {EMOJI_CHOICES.map((e) => (
                <button key={e} className="chip" aria-pressed={emoji === e} onClick={() => setEmoji(e)}>
                  {e}
                </button>
              ))}
            </div>
          </Field>
          <div className="btn-row">
            <button className="btn" onClick={() => setMode('pick')}>
              Back
            </button>
            <button className="btn btn--primary" onClick={createAndPick} disabled={!name.trim()}>
              Save & use
            </button>
          </div>
        </div>
      )}

      {mode === 'other' && (
        <div className="stack">
          <Field
            label="One-off label"
            hint="Kept on this transaction for the record. It won’t be added to your category list."
          >
            <input
              className="input"
              autoFocus
              value={otherLabel}
              onChange={(e) => setOtherLabel(e.target.value)}
              placeholder="e.g. Visa renewal fee"
              autoCapitalize="sentences"
            />
          </Field>
          <div className="btn-row">
            <button className="btn" onClick={() => setMode('pick')}>
              Back
            </button>
            <button className="btn btn--primary" onClick={pickOther} disabled={!otherLabel.trim()}>
              Use this
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
