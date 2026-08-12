import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import type { ID, TxLine } from '../lib/types';
import { COMMON_CURRENCIES, decimalsFor, formatMoney, minorFactor } from '../lib/money';
import { addDaysISO, friendlyDate, haptic, todayISO, uid } from '../lib/util';
import { removeReceipt, saveReceipt } from '../lib/receipts';
import { CategoryPickerSheet, type CategoryChoice } from '../components/CategoryPickerSheet';
import { CardEditorSheet } from '../components/CardEditorSheet';
import { ReceiptImage } from '../components/common';
import { Field, Sheet, useConfirm, useToast } from '../components/ui';
import { BackIcon, CameraIcon, SplitIcon, TrashIcon } from '../components/Icons';

interface EditLine {
  id: ID;
  categoryId: ID | null;
  customLabel: string | null;
  digits: string;
  mine: boolean;
}

function digitsFromMinor(minor: number): string {
  return minor > 0 ? String(minor) : '';
}

function minorFromDigits(digits: string): number {
  return digits ? Number.parseInt(digits, 10) : 0;
}

/** Formats the digit buffer the way a banking keypad does: 1→0.01, 12→0.12, 123→1.23. */
function displayDigits(digits: string, currency: string): string {
  const d = decimalsFor(currency);
  const minor = minorFromDigits(digits);
  return (minor / minorFactor(currency)).toFixed(d);
}

export function TransactionEditor({ id, onDone }: { id?: ID; onDone: () => void }) {
  const { data, views, addTransaction, updateTransaction, deleteTransaction, setSettings } = useStore();
  const confirm = useConfirm();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const existing = id ? data.transactions.find((t) => t.id === id) : undefined;
  const existingView = id ? views.find((v) => v.tx.id === id) : undefined;

  const [currency, setCurrency] = useState(existing?.currency ?? data.settings.defaultCurrency);
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const [cardId, setCardId] = useState<ID | null>(
    existing?.cardId ?? data.settings.defaultCardId ?? data.cards[0]?.id ?? null,
  );
  const [note, setNote] = useState(existing?.note ?? '');
  const [receiptId, setReceiptId] = useState<ID | null>(existing?.receiptId ?? null);
  const [lines, setLines] = useState<EditLine[]>(() =>
    existing
      ? existing.lines.map((l) => ({
          id: l.id,
          categoryId: l.categoryId,
          customLabel: l.customLabel,
          digits: digitsFromMinor(l.amountMinor),
          mine: l.mine,
        }))
      : [{ id: uid('ln_'), categoryId: null, customLabel: null, digits: '', mine: true }],
  );
  const [focusedLine, setFocusedLine] = useState<ID>(lines[0].id);
  const [pickerFor, setPickerFor] = useState<ID | null>(null);
  const [currencySheet, setCurrencySheet] = useState(false);
  const [cardSheet, setCardSheet] = useState(false);
  const [saving, setSaving] = useState(false);

  const split = lines.length > 1;
  const totalMinor = lines.reduce((n, l) => n + minorFromDigits(l.digits), 0);
  const owedMinor = lines.reduce((n, l) => n + (l.mine ? minorFromDigits(l.digits) : 0), 0);

  const categoryById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const cardById = useMemo(() => new Map(data.cards.map((c) => [c.id, c])), [data.cards]);
  const personById = useMemo(() => new Map(data.people.map((p) => [p.id, p])), [data.people]);

  const labelFor = (l: EditLine) =>
    l.categoryId ? categoryById.get(l.categoryId)?.name ?? 'Category' : l.customLabel || 'Choose';

  const emojiFor = (l: EditLine) => (l.categoryId ? categoryById.get(l.categoryId)?.emoji : undefined);

  // Keep focus on a line that still exists after a removal.
  useEffect(() => {
    if (!lines.some((l) => l.id === focusedLine)) setFocusedLine(lines[0]?.id ?? '');
  }, [lines, focusedLine]);

  const patchLine = (lineId: ID, patch: Partial<EditLine>) =>
    setLines((prev) => prev.map((l) => (l.id === lineId ? { ...l, ...patch } : l)));

  const press = (key: string) => {
    haptic(6);
    const line = lines.find((l) => l.id === focusedLine);
    if (!line) return;
    if (key === 'back') {
      patchLine(line.id, { digits: line.digits.slice(0, -1) });
      return;
    }
    if (key === 'clear') {
      patchLine(line.id, { digits: '' });
      return;
    }
    // 10 digits of minor units is well past any realistic card transaction.
    if (line.digits.length >= 10) return;
    const next = (line.digits + key).replace(/^0+(?=\d)/, '');
    patchLine(line.id, { digits: next });
  };

  const addLine = () => {
    const line: EditLine = { id: uid('ln_'), categoryId: null, customLabel: null, digits: '', mine: true };
    setLines((prev) => [...prev, line]);
    setFocusedLine(line.id);
    setPickerFor(line.id);
  };

  const removeLine = (lineId: ID) => setLines((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.id !== lineId)));

  const applyChoice = (lineId: ID, choice: CategoryChoice) =>
    patchLine(lineId, { categoryId: choice.categoryId, customLabel: choice.customLabel });

  const attachPhoto = async (file: File) => {
    try {
      if (receiptId) await removeReceipt(receiptId);
      const newId = await saveReceipt(file);
      setReceiptId(newId);
    } catch {
      toast('Could not read that photo.');
    }
  };

  const missingCategory = lines.some((l) => !l.categoryId && !l.customLabel);
  const canSave = Boolean(cardId) && totalMinor > 0 && !missingCategory && !saving;

  const save = () => {
    if (!canSave || !cardId) return;
    setSaving(true);
    const payloadLines: TxLine[] = lines.map((l) => ({
      id: l.id,
      categoryId: l.categoryId,
      customLabel: l.categoryId ? null : l.customLabel,
      amountMinor: minorFromDigits(l.digits),
      mine: l.mine,
    }));
    const payload = {
      date,
      cardId,
      currency,
      amountMinor: totalMinor,
      lines: payloadLines,
      note: note.trim(),
      receiptId,
    };

    if (existing) {
      updateTransaction(existing.id, payload);
      toast('Transaction updated');
    } else {
      addTransaction(payload);
      setSettings({ defaultCardId: cardId, defaultCurrency: currency });
      toast(`${formatMoney(owedMinor, currency)} added`);
    }
    onDone();
  };

  const remove = async () => {
    if (!existing) return;
    const ok = await confirm({
      title: 'Delete this transaction?',
      message: 'It will be removed from every balance and from any repayment it was part of.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    if (existing.receiptId) await removeReceipt(existing.receiptId);
    deleteTransaction(existing.id);
    toast('Transaction deleted');
    onDone();
  };

  const activeLine = lines.find((l) => l.id === focusedLine) ?? lines[0];
  const selectedCard = cardId ? cardById.get(cardId) : undefined;
  const owner = selectedCard ? personById.get(selectedCard.ownerId) : undefined;

  if (data.cards.length === 0) {
    return (
      <div className="screen screen--plain">
        <div className="topbar">
          <button className="icon-btn" onClick={onDone} aria-label="Back">
            <BackIcon />
          </button>
          <h1>New transaction</h1>
        </div>
        <div className="panel stack">
          <h3>Add a card first</h3>
          <p className="muted small" style={{ margin: 0 }}>
            Every transaction is recorded against someone’s card, so THE CARD needs at least one before you can log a
            payment.
          </p>
          <button className="btn btn--primary" onClick={() => setCardSheet(true)}>
            Add a card
          </button>
        </div>
        <CardEditorSheet open={cardSheet} onClose={() => setCardSheet(false)} onSaved={(c) => setCardId(c.id)} />
      </div>
    );
  }

  return (
    <div className="screen screen--plain">
      <div className="topbar">
        <button className="icon-btn" onClick={onDone} aria-label="Cancel">
          <BackIcon />
        </button>
        <h1 style={{ fontSize: 20 }}>{existing ? 'Edit transaction' : 'New transaction'}</h1>
        <button className="btn btn--primary btn--sm" onClick={save} disabled={!canSave}>
          Save
        </button>
      </div>

      {/* Amount */}
      <div className="amount-display">
        <button className="currency-pick" onClick={() => setCurrencySheet(true)}>
          {currency} ▾
        </button>
        <div className={`value${totalMinor === 0 ? ' value--zero' : ''}`}>
          {formatMoney(split ? totalMinor : minorFromDigits(activeLine?.digits ?? ''), currency)}
        </div>
        {split && (
          <div className="small muted">
            You owe {formatMoney(owedMinor, currency)}
            {owedMinor !== totalMinor && ` · someone else covers ${formatMoney(totalMinor - owedMinor, currency)}`}
          </div>
        )}
        {existingView && existingView.paid > 0 && (
          <div className="small muted">Already paid back: {formatMoney(existingView.paid, currency)}</div>
        )}
      </div>

      {/* Lines */}
      <div className="panel" style={{ marginTop: 12 }}>
        {lines.map((l) => (
          <div className="split-line" key={l.id}>
            <div className="row" style={{ gap: 8 }}>
              <button className="chip" onClick={() => setPickerFor(l.id)}>
                {emojiFor(l) && <span>{emojiFor(l)}</span>}
                {labelFor(l)}
              </button>
              {split && (
                <button
                  className="chip"
                  aria-pressed={!l.mine}
                  onClick={() => patchLine(l.id, { mine: !l.mine })}
                  title="Mark this part as someone else’s share"
                >
                  {l.mine ? 'Mine' : 'Not mine'}
                </button>
              )}
            </div>
            {/* With a single line the big display above already shows the amount —
                the per-line figure only earns its place once there are splits. */}
            {split && (
              <div className="row" style={{ gap: 6 }}>
                <button
                  className="chip num"
                  aria-pressed={focusedLine === l.id}
                  onClick={() => setFocusedLine(l.id)}
                  style={{ minWidth: 86, justifyContent: 'flex-end' }}
                >
                  {displayDigits(l.digits, currency)}
                </button>
                <button className="icon-btn" onClick={() => removeLine(l.id)} aria-label="Remove split line">
                  <TrashIcon size={17} />
                </button>
              </div>
            )}
          </div>
        ))}

        <button className="btn btn--ghost btn--sm" onClick={addLine} style={{ marginTop: 8 }}>
          <SplitIcon /> {split ? 'Add another part' : 'Split this transaction'}
        </button>
      </div>

      {/* Keypad */}
      <div className="keypad" style={{ marginTop: 12 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
          <button key={k} onClick={() => press(k)}>
            {k}
          </button>
        ))}
        <button onClick={() => press('clear')} aria-label="Clear amount" style={{ fontSize: 15 }}>
          C
        </button>
        <button onClick={() => press('0')}>0</button>
        <button onClick={() => press('back')} aria-label="Delete last digit">
          ⌫
        </button>
      </div>

      {/* Date */}
      <div className="section-title">Date</div>
      <div className="stack-sm">
        <div className="chips">
          {[0, 1, 2].map((offset) => {
            const iso = addDaysISO(todayISO(), -offset);
            return (
              <button key={iso} className="chip" aria-pressed={date === iso} onClick={() => setDate(iso)}>
                {friendlyDate(iso)}
              </button>
            );
          })}
        </div>
        <input
          className="input"
          type="date"
          value={date}
          max={addDaysISO(todayISO(), 365)}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
      </div>

      {/* Card */}
      <div className="section-title">Card used</div>
      <div className="chips">
        {data.cards
          .filter((c) => !c.archived || c.id === cardId)
          .map((c) => {
            const p = personById.get(c.ownerId);
            return (
              <button key={c.id} className="chip" aria-pressed={cardId === c.id} onClick={() => setCardId(c.id)}>
                <span className="dot" style={{ background: c.colour }} />
                {c.label}
                {p ? <span className="tiny" style={{ opacity: 0.7 }}>· {p.name}</span> : null}
              </button>
            );
          })}
        <button className="chip chip--dashed" onClick={() => setCardSheet(true)}>
          + New card
        </button>
      </div>
      {owner && (
        <div className="tiny dim" style={{ marginTop: 6 }}>
          You’ll owe this to {owner.name}.
        </div>
      )}

      {/* Note & receipt */}
      <div className="section-title">Note & receipt</div>
      <div className="stack">
        <textarea
          className="input"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Anything worth remembering about this one"
          rows={2}
        />

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="visually-hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void attachPhoto(file);
            e.target.value = '';
          }}
        />

        {receiptId ? (
          <div className="stack-sm">
            <ReceiptImage id={receiptId} />
            <div className="btn-row">
              <button className="btn btn--sm" onClick={() => fileRef.current?.click()}>
                Replace photo
              </button>
              <button
                className="btn btn--sm btn--danger"
                onClick={() => {
                  void removeReceipt(receiptId);
                  setReceiptId(null);
                }}
              >
                Remove photo
              </button>
            </div>
          </div>
        ) : (
          <button className="btn" onClick={() => fileRef.current?.click()}>
            <CameraIcon /> Attach receipt photo
          </button>
        )}
      </div>

      <div className="stack" style={{ marginTop: 22 }}>
        <button className="btn btn--primary btn--block" onClick={save} disabled={!canSave}>
          {existing ? 'Save changes' : `Add ${formatMoney(owedMinor, currency)}`}
        </button>
        {missingCategory && <div className="tiny dim" style={{ textAlign: 'center' }}>Pick what the payment was for.</div>}
        {existing && (
          <button className="btn btn--danger btn--block" onClick={remove}>
            <TrashIcon /> Delete transaction
          </button>
        )}
      </div>

      <CategoryPickerSheet
        open={pickerFor !== null}
        onClose={() => setPickerFor(null)}
        onPick={(choice) => {
          if (pickerFor) applyChoice(pickerFor, choice);
        }}
      />

      <CardEditorSheet open={cardSheet} onClose={() => setCardSheet(false)} onSaved={(c) => setCardId(c.id)} />

      <CurrencySheet
        open={currencySheet}
        current={currency}
        onClose={() => setCurrencySheet(false)}
        onPick={(c) => {
          setCurrency(c);
          setCurrencySheet(false);
        }}
      />
    </div>
  );
}

/** Recently used currencies first, with the full list underneath. */
export function CurrencySheet({
  open,
  current,
  onClose,
  onPick,
}: {
  open: boolean;
  current: string;
  onClose: () => void;
  onPick: (currency: string) => void;
}) {
  const { data, setSettings } = useStore();
  const mine = data.settings.currencies;

  const use = (c: string) => {
    if (!mine.includes(c)) setSettings({ currencies: [...mine, c] });
    onPick(c);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Currency">
      <div className="stack">
        <Field label="Yours">
          <div className="chips">
            {mine.map((c) => (
              <button key={c} className="chip" aria-pressed={c === current} onClick={() => onPick(c)}>
                {c}
              </button>
            ))}
          </div>
        </Field>
        <Field label="All currencies">
          <div className="chips">
            {COMMON_CURRENCIES.filter((c) => !mine.includes(c)).map((c) => (
              <button key={c} className="chip" onClick={() => use(c)}>
                {c}
              </button>
            ))}
          </div>
        </Field>
      </div>
    </Sheet>
  );
}
