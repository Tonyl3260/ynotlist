"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlreadyOnWishlistError } from "@/lib/collection-context";
import { compressImage } from "@/lib/image";
import { cardImageSrc, SECTIONS, type Card, type Section } from "@/lib/types";
import { Stepper } from "./Stepper";
import { Modal } from "./ui/Modal";
import { Select } from "./ui/Select";

export interface CardFormValues {
  section: Section;
  imageBase64?: string;
  imageMimeType?: "image/webp" | "image/jpeg";
  copiesWanted: number;
  name?: string;
  cardNumber?: string;
  notes?: string;
}

interface CardFormModalProps {
  mode: "create" | "edit";
  defaultSection: Section;
  imageFile?: Blob;
  existingCard?: Card;
  onSave: (values: CardFormValues) => Promise<void>;
  onClose: () => void;
}

export function CardFormModal({
  mode,
  defaultSection,
  imageFile,
  existingCard,
  onSave,
  onClose,
}: CardFormModalProps) {
  const formId = useId();
  const minCopiesWanted = (existingCard?.copiesAcquired ?? 0) + 1;
  const [section, setSection] = useState<Section>(existingCard?.section ?? defaultSection);
  const [copiesWanted, setCopiesWanted] = useState(existingCard?.copiesWanted ?? minCopiesWanted);
  const [name, setName] = useState(existingCard?.name ?? "");
  const [cardNumber, setCardNumber] = useState(existingCard?.cardNumber ?? "");
  const [notes, setNotes] = useState(existingCard?.notes ?? "");

  const objectUrl = useMemo(
    () => (imageFile ? URL.createObjectURL(imageFile) : null),
    [imageFile]
  );
  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);
  const previewUrl = objectUrl ?? (existingCard ? cardImageSrc(existingCard) : null);

  const [compressed, setCompressed] = useState<
    { dataUrl: string; mimeType: "image/webp" | "image/jpeg" } | null
  >(null);
  const [compressing, setCompressing] = useState(mode === "create");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!imageFile) return;
    let cancelled = false;
    compressImage(imageFile)
      .then((result) => {
        if (cancelled) return;
        setCompressed({ dataUrl: result.dataUrl, mimeType: result.mimeType });
        setCompressing(false);
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't process that image. Try a different one.");
        setCompressing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [imageFile]);

  async function handleSave() {
    if (saving || compressing) return;
    setError(null);

    // Edit mode never changes the image, so it's left out of the patch
    // entirely (works whether the existing card has an embedded image or a
    // catalog imageUrl). Create mode always needs a freshly compressed one.
    if (mode === "create" && !compressed) return;

    setSaving(true);
    try {
      await onSave({
        section,
        ...(mode === "create" && compressed
          ? {
              imageBase64: compressed.dataUrl.slice(compressed.dataUrl.indexOf(",") + 1),
              imageMimeType: compressed.mimeType,
            }
          : {}),
        copiesWanted: Math.max(minCopiesWanted, copiesWanted),
        name: name.trim() || undefined,
        cardNumber: cardNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof AlreadyOnWishlistError
          ? "This card is already on your Wishlist. Change its amount there instead."
          : "Couldn't save the card. Please try again."
      );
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
      title={mode === "create" ? "Add card" : "Edit card"}
      onClose={onClose}
      footer={(close) => (
        <div className="flex items-center justify-end gap-2">
          <p role="alert" className="mr-auto text-sm text-ribbon">
            {error}
          </p>
          <button type="button" onClick={close} className="btn btn-bare">
            Cancel
          </button>
          <button type="submit" form={formId} disabled={saving || compressing} aria-busy={saving} className="btn btn-primary">
            {saving ? "Saving…" : mode === "create" ? "Add card" : "Save changes"}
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
          {compressing && <p className="mt-1 text-center text-xs text-muted">Preparing image…</p>}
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
