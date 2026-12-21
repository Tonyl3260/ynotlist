"use client";

import { useEffect, useMemo, useState } from "react";
import { deckCard, type Deck } from "@/lib/decks";
import {
  DATASET_KINDS,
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
import { DeckColors } from "./DeckColors";

const numberFormat = new Intl.NumberFormat("en-US");

/** Green from 55%, red up to 45%. */
function rateTone(rate: number | null): string {
  if (rate === null) return "text-muted";
  return rate >= 55 ? "text-gain" : rate <= 45 ? "text-loss" : "";
}

/** How the most-played leaders do against each other in ranked games. */
export function Matchups({ decks }: { decks: Deck[] }) {
  const [datasets, setDatasets] = useState<MatchupDataset[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState(DATASET_KINDS[0].kind);
  const [openId, setOpenId] = useState<string | null>(null);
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
    return <p className="py-12 text-center text-sm text-muted">The matchups didn&apos;t load. Check your connection, then reload the page.</p>;
  }
  if (!datasets) return <Loader />;

  const latest = latestByKind(datasets);
  const kinds = DATASET_KINDS.filter((k) => latest.has(k.kind));
  const info = kinds.find((k) => k.kind === kind) ?? kinds[0];
  const dataset = info && latest.get(info.kind);
  if (!info || !dataset) return <p className="py-12 text-center text-sm text-muted">No matchup data yet.</p>;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PillTabs
        label="Players"
        value={info.kind}
        options={kinds.map((k) => ({ value: k.kind, label: k.label }))}
        onChange={(next) => {
          setKind(next);
          setOpenId(null);
        }}
        className="mb-2 sm:w-fit"
      />
      <p className="mb-3 text-sm text-muted">
        {info.description}
        {dataset.date && <>, week of {formatDate(dataset.date)}</>}. Win rates are against the {dataset.leaders.length}{" "}
        most-played leaders. Tap a leader for its matchups.
      </p>
      <ul className="space-y-2">
        {dataset.leaders.map((leader, i) => (
          <LeaderRow
            key={leader.id}
            rank={i + 1}
            leader={leader}
            isYours={yourLeaders.has(leader.id)}
            isOpen={openId === leader.id}
            onToggle={() => setOpenId(openId === leader.id ? null : leader.id)}
          />
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">Data from oplaytcg.com. Updated weekly.</p>
    </div>
  );
}

function LeaderArt({ id, className }: { id: string; className: string }) {
  const card = deckCard(id);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={card?.imageUrl} alt="" loading="lazy" className={`aspect-[5/7] shrink-0 rounded-sm bg-raised object-cover ${className}`} />
  );
}

function LeaderRow({
  rank,
  leader,
  isYours,
  isOpen,
  onToggle,
}: {
  rank: number;
  leader: LeaderResult;
  isYours: boolean;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const panelId = `matchups-${leader.id}`;
  return (
    <li className="rounded-lg border border-line bg-surface">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full items-center gap-3 rounded-lg p-2 pr-3 text-left text-sm transition-colors duration-150 hover:bg-raised"
      >
        <span className="w-5 shrink-0 text-center font-bold text-muted">{rank}</span>
        <LeaderArt id={leader.id} className="w-11" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-bold">{leader.name}</span>
            {isYours && (
              <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-xs font-semibold text-link">
                Your deck
              </span>
            )}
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
        <Icon
          name="chevron"
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>
      {isOpen && (
        <ul id={panelId} aria-label={`${leader.name} matchups`} className="space-y-1 border-t border-line p-2">
          {leader.matchups.map((m) => (
            <MatchupRow key={m.opponentId} matchup={m} />
          ))}
        </ul>
      )}
    </li>
  );
}

function MatchupRow({ matchup: m }: { matchup: Matchup }) {
  const details = [
    // Several leaders share a name (three Luffys), so the number tells them apart.
    m.opponentId,
    m.goingFirst !== null && `1st ${formatRate(m.goingFirst)}`,
    m.goingSecond !== null && `2nd ${formatRate(m.goingSecond)}`,
    m.games !== null && `${numberFormat.format(m.games)} games`,
  ].filter(Boolean);
  return (
    <li className="flex items-center gap-3 rounded-md px-1 py-1.5 text-sm">
      <LeaderArt id={m.opponentId} className="w-8" />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-semibold">
            <span className="text-muted">vs </span>
            {m.opponentName}
            {m.isMirror && <span className="text-muted"> (mirror)</span>}
          </span>
          <span className={`shrink-0 font-bold ${rateTone(m.winRate)}`}>
            {m.winRate === null ? "" : formatRate(m.winRate)}
          </span>
        </span>
        {m.winRate !== null && <RateBar rate={m.winRate} />}
        {details.length > 0 && <span className="mt-0.5 block truncate text-xs text-muted">{details.join(" · ")}</span>}
      </span>
    </li>
  );
}

/** Fills from the middle (50%) toward the win rate, so favored and unfavored read at a glance. */
function RateBar({ rate }: { rate: number }) {
  const from = Math.min(rate, 50);
  const width = Math.abs(rate - 50);
  return (
    <span aria-hidden className="relative mt-1 block h-1.5 rounded-full bg-raised">
      <span
        className={`absolute inset-y-0 rounded-full ${rate >= 50 ? "bg-gain" : "bg-loss"}`}
        style={{ left: `${from}%`, width: `${width}%` }}
      />
      <span className="absolute inset-y-[-2px] left-1/2 w-px bg-line-strong" />
    </span>
  );
}
