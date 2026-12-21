/**
 * Backup to the user's own Google Drive, with no server of our own.
 *
 * Google gives a site without a server an access token that lasts about an
 * hour, and a new one can only be requested from a user's tap (the request
 * opens a Google window, which browsers block outside a tap). So uploads run on
 * their own while a token is valid, and a lapsed token is renewed on the next
 * tap that changes something. The token never enters the ledger, so it never
 * ends up inside a backup file.
 *
 * Only the `drive.file` scope is requested: the app can see the files it made
 * and nothing else in the user's Drive.
 */
import { buildBackup } from './backup';
import type { AppData } from './types';
import { todayISO } from './util';

/**
 * The OAuth client ID from Google Cloud (APIs & Services → Credentials). It is
 * public by design; the origins allowed to use it are locked down in Google
 * Cloud, not by keeping it secret. Drive backup stays hidden while it is empty.
 * VITE_GOOGLE_CLIENT_ID in .env.local overrides it for local testing.
 */
const PRODUCTION_CLIENT_ID = '22806900617-v59osfq69f52i43gcgvogg1cje5j3q55.apps.googleusercontent.com';

export const GOOGLE_CLIENT_ID: string =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || PRODUCTION_CLIENT_ID;

export const driveAvailable = (): boolean => GOOGLE_CLIENT_ID !== '';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_NAME = 'THE CARD backups';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const TOKEN_KEY = 'the-card.drive-token';

export type DriveErrorKind = 'expired' | 'denied' | 'closed' | 'blocked' | 'unavailable' | 'network' | 'http';

export class DriveError extends Error {
  constructor(
    message: string,
    readonly kind: DriveErrorKind,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'DriveError';
  }
}

/* ── Google Identity Services ─────────────────────────────────────────────── */

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string; login_hint?: string }): void;
}

interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (error: { type: string }) => void;
  }): TokenClient;
  hasGrantedAllScopes(response: TokenResponse, ...scopes: string[]): boolean;
  revoke(token: string, done?: () => void): void;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } };
  }
}

let gisLoading: Promise<GoogleOAuth2> | null = null;

/**
 * Loads Google's sign-in script. Done ahead of time whenever Drive is connected:
 * a token request has to open its window synchronously inside a tap, and
 * waiting for a script download first would lose the tap.
 */
export function loadGoogle(): Promise<GoogleOAuth2> {
  const ready = window.google?.accounts?.oauth2;
  if (ready) return Promise.resolve(ready);
  if (gisLoading) return gisLoading;
  const p = new Promise<GoogleOAuth2>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      const gis = window.google?.accounts?.oauth2;
      if (gis) resolve(gis);
      else reject(new DriveError('Google sign-in did not load.', 'unavailable'));
    };
    script.onerror = () => {
      script.remove();
      reject(new DriveError('Could not reach Google. Check your connection.', 'network'));
    };
    document.head.appendChild(script);
  });
  gisLoading = p;
  p.catch(() => {
    if (gisLoading === p) gisLoading = null;
  });
  return p;
}

export const googleReady = (): boolean => Boolean(window.google?.accounts?.oauth2);

let client: TokenClient | null = null;
let pending: { resolve: (token: string) => void; reject: (err: DriveError) => void } | null = null;
let inflight: Promise<string> | null = null;

function settle(fn: (p: NonNullable<typeof pending>) => void) {
  const p = pending;
  pending = null;
  inflight = null;
  if (p) fn(p);
}

function tokenClient(gis: GoogleOAuth2): TokenClient {
  if (client) return client;
  client = gis.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: SCOPE,
    callback: (response) => {
      if (response.error || !response.access_token) {
        settle((p) => p.reject(new DriveError(response.error_description || 'Google did not allow access.', 'denied')));
        return;
      }
      if (!gis.hasGrantedAllScopes(response, SCOPE)) {
        settle((p) => p.reject(new DriveError('Access to Google Drive was not allowed.', 'denied')));
        return;
      }
      saveToken(response.access_token, Number(response.expires_in ?? 3600));
      const token = response.access_token;
      settle((p) => p.resolve(token));
    },
    error_callback: (error) => {
      const closed = error.type === 'popup_closed';
      const blocked = error.type === 'popup_failed_to_open';
      settle((p) =>
        p.reject(
          new DriveError(
            closed ? 'The Google window was closed.' : blocked ? 'The Google window was blocked.' : 'Google sign-in failed.',
            closed ? 'closed' : blocked ? 'blocked' : 'denied',
          ),
        ),
      );
    },
  });
  return client;
}

/**
 * Asks Google for a token. MUST be called synchronously from a tap (or within a
 * moment of one): it opens a Google window, which browsers block otherwise.
 * `consent` shows the account picker and permission screen, for connecting;
 * `quiet` skips them for an account that already agreed, so the window just
 * flashes and closes.
 */
export function requestToken(mode: 'consent' | 'quiet', email: string | null): Promise<string> {
  if (inflight) return inflight;
  const gis = window.google?.accounts?.oauth2;
  if (!gis) {
    void loadGoogle().catch(() => undefined);
    return Promise.reject(new DriveError('Google sign-in is still loading. Try again in a moment.', 'unavailable'));
  }
  inflight = new Promise<string>((resolve, reject) => {
    const mine = { resolve, reject };
    pending = mine;
    // A window that never reports back must not block every later attempt.
    window.setTimeout(() => {
      if (pending === mine) settle((p) => p.reject(new DriveError('Google did not respond.', 'closed')));
    }, 180_000);
    tokenClient(gis).requestAccessToken({
      prompt: mode === 'consent' ? 'consent' : '',
      ...(email ? { login_hint: email } : {}),
    });
  });
  return inflight;
}

/* ── Token, kept outside the ledger ───────────────────────────────────────── */

function saveToken(token: string, expiresInSeconds: number) {
  try {
    // Treat it as expired a minute early so an upload never starts on a token
    // that runs out halfway.
    const expiresAt = Date.now() + Math.max(0, expiresInSeconds - 60) * 1000;
    localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt }));
  } catch {
    /* storage full or blocked: the token just will not survive a restart */
  }
}

/** A token that is still valid, or null. */
export function currentToken(): string | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const { token, expiresAt } = JSON.parse(raw) as { token: string; expiresAt: number };
    return typeof token === 'string' && expiresAt > Date.now() ? token : null;
  } catch {
    return null;
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* nothing to clear */
  }
}

/** Disconnects: withdraws the app's access at Google and forgets the token. */
export function revokeAccess() {
  const token = currentToken();
  clearToken();
  if (token) window.google?.accounts?.oauth2?.revoke(token);
}

/* ── Drive REST ───────────────────────────────────────────────────────────── */

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
  } catch {
    throw new DriveError('Could not reach Google Drive. Check your connection.', 'network');
  }
  if (res.status === 401) {
    clearToken();
    throw new DriveError('Google Drive access has expired.', 'expired', 401);
  }
  if (!res.ok) throw new DriveError(`Google Drive returned an error (${res.status}).`, 'http', res.status);
  return res;
}

/** Quotes a value for a Drive search query. */
const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const search = (q: string, fields: string, extra = '') =>
  `${API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(fields)}&spaces=drive${extra}`;

/** Folder ids already confirmed this session, so each upload need not re-check. */
const confirmedFolders = new Set<string>();

async function folderUsable(token: string, id: string): Promise<boolean> {
  if (confirmedFolders.has(id)) return true;
  try {
    const res = await call(token, `${API}/files/${encodeURIComponent(id)}?fields=id,trashed`);
    const file = (await res.json()) as { trashed?: boolean };
    if (file.trashed) return false;
    confirmedFolders.add(id);
    return true;
  } catch (err) {
    if (err instanceof DriveError && err.status === 404) return false;
    throw err;
  }
}

async function findFolder(token: string): Promise<string | null> {
  const res = await call(
    token,
    search(`mimeType=${quote(FOLDER_MIME)} and name=${quote(FOLDER_NAME)} and trashed=false`, 'files(id)'),
  );
  const { files } = (await res.json()) as { files?: { id: string }[] };
  return files?.[0]?.id ?? null;
}

/** The backups folder: the remembered one if it still exists, else found or made. */
async function backupFolder(token: string, known: string | null, create: boolean): Promise<string | null> {
  if (known && (await folderUsable(token, known))) return known;
  const found = await findFolder(token);
  if (found || !create) {
    if (found) confirmedFolders.add(found);
    return found;
  }
  const res = await call(token, `${API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }),
  });
  const { id } = (await res.json()) as { id: string };
  confirmedFolders.add(id);
  return id;
}

/** Which Google account the token belongs to. */
export async function accountEmail(token: string): Promise<string | null> {
  const res = await call(token, `${API}/about?fields=${encodeURIComponent('user(emailAddress)')}`);
  const about = (await res.json()) as { user?: { emailAddress?: string } };
  return about.user?.emailAddress ?? null;
}

/**
 * Saves the ledger as today's backup file. There is one file per day: later
 * saves the same day update it (Drive keeps its earlier versions for 30 days),
 * and earlier days' files are never touched, so one bad day cannot overwrite
 * the history. Photos are left out to keep each upload small.
 */
export async function uploadBackup(
  token: string,
  data: AppData,
  knownFolder: string | null,
): Promise<{ folderId: string; at: string }> {
  const at = new Date().toISOString();
  const folderId = (await backupFolder(token, knownFolder, true)) as string;
  const name = `the-card-backup-${todayISO()}.json`;
  const body = JSON.stringify(await buildBackup(data, false));

  const res = await call(
    token,
    search(`${quote(folderId)} in parents and name=${quote(name)} and trashed=false`, 'files(id)'),
  );
  const existing = ((await res.json()) as { files?: { id: string }[] }).files?.[0]?.id;

  if (existing) {
    await call(token, `${UPLOAD_API}/files/${encodeURIComponent(existing)}?uploadType=media&fields=id`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
  } else {
    const boundary = `thecard${Math.random().toString(36).slice(2)}`;
    const metadata = { name, parents: [folderId], mimeType: 'application/json' };
    const multipart =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
    await call(token, `${UPLOAD_API}/files?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipart,
    });
  }
  return { folderId, at };
}

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime: string;
  size: number;
}

/** Backups in the folder, newest first. */
export async function listBackups(token: string, knownFolder: string | null): Promise<DriveBackupFile[]> {
  const folderId = await backupFolder(token, knownFolder, false);
  if (!folderId) return [];
  const res = await call(
    token,
    search(
      `${quote(folderId)} in parents and trashed=false and mimeType!=${quote(FOLDER_MIME)}`,
      'files(id,name,modifiedTime,size)',
      '&orderBy=modifiedTime%20desc&pageSize=100',
    ),
  );
  const { files } = (await res.json()) as { files?: (Omit<DriveBackupFile, 'size'> & { size?: string })[] };
  return (files ?? []).map((f) => ({ ...f, size: Number(f.size ?? 0) }));
}

export async function downloadBackup(token: string, fileId: string): Promise<string> {
  const res = await call(token, `${API}/files/${encodeURIComponent(fileId)}?alt=media`);
  return res.text();
}

/* ── What counts as a change ──────────────────────────────────────────────── */

/**
 * A fingerprint of everything worth backing up. Bookkeeping settings (when a
 * reminder or backup last ran, the Drive connection itself) are left out, so
 * recording a finished upload does not itself look like a new change.
 */
export function contentHash(data: AppData): string {
  const { lastReminderAt, lastBackupAt, backupSnoozedUntil, drive, ...settings } = data.settings;
  const json = JSON.stringify([data.people, data.cards, data.categories, data.transactions, data.settlements, settings]);
  let h = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    h ^= json.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${json.length.toString(36)}-${(h >>> 0).toString(36)}`;
}

/** Nothing to protect: an upload now could only replace a real backup with an empty one. */
export function isEmptyLedger(data: AppData): boolean {
  return data.transactions.length === 0 && data.cards.length === 0 && data.people.length === 0;
}
