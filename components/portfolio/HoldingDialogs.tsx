"use client";

import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { catalogCards } from "@/lib/catalog";
import { CONDITIONS, localDate, plainTitle, versionOf, type Holding } from "@/lib/portfolio";
import type { Portfolio } from "@/lib/portfolio-store";
import type { CatalogCard, Condition, ExtraCard, HoldingDetails } from "@/lib/types";
import type { HoldingActions } from "@/lib/use-portfolio";
import { Stepper } from "../Stepper";
import { Icon } from "../ui/icons";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";

const MAX_RESULTS = 50;
const PRICE_ERROR = "Enter the price paid as an amount, like 4.50, or leave it empty.";

interface Draft {
  quantity: number;
  pricePaid: string;
  condition: Condition | "";
  addedOn: string;
  notes: string;
}

/** Null if it isn't an amount, undefined if it's empty. */
function parsePrice(text: string): number | null | undefined {
  const typed = text.replace(/[$,\s]/g, "");
  if (typed === "") return undefined;
  return /^\d{1,7}(\.\d{0,2})?$/.test(typed) ? Number(typed) : null;
}

/** Null if the price paid isn't an amount. */
function detailsOf(draft: Draft): HoldingDetails | null {
  const pricePaid = parsePrice(draft.pricePaid);
  if (pricePaid === null) return null;
  return {
    addedOn: draft.addedOn || localDate(),
    pricePaid,
    condition: draft.condition || undefined,
    notes: draft.notes.trim() || undefined,
  };
}

/** Runs a save, closes when it worked, and says so when it didn't. */
function useSave(onClose: () => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function save(work: () => Promise<void>) {
    setSaving(true);
    setError("");
    try {
      await work();
      onClose();
    } catch {
      setError("That didn't save. Check your connection and try again.");
      setSaving(false);
    }
  }
  return { saving, error, save, setError };
}

function DialogFooter({
  close,
  error,
  saving,
  label,
  onSubmit,
}: {
  close: () => void;
  error: string;
  saving: boolean;
  label: string;
  onSubmit: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <p role="alert" className="mr-auto text-sm text-ribbon empty:hidden">
        {error}
      </p>
      <button type="button" onClick={close} className="btn btn-bare">
        Cancel
      </button>
      <button type="button" onClick={onSubmit} disabled={saving} aria-busy={saving} className="btn btn-primary">
        {saving ? "Saving…" : label}
      </button>
    </div>
  );
}

function CardSummary({ card }: { card: { name: string; cardNumber: string; imageUrl: string } }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-ink p-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={card.imageUrl} alt="" className="aspect-[5/7] w-12 shrink-0 rounded-md object-cover" />
      <div className="min-w-0">
        <p className="truncate font-semibold">{plainTitle(card.name)}</p>
        <p className="truncate text-sm text-muted">
          {versionOf(card.name)}
          {card.cardNumber && ` · ${card.cardNumber}`}
        </p>
      </div>
    </div>
  );
}

function DetailFields({
  draft,
  onChange,
  children,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
  /** Goes right under the quantity. */
  children?: ReactNode;
}) {
  const set = (changes: Partial<Draft>) => onChange({ ...draft, ...changes });
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div>
        <p className="mb-1 font-semibold">Quantity</p>
        <Stepper label="Quantity" value={draft.quantity} min={1} onStep={(quantity) => set({ quantity })} />
        {children}
      </div>
      <label className="font-semibold">
        Price paid per copy <span className="font-normal text-muted">(optional)</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          maxLength={12}
          value={draft.pricePaid}
          onChange={(e) => set({ pricePaid: e.target.value })}
          className="field mt-1 font-normal"
        />
      </label>
      <div>
        <p className="mb-1 font-semibold">Condition</p>
        <Select
          label="Condition"
          value={draft.condition}
          options={[{ value: "", label: "Not set" }, ...CONDITIONS]}
          onChange={(v) => set({ condition: v as Draft["condition"] })}
        />
        <p className="mt-1 text-muted">Prices are for ungraded cards and don&apos;t change with condition.</p>
      </div>
      <label className="font-semibold">
        Date added
        <input
          type="date"
          value={draft.addedOn}
          max={localDate()}
          onChange={(e) => set({ addedOn: e.target.value })}
          className="field mt-1 font-normal"
        />
      </label>
      <label className="font-semibold">
        Notes <span className="font-normal text-muted">(optional)</span>
        <textarea
          rows={2}
          maxLength={500}
          value={draft.notes}
          onChange={(e) => set({ notes: e.target.value })}
          className="field mt-1 font-normal"
        />
      </label>
    </div>
  );
}

/** Finds a card in the catalog, or among the cards it leaves out, then asks for the details. */
export function AddHolding({
  portfolio,
  actions,
  onClose,
}: {
  portfolio: Portfolio;
  actions: HoldingActions;
  onClose: () => void;
}) {
  const [extras, setExtras] = useState<ExtraCard[]>([]);
  useEffect(() => {
    void import("@/data/extra-cards.json").then((m) => setExtras(m.default as unknown as ExtraCard[]));
  }, []);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [card, setCard] = useState<CatalogCard | ExtraCard | null>(null);
  const [draft, setDraft] = useState<Draft>(() => ({
    quantity: 1,
    pricePaid: "",
    condition: "",
    addedOn: localDate(),
    notes: "",
  }));
  const { saving, error, save, setError } = useSave(onClose);

  const results = useMemo(() => {
    const words = deferredQuery.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return [...catalogCards, ...extras].filter((c) => {
      const text = `${c.name} ${c.cardNumber} ${c.set}`.toLowerCase();
      return c.productId && words.every((w) => text.includes(w));
    });
  }, [deferredQuery, extras]);

  if (card) {
    const submit = () => {
      const details = detailsOf(draft);
      if (!details) setError(PRICE_ERROR);
      else void save(() => actions.add(portfolio.id, card, draft.quantity, details));
    };
    return (
      <Modal
        key="details"
        title={`Add to ${portfolio.name}`}
        onClose={onClose}
        footer={(close) => <DialogFooter close={close} error={error} saving={saving} label="Add" onSubmit={submit} />}
      >
        <div className="flex flex-col gap-4">
          <CardSummary card={card} />
          <button type="button" onClick={() => setCard(null)} className="btn btn-bare self-start text-straw!">
            Choose another card
          </button>
          <DetailFields draft={draft} onChange={setDraft} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal key="search" title={`Add to ${portfolio.name}`} width="sm:max-w-2xl" onClose={onClose}>
      <div className="sticky top-0 z-10 bg-surface pb-3 pt-1">
        <div className="relative">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, number or set, e.g. Sabo or OP13-120"
            aria-label="Search cards to add"
            className="field pl-9!"
          />
        </div>
      </div>
      <div className="min-h-64 text-sm">
        {results.length > 0 ? (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {results.slice(0, MAX_RESULTS).map((c) => (
              <li key={c.productId}>
                <button
                  type="button"
                  onClick={() => setCard(c)}
                  className="flex min-h-14 w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-raised"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.imageUrl} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded-sm object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{plainTitle(c.name)}</span>
                    <span className="block truncate text-xs text-muted">
                      {versionOf(c.name)} · {c.cardNumber} · {c.rarity} · {c.set}
                    </span>
                  </span>
                  <Icon name="plus" className="h-4 w-4 text-straw" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          deferredQuery.trim() && <p className="py-8 text-center text-muted">No cards match. Try part of the name.</p>
        )}
        {results.length > MAX_RESULTS && (
          <p className="pt-3 text-muted">
            Showing {MAX_RESULTS} of {results.length}. Type more to narrow it down.
          </p>
        )}
      </div>
    </Modal>
  );
}

export function EditHolding({
  holding,
  actions,
  onClose,
}: {
  holding: Holding;
  actions: HoldingActions;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => ({
    quantity: holding.quantity,
    pricePaid: holding.pricePaid?.toFixed(2) ?? "",
    condition: holding.condition ?? "",
    addedOn: holding.addedOn,
    notes: holding.notes ?? "",
  }));
  const [keepRest, setKeepRest] = useState(true);
  const { saving, error, save, setError } = useSave(onClose);
  const fewer = holding.quantity - draft.quantity;

  const submit = () => {
    const details = detailsOf(draft);
    if (!details) setError(PRICE_ERROR);
    else void save(() => actions.save(holding, draft.quantity, details, keepRest));
  };
  return (
    <Modal
      title="Edit card"
      onClose={onClose}
      footer={(close) => <DialogFooter close={close} error={error} saving={saving} label="Save" onSubmit={submit} />}
    >
      <div className="flex flex-col gap-4">
        <CardSummary card={holding} />
        <DetailFields draft={draft} onChange={setDraft}>
          {fewer > 0 && (
            <div className="-mx-2 mt-2 flex flex-col items-start">
              <Switch
                label={fewer === 1 ? "Keep the other copy" : `Keep the other ${fewer} copies`}
                checked={keepRest}
                onToggle={() => setKeepRest(!keepRest)}
                stateText={keepRest ? "On" : "Off"}
              />
              <p className="px-2 text-muted">
                {keepRest ? "They stay as they are, in their own row." : "They'll be removed from this portfolio."}
              </p>
            </div>
          )}
        </DetailFields>
      </div>
    </Modal>
  );
}

export function MoveHolding({
  holding,
  portfolios,
  actions,
  onClose,
}: {
  holding: Holding;
  /** Where it can go. */
  portfolios: Portfolio[];
  actions: HoldingActions;
  onClose: () => void;
}) {
  const [target, setTarget] = useState(portfolios[0].id);
  const [picked, setPicked] = useState(holding.quantity);
  const quantity = Math.min(picked, holding.quantity);
  const { saving, error, save } = useSave(onClose);
  return (
    <Modal
      title="Move to another portfolio"
      description={
        holding.source.type === "card"
          ? "Copies you move leave Completed and stop counting toward your playset."
          : undefined
      }
      onClose={onClose}
      footer={(close) => (
        <DialogFooter
          close={close}
          error={error}
          saving={saving}
          label="Move"
          onSubmit={() => void save(() => actions.move(holding, target, quantity))}
        />
      )}
    >
      <div className="flex flex-col gap-4 text-sm">
        <CardSummary card={holding} />
        <div>
          <p className="mb-1 font-semibold">Move to</p>
          <Select
            label="Move to"
            value={target}
            options={portfolios.map((p) => ({ value: p.id, label: p.name }))}
            onChange={setTarget}
          />
        </div>
        <div>
          <p className="mb-1 font-semibold">Copies</p>
          <Stepper label="Copies to move" value={quantity} min={1} onStep={setPicked} />
          <span className="ml-3 text-muted">of {holding.quantity}</span>
        </div>
      </div>
    </Modal>
  );
}

/** Names a new portfolio, or renames one. */
export function PortfolioName({
  title,
  initial = "",
  taken,
  onSave,
  onClose,
}: {
  title: string;
  initial?: string;
  taken: string[];
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const { saving, error, save, setError } = useSave(onClose);
  const submit = () => {
    const next = name.trim();
    if (!next) setError("Give it a name.");
    else if (taken.some((t) => t.toLowerCase() === next.toLowerCase())) setError("You already have one with that name.");
    else void save(() => onSave(next));
  };
  return (
    <Modal
      title={title}
      width="sm:max-w-sm"
      onClose={onClose}
      footer={(close) => <DialogFooter close={close} error={error} saving={saving} label="Save" onSubmit={submit} />}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!saving) submit();
        }}
      >
        <label className="text-sm font-semibold">
          Name
          <input
            autoFocus
            value={name}
            maxLength={40}
            placeholder="For Sale"
            onChange={(e) => setName(e.target.value)}
            className="field mt-1 font-normal"
          />
        </label>
      </form>
    </Modal>
  );
}
