# THE CARD

Track what you spend on someone else's card — and what you still owe them.

An installable mobile web app (PWA). Everything lives on your phone: no account,
no server, no analytics. Works fully offline once installed.

**Live: https://signalrift-ai.github.io/the-card/**

Open that on your phone and add it to your home screen. Every push to `main`
rebuilds and republishes it automatically, so the installed app follows the code.

---

## Making changes

```bash
git add -A
git commit -m "what you changed"
git push
```

That's the whole loop. The push kicks off the *Deploy to GitHub Pages* workflow
(see the **Actions** tab); a couple of minutes later the live URL is updated, and
the app on your phone picks up the new version the next time you launch it.

If a change breaks the type-check or the build, the workflow fails and the live
site is left untouched on the last good version — so a bad push can't take the
app down.

To undo something already pushed:

```bash
git revert HEAD    # makes a new commit undoing the last one
git push
```

The repo is **public**, which is what GitHub Pages requires on the free plan.
That exposes the code, never your data — your ledger only ever exists in your
phone's own storage and is never committed. If you later want it private, host it
on Netlify or Vercel instead (both deploy private repos on their free tiers).

---

## Run it locally

```bash
npm install
npm run dev
```

Vite prints a `Network:` URL — open that on your phone (same Wi-Fi) to use the
real thing on a real device.

Production build:

```bash
npm run build
```

The output in `dist/` is a static site — this is what CI publishes. HTTPS is
required for the service worker, Face ID unlock, and notifications, which is why
the local dev server can't do those but the live URL can.

## Install on your phone

Open https://signalrift-ai.github.io/the-card/ and then:

- **iPhone** — Safari → Share → *Add to Home Screen*.
- **Android** — Chrome will offer *Install app*, or use the ⋮ menu.

It then launches full screen with its own icon and no browser chrome. On Android
you also get a long-press shortcut straight into a new transaction.

---

## What it does

**Log a payment** — big keypad for the amount, date pre-filled to today (tap to
change), pick the card, pick what it was for. Categories come from a list you
build up; anything that doesn't fit goes in as **Other** with a one-off label that
is kept on that transaction and deliberately *not* added to your list.

**Split a transaction** — one purchase can carry several categories, and any part
can be marked *Not mine* so it counts toward the total but not toward what you owe.

**Mark it paid** — one tap when you hand the money back, and one tap to undo.

**Settle up** — pay back several transactions at once, in full or in part. A
partial repayment is applied oldest-first, so the oldest debts clear first and the
remainder stays outstanding. Every repayment is kept in a history you can undo.

**See what you owe** — totals per card, and per person across all of their cards.
Amounts in different currencies are always kept separate, never summed together.

**Find things** — search notes, categories and cards; filter by card, owner,
category, paid status and date range; see a spend breakdown by category.

**Receipts** — attach a photo, compressed on device before it's stored.

**Reminders** — flag anything still owed after a chosen number of days.

**Lock** — a PIN, optionally with Face ID / Touch ID.

**Backup** — export everything as JSON (with or without photos), restore by
replacing or merging, or export a CSV for a spreadsheet.

**Light and dark** — follows the system by default, or force either one.

---

## Two honest limitations

**Reminders can't arrive on a schedule.** A web app cannot wake itself in the
background; only a push server can, and there is no server here. So reminders show
as a banner inside the app, plus a system notification the first time you open the
app on a day when something is overdue. The banner never depends on permissions.

**The PIN is a screen lock, not encryption.** It stops someone picking up your
unlocked phone and reading your balances. It does not encrypt the database — a
determined person with the unlocked phone and developer tools could still read it.
Keep your phone's own passcode on, and keep backups.

---

## Your data

Stored in IndexedDB on the device, under two stores: the ledger as a single JSON
document, and receipt photos as separate blobs. Nothing is ever sent anywhere.

Clearing your browser's site data for this origin deletes it. The app asks the
browser for persistent storage once you have transactions, which makes eviction
unlikely but not impossible — **take backups**.

Money is stored as whole minor units (fils, cents, pence) as integers, so nothing
drifts by a rounding error. Currency decimal places are handled properly, including
0-decimal (JPY, KWD-style listings) and 3-decimal (BHD, KWD, OMR, TND) currencies.

---

## Layout

```
src/
  lib/
    types.ts       data model
    store.tsx      state, persistence, all mutations
    selectors.ts   balances — owed / paid / outstanding, per card, person, category
    money.ts       minor-unit arithmetic and formatting
    db.ts          IndexedDB
    backup.ts      export / import / CSV / shareable statement
    lock.ts        PIN hashing (PBKDF2) and passkey unlock
    reminders.ts   overdue detection and notifications
    receipts.ts    photo compression and storage
    motion.ts      the shared motion vocabulary
    router.ts      hash router
    theme.ts       light / dark
  components/      Logo, shared UI primitives, sheets
  screens/         Home, Ledger, Cards, CardDetail, PersonDetail,
                   SettleUp, TransactionEditor, Settings, Lock
scripts/
  make-icons.mjs   generates the PNG app icons (no dependencies)
```

Regenerate the app icons after a brand change:

```bash
npm run icons
```

---

## Design

Brand colours are taken from the supplied logo sheet — cyan `#00C2FF`, blue
`#2563EB`, navy `#082A6B`, off-white `#F5F8FF` — and exposed as semantic CSS
tokens (`--accent`, `--surface`, `--ink`…) redefined per theme, so no screen
hardcodes a colour. Type is IBM Plex Sans, self-hosted (Latin subset) so it works
offline. Motion is Framer Motion, kept to the 150–300ms band, with every variant
falling back to a plain cross-fade under `prefers-reduced-motion`.
