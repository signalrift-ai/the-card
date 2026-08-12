import { formatMoney } from './money';
import type { TxView } from './selectors';
import type { AppData } from './types';
import { daysBetween, todayISO } from './util';

/**
 * iOS does not let a web app schedule a notification for later — only a push
 * server can wake it, and there is no server here. So reminders work two ways:
 * an always-visible overdue banner in the app, and (where permission is granted)
 * a system notification fired the first time you open the app on a new day.
 */

export function overdueViews(views: TxView[], days: number, today = todayISO()): TxView[] {
  return views
    .filter((v) => v.outstanding > 0 && daysBetween(v.tx.date, today) >= days)
    .sort((a, b) => a.tx.date.localeCompare(b.tx.date));
}

export function notificationsSupported(): boolean {
  return typeof Notification !== 'undefined' && window.isSecureContext;
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!notificationsSupported()) return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

async function show(title: string, body: string): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration();
  const options: NotificationOptions = { body, icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: 'the-card-overdue' };
  if (reg) await reg.showNotification(title, options);
  else new Notification(title, options);
}

/**
 * Fires at most once per day. Returns the new `lastReminderAt` when it fired,
 * so the caller can persist it.
 */
export async function maybeNotify(data: AppData, views: TxView[]): Promise<string | null> {
  const { remindersEnabled, reminderDays, lastReminderAt } = data.settings;
  if (!remindersEnabled || !notificationsSupported() || Notification.permission !== 'granted') return null;

  const today = todayISO();
  if (lastReminderAt === today) return null;

  const overdue = overdueViews(views, reminderDays, today);
  if (overdue.length === 0) return null;

  const totals: Record<string, number> = {};
  for (const v of overdue) totals[v.tx.currency] = (totals[v.tx.currency] ?? 0) + v.outstanding;
  const amounts = Object.entries(totals)
    .map(([currency, minor]) => formatMoney(minor, currency))
    .join(' + ');

  const oldest = daysBetween(overdue[0].tx.date, today);
  await show(
    'Still to pay back',
    `${amounts} across ${overdue.length} transaction${overdue.length === 1 ? '' : 's'} — the oldest is ${oldest} days old.`,
  );
  return today;
}
