# Zikolo Poker House

A real-time multiplayer web implementation of No-Limit Texas Hold'em poker, built with React, TypeScript, Tailwind CSS, Express, and WebSockets (`ws`). Play against friends online via private room codes or practice against computer opponents on both desktop and mobile browsers, complete with private server-dealt cards, side-pot resolution, turn timers, and live table chat.

## Table of Contents

- [Features](#features)
- [Getting Started](#getting-started)
- [How to Play](#how-to-play)
- [Game Rules](#game-rules)
- [Additional Table Rules](#additional-table-rules)
- [Hand Rankings](#hand-rankings)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Verification & Build](#verification--build)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Features

- Full No-Limit Texas Hold'em rules: pre-flop, flop, turn, river, and showdown
- Server-authoritative 52-card deck with cryptographic shuffling (`node:crypto`) and private hole-card isolation
- Accurate 7-card best-5-card hand evaluation, tie-breaking, and automatic main/side/split pot calculation
- Rotating dealer button and blinds (including heads-up Small Blind = Dealer rules)
- Player actions: Fold, Check, Call, Bet/Raise (with `Min`, `1/2`, `Pot`, `Max` presets and slider), and All-In with automatic runouts
- 25-second decision timer (or 15-second turbo option) with a live countdown on both the player seat and action bar, plus automatic fold on timeout
- Automatic removal of inactive players after three consecutive missed turns, retaining any chips already committed to the pot
- Knockout elimination at `$0` chips: multiplayer tables block free rebuys and require a unanimous vote from live players for a half-stake rebuy, while bots-only tables allow direct rebuying
- Practice bots drawn from a pool of unique Nigerian names (`Musa`, `Bayo`, `Oyine`, `Tomi`, `Oche`, and more)
- Real-time WebSocket multiplayer for 2 to 9 seats via shareable 6-character room codes and invite links
- Responsive desktop oval felt table and dedicated mobile layout, plus table chat, hand log, 10-second showdown pause, and Web Audio cues

## Getting Started

### Prerequisites

- Node.js 20 or later (Node.js 22+ recommended)
- npm (included with Node.js)

### Installation

```bash
# Clone the repository
git clone https://github.com/isaacageneoche/Zikolo_Poker_House.git

# Move into the project folder
cd Zikolo_Poker_House

# Install dependencies
npm install
```

### Running the Game

```bash
# Start the development server (Express + WebSocket + Vite on http://localhost:3000)
npm run dev

# Or build the frontend and run the production server
npm run build
npm start
```

Open `http://localhost:3000` in your browser. Create a table and share the generated 6-character room code or invite link with friends, or click **Add Practice Bot** once seated to play against bots.

## How to Play

1. Open the home page, review the **Zikolo Poker House Table Rules**, and enter your table name.
2. Either **Create Table** (choose table name, blinds, starting stack, table size, and turn clock) or **Join with Code** using a 6-character room code.
3. Click **Open Private Table** or **Sit at Table**, invite friends or add practice bots, and click **Deal First Hand** as the host.
4. Each hand, you receive two private hole cards while community cards are dealt across the Flop, Turn, and River.
5. Act before your turn timer expires—the last un-folded player or the best five-card hand at showdown wins the pot, followed by a 10-second pause before the next hand deals automatically.

### Controls

| Action | Input |
|--------|-------|
| Fold | Click **Fold** or press `F` (when facing a bet) |
| Check | Click **Check** or press `C` (when no bet is owed) |
| Call | Click **Call** or press `C` |
| Bet / Raise | Adjust slider, presets (`Min`, `1/2`, `Pot`, `Max`), or exact input, then click **Bet** / **Raise** or press `R` |
| All-In | Select **Max** preset (or call when short-stacked) and confirm |
| Show Cards | Click **Show Cards** during an uncontested showdown |
| Sit Out | Click **Sit Out** / **Sit Back In** between hands |

## Game Rules

1. **Blinds:** Two players post forced bets (Small Blind and Big Blind) before cards are dealt; in 2-player heads-up play, the Dealer posts the Small Blind.
2. **Pre-flop:** Each active player receives two private hole cards, followed by the first betting round.
3. **Flop:** Three community cards are dealt face up, followed by a betting round.
4. **Turn:** A fourth community card is dealt face up, followed by a betting round.
5. **River:** A fifth community card is dealt face up, followed by the final betting round.
6. **Showdown:** Remaining players reveal their cards. Each player forms the best five-card hand from their two hole cards and the five community cards, and all main and side pots are awarded automatically.

## Additional Table Rules

In addition to standard No-Limit Texas Hold'em rules, Zikolo Poker House enforces the following house rules (also displayed on the home page before joining):

### 1. Decision Time Limit

Each player has **25 seconds** by default (or **15 seconds** if configured by the host) to act on their turn, with a live countdown bar and seconds timer visible on their dashboard and seat card. If the timer expires, the server automatically folds the player's hand.

### 2. Inactivity Removal

A player who times out on **three consecutive turns** is automatically removed from the table and their remaining stack becomes void. Any chips already committed to the active pot remain in play. Making any manual decision resets the timeout counter to `0`.

### 3. Showdown Deal Delay

After every completed hand, the table pauses for **10 seconds** at showdown so players can review winning hands before the next hand is dealt automatically.

### 4. Knockout Elimination & Rebuys

When a player loses all of their chips (`$0`), they are immediately eliminated from the table:

- **Multiplayer tables (with other live human players):** Free rebuys are disabled. An eliminated player can only rebuy for **half the entry stake** if **every live human player at the table unanimously approves** the request. If any player declines, the rebuy is blocked while live opponents remain.
- **Bots-only tables (no other live human users):** Direct rebuying for the table's starting stack is available without a vote so solo players can keep playing against the bots.

## Hand Rankings

From strongest to weakest:

| Rank | Hand | Description |
|------|------|-------------|
| 1 | Royal Flush | Ace, king, queen, jack, and ten of the same suit |
| 2 | Straight Flush | Five consecutive cards of the same suit |
| 3 | Four of a Kind | Four cards of the same rank |
| 4 | Full House | Three of a kind plus a pair |
| 5 | Flush | Five cards of the same suit |
| 6 | Straight | Five consecutive cards of mixed suits |
| 7 | Three of a Kind | Three cards of the same rank |
| 8 | Two Pair | Two different pairs |
| 9 | One Pair | Two cards of the same rank |
| 10 | High Card | Highest card when no other hand is made |

## Project Structure

```
Zikolo_Poker_House/
├── index.html                        # HTML entry point and page metadata
├── package.json                      # Scripts and dependencies
├── server.ts                         # Express HTTP + WebSocket room server & timers
├── tsconfig.json                     # TypeScript configuration
├── vite.config.ts                    # Vite + Tailwind configuration
└── src/
    ├── App.tsx                       # Root lobby/table state switcher
    ├── main.tsx                      # React DOM entry point
    ├── index.css                     # Tailwind CSS & theme tokens
    ├── assets/images/                # Felt texture and card back artwork
    ├── shared/
    │   ├── types.ts                  # Shared game, snapshot, and WS message types
    │   ├── handEvaluator.ts          # 7-card best-5-card poker hand evaluator
    │   └── pokerEngine.ts            # Authoritative table state, betting & side pots
    ├── components/
    │   ├── LobbyScreen.tsx           # Create/join table form & home page Table Rules
    │   ├── PokerTableRoom.tsx        # Desktop oval & mobile poker table + chat/log drawer
    │   ├── ActionBar.tsx             # Betting controls, turn countdown & rebuy actions
    │   ├── PlayerSeat.tsx            # Seat cards, hole cards, timer bar & dealer/blind tags
    │   ├── PlayingCard.tsx           # Playing card renderer (face-up & card back)
    │   └── HandRankingsModal.tsx     # Tabbed Table Rules & Hand Rankings modal
    └── utils/
        ├── session.ts                # Local player token & chip formatting helpers
        └── sound.ts                  # Web Audio API sound cues & mute preference
```

## Configuration

Table options are configured directly in the **Create Table** lobby form (validated server-side in `server.ts`) and via environment variables (`.env.example`):

| Setting | Description | Default |
|---------|-------------|---------|
| `tableName` | Display name for the private table | `'Friday Night Table'` |
| `smallBlind` | Small blind amount | `10` |
| `bigBlind` | Big blind amount | `20` |
| `startingStack` | Starting chip stack for players and bots | `1000` |
| `maxSeats` | Maximum seats at the table (`2, 4, 6, 8, 9`) | `8` |
| `turnTimerSeconds` | Seconds allowed per decision (`15` or `25`) | `25` |
| `PORT` | HTTP and WebSocket server port (`.env`) | `3000` |

## Verification & Build

```bash
# Type-check TypeScript across client and server
npm run lint

# Build the production Vite client bundle
npm run build
```

## Roadmap

- [x] Real-time online multiplayer via WebSockets
- [x] Responsive oval felt interface for desktop and mobile browsers
- [x] Web Audio sound effects
- [ ] Persistent player accounts and session chip leaderboards
- [ ] Multi-table tournament (MTT) escalating blind levels
- [ ] Adjustable AI bot playstyles and difficulty levels

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your-feature-name`
3. Commit your changes: `git commit -m "Add your feature"`
4. Push to the branch: `git push origin feature/your-feature-name`
5. Open a pull request describing your changes.

Please make sure `npm run lint` and `npm run build` pass before opening a pull request.

## License

This project is licensed under the Apache-2.0 License.

## Author

**Isaac Oche Agene**  
[github.com/isaacageneoche](https://github.com/isaacageneoche/) · [isaacageneoche@gmail.com](mailto:isaacageneoche@gmail.com)
