# One Piece TCG matchup data

Rank sim data, updated weekly. Win rates are from the player's side, in
percent. Each matchup appears twice (A vs B and B vs A).

## Files

- `matchups.csv`: one row per player leader vs opponent leader.
- `leader_summary.csv`: each leader's win rate and games vs the top 12.
- `matchups_op18.csv` and `leader_summary_op18.csv`: the same, for the whole
  OP18 format.

## Datasets

- **overall**: all ranked games, last 7 days, 521,272 games. Source:
  oplaytcg.com/meta-stats, updated 2026-12-20. Only overall win rates (no
  going 1st/2nd or per-matchup games). Mirror rows are blank.
- **top20**: top 20% of players. Includes going 1st/2nd win rates and games
  per matchup. Mirror rows have no overall win rate.
- **op18_top20**: top 20% of players, ranked, the whole OP18 period.
- **op18_all**: all ranked players, the whole OP18 period.

  Both OP18 datasets have going 1st/2nd win rates and games per matchup. Win
  rates are whole percents.

The 7-day datasets are part of the OP18 period, so the two aren't added
together: the app offers them as separate periods (Last 7 days, OP18 format).

## Notes

- The two datasets have different top 12s: overall has OP18-022 (Luffy), top20
  has ST37-001 (Luffy) instead.
- Leader IDs are card numbers from `data/cards.json`. OP18 Luffy came without
  an ID and is stored as OP18-022, the only OP18 Luffy leader.
- Names for OP18-060 (Gunko), OP18-021 (Franky) and OP18-079 (Spandam) were
  matched using their win rates, and are confirmed as those leaders in
  `data/cards.json`. ST37-001 came without a name; it's Monkey.D.Luffy.
- The OP18 datasets have different top 12s: op18_top20 has ST38-001, op18_all
  has OP18-022 instead. OP15-058 came without a name; it's Enel.
- `leader_summary_op18.csv` came with the first leader repeated on every row
  of each dataset. Its rows were in the same order as the leaders in
  `matchups_op18.csv`, and each row's games and win rate match that leader's
  matchups (games within 0.2%), so the right leader was put back on each row.

## In the app

Decks > Matchups shows the newest dataset of each kind (the last one in the
files), read by `lib/matchups.ts`. Nothing needs converting: the app imports
the CSV files as they are. Datasets named `overall` and `top20` are the last
7 days; `<format>_all` and `<format>_top20` (such as `op19_all`) are a whole
format, and each format gets its own period choice.

## Updating

Keep the same columns and add new rows with a new dataset name, such as
`overall_2026-12-27`. A new format can go in its own pair of files, such as
`matchups_op19.csv`, which also needs adding to `loadMatchups` in
`lib/matchups.ts`.
