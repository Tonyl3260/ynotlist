# One Piece TCG matchup data

Rank sim data, updated weekly. Win rates are from the player's side, in
percent. Each matchup appears twice (A vs B and B vs A).

## Files

- `matchups.csv`: one row per player leader vs opponent leader.
- `leader_summary.csv`: each leader's win rate and games vs the top 12.

## Datasets

- **overall**: all ranked games, last 7 days, 521,272 games. Source:
  oplaytcg.com/meta-stats, updated 2026-12-20. Only overall win rates (no
  going 1st/2nd or per-matchup games). Mirror rows are blank.
- **top20**: top 20% of players. Includes going 1st/2nd win rates and games
  per matchup. Mirror rows have no overall win rate.

## Notes

- The two datasets have different top 12s: overall has OP18-022 (Luffy), top20
  has ST37-001 (Luffy) instead.
- Leader IDs are card numbers from `data/cards.json`. OP18 Luffy came without
  an ID and is stored as OP18-022, the only OP18 Luffy leader.
- Names for OP18-060 (Gunko), OP18-021 (Franky) and OP18-079 (Spandam) were
  matched using their win rates, and are confirmed as those leaders in
  `data/cards.json`. ST37-001 came without a name; it's Monkey.D.Luffy.

## In the app

Decks > Matchups shows the newest dataset of each kind (the last one in the
files), read by `lib/matchups.ts`. Nothing needs converting: the app imports
the CSV files as they are.

## Updating

Keep the same columns and add new rows with a new dataset name, such as
`overall_2026-12-27`.
