import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { StoreProvider, useStore } from './lib/store';
import { useTheme } from './lib/theme';
import { useRoute, href, type Route } from './lib/router';
import { maybeNotify } from './lib/reminders';
import { requestPersistence } from './lib/db';
import { reduce, screenVariants, spring, tap } from './lib/motion';
import { ConfirmProvider, ToastProvider } from './components/ui';
import { TransactionSheet } from './components/TransactionSheet';
import { BrandLockup, LogoMark } from './components/Logo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DriveAutoBackup } from './components/DriveBackup';
import { CardIcon, GearIcon, HomeIcon, ListIcon, PlusIcon } from './components/Icons';
import { Home } from './screens/Home';
import { Ledger } from './screens/Ledger';
import { Cards } from './screens/Cards';
import { CardDetail } from './screens/CardDetail';
import { PersonDetail } from './screens/PersonDetail';
import { SettleUp } from './screens/SettleUp';
import { Settings } from './screens/Settings';
import { TransactionEditor } from './screens/TransactionEditor';
import { Lock } from './screens/Lock';
import { LoadError } from './screens/LoadError';
import { haptic } from './lib/util';

const TAB_ITEMS = [
  { name: 'home', label: 'Home', Icon: HomeIcon },
  { name: 'ledger', label: 'Ledger', Icon: ListIcon },
  { name: 'cards', label: 'Cards', Icon: CardIcon },
  { name: 'settings', label: 'Settings', Icon: GearIcon },
] as const;

/** Routes that take over the whole screen — no tab bar, no floating button. */
const FULL_SCREEN = new Set(['add', 'edit', 'card', 'person', 'settle']);

function Shell() {
  const { data, views, ready, loadError, retryLoad, setSettings } = useStore();
  const { route, go, back } = useRoute();
  const reduced = useReducedMotion();
  const [openTx, setOpenTx] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  useTheme(data.settings.theme);

  // Ask the browser to keep our storage once there is something worth keeping.
  useEffect(() => {
    if (ready && data.transactions.length > 0) void requestPersistence();
  }, [ready, data.transactions.length]);

  // Reminders fire on open, since a PWA cannot wake itself in the background.
  useEffect(() => {
    if (!ready || !unlocked) return;
    void maybeNotify(data, views).then((stamp) => {
      if (stamp) setSettings({ lastReminderAt: stamp });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, unlocked]);

  const locked = ready && data.settings.lock.enabled && !unlocked;

  if (loadError) {
    return <LoadError detail={loadError} onRetry={retryLoad} />;
  }

  if (!ready) {
    return (
      <div className="splash">
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...spring, delay: 0.05 }}
        >
          <BrandLockup size="lg" />
        </motion.div>
      </div>
    );
  }

  if (locked) {
    return <Lock lock={data.settings.lock} onUnlock={() => setUnlocked(true)} />;
  }

  const isFullScreen = FULL_SCREEN.has(route.name);
  const goTab = (name: Route['name']) => {
    haptic(6);
    go({ name } as Route);
  };

  return (
    <div className="app">
      <DriveAutoBackup />
      {/*
        Deliberately not wrapped in <AnimatePresence mode="wait">. That mode holds
        the incoming screen back until the outgoing one has finished animating
        away — and a backgrounded phone throttles animation frames, so that exit
        can stall forever and leave the app showing nothing but the tab bar.
        Keying the element re-mounts it and plays the entrance; there is no exit
        animation to deadlock on, so navigation can never be blocked by motion.
      */}
      <motion.main
        key={routeKey(route)}
        variants={reduce(screenVariants, reduced)}
        initial="initial"
        animate="animate"
      >
        {route.name === 'home' && <Home go={go} onOpenTx={setOpenTx} />}
        {route.name === 'ledger' && <Ledger onOpenTx={setOpenTx} />}
        {route.name === 'cards' && <Cards go={go} />}
        {route.name === 'settings' && <Settings />}
        {route.name === 'add' && <TransactionEditor onDone={back} />}
        {route.name === 'edit' && <TransactionEditor id={route.id} onDone={back} />}
        {route.name === 'card' && <CardDetail id={route.id} go={go} back={back} onOpenTx={setOpenTx} />}
        {route.name === 'person' && <PersonDetail id={route.id} go={go} back={back} onOpenTx={setOpenTx} />}
        {route.name === 'settle' && <SettleUp id={route.id} back={back} />}
      </motion.main>

      {!isFullScreen && (
        <>
          {/* Nothing to add from Settings, so the button would just be noise there. */}
          {route.name !== 'settings' && (
          <motion.button
            className="fab"
            aria-label="Add a transaction"
            whileTap={tap}
            initial={{ scale: 0, rotate: -45 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={spring}
            onClick={() => {
              haptic(10);
              go({ name: 'add' });
            }}
          >
            <PlusIcon />
          </motion.button>
          )}

          <nav className="tabbar" aria-label="Main">
            {TAB_ITEMS.map(({ name, label, Icon }) => {
              const active = route.name === name;
              return (
                <a
                  key={name}
                  href={href({ name } as Route)}
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    goTab(name);
                  }}
                >
                  {active && !reduced && (
                    <motion.span
                      layoutId="tab-pill"
                      className="tab-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <span className="tab-icon">
                    <Icon />
                  </span>
                  {label}
                </a>
              );
            })}
          </nav>
        </>
      )}

      <TransactionSheet
        txId={openTx}
        onClose={() => setOpenTx(null)}
        onEdit={(id) => {
          setOpenTx(null);
          go({ name: 'edit', id });
        }}
      />
    </div>
  );
}

/** Keys the route so AnimatePresence animates between screens, not within one. */
function routeKey(route: Route): string {
  return 'id' in route ? `${route.name}:${route.id}` : route.name;
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <ToastProvider>
          <ConfirmProvider>
            <Shell />
          </ConfirmProvider>
        </ToastProvider>
      </StoreProvider>
    </ErrorBoundary>
  );
}

export { LogoMark };
