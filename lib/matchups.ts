/**
 * Rank sim matchup data from data/matchups (see its README): win rates
 * between the most-played leaders. Each dataset covers one period (the last
 * 7 days, or a whole format such as OP18) and one group of players (all
 * ranked, or the top 20%). Each week adds rows under a new dataset name, such
 * as overall_2026-12-27; the newest of each kind is the last one in the files.
 */

/** One leader against another, from the player's side. Rates are percents. */
export interface Matchup {
  opponentId: string;
  opponentName: string;
  /** Null on a mirror match. */
  winRate: number | null;
  /** Null where the dataset doesn't split games by who went first. */
  goingFirst: number | null;
  goingSecond: number | null;
  games: number | null;
  isMirror: boolean;
}

export interface LeaderResult {
  id: string;
  name: string;
  /** Against the dataset's top 12, in percent. */
  winRate: number | null;
  games: number | null;
  /** Best first, then the mirror. */
  matchups: Matchup[];
}

export interface MatchupDataset {
  /** As in the files, e.g. top20 or overall_2026-12-27. */
  name: string;
  /** The name without its date: overall, top20, op18_all or op18_top20. */
  kind: string;
  /** YYYY-MM-DD, if the name has one. */
  date: string | null;
  /** Best win rate first. */
  leaders: LeaderResult[];
}

export type Players = "all" | "top20";
export const PLAYERS: { value: Players; label: string }[] = [
  { value: "all", label: "All ranked" },
  { value: "top20", label: "Top 20%" },
];

/** "week" for the last 7 days, or a format's set code in lowercase, such as op18. */
export interface DatasetKind {
  kind: string;
  period: string;
  players: Players;
}

/** overall and top20 are the last 7 days; <format>_all and <format>_top20 a whole format. */
export function kindOf(kind: string): DatasetKind | null {
  if (kind === "overall") return { kind, period: "week", players: "all" };
  if (kind === "top20") return { kind, period: "week", players: "top20" };
  const format = /^([a-z]+\d+)_(all|top20)$/i.exec(kind);
  return format ? { kind, period: format[1].toLowerCase(), players: format[2] as Players } : null;
}

export const periodLabel = (period: string): string => (period === "week" ? "Last 7 days" : `${period.toUpperCase()} format`);

export function describeKind({ period, players }: DatasetKind): string {
  const who = players === "all" ? "All ranked games" : "Ranked games by the top 20% of players";
  return period === "week" ? `${who} from the last 7 days` : `${who} during the whole ${period.toUpperCase()} format`;
}

/** Rows of a CSV file as objects keyed by its header. Handles quoted fields. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const [header = [], ...body] = rows.filter((r) => r.some((value) => value.trim()));
  return body.map((r) => Object.fromEntries(header.map((key, i) => [key.trim(), (r[i] ?? "").trim()])));
}

const toNumber = (value: string | undefined): number | null =>
  value === undefined || value === "" || isNaN(Number(value)) ? null : Number(value);

/** Every dataset in the files, in the order they first appear. Each list can have several files. */
export function buildDatasets(matchupsCsvs: string[], summaryCsvs: string[]): MatchupDataset[] {
  const datasets = new Map<string, MatchupDataset>();
  const leaders = new Map<string, LeaderResult>();
  const dataset = (name: string) => {
    let found = datasets.get(name);
    if (!found) {
      const dated = /^(.+)_(\d{4}-\d{2}-\d{2})$/.exec(name);
      found = { name, kind: dated ? dated[1] : name, date: dated ? dated[2] : null, leaders: [] };
      datasets.set(name, found);
    }
    return found;
  };
  const leader = (datasetName: string, id: string, name: string) => {
    const key = `${datasetName}|${id}`;
    let found = leaders.get(key);
    if (!found) {
      found = { id, name, winRate: null, games: null, matchups: [] };
      leaders.set(key, found);
      dataset(datasetName).leaders.push(found);
    }
    return found;
  };

  for (const r of summaryCsvs.flatMap(parseCsv)) {
    const found = leader(r.dataset, r.leader_id, r.leader_name);
    found.winRate = toNumber(r.win_rate_vs_top12);
    found.games = toNumber(r.games_vs_top12);
  }
  for (const r of matchupsCsvs.flatMap(parseCsv)) {
    leader(r.dataset, r.player_id, r.player_name).matchups.push({
      opponentId: r.opponent_id,
      opponentName: r.opponent_name,
      winRate: toNumber(r.win_rate),
      goingFirst: toNumber(r.win_rate_going_1st),
      goingSecond: toNumber(r.win_rate_going_2nd),
      games: toNumber(r.games),
      isMirror: r.is_mirror === "1" || r.player_id === r.opponent_id,
    });
  }

  for (const d of datasets.values()) {
    // Ties (common with whole-percent rates) go to the most played.
    d.leaders.sort((a, b) => (b.winRate ?? -1) - (a.winRate ?? -1) || (b.games ?? 0) - (a.games ?? 0));
    for (const l of d.leaders) {
      l.matchups.sort((a, b) => Number(a.isMirror) - Number(b.isMirror) || (b.winRate ?? -1) - (a.winRate ?? -1));
    }
  }
  return [...datasets.values()];
}

/** The newest dataset of each kind: the last one in the files. */
export function latestByKind(datasets: MatchupDataset[]): Map<string, MatchupDataset> {
  const latest = new Map<string, MatchupDataset>();
  for (const d of datasets) latest.set(d.kind, d);
  return latest;
}

let request: Promise<MatchupDataset[]> | null = null;

/** Loaded the first time Matchups opens, so the rest of the app never downloads it. */
export function loadMatchups(): Promise<MatchupDataset[]> {
  if (!request) {
    // A new file pair needs adding here; new weeks in the same files don't.
    const loading = Promise.all([
      import("@/data/matchups/matchups.csv"),
      import("@/data/matchups/matchups_op18.csv"),
      import("@/data/matchups/leader_summary.csv"),
      import("@/data/matchups/leader_summary_op18.csv"),
    ]).then(([week, op18, weekSummary, op18Summary]) =>
      buildDatasets([week.default, op18.default], [weekSummary.default, op18Summary.default])
    );
    loading.catch(() => {
      if (request === loading) request = null;
    });
    request = loading;
  }
  return request;
}

/** "54%" or "48.4%". */
export const formatRate = (rate: number): string => `${Number.isInteger(rate) ? rate : rate.toFixed(1)}%`;
