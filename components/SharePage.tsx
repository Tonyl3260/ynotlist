"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { compareBySetRecency, resolveCatalogCard } from "@/lib/catalog";
import { getEbayLink } from "@/lib/ebay";
import { loadShared, SHARE_LISTS, type SharedCard, type SharedProfile, type ShareList } from "@/lib/share";
import { formatMoney, getTcgplayerLink } from "@/lib/tcgplayer";
import { usePriceChanges } from "@/lib/use-price-changes";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { isValidUsername, normalizeUsername } from "@/lib/username";
import { Brand } from "./AppNav";
import { Avatar } from "./Avatar";
import { CardArt } from "./CardArt";
import { CardGrid, EmptyState } from "./CardGrid";
import { Loader } from "./Loader";
import { TileInfo, TilePrice } from "./TileInfo";
import { PillTabs } from "./ui/PillTabs";

/** Someone else wrote this, so only load pictures from where the app itself gets them. */
function safePhoto(url: string | null): string | null {
  return url && /^(data:image\/|https:\/\/[a-z0-9.-]+\.googleusercontent\.com\/)/i.test(url) ? url : null;
}

type Result = { id: string; profile: SharedProfile | null; failed?: boolean };

/** What anyone with a sharing link sees, signed in or not. Read only. */
export default function SharePage() {
  const id = normalizeUsername(useSearchParams().get("id") ?? "");
  // The ID is checked because it becomes part of a database path.
  const isValid = isValidUsername(id);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!isValid) return;
    let isCurrent = true;
    loadShared(id).then(
      (profile) => isCurrent && setResult({ id, profile }),
      () => isCurrent && setResult({ id, profile: null, failed: true })
    );
    return () => {
      isCurrent = false;
    };
  }, [id, isValid]);

  const loaded = result?.id === id ? result : null;
  return (
    <main className="mx-auto flex w-full max-w-[110rem] flex-1 flex-col px-3 pb-12 sm:px-6 lg:px-8">
      <div className="-mx-3 flex h-12 items-center border-b border-line px-3 sm:-mx-6 sm:h-14 sm:px-6 lg:-mx-8 lg:px-8">
        <Link href="/" aria-label="Ynotlist home" className="rounded-sm">
          <Brand />
        </Link>
      </div>
      {isValid && !loaded ? (
        <Loader />
      ) : loaded?.profile ? (
        <SharedLists profile={loaded.profile} />
      ) : loaded?.failed ? (
        <EmptyState title="This page didn't load">Check your connection, then reload the page.</EmptyState>
      ) : (
        <EmptyState title="This link isn't active">
          Sharing may be turned off, or the username may have changed. Ask the person who sent it for a new one.
        </EmptyState>
      )}
    </main>
  );
}

function SharedLists({ profile }: { profile: SharedProfile }) {
  const lists = SHARE_LISTS.filter(({ id }) => profile.lists[id]);
  const [picked, setPicked] = useState<ShareList | null>(null);
  const shown = picked ?? lists[0]?.id;

  return (
    <>
      <div className="flex items-center gap-3 py-3">
        <span className="h-16 w-16 shrink-0 text-2xl">
          <Avatar name={profile.displayName} photoUrl={safePhoto(profile.photoUrl)} />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-black leading-tight">
            {profile.displayName}
          </h1>
          <p className="truncate text-sm text-muted">@{profile.username}</p>
        </div>
      </div>
      {lists.length > 1 && (
        <div className="flex py-2">
          <PillTabs
            label="Lists"
            value={shown}
            options={lists.map(({ id, label }) => ({ value: id, label }))}
            onChange={setPicked}
            className="max-sm:w-full"
          />
        </div>
      )}
      {shown ? (
        <SharedGrid key={shown} list={shown} cards={profile.lists[shown]!} />
      ) : (
        <EmptyState title="Nothing shared yet">No lists are turned on for this page.</EmptyState>
      )}
    </>
  );
}

function SharedGrid({ list, cards }: { list: ShareList; cards: SharedCard[] }) {
  const sorted = useMemo(() => [...cards].sort(compareBySetRecency), [cards]);
  const { count, sentinel } = useProgressiveList(sorted.length, list);
  const changeOf = usePriceChanges();
  const copies = cards.reduce((sum, c) => sum + c.copies, 0);
  const value = cards.reduce((sum, c) => sum + (resolveCatalogCard(c)?.marketPrice ?? 0) * c.copies, 0);
  const isCompleted = list === "completed";
  const label = SHARE_LISTS.find((l) => l.id === list)!.label;

  if (sorted.length === 0) return <EmptyState title={`${label} is empty`}>There are no cards here right now.</EmptyState>;
  return (
    <section aria-label={label}>
      <p className="pb-3 text-sm text-muted">
        {label}: {copies.toLocaleString("en-US")} {copies === 1 ? "copy" : "copies"} {isCompleted ? "owned" : "needed"},{" "}
        {formatMoney(value)} at market price
      </p>
      <CardGrid>
        {sorted.slice(0, count).map((card, i) => {
          const printing = resolveCatalogCard(card);
          return (
            <article key={i} className="tile">
              <CardArt src={printing?.imageUrl} />
              <span
                aria-label={`${card.copies} ${isCompleted ? "owned" : "needed"}`}
                role="img"
                className={`absolute right-3.5 top-3.5 flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-sm font-black text-ink touch:right-2.5 touch:top-2.5 ${
                  isCompleted ? "bg-gain" : "bg-text"
                }`}
              >
                {card.copies}
              </span>
              <TileInfo name={card.name} number={card.cardNumber} printing={printing} />
              <TilePrice
                price={printing?.marketPrice ?? null}
                change={changeOf(printing?.productId)}
                link={getTcgplayerLink(printing, card)}
                ebay={getEbayLink(printing ?? card)}
                name={card.name}
              />
            </article>
          );
        })}
      </CardGrid>
      {sentinel}
    </section>
  );
}
