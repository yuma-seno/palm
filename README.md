# Palm Poker

[![Atomaton Validate PR](https://github.com/yuma-seno/palm/actions/workflows/atomaton-validate-pr.yml/badge.svg)](https://github.com/yuma-seno/palm/actions/workflows/atomaton-validate-pr.yml)
[![Atomaton Deploy](https://github.com/yuma-seno/palm/actions/workflows/atomaton-deploy.yml/badge.svg)](https://github.com/yuma-seno/palm/actions/workflows/atomaton-deploy.yml)

English | [日本語](README.ja.md)

Real-time poker for a table of phones. One room holds the hand; each phone draws
the seat it is sitting in. Everybody sees their own cards, the board, the bets and
the turn — nobody sees anybody else's hole cards.

- **A table, not a lobby.** Create a room and it is a table with ten seats. Share
  the four-character code or its QR; everyone who opens it picks a seat.
- **Passkeys, no passwords.** Accounts are WebAuthn credentials. A guest can also
  sit down from a shared link with no account at all.
- **The rules live on the server.** A Durable Object per room owns the deck, the
  betting and the pot, and sends each connection a snapshot cut to what that seat
  is allowed to see.
- **Installs as an app.** A service worker caches the shell, so the table is one
  tap from the home screen; the hand itself is the room's, and needs the network.

The interface is in Japanese today. The screenshots below are the app as it runs.

## Screenshots

Taken from the development gallery (`npm run dev`, then `/dev/?s=<key>`), in the
390 × 844 frame every screen is drawn in.

| Home | Choosing a seat | Your turn |
| :---: | :---: | :---: |
| [<img src="docs/screenshots/home.png" width="230" alt="Home screen">](docs/screenshots/home.png) | [<img src="docs/screenshots/seat-select.png" width="230" alt="Seat selection">](docs/screenshots/seat-select.png) | [<img src="docs/screenshots/table.png" width="230" alt="The table on your turn">](docs/screenshots/table.png) |
| <sub>`01` enter a room, or open one with a passkey</sub> | <sub>`04a` ten seats, the one you touched in vermilion</sub> | <sub>`06` bet, stack, board and the three actions</sub> |

| Raise sheet | Showdown |
| :---: | :---: |
| [<img src="docs/screenshots/raise.png" width="230" alt="Raise sheet">](docs/screenshots/raise.png) | [<img src="docs/screenshots/showdown.png" width="230" alt="Showdown result">](docs/screenshots/showdown.png) |
| <sub>`08` a size in pot or in the current bet, then chips</sub> | <sub>`09` the hand, the pot won and the stack</sub> |

The dealer's board is the one screen drawn on a glass held sideways: the room's
code and QR while the seats fill, the board and the pot while a hand runs.

[<img src="docs/screenshots/dealer.png" width="620" alt="The dealer's board">](docs/screenshots/dealer.png)

## Quick start

Node.js 22.12 or newer.

```sh
npm install
printf 'AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" > .dev.vars
npm run dev        # http://localhost:5173/
```

`AUTH_SECRET` signs the session tokens in `.dev.vars`; without it the auth API and
every room connection answer 500.

Open the page, press 卓を開く and register a passkey — registering and signing in
are the same operation. That account creates rooms, and its board is at
`/r/<code>/dealer`, on a second device held sideways. Everybody else opens
`/r/<code>`, or scans the code, and takes a seat.

## How a table runs

- **Seats.** A room has ten. A seat stays yours across reloads and dropped
  connections, and a move you have asked for holds nothing: until it applies,
  somebody else can take the seat you asked for.
- **Blinds and the ante.** Rooms the app creates run 2/5 with a big-blind ante of
  5.
- **Who starts a hand.** A person does: the board's deal button in a room with a
  dealer, or any seated player in a room without one. After that the room deals by
  itself when a hand ends without a showdown, and the seat that won a showdown
  deals the next one.
- **Showdown.** The cards are opened by the seats that hold them, not by the
  screen: オープン turns a hand up, マック returns a losing hand face down. The
  result is dealt out a few seconds later, by the room.
- **Leaving.** 離席 keeps the seat and its chips; 退出 gives the seat back. A seat
  that has lost its chips buys back in or gives the seat up.

## Architecture

| Path | What is in it |
| --- | --- |
| `src/` | The screens (React), one component per screen, plus the felt, the cards and the raise sheet under `src/table/` |
| `game/` | The rules, as plain TypeScript. No Worker, no socket, no storage — the only runtime feature it uses is `crypto.getRandomValues` |
| `worker/` | One Cloudflare Worker: `worker/index.ts` routes, `worker/auth/` is the WebAuthn flow, `worker/room.ts` is the `Room` Durable Object |
| `migrations/` | The D1 schema: accounts, passkey credentials, and the per-hand rows the statistics are counted from |
| `wrangler.jsonc` | The Durable Object, D1 and static-asset bindings |

Every screen is drawn in one 390 × 844 box and scaled to the glass
(`src/ui/frame.ts`), so a layout is the same picture on a small phone and on a
tablet. The board a screen reads is the room's own `ClientState`, defined once in
`game/engine.ts`.

## Development

```sh
npm run dev        # Vite, with the Worker, the Durable Object and D1 inside it
```

The dev server is the whole stack: [@cloudflare/vite-plugin](https://developers.cloudflare.com/workers/vite-plugin/)
runs the Worker and its bindings in the same process, so there is no separate
`wrangler dev`.

| Command | What it does |
| --- | --- |
| `npm run dev` | The dev server |
| `npm test` | vitest, on the real Worker runtime, D1 and Durable Objects. `test/` covers the Worker, `game/` the rules. The tests supply `AUTH_SECRET` themselves |
| `npm run typecheck` | `tsc --noEmit` over `src`, `worker`, `game` and the config files |
| `npm run build` | `vite build` — `dist/client` and `dist/palm_poker` |
| `npm run deploy` | Build, provision and migrate D1, then `wrangler deploy` |

`npm run dev` also serves the development gallery at `/dev/?s=05`: one screen at a
time, on fixed data, in the design's own frame. It is how the screenshots above
were taken, and it is not part of a production build.

## Deployment

Merging to `main` deploys to Cloudflare. Three repository secrets are all a person
has to set:

- `CLOUDFLARE_API_TOKEN` — a token that may edit Workers and D1.
- `CLOUDFLARE_ACCOUNT_ID` — the account to deploy to.
- `AUTH_SECRET` — the output of `openssl rand -hex 32`, set on the Worker as a
  secret after the deploy.

`npm run deploy` is the same three steps CI runs: `vite build`, then
`scripts/provision.mjs` to create or find the `palm-poker` D1 database and apply
its migrations, then `wrangler deploy`. [`docs/deploy.md`](docs/deploy.md) has the
walkthrough.

## Documentation

This README is the short version. [`README.ja.md`](README.ja.md) is the full
documentation, in Japanese: the WebSocket protocol message by message, every field
of the state a screen is given, the timings the dealing and the reveal keep, and
the seating rules. The code comments are in Japanese as well.
