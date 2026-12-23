"use client";

import { useMemo, useState, type ReactNode } from "react";
import { DEFAULT_BLOCK_SETTINGS, PROTECTED_GROUP_CODE, SPECIAL_SETS, TRACKED_RARITIES, type Rarity } from "@/lib/blocks";
import { addCardsBatch } from "@/lib/cards";
import {
  catalogRarities,
  filterMissingPlayablesBySets,
  getMissingPlayables,
  summarizeMissingPlayablesBySets,
  type PlayableCard,
  targetCopies,
} from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import { setPrefixFromCardNumber } from "@/lib/excluded-sets";
import { formatMoney } from "@/lib/tcgplayer";
import { useToast } from "@/lib/toast-context";
import { useBlockSettings } from "@/lib/use-block-settings";
import { BlockSwitches } from "./BlockSwitches";
import { MissingSearch } from "./MissingSearch";
import { playsetLabel } from "./PlaysetMeter";
import { SetChecklist, toggled } from "./SetChecklist";
import { InfoTip } from "./ui/InfoTip";
import { Switch } from "./ui/Switch";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

const cardsLabel = (rarity: Rarity) => (rarity === "L" ? "leaders" : `${rarity} cards`);

/**
 * Playset's toolbar. Imports cards of one rarity you own fewer than
 * four of (or leaders you don't own): pick sets, preview the cards, then add. `children` go at the end.
 */
export function SyncMissing({ children }: { children?: ReactNode }) {
  const { uid, cards } = useCollection();
  const { showToast } = useToast();
  const [missing, setMissing] = useState<{ rarity: Rarity; cards: PlayableCard[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const [progress, setProgress] = useState<{ added: number; total: number } | null>(null);

  function start(rarity: Rarity) {
    if (!catalogRarities.includes(rarity)) {
      showToast({ message: `The card data has no ${cardsLabel(rarity)} yet. It needs to be updated first.` });
      return;
    }
    const found = getMissingPlayables(cards).filter((c) => c.rarity === rarity);
    if (!found.some((c) => c.hasBase)) {
      const noBase = found.length > 0 ? ` No base version: ${found.map((c) => c.cardNumber).join(", ")}.` : "";
      showToast({ message: `No more ${cardsLabel(rarity)} to import.${noBase}` });
      return;
    }
    setMissing({ rarity, cards: found });
  }

  async function add(toWrite: PlayableCard[]) {
    setMissing(null);
    setProgress({ added: 0, total: toWrite.length });
    const added = await addCardsBatch(
      uid,
      toWrite.map((c) => ({
        section: "playables" as const,
        imageUrl: c.imageUrl,
        copiesWanted: c.copiesWanted,
        name: c.name,
        cardNumber: c.cardNumber,
        productId: c.productId ?? undefined,
        printingKey: c.printingKey,
        source: "sync" as const,
      })),
      (soFar) => setProgress({ added: soFar, total: toWrite.length })
    );
    setProgress(null);
    const failed = toWrite.length - added;
    if (failed > 0) {
      showToast({ message: `${failed} card${failed === 1 ? "" : "s"} didn't save. Import again to add the rest.` });
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 pb-1">
      <div
        role="group"
        aria-label="Import cards"
        className="flex items-center rounded-full border border-line bg-surface px-1 max-sm:w-full"
      >
        <span className="border-r border-line px-3 text-sm text-muted max-sm:px-2">Import</span>
        {TRACKED_RARITIES.map((rarity) => (
          <button
            key={rarity}
            type="button"
            onClick={() => start(rarity)}
            disabled={progress !== null}
            aria-label={rarity === "L" ? "Import leaders" : `Import ${rarity}`}
            title={rarity === "L" ? "Leaders" : undefined}
            className="btn btn-bare text-text! max-sm:flex-1 max-sm:px-1!"
          >
            {rarity}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setSearching(true)} className="btn btn-quiet">
        <Icon name="search" className="h-4 w-4" />
        Search cards
      </button>
      {progress && (
        <p role="status" className="text-sm text-muted">
          Adding {progress.added}/{progress.total}…
        </p>
      )}
      <div className="ml-auto">{children}</div>
      {searching && <MissingSearch onClose={() => setSearching(false)} />}
      {missing && (
        <SyncDialog
          rarity={missing.rarity}
          missing={missing.cards}
          onClose={() => setMissing(null)}
          onConfirm={add}
        />
      )}
    </div>
  );
}

function Totals({ cards, copies, cost, unpriced }: { cards: number; copies: number; cost: number; unpriced: number }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-4 text-sm text-muted">
      <span>
        <strong className="text-xl text-text">{cards}</strong> card{cards === 1 ? "" : "s"}
      </span>
      <span>
        <strong className="text-xl text-text">{copies}</strong> cop{copies === 1 ? "y" : "ies"}
      </span>
      <span>
        <strong className="text-xl text-text">
          {formatMoney(cost)}
        </strong>{" "}
        estimated
      </span>
      {unpriced > 0 && <span>{unpriced} with no price, counted as $0</span>}
    </p>
  );
}

function SyncDialog({
  rarity,
  missing,
  onClose,
  onConfirm,
}: {
  rarity: Rarity;
  missing: PlayableCard[];
  onClose: () => void;
  onConfirm: (cards: PlayableCard[]) => void;
}) {
  const { excludeBlock1, excludeBlock2, toggleBlock1, toggleBlock2 } = useBlockSettings();
  const [onlySpecial, setOnlySpecial] = useState(false);
  const available = useMemo(
    () =>
      onlySpecial ? missing.filter((c) => SPECIAL_SETS.includes(setPrefixFromCardNumber(c.cardNumber))) : missing,
    [missing, onlySpecial]
  );
  // The special sets are a fixed list, so the block switches don't apply to them (EB01 is in Block 2).
  const usesBlocks = !onlySpecial;
  const blocks = useMemo(
    () => (usesBlocks ? { excludeBlock1, excludeBlock2 } : DEFAULT_BLOCK_SETTINGS),
    [usesBlocks, excludeBlock1, excludeBlock2]
  );
  const [checkedSets, setCheckedSets] = useState(
    // Includes the protected group too, so everything starts checked.
    () => new Set([...missing.map((c) => setPrefixFromCardNumber(c.cardNumber)), PROTECTED_GROUP_CODE])
  );
  const [checkedCards, setCheckedCards] = useState<Set<string> | null>(null);

  const sets = useMemo(
    () => summarizeMissingPlayablesBySets(available, blocks),
    [available, blocks]
  );
  const inCheckedSets = useMemo(
    () => filterMissingPlayablesBySets(available, checkedSets, blocks),
    [available, checkedSets, blocks]
  );

  if (checkedCards) {
    const toAdd = inCheckedSets.filter((c) => c.hasBase && checkedCards.has(c.cardNumber));
    return (
      <Modal
        key="preview"
        title="Check the cards"
        description="Untick any you don't want on the list."
        width="sm:max-w-2xl"
        onClose={onClose}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Totals
              cards={toAdd.length}
              copies={toAdd.reduce((sum, c) => sum + c.copiesWanted, 0)}
              cost={toAdd.reduce((sum, c) => sum + (c.marketPrice ?? 0) * c.copiesWanted, 0)}
              unpriced={toAdd.filter((c) => c.marketPrice === null).length}
            />
            <div className="ml-auto flex items-center gap-2">
              {toAdd.length === 0 && <p className="text-sm text-muted">Tick the cards to add.</p>}
              <button type="button" onClick={() => setCheckedCards(null)} className="btn btn-bare">
                Back
              </button>
              <button
                type="button"
                onClick={() => onConfirm(toAdd)}
                disabled={toAdd.length === 0}
                className="btn btn-primary"
              >
                Add {toAdd.length} card{toAdd.length === 1 ? "" : "s"}
              </button>
            </div>
          </div>
        }
      >
        <ul className="divide-y divide-line rounded-lg border border-line">
          {inCheckedSets.map((c) => (
            <li key={c.cardNumber} className="[contain-intrinsic-size:auto_4.5rem] [content-visibility:auto]">
              <label className="flex items-center gap-3 px-3 py-1.5 text-sm hover:bg-raised">
                <input
                  type="checkbox"
                  checked={checkedCards.has(c.cardNumber)}
                  onChange={() => setCheckedCards(toggled(checkedCards, c.cardNumber))}
                  disabled={!c.hasBase}
                  className="h-[1.125rem] w-[1.125rem] shrink-0"
                  aria-label={`Include ${c.name}`}
                />
                {c.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.imageUrl} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded-sm object-cover" />
                ) : (
                  // Cards with no base version have no picture.
                  <span className="h-14 w-10 shrink-0 rounded-sm bg-raised" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {c.cardNumber} · {c.set} · {c.rarity}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  {c.hasBase ? (
                    <>
                      <span className="block font-semibold">Need {c.copiesWanted}</span>
                      <span className="block text-xs text-muted">{playsetLabel(c.owned, targetCopies(c.cardNumber))}</span>
                      <span className="block text-xs text-muted">
                        {c.marketPrice === null ? "No price" : `${formatMoney(c.marketPrice)} each`}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted">No base version</span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </Modal>
    );
  }

  const chosen = sets.filter((s) => checkedSets.has(s.setCode));
  const sum = (key: "cardsMissing" | "copiesNeeded" | "estimatedCost" | "missingPriceCount") =>
    chosen.reduce((total, s) => total + s[key], 0);

  return (
    <Modal
      key="sets"
      title={`Import ${cardsLabel(rarity)}`}
      description={`Finds every ${rarity === "L" ? "leader you don't own" : `${rarity} you own fewer than four of`}. Choose the sets to include.`}
      // Rares have one more switch, which needs the room to stay on the same row.
      width={rarity === "R" ? "sm:max-w-3xl" : "sm:max-w-2xl"}
      onClose={onClose}
      footer={(close) => (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Totals
            cards={sum("cardsMissing")}
            copies={sum("copiesNeeded")}
            cost={sum("estimatedCost")}
            unpriced={sum("missingPriceCount")}
          />
          <div className="ml-auto flex items-center gap-2">
            {chosen.length === 0 && <p className="text-sm text-muted">Pick at least one set.</p>}
            <button type="button" onClick={close} className="btn btn-bare">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setCheckedCards(new Set(inCheckedSets.filter((c) => c.hasBase).map((c) => c.cardNumber)))}
              disabled={chosen.length === 0}
              className="btn btn-primary"
            >
              Preview cards
            </button>
          </div>
        </div>
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4">
        {/* Keeps its space, so the special sets switch stays put when it's turned on. */}
        <div className={usesBlocks ? "" : "invisible max-sm:hidden"}>
          <BlockSwitches
            excludeBlock1={excludeBlock1}
            excludeBlock2={excludeBlock2}
            onToggleBlock1={toggleBlock1}
            onToggleBlock2={toggleBlock2}
          />
        </div>
        {rarity === "R" && (
          <div className="flex max-sm:-ml-2 items-center">
            <Switch
              label="Only special sets"
              checked={onlySpecial}
              onToggle={() => setOnlySpecial(!onlySpecial)}
              stateText={onlySpecial ? "On" : "Off"}
            />
            <InfoTip text={`Special sets: ${SPECIAL_SETS.join(", ")}`} />
          </div>
        )}
      </div>
      <SetChecklist
        items={sets.map((s) => ({
          ...s,
          detail: `${s.cardsMissing} card${s.cardsMissing === 1 ? "" : "s"}, ${s.copiesNeeded} cop${s.copiesNeeded === 1 ? "y" : "ies"}`,
        }))}
        checked={checkedSets}
        onChange={setCheckedSets}
      />
    </Modal>
  );
}
