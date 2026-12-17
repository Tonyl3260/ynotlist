"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { compareBySetRecency, resolveCatalogCard } from "@/lib/catalog";
import { loadShared, SHARE_LISTS, type SharedCard, type SharedProfile, type ShareList } from "@/lib/share";
import { formatMoney, getTcgplayerLink } from "@/lib/tcgplayer";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { isValidUsername, normalizeUsername } from "@/lib/username";
import { Wordmark } from "./AppNav";
import { Avatar } from "./Avatar";
import { CardArt } from "./CardArt";
import { CardGrid, EmptyState } from "./CardGrid";
import { Loader } from "./Loader";
import { PriceLink } from "./PriceLink";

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
      <div className="flex h-14 items-center">
        <Link href="/" aria-label="Ynotlist home" className="rounded-sm">
          <Wordmark className="text-[1.75rem]" />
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
          <h1 className="truncate font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            {profile.displayName}
          </h1>
          <p className="truncate text-sm text-muted">@{profile.username}</p>
        </div>
      </div>
      {lists.length > 1 && (
        <div role="group" aria-label="Lists" className="flex flex-wrap gap-2 py-2">
          {lists.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === shown}
              onClick={() => setPicked(id)}
              className={`btn ${id === shown ? "btn-primary" : "btn-quiet"}`}
            >
              {label}
            </button>
          ))}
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
  const count = useProgressiveList(sorted.length, list);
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
          const number = [card.cardNumber || "No number", printing?.rarity].filter(Boolean).join(" ");
          return (
            <article key={i} className="tile">
              <CardArt src={printing?.imageUrl} />
              <span
                aria-label={`${card.copies} ${isCompleted ? "owned" : "needed"}`}
                role="img"
                className={`absolute right-0 top-0 flex h-8 min-w-9 items-center justify-center rounded-bl-xl rounded-tr-[0.625rem] px-1.5 font-display text-xl font-extrabold text-ink ${
                  isCompleted ? "bg-sea" : "bg-text"
                }`}
              >
                {card.copies}
              </span>
              <div className="p-2 touch:p-1.5">
                <p title={card.name} className="truncate text-[0.8125rem] font-semibold leading-5">
                  {card.name}
                </p>
                <div className="flex items-center justify-between gap-1 touch:flex-col touch:items-stretch touch:gap-0">
                  <span className="truncate text-xs text-muted touch:hidden">{number}</span>
                  <PriceLink
                    printing={printing}
                    link={getTcgplayerLink(printing, card)}
                    cardName={card.name}
                    cardNumber={number}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </CardGrid>
    </section>
  );
}
