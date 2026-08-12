import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CloseIcon } from './Icons';
import { haptic } from '../lib/util';
import { backdropVariants, reduce, sheetVariants, tap } from '../lib/motion';

/* ── Sheet ─────────────────────────────────────────────────────────────── */

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          variants={backdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            className="sheet"
            variants={reduce(sheetVariants, reduced)}
            initial="initial"
            animate="animate"
            exit="exit"
            // Flick the sheet down far or fast enough and it dismisses, as on iOS.
            drag={reduced ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 700) onClose();
            }}
          >
            <div className="sheet__grab" />
            {title && (
              <div className="row-between" style={{ marginBottom: 12 }}>
                <div className="sheet__title" style={{ marginBottom: 0 }}>
                  {title}
                </div>
                <motion.button className="icon-btn" whileTap={tap} onClick={onClose} aria-label="Close">
                  <CloseIcon />
                </motion.button>
              </div>
            )}
            {children}
            {footer && <div style={{ marginTop: 16 }}>{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ── Confirm ───────────────────────────────────────────────────────────── */

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
}

const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ ...options, resolve })),
    [],
  );

  const settle = (value: boolean) => {
    state?.resolve(value);
    setState(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Sheet open={Boolean(state)} onClose={() => settle(false)}>
        <div className="sheet__title">{state?.title}</div>
        {state?.message && (
          <p className="muted small" style={{ marginTop: 0 }}>
            {state.message}
          </p>
        )}
        <div className="btn-row" style={{ marginTop: 18 }}>
          <button className="btn" onClick={() => settle(false)}>
            Cancel
          </button>
          <button className={state?.danger ? 'btn btn--danger' : 'btn btn--primary'} onClick={() => settle(true)}>
            {state?.confirmLabel ?? 'Confirm'}
          </button>
        </div>
      </Sheet>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  return useContext(ConfirmContext);
}

/* ── Toast ─────────────────────────────────────────────────────────────── */

const ToastContext = createContext<(message: string) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  const toast = useCallback((msg: string) => {
    setMessage(msg);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 2600);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <AnimatePresence>
        {message && (
          <motion.div
            className="toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 8, x: '-50%', transition: { duration: 0.14 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/* ── Small controls ────────────────────────────────────────────────────── */

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      className="switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        haptic();
        onChange(!checked);
      }}
    />
  );
}

export function SwitchRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="switch-row">
      <div className="switch-row__body">
        <div style={{ fontWeight: 550 }}>{title}</div>
        {description && (
          <div className="small muted" style={{ marginTop: 2 }}>
            {description}
          </div>
        )}
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  // The highlight is one shared element that slides between segments.
  const groupId = useRef(`seg-${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <div className="segmented" role="group">
      {options.map((o) => (
        <button
          key={o.value}
          aria-pressed={value === o.value}
          onClick={() => {
            haptic(5);
            onChange(o.value);
          }}
          style={{ position: 'relative' }}
        >
          {value === o.value && (
            <motion.span
              layoutId={groupId}
              className="segmented__pill"
              transition={{ type: 'spring', stiffness: 480, damping: 38 }}
            />
          )}
          <span style={{ position: 'relative', zIndex: 1 }}>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {hint && <div className="tiny dim">{hint}</div>}
    </div>
  );
}
