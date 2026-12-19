# Palm Poker

Repository name: `palm`.

[![Atomaton Validate PR](https://github.com/yuma-seno/palm/actions/workflows/atomaton-validate-pr.yml/badge.svg)](https://github.com/yuma-seno/palm/actions/workflows/atomaton-validate-pr.yml)
[![Atomaton Deploy](https://github.com/yuma-seno/palm/actions/workflows/atomaton-deploy.yml/badge.svg)](https://github.com/yuma-seno/palm/actions/workflows/atomaton-deploy.yml)

English | [日本語](README.ja.md)

**Real-time Texas hold'em for a table of phones.** One room holds the hand; each phone draws its own seat. Everybody sees their own cards, the board, the bets and the turn, and nobody sees anybody else's hole cards.

| Home | Choose a seat | Your turn |
| :---: | :---: | :---: |
| [<img src="docs/screenshots/home.png" width="230" alt="Home screen">](docs/screenshots/home.png) | [<img src="docs/screenshots/seat-select.png" width="230" alt="Seat selection">](docs/screenshots/seat-select.png) | [<img src="docs/screenshots/table.png" width="230" alt="The table on your turn">](docs/screenshots/table.png) |

| Raise sheet | Showdown |
| :---: | :---: |
| [<img src="docs/screenshots/raise.png" width="230" alt="Raise sheet">](docs/screenshots/raise.png) | [<img src="docs/screenshots/showdown.png" width="230" alt="Showdown result">](docs/screenshots/showdown.png) |

The optional dealer board lies sideways on a spare device and shows the community cards and the pot:

[<img src="docs/screenshots/dealer.png" width="620" alt="The dealer's board">](docs/screenshots/dealer.png)

The screenshots are taken from the development gallery with the interface in **Japanese**. The app itself speaks six languages (see [Languages](#languages)).

## Features

- **A table, not a lobby.** Create a room and it is a table with ten seats. Share the four-character code or its QR; everyone who opens it picks a seat.
- **Passkeys, no passwords.** Accounts are WebAuthn credentials. A guest can also sit down from a shared link with no account at all.
- **The rules live on the server.** A Durable Object per room owns the deck, the betting and the pot, and sends each connection a snapshot cut to what that seat may see.
- **Installs as an app.** A service worker caches the shell, so the table is one tap from the home screen. The hand itself belongs to the room and needs the network.
- **Six interface languages**, chosen from the browser.

## Quick start

Node.js 22.12 or newer.

```sh
npm install
printf 'AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" > .dev.vars
npm run dev        # http://localhost:5173/
```

`AUTH_SECRET` signs the session tokens. Without `.dev.vars`, the auth API and every room connection answer 500. The dev server is the whole stack: Worker, Durable Object and D1 run inside Vite, so there is no separate `wrangler dev`.

1. Open <http://localhost:5173/>, press **卓を開く** (open a table) and register a passkey. Registering and signing in are the same operation.
2. Choose how the table runs: with no dealer (everybody's phone plays) or with a dealer device.
3. Share the table code or its QR. Everybody else opens `/r/<code>`, or presses **卓に入る** (join a table) and scans it, and takes a seat. Guests need no account.
4. With two or more players seated, deal the first hand and play.

## Basic usage

- Rooms the app creates run blinds 2/5 with a big-blind ante of 5, ten seats, and a starting stack of 800.
- In a room without a dealer, any seated player deals the first hand. After that the room deals by itself when a hand ends without a showdown, and the seat that won a showdown deals the next one. With a dealer device, the board's deal button starts hands.
- At showdown each seat turns its own hand up (**オープン**), or mucks a losing hand face down (**マック**). The room deals out the result a few seconds later.
- **離席** (away) keeps the seat and its chips; **退出** (leave) gives the seat back. A seat that has lost its chips buys back in or gives the seat up.

The full rules and timings are in [`docs/play.md`](docs/play.md).

## How it fits together

```mermaid
flowchart LR
  P1["Phone (seat 1)"] <-->|WebSocket| R
  P2["Phone (seat 2)"] <-->|WebSocket| R
  D["Dealer board (optional)"] <-->|WebSocket| R
  subgraph CF["Cloudflare Worker"]
    R["Room Durable Object<br/>one per room code<br/>owns the game state"]
  end
  R --- G["game/<br/>pure rules"]
  R -->|hand results| DB[("D1<br/>accounts, passkeys, stats")]
```

Every device holds a WebSocket to the room's Durable Object. The room applies the rules from `game/` and sends each device the part of the state it is allowed to see. Details are in [`docs/architecture.md`](docs/architecture.md).

## Languages

The interface supports six languages: `en`, `ja`, `zh-Hans`, `ko`, `es` and `pt-BR` (`src/i18n/languages.ts`). The default is `en`. The app takes the language from a `palm.language` entry in localStorage if there is one, otherwise from the browser's language settings, otherwise `en`. **There is no language switch in the interface yet**, so in practice the language follows the browser; `saveLanguage` exists but only tests call it.

## Documentation language policy

This English README is the canonical one, and [`README.ja.md`](README.ja.md) is the same document in Japanese with the same sections. Each stands alone for setup and basic play. The pages under `docs/` are **written in Japanese** and are not translated yet; the English README links to them for details.

## Where to go next

| I want to… | Read |
| --- | --- |
| Learn the rules and every screen | [`docs/play.md`](docs/play.md) |
| Set up, run the tests, add a locale | [`docs/develop.md`](docs/develop.md) |
| Understand `game/`, `worker/` and `src/` | [`docs/architecture.md`](docs/architecture.md) |
| Write a client against the WebSocket protocol | [`docs/protocol.md`](docs/protocol.md) |
| Deploy to Cloudflare | [`docs/deploy.md`](docs/deploy.md) |

The index is [`docs/README.md`](docs/README.md).
