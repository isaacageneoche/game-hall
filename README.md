# Zikolo_Poker_House

A [desktop / web / terminal] implementation of Texas Hold'em poker, built with [language / framework]. Play against [computer opponents / friends online / local players] in a complete game with betting rounds, hand evaluation, and automatic pot distribution.

![Gameplay screenshot](docs/screenshot.png)

## Table of Contents

- [Features](#features)
- [Getting Started](#getting-started)
- [How to Play](#how-to-play)
- [Game Rules](#game-rules)
- [Additional Table Rules](#additional-table-rules)
- [Hand Rankings](#hand-rankings)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Testing](#testing)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Features

- Full Texas Hold'em rules: pre-flop, flop, turn, river, and showdown
- Standard 52-card deck with fair shuffling
- Accurate hand evaluation, including tie-breaking and split pots
- Blinds, betting rounds, and side pot handling
- Player actions: fold, check, call, raise, and all-in
- 25-second decision timer with automatic fold on timeout
- Automatic removal of inactive players after three consecutive missed turns
- Elimination with an optional rebuy, subject to a unanimous vote of the remaining players
- [Computer-controlled opponents with adjustable difficulty]
- [Multiplayer support for up to N players]
- [Score tracking and chip history]

## Getting Started

### Prerequisites

- [Language and version, for example Python 3.11 or later]
- [Any required tools, for example Node.js 20 or later]

### Installation

```bash
# Clone the repository
git clone https://github.com/[your-username]/[repository-name].git

# Move into the project folder
cd [repository-name]

# Install dependencies
[installation command, for example: pip install -r requirements.txt]
```

### Running the Game

```bash
[run command, for example: python main.py]
```

## How to Play

1. Start the game and enter your name.
2. Choose the number of opponents and your starting chip count.
3. Each round, you receive two private cards (your hole cards).
4. Take your turn in each betting round by choosing one of the available actions.
5. The player with the best five-card hand at showdown, or the last player remaining, wins the pot.

### Controls

| Action | Input |
|--------|-------|
| Fold | [for example: F] |
| Check | [for example: K] |
| Call | [for example: C] |
| Raise | [for example: R, followed by amount] |
| All-in | [for example: A] |

## Game Rules

1. **Blinds:** Two players post forced bets (the small blind and big blind) before cards are dealt.
2. **Pre-flop:** Each player receives two hole cards, followed by the first betting round.
3. **Flop:** Three community cards are dealt face up, followed by a betting round.
4. **Turn:** A fourth community card is dealt, followed by a betting round.
5. **River:** A fifth community card is dealt, followed by the final betting round.
6. **Showdown:** Remaining players reveal their cards. Each player forms the best five-card hand from their two hole cards and the five community cards.

## Additional Table Rules

In addition to the standard Texas Hold'em rules above, this game enforces three custom rules.

### 1. Decision Time Limit

Each player has **25 seconds** to make a decision on their turn. If the timer expires, the system automatically folds the player's hand.

### 2. Inactivity Removal

A player who misses **three consecutive turns** (that is, the timer expires on three turns in a row) is removed from the table. Making a decision on any turn resets the count.

### 3. Rebuys

When a player loses all of their chips, they are eliminated. A rebuy is only possible if **every remaining player at the table unanimously agrees** to allow the eliminated player back in. If any remaining player declines, the elimination is final and the player cannot return to the table.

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
[repository-name]/
├── src/
│   ├── card.[ext]          # Card and deck definitions
│   ├── deck.[ext]          # Shuffling and dealing
│   ├── hand_evaluator.[ext]# Hand ranking and comparison
│   ├── player.[ext]        # Player state and actions
│   ├── game.[ext]          # Game flow and betting rounds
│   └── main.[ext]          # Entry point
├── tests/                  # Automated tests
├── docs/                   # Screenshots and documentation
├── README.md
└── LICENSE
```

## Configuration

Adjust game settings in `[config file name]`:

| Setting | Description | Default |
|---------|-------------|---------|
| `starting_chips` | Chips each player begins with | [1000] |
| `small_blind` | Small blind amount | [10] |
| `big_blind` | Big blind amount | [20] |
| `max_players` | Maximum players at the table | [6] |
| `turn_time_limit_seconds` | Seconds allowed per decision before automatic fold | 25 |
| `max_consecutive_timeouts` | Consecutive missed turns before a player is removed | 3 |
| `rebuy_requires_unanimous_vote` | Whether a rebuy needs approval from all remaining players | true |

## Testing

```bash
[test command, for example: pytest]
```

## Roadmap

- [ ] [Online multiplayer]
- [ ] [Tournament mode]
- [ ] [Improved opponent strategy]
- [ ] [Graphical interface and animations]
- [ ] [Sound effects]

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your-feature-name`
3. Commit your changes: `git commit -m "Add your feature"`
4. Push to the branch: `git push origin feature/your-feature-name`
5. Open a pull request describing your changes.

Please make sure existing tests pass and add tests for new functionality.

## License

This project is licensed under the [Google play] License. See the [LICENSE](LICENSE) file for details.

## Author

**[ Isaac_Oche_Agene]**
[(https://github.com/isaacageneoche/)] · [isaacageneoche@gmail.com]
