"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { PillTabs } from "../ui/PillTabs";
import { DeckColors } from "./DeckColors";

const numberFormat = new Intl.NumberFormat("en-US");
const MATCHUPS_PATH = "/decks?view=matchups";

/** Matchups with fewer games than this are marked as a small sample. */
const SMALL_SAMPLE = 1000;

/**
 * A win rate's color, from red through gray to green. It reaches full strength 15 points away from 50%,
 * so a 52% reads as nearly even and a 65% as clearly good.
 */
function rateColor(rate: number | null): string {
  if (rate === null) return "var(--color-muted)";
  const strength = Math.min(1, Math.abs(rate - 50) / 15);
  const end = rate >= 50 ? "var(--color-gain)" : "var(--color-loss)";
  return `color-mix(in srgb, ${end} ${Math.round(25 + strength * 75)}%, var(--color-muted))`;
}

/** "Trafalgar Law - OP14-001" or "Rocks.D.Xebec (039)" without the number. */
const cardTitle = (name: string): string =>
  name.replace(/\s+\(.*$/, "").replace(/\s+-\s+[A-Z0-9]+-\d+.*$/, "").trim() || name;

/** "7.7%" or "12%". */
const formatShare = (share: number): string => `${share >= 10 ? Math.round(share) : share.toFixed(1)}%`;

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

/**
 * How the most-played leaders do against each other in ranked games: every leader on the left, the picked
 * one's matchups on the right. The picked leader is in the address, at ?leader=<number>.
 */
export function Matchups({ decks }: { decks: Deck[] }) {
  const router = useRouter();
  const leaderParam = useSearchParams().get("leader");
  const [datasets, setDatasets] = useState<MatchupDataset[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState("week");
  const [players, setPlayers] = useState<Players>("all");
  const detailRef = useRef<HTMLElement>(null);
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
  if (!info || !dataset || dataset.leaders.length === 0) {
    return <p className="py-12 text-center text-sm text-muted">No matchup data yet.</p>;
  }

  // Each game is counted once for each of its two leaders, so the shares add up to 100%.
  const totalGames = dataset.leaders.reduce((sum, l) => sum + (l.games ?? 0), 0);
  const playShare = (l: LeaderResult) => (l.games !== null && totalGames > 0 ? (l.games / totalGames) * 100 : null);
  // The first leader until one is picked. A leader that isn't in this data falls back to it too.
  const selected = dataset.leaders.find((l) => l.id === leaderParam) ?? dataset.leaders[0];
  const notInData = leaderParam && selected.id !== leaderParam ? leaderParam : null;

  function pick(id: string) {
    router.replace(`${MATCHUPS_PATH}&leader=${encodeURIComponent(id)}`, { scroll: false });
    // Stacked on phones: bring the details into view, since they're below the list.
    if (window.matchMedia("(width < 64rem)").matches) {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div>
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
      <p className="mt-2 text-sm text-muted">
        {describeKind(info)}
        {dataset.date && <>, week of {formatDate(dataset.date)}</>}. Win rates are against the{" "}
        {dataset.leaders.length} most-played leaders.
      </p>
      {notInData && (
        <p className="mt-2 rounded-md bg-raised px-3 py-2 text-sm">
          {deckCard(notInData)?.name ?? notInData} isn&apos;t one of the most-played leaders in this data. Showing{" "}
          {selected.name} instead.
        </p>
      )}

      <div className="mt-3 grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Leaders">
          <ol className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {dataset.leaders.map((leader, i) => (
              <LeaderRow
                key={leader.id}
                rank={i + 1}
                leader={leader}
                share={playShare(leader)}
                isYours={yourLeaders.has(leader.id)}
                isSelected={leader.id === selected.id}
                onPick={pick}
              />
            ))}
          </ol>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {yourLeaders.size > 0 && (
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-[3px] rounded-full bg-accent" />
                Leaders you have a deck for
              </span>
            )}
            <span>Play rate is the leader&apos;s share of games in this data.</span>
            <span>Data from oplaytcg.com, updated weekly.</span>
          </p>
        </section>

        <section ref={detailRef} aria-label={`${selected.name} matchups`} className="scroll-mt-[calc(4rem+var(--safe-top))]">
          <LeaderDetail
            key={selected.id}
            leader={selected}
            share={playShare(selected)}
            isYours={yourLeaders.has(selected.id)}
            opponents={dataset.leaders.length}
          />
        </section>
      </div>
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

/** A thin win rate bar, with a mark at 50%. */
function RateBar({ rate, className = "" }: { rate: number | null; className?: string }) {
  return (
    <span aria-hidden="true" className={`relative block h-1 overflow-hidden rounded-full bg-line ${className}`}>
      {rate !== null && (
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${rate}%`, background: rateColor(rate) }} />
      )}
      <span className="absolute inset-y-0 left-1/2 w-px bg-ink/70" />
    </span>
  );
}

function LeaderRow({
  rank,
  leader,
  share,
  isYours,
  isSelected,
  onPick,
}: {
  rank: number;
  leader: LeaderResult;
  share: number | null;
  isYours: boolean;
  isSelected: boolean;
  onPick: (id: string) => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(leader.id)}
        aria-current={isSelected ? "true" : undefined}
        className={`relative flex w-full items-center gap-2.5 py-1.5 pl-3 pr-3 text-left text-sm transition-colors duration-(--duration-press) touch:py-2 ${
          isSelected ? "bg-raised" : "hover:bg-raised/60"
        }`}
      >
        {isYours && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-accent" />}
        <span className="w-4 shrink-0 text-center text-xs font-bold text-muted">{rank}</span>
        <LeaderArt id={leader.id} className="w-7 rounded-[3px]" />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-bold">{leader.name}</span>
            <DeckColors card={deckCard(leader.id)} />
          </span>
          <span className="block truncate text-xs text-muted">
            {leader.id}
            {isYours && <span className="sr-only">, you have a deck for this leader</span>}
          </span>
        </span>
        <span className="w-[6.5rem] shrink-0">
          <span className="flex items-baseline justify-between gap-1.5">
            <span className="font-bold" style={{ color: rateColor(leader.winRate) }}>
              {leader.winRate === null ? "–" : formatRate(leader.winRate)}
            </span>
            {share !== null && (
              <span className="truncate text-[11px] text-muted" title="Share of games in this data">
                {formatShare(share)} play
              </span>
            )}
          </span>
          <RateBar rate={leader.winRate} className="mt-1" />
        </span>
      </button>
    </li>
  );
}

/** The picked leader: its numbers, best and worst matchups, then every matchup. */
function LeaderDetail({
  leader,
  share,
  isYours,
  opponents,
}: {
  leader: LeaderResult;
  share: number | null;
  isYours: boolean;
  opponents: number;
}) {
  const card = deckCard(leader.id);
  const goingFirst = weightedRate(leader.matchups, (m) => m.goingFirst);
  const goingSecond = weightedRate(leader.matchups, (m) => m.goingSecond);
  // Best first, the mirror last (from lib/matchups).
  const others = leader.matchups.filter((m) => !m.isMirror && m.winRate !== null);
  const best = others.slice(0, 3);
  const worst = others.slice(-3).reverse();

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex gap-4 p-4">
        <LeaderArt id={leader.id} className="w-24 rounded-lg sm:w-28" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-black leading-tight">{card ? cardTitle(card.name) : leader.name}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted">
            {leader.id}
            <DeckColors card={card} />
            {isYours && <span className="text-xs font-semibold text-link">You have a deck</span>}
          </p>
          <p className="mt-2 text-4xl font-black leading-none" style={{ color: rateColor(leader.winRate) }}>
            {leader.winRate === null ? "–" : formatRate(leader.winRate)}
          </p>
          <p className="mt-1 text-xs text-muted">
            Win rate vs the top {opponents}
            {leader.games !== null && <> · {numberFormat.format(leader.games)} games</>}
            {share !== null && <> · {formatShare(share)} play rate</>}
          </p>
        </div>
      </div>

      {(goingFirst !== null || goingSecond !== null) && (
        <dl className="grid grid-cols-2 divide-x divide-line border-t border-line text-center">
          {[
            ["Going 1st", goingFirst],
            ["Going 2nd", goingSecond],
          ].map(([label, rate]) => (
            <div key={label} className="px-3 py-2.5">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-xl font-black" style={{ color: rateColor(rate as number | null) }}>
                {rate === null ? "–" : formatRate(rate as number)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {others.length > 0 && (
        <div className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
          <PickList title="Best matchups" matchups={best} />
          <PickList title="Worst matchups" matchups={worst} />
        </div>
      )}

      <div className="border-t border-line p-4">
        <h3 className="text-sm font-bold">All matchups</h3>
        <p className="text-xs text-muted">
          Best first. 1st and 2nd are win rates going first and second. Under {numberFormat.format(SMALL_SAMPLE)}{" "}
          games is a small sample.
          {goingFirst !== null && " Going 1st and 2nd above are weighted by each matchup's games."}
        </p>
        <ul className="mt-2 divide-y divide-line">
          {leader.matchups.map((m) => (
            <MatchupRow key={m.opponentId} matchup={m} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function PickList({ title, matchups }: { title: string; matchups: Matchup[] }) {
  return (
    <section>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      <ol className="mt-1.5 space-y-1.5">
        {matchups.map((m) => (
          <li key={m.opponentId} className="flex items-center gap-2 text-sm">
            <LeaderArt id={m.opponentId} className="w-6 rounded-[3px]" />
            <span className="min-w-0 flex-1 truncate font-semibold">{m.opponentName}</span>
            <span className="shrink-0 font-bold" style={{ color: rateColor(m.winRate) }}>
              {formatRate(m.winRate!)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function MatchupRow({ matchup: m }: { matchup: Matchup }) {
  const isSmall = m.games !== null && m.games < SMALL_SAMPLE;
  return (
    <li className="flex items-center gap-2.5 py-1.5 text-sm">
      <LeaderArt id={m.opponentId} className="w-7 rounded-[3px]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{m.isMirror ? `Mirror · ${m.opponentName}` : m.opponentName}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
          {m.games !== null && <span>{numberFormat.format(m.games)} games</span>}
          {isSmall && (
            <span className="rounded-sm bg-raised px-1 text-[10px] font-semibold uppercase tracking-wide">
              Small sample
            </span>
          )}
          {m.goingFirst !== null && m.goingSecond !== null && (
            <span className="max-sm:hidden">
              1st <span style={{ color: rateColor(m.goingFirst) }}>{formatRate(m.goingFirst)}</span> · 2nd{" "}
              <span style={{ color: rateColor(m.goingSecond) }}>{formatRate(m.goingSecond)}</span>
            </span>
          )}
        </span>
      </span>
      <span className={`w-20 shrink-0 text-right sm:w-24 ${isSmall ? "opacity-70" : ""}`}>
        <span className="block font-bold" style={{ color: rateColor(m.winRate) }}>
          {m.winRate === null ? "–" : formatRate(m.winRate)}
        </span>
        <RateBar rate={m.winRate} className="mt-1" />
      </span>
    </li>
  );
}
