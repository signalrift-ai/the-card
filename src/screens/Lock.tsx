import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { assertBiometric, verifyPin } from '../lib/lock';
import type { LockConfig } from '../lib/types';
import { haptic } from '../lib/util';
import { BrandLockup } from '../components/Logo';
import { FaceIdIcon } from '../components/Icons';
import { spring, tap } from '../lib/motion';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'back'] as const;

/** Blocks the app until the PIN (or Face ID / Touch ID) checks out. */
export function Lock({ lock, onUnlock }: { lock: LockConfig; onUnlock: () => void }) {
  const [entry, setEntry] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [checking, setChecking] = useState(false);

  const tryBiometric = async () => {
    if (!lock.credentialIdB64) return;
    const ok = await assertBiometric(lock.credentialIdB64);
    if (ok) {
      haptic(14);
      onUnlock();
    }
  };

  // Offer the passkey prompt straight away — most unlocks never touch the keypad.
  useEffect(() => {
    if (lock.credentialIdB64) void tryBiometric();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (pin: string) => {
    setChecking(true);
    const ok = await verifyPin(pin, lock.saltB64, lock.hashB64, lock.iterations);
    setChecking(false);
    if (ok) {
      haptic(14);
      onUnlock();
      return;
    }
    haptic(40);
    setError('Wrong PIN');
    setShake(true);
    setEntry('');
    window.setTimeout(() => setShake(false), 400);
  };

  const press = (key: (typeof KEYS)[number]) => {
    if (checking) return;
    haptic(6);
    if (key === 'bio') {
      void tryBiometric();
      return;
    }
    if (key === 'back') {
      setEntry((e) => e.slice(0, -1));
      return;
    }
    setError('');
    const next = entry + key;
    if (next.length > 8) return;
    setEntry(next);
    // A 4-digit PIN submits itself; longer ones wait for the confirm button.
    if (next.length === 4) void submit(next);
  };

  return (
    <div className="lock-screen">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
        <BrandLockup size="lg" />
      </motion.div>

      <p className="muted small" style={{ textAlign: 'center', marginTop: 18 }}>
        {error || 'Enter your PIN to unlock'}
      </p>

      <div className={`pin-dots${shake ? ' shake' : ''}`} aria-hidden>
        {Array.from({ length: Math.max(4, entry.length) }, (_, i) => (
          <span key={i} className={i < entry.length ? 'on' : ''} />
        ))}
      </div>

      <div className="keypad" style={{ marginTop: 18 }}>
        {KEYS.map((k) => {
          if (k === 'bio' && !lock.credentialIdB64) return <span key={k} />;
          return (
            <motion.button
              key={k}
              whileTap={tap}
              onClick={() => press(k)}
              aria-label={k === 'bio' ? 'Unlock with Face ID or Touch ID' : k === 'back' ? 'Delete last digit' : k}
            >
              {k === 'bio' ? <FaceIdIcon size={24} /> : k === 'back' ? '⌫' : k}
            </motion.button>
          );
        })}
      </div>

      {entry.length > 4 && (
        <button className="btn btn--primary btn--block" style={{ marginTop: 14 }} onClick={() => void submit(entry)}>
          Unlock
        </button>
      )}
    </div>
  );
}
