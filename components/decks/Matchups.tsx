"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { deckCard, type Deck } from "@/lib/decks";
import {
  describeKind,
  kindOf,
  PLAYERS,
  periodLabel,
  type DatasetKind,
  type Players,
  formatRate,
  latestByKind,
  loadMatchups,
  type LeaderResult,
  type Matchup,
  type MatchupDataset,
} from "@/lib/matchups";
import { formatDate } from "@/lib/use-amounts";
import { Loader } from "../Loader";
import { Icon } from "../ui/icons";
import { PillTabs } from "../ui/PillTabs";
import { Select } from "../ui/Select";
import { DeckColors } from "./DeckColors";

const numberFormat = new Intl.NumberFormat("en-US");
const MATCHUPS_PATH = "/decks?view=matchups";

/** At least this win rate is a favored matchup, and at most 100 minus it is unfavored. */
const FAVORED = 55;

type Verdict = "favored" | "even" | "unfavored";
const verdictOf = (rate: number): Verdict => (rate >= FAVORED ? "favored" : rate <= 100 - FAVORED ? "unfavored" : "even");

/** Green when favored, red when unfavored. */
function rateTone(rate: number | null): string {
  if (rate === null) return "text-muted";
  return { favored: "text-gain", even: "", unfavored: "text-loss" }[verdictOf(rate)];
}

/** How the most-played leaders do against each other in ranked games. One leader's matchups at ?leader=<number>. */
export function Matchups({ decks }: { decks: Deck[] }) {
  const leaderId = useSearchParams().get("leader");
  const [datasets, setDatasets] = useState<MatchupDataset[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState("week");
  const [players, setPlayers] = useState<Players>("all");
  const yourLeaders = useMemo(() => new Set(decks.map((d) => d.leader)), [decks]);

  useEffect(() => {
    let current = true;
    loadMatchups().then(
      (loaded) => current && setDatasets(loaded),
      () => current && setFailed(true)
    );
    return () => {
      current = false;
    };
  }, []);

  if (failed) {
    return (
      <p className="py-12 text-center text-sm text-muted">
        The matchups didn&apos;t load. Check your connection, then reload the page.
      </p>
    );
  }
  if (!datasets) return <Loader />;

  const latest = latestByKind(datasets);
  const kinds = [...latest.keys()].map(kindOf).filter((k): k is DatasetKind => k !== null);
  // The last 7 days first, then the newest format first.
  const periods = [...new Set(kinds.map((k) => k.period))].sort((a, b) =>
    a === "week" ? -1 : b === "week" ? 1 : b.localeCompare(a, undefined, { numeric: true })
  );
  const shownPeriod = periods.includes(period) ? period : periods[0];
  const inPeriod = kinds.filter((k) => k.period === shownPeriod);
  const info = inPeriod.find((k) => k.players === players) ?? inPeriod[0];
  const dataset = info && latest.get(info.kind);
  if (!info || !dataset) return <p className="py-12 text-center text-sm text-muted">No matchup data yet.</p>;

  const kindTabs = (
    <div className="flex flex-wrap gap-2">
      <PillTabs
        label="Period"
        value={shownPeriod}
        options={periods.map((p) => ({ value: p, label: periodLabel(p) }))}
        onChange={setPeriod}
        className="max-sm:w-full sm:w-fit"
      />
      <PillTabs
        label="Players"
        value={info.players}
        options={PLAYERS.filter((p) => inPeriod.some((k) => k.players === p.value))}
        onChange={setPlayers}
        className="max-sm:w-full sm:w-fit"
      />
    </div>
  );
  const about = (
    <>
      {describeKind(info)}
      {dataset.date && <>, week of {formatDate(dataset.date)}</>}
    </>
  );

  if (leaderId) {
    return <LeaderMatchups key={leaderId} dataset={dataset} leaderId={leaderId} kindTabs={kindTabs} about={about} />;
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      {kindTabs}
      <p className="mb-3 mt-2 text-sm text-muted">
        {about}. Win rates are against the {dataset.leaders.length} most-played leaders. Tap a leader for its
        matchups.
      </p>
      <ul className="space-y-2">
        {dataset.leaders.map((leader, i) => (
          <LeaderRow key={leader.id} rank={i + 1} leader={leader} isYours={yourLeaders.has(leader.id)} />
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">Data from oplaytcg.com. Updated weekly.</p>
    </div>
  );
}

function LeaderArt({ id, className }: { id: string; className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={deckCard(id)?.imageUrl}
      alt=""
      loading="lazy"
      className={`aspect-[5/7] shrink-0 bg-raised object-cover ${className}`}
    />
  );
}

function LeaderRow({ rank, leader, isYours }: { rank: number; leader: LeaderResult; isYours: boolean }) {
  return (
    <li>
      <Link
        href={`${MATCHUPS_PATH}&leader=${encodeURIComponent(leader.id)}`}
        className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-2 pr-3 text-sm transition-colors duration-150 hover:bg-raised"
      >
        <span className="w-5 shrink-0 text-center font-bold text-muted">{rank}</span>
        <LeaderArt id={leader.id} className="w-11 rounded-sm" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-bold">{leader.name}</span>
            {isYours && <YourDeckTag />}
          </span>
          <span className="flex items-center gap-1.5 text-muted">
            {leader.id}
            <DeckColors card={deckCard(leader.id)} />
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`block text-xl font-bold leading-tight ${rateTone(leader.winRate)}`}>
            {leader.winRate === null ? "–" : formatRate(leader.winRate)}
          </span>
          {leader.games !== null && <span className="block text-muted">{numberFormat.format(leader.games)} games</span>}
        </span>
        <Icon name="chevron" className="h-4 w-4 shrink-0 -rotate-90 text-muted" />
      </Link>
    </li>
  );
}

function YourDeckTag() {
  return (
    <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-xs font-semibold text-link">Your deck</span>
  );
}

/** "Trafalgar Law - OP14-001" or "Rocks.D.Xebec (039)" without the number. */
const cardTitle = (name: string): string =>
  name.replace(/\s+\(.*$/, "").replace(/\s+-\s+[A-Z0-9]+-\d+.*$/, "").trim() || name;

/** A win rate weighted by each matchup's games, or null without games to weigh. */
function weightedRate(matchups: Matchup[], pick: (m: Matchup) => number | null): number | null {
  let games = 0;
  let wins = 0;
  for (const m of matchups) {
    const rate = pick(m);
    if (rate === null || !m.games) continue;
    games += m.games;
    wins += rate * m.games;
  }
  return games > 0 ? Math.round((wins / games) * 10) / 10 : null;
}

/** One leader: its numbers on the left, and every matchup as a card on the right. */
function LeaderMatchups({
  dataset,
  leaderId,
  kindTabs,
  about,
}: {
  dataset: MatchupDataset;
  leaderId: string;
  kindTabs: ReactNode;
  about: ReactNode;
}) {
  const router = useRouter();
  const leader = dataset.leaders.find((l) => l.id === leaderId);
  const picker = (
    <div>
      <span className="mb-1 block text-xs text-muted">Choose a leader</span>
      <Select
        label="Leader"
        value={leader ? leaderId : ""}
        options={[
          ...(leader ? [] : [{ value: "", label: "Pick a leader" }]),
          ...dataset.leaders.map((l) => ({
            value: l.id,
            label: `${l.name} · ${l.id}`,
            mark: <LeaderArt id={l.id} className="w-5 rounded-[2px]" />,
          })),
        ]}
        onChange={(id) => id && router.replace(`${MATCHUPS_PATH}&leader=${encodeURIComponent(id)}`)}
        className="w-full"
      />
    </div>
  );
  const back = (
    <Link href={MATCHUPS_PATH} className="btn btn-bare -ml-2 mb-2 w-fit">
      <Icon name="chevron" className="h-4 w-4 rotate-90" />
      All leaders
    </Link>
  );

  if (!leader) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-3">
        {back}
        {kindTabs}
        <p className="text-sm text-muted">
          {deckCard(leaderId)?.name ?? leaderId} isn&apos;t one of the most-played leaders in this data. Pick another
          leader, or switch the period or players.
        </p>
        {picker}
      </div>
    );
  }

  const card = deckCard(leader.id);
  const others = leader.matchups.filter((m) => !m.isMirror && m.winRate !== null);
  const best = others.reduce<Matchup | null>((a, m) => (!a || m.winRate! > a.winRate! ? m : a), null);
  const worst = others.reduce<Matchup | null>((a, m) => (!a || m.winRate! < a.winRate! ? m : a), null);
  const goingFirst = weightedRate(leader.matchups, (m) => m.goingFirst);
  const goingSecond = weightedRate(leader.matchups, (m) => m.goingSecond);
  const counts = { favored: 0, even: 0, unfavored: 0 };
  for (const m of others) counts[verdictOf(m.winRate!)]++;
  const hasGames = leader.matchups.some((m) => m.games !== null);
  // The mirror first, then the most played (or the best, without games to go by).
  const tiles = [...leader.matchups].sort(
    (a, b) =>
      Number(b.isMirror) - Number(a.isMirror) ||
      (hasGames ? (b.games ?? 0) - (a.games ?? 0) : (b.winRate ?? 0) - (a.winRate ?? 0))
  );

  return (
    <div>
      {back}
      <div className="mb-4">{kindTabs}</div>
      <div className="grid gap-x-6 gap-y-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="space-y-3">
          {picker}
          <div className="flex gap-3 lg:block">
            <LeaderArt id={leader.id} className="w-28 rounded-lg sm:w-36 lg:w-full" />
            <div className="min-w-0 lg:mt-3">
              <h2 className="text-xl font-black leading-tight">{card ? cardTitle(card.name) : leader.name}</h2>
              <p className="flex items-center gap-1.5 text-sm text-muted">
                {leader.id}
                <DeckColors card={card} />
              </p>
              <p className={`mt-2 text-3xl font-black lg:hidden ${rateTone(leader.winRate)}`}>
                {leader.winRate === null ? "–" : formatRate(leader.winRate)}
              </p>
              <p className="text-sm text-muted lg:hidden">vs the top {dataset.leaders.length}</p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-2">
            <Stat label="Overall" className="max-lg:hidden">
              <span className={rateTone(leader.winRate)}>{leader.winRate === null ? "–" : formatRate(leader.winRate)}</span>
              <Sub>vs the top {dataset.leaders.length}</Sub>
            </Stat>
            <Stat label="Games">
              {leader.games === null ? "–" : numberFormat.format(leader.games)}
              <Sub>vs the top {dataset.leaders.length}</Sub>
            </Stat>
            {goingFirst !== null && (
              <Stat label="Going 1st">
                <span className={rateTone(goingFirst)}>{formatRate(goingFirst)}</span>
              </Stat>
            )}
            {goingSecond !== null && (
              <Stat label="Going 2nd">
                <span className={rateTone(goingSecond)}>{formatRate(goingSecond)}</span>
              </Stat>
            )}
            {best && (
              <Stat label="Best matchup">
                <span className="text-gain">{formatRate(best.winRate!)}</span>
                <Sub>vs {best.opponentName}</Sub>
              </Stat>
            )}
            {worst && (
              <Stat label="Worst matchup">
                <span className="text-loss">{formatRate(worst.winRate!)}</span>
                <Sub>vs {worst.opponentName}</Sub>
              </Stat>
            )}
          </dl>
          <p className="text-xs text-muted">
            {about}. Data from oplaytcg.com.
            {goingFirst !== null && " Going 1st and 2nd are weighted by each matchup's games."}
          </p>
        </aside>

        <section aria-labelledby="matchups-heading">
          <h3 id="matchups-heading" className="text-lg font-bold">
            Matchups
          </h3>
          <ul aria-label="How many" className="mb-3 mt-1.5 flex flex-wrap gap-2 text-sm">
            <Count dot="bg-gain" label="Favored" count={counts.favored} />
            <Count dot="bg-line-strong" label="Even" count={counts.even} />
            <Count dot="bg-loss" label="Unfavored" count={counts.unfavored} />
          </ul>
          {/* Fixed-width columns from sm up, so wide screens fit more cards instead of bigger ones. */}
          <ul className="grid grid-cols-4 gap-1.5 sm:grid-cols-[repeat(auto-fill,8.5rem)] sm:gap-2">
            {tiles.map((m) => (
              <MatchupTile key={m.opponentId} matchup={m} />
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">
            Favored is {FAVORED}% or more, unfavored {100 - FAVORED}% or less.
          </p>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`rounded-lg border border-line bg-surface px-3 py-2 ${className}`}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-bold leading-tight">{children}</dd>
    </div>
  );
}

function Sub({ children }: { children: ReactNode }) {
  return <span className="block truncate text-xs font-normal text-muted">{children}</span>;
}

function Count({ dot, label, count }: { dot: string; label: string; count: number }) {
  return (
    <li className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1">
      <span aria-hidden className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
      <span className="font-bold">{count}</span>
    </li>
  );
}

/** Tints for the going 1st/2nd strip over the art: green when ahead, red when behind. */
function stripTint(rate: number): string {
  return rate >= 50 ? "bg-gain/45" : "bg-loss/45";
}

function MatchupTile({ matchup: m }: { matchup: Matchup }) {
  const hasSplit = m.goingFirst !== null && m.goingSecond !== null;
  return (
    <li
      className={`rounded-lg border bg-surface p-1 sm:p-1.5 ${m.isMirror ? "border-dashed border-line-strong" : "border-line"}`}
    >
      <div className="relative overflow-hidden rounded-md">
        <LeaderArt id={m.opponentId} className="w-full" />
        {hasSplit && (
          <div className="absolute inset-x-0 bottom-0 grid grid-cols-2 bg-black/70 text-[0.625rem] font-bold sm:text-[0.6875rem] leading-tight text-white">
            <span className={`px-1 py-0.5 sm:px-1.5 sm:py-1 ${stripTint(m.goingFirst!)}`}>
              <span className="block font-normal opacity-80">1st</span>
              {formatRate(m.goingFirst!)}
            </span>
            <span className={`px-1 py-0.5 text-right sm:px-1.5 sm:py-1 ${stripTint(m.goingSecond!)}`}>
              <span className="block font-normal opacity-80">2nd</span>
              {formatRate(m.goingSecond!)}
            </span>
          </div>
        )}
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-1 text-xs sm:text-sm">
        <span className="truncate font-semibold">{m.isMirror ? "Mirror" : m.opponentName}</span>
        {m.winRate !== null && <span className={`shrink-0 font-bold ${rateTone(m.winRate)}`}>{formatRate(m.winRate)}</span>}
      </div>
      <div className="flex justify-between gap-1 text-[0.625rem] text-muted sm:text-xs">
        <span className="truncate">{m.opponentId}</span>
        {m.games !== null && (
          <span className="shrink-0">
            {numberFormat.format(m.games)}
            <span className="max-sm:hidden"> games</span>
          </span>
        )}
      </div>
    </li>
  );
}
