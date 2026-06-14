# 📊 Live Polling (serverless, WebRTC, GitHub Pages)

A live audience-polling app — like Mentimeter/Slido — that runs entirely from
static hosting. You author questions, show a QR code, and people join from their
phones. **All poll data flows directly browser-to-browser over WebRTC**
(end-to-end encrypted), so there is no backend to run.

## How it works

- **No build step.** Plain HTML/CSS/ES-modules. Libraries load from a CDN via an
  import map in [`index.html`](index.html).
- **WebRTC matchmaking via [Trystero](https://github.com/dmotz/trystero).**
  Browsers find each other through public **Nostr relays** (nothing you host),
  then exchange poll data peer-to-peer. Each session is its own Trystero *room*
  (the join code = room id), so **many sessions can run at once**.
- **Anonymous.** Each browser gets a random, stable device id stored locally,
  used only to avoid double-counting. No names are collected.
- **Survives refresh.** The host is the source of truth and persists the poll
  definition, runtime state, and tally to `localStorage`. Participants persist
  their own answers and re-send them automatically on reconnect.

## Use it

1. Open the site. Click **New poll**.
2. Add questions — **multiple choice**, **true/false**, or **rating scale**.
   Choose how people answer:
   - **Synced** — you advance everyone through one question at a time and reveal
     live results on screen.
   - **Self-paced** — people answer all questions at once; you then churn through
     the aggregated results question by question.
3. Click **Start session**. A **QR code** + short **join code** appear.
4. People scan the QR (or open the URL / type the code) and answer on their
   phones. Results update live.

## Deploy to GitHub Pages

This is a static site — just publish the files at the repo root.

1. Create a repo and push these files (including the empty `.nojekyll`, which
   lets Pages serve the `js/` folder without Jekyll processing).
   ```bash
   git init && git add . && git commit -m "Live polling app"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```
2. In the repo: **Settings → Pages → Build and deployment → Source: Deploy from
   a branch**, branch **main**, folder **/ (root)**. Save.
3. Open `https://<you>.github.io/<repo>/`. The join URLs and QR codes are built
   from wherever the app is actually served, so nothing is hard-coded.

> WebRTC requires a secure context. `https://` (GitHub Pages) and
> `http://localhost` both qualify; a plain LAN IP over `http://` will not.

## Run locally

From this folder:

```bash
python -m http.server 8000
# or:  npx serve .
```

Then open <http://localhost:8000>. To test the full flow, open the host in one
window and the printed `#/join/<CODE>` URL in a second window (or an incognito
window / another device on the same network).

## Files

| File | Purpose |
|------|---------|
| `index.html` | Entry + import map for CDN deps |
| `styles.css` | Styling, presentation view, CSS bar charts |
| `js/app.js` | Hash router / bootstrap |
| `js/store.js` | `localStorage` persistence + ids |
| `js/poll.js` | Poll model + result aggregation |
| `js/net.js` | Trystero room wrapper + ICE config |
| `js/host.js` | Home, editor, present/dashboard |
| `js/participant.js` | Phone/guest view |
| `js/qr.js` | QR generation + join URL |
| `js/ui.js` | DOM helpers + charts |

## Limits & caveats (by design)

- **Signaling isn't literally zero-infrastructure.** WebRTC always needs a step
  to introduce two browsers. Here that's free, public, redundant Nostr relays —
  not a server you run, and your poll data never passes through them.
- **NAT traversal uses public STUN.** Same-room / same-network audiences connect
  reliably. Some tricky/symmetric NATs (occasionally on cellular) need a **TURN**
  relay. There's a commented `iceServers` slot in [`js/net.js`](js/net.js) where
  you can drop in a free TURN service (e.g. OpenRelay) if needed.
- **Built for ~30 participants per session.** The host keeps a WebRTC connection
  to each phone; that's comfortable for classroom/meeting sizes, not hundreds.
- **Results live in the host's browser.** Clearing site data or using a
  different browser/device loses a session's tally.
