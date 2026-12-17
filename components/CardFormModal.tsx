"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cardImageSrc, SECTIONS, type Card, type Section } from "@/lib/types";
import { Stepper } from "./Stepper";
import { Modal } from "./ui/Modal";
import { Select } from "./ui/Select";

export interface CardFormValues {
  section: Section;
  copiesWanted: number;
  name?: string;
  cardNumber?: string;
  notes?: string;
}

interface CardFormModalProps {
  card: Card;
  onSave: (values: CardFormValues) => Promise<void>;
  onClose: () => void;
}

/** Edits a saved card. Its picture can't be changed. */
export function CardFormModal({ card, onSave, onClose }: CardFormModalProps) {
  const formId = useId();
  const minCopiesWanted = card.copiesAcquired + 1;
  const [section, setSection] = useState<Section>(card.section);
  const [copiesWanted, setCopiesWanted] = useState(card.copiesWanted);
  const [name, setName] = useState(card.name ?? "");
  const [cardNumber, setCardNumber] = useState(card.cardNumber ?? "");
  const [notes, setNotes] = useState(card.notes ?? "");

  const previewUrl = cardImageSrc(card);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  async function handleSave() {
    if (saving) return;
    setError(null);

    setSaving(true);
    try {
      await onSave({
        section,
        copiesWanted: Math.max(minCopiesWanted, copiesWanted),
        name: name.trim() || undefined,
        cardNumber: cardNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch {
      setError("Couldn't save the card. Please try again.");
      setSaving(false);
    }
  }

  function handleFormKeyDown(e: React.KeyboardEvent<HTMLFormElement>) {
    if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      handleSave();
    }
  }

  function handleNotesKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    }
  }

  return (
    <Modal
      title="Edit card"
      onClose={onClose}
      footer={(close) => (
        <div className="flex items-center justify-end gap-2">
          <p role="alert" className="mr-auto text-sm text-loss">
            {error}
          </p>
          <button type="button" onClick={close} className="btn btn-bare">
            Cancel
          </button>
          <button type="submit" form={formId} disabled={saving} aria-busy={saving} className="btn btn-primary">
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      )}
    >
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        onKeyDown={handleFormKeyDown}
        className="grid grid-cols-[7rem_1fr] gap-x-5 gap-y-4 sm:grid-cols-[10rem_1fr]"
      >
        <div>
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="Card preview" className="w-full rounded-lg" />
          ) : (
            <div className="flex aspect-[5/7] items-center justify-center rounded-lg bg-raised text-sm text-muted">
              No image
            </div>
          )}
        </div>

        <div className="space-y-4 text-sm">
          <label className="block">
            Name
            <input
              ref={nameInputRef}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Optional"
              className="field mt-1"
            />
          </label>
          <label className="block">
            Card number
            <input
              type="text"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              placeholder="OP01-001 (optional)"
              className="field mt-1"
            />
          </label>
          <div>
            <p className="mb-1">Copies wanted</p>
            <Stepper label="Copies wanted" value={copiesWanted} min={minCopiesWanted} onStep={setCopiesWanted} />
          </div>
        </div>

        <div className="col-span-2 space-y-4 text-sm">
          <div>
            <p className="mb-1">Section</p>
            <Select
              label="Section"
              value={section}
              options={SECTIONS.map((s) => ({ value: s.id, label: s.label }))}
              onChange={(value) => setSection(value as Section)}
            />
          </div>
          <label className="block">
            Notes
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onKeyDown={handleNotesKeyDown}
              placeholder="Optional (Shift+Enter for a new line)"
              rows={2}
              className="field mt-1"
            />
          </label>
        </div>
      </form>
    </Modal>
  );
}
