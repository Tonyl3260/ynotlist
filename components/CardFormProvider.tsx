"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useCollection } from "@/lib/collection-context";
import { clipboardHasImage, getDroppedImageFile, getPastedImageFile } from "@/lib/image";
import type { Card } from "@/lib/types";
import { CardFormModal, type CardFormValues } from "./CardFormModal";

type FormState = { mode: "create"; imageFile: Blob } | { mode: "edit"; card: Card } | null;

interface CardFormContextValue {
  openEdit: (card: Card) => void;
  /** Opens the file picker, then the add form. */
  pickImage: () => void;
}

const CardFormContext = createContext<CardFormContextValue | undefined>(undefined);

/** The add/edit form, available from every page: paste, drop or pick an image to add a card. */
export function CardFormProvider({ children }: { children: ReactNode }) {
  const { actions } = useCollection();
  const pathname = usePathname();
  const [form, setForm] = useState<FormState>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const openQuickAdd = useCallback((imageFile: Blob) => {
    setForm((prev) => prev ?? { mode: "create", imageFile });
  }, []);

  useEffect(() => {
    // Only intercept a paste that carries an image, so normal text paste
    // inside inputs keeps working.
    function handlePaste(e: ClipboardEvent) {
      if (!clipboardHasImage(e)) return;
      const file = getPastedImageFile(e);
      if (!file) return;
      e.preventDefault();
      openQuickAdd(file);
    }
    function handleDragOver(e: DragEvent) {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    }
    function handleDrop(e: DragEvent) {
      const file = getDroppedImageFile(e);
      if (!file) return;
      e.preventDefault();
      openQuickAdd(file);
    }
    window.addEventListener("paste", handlePaste);
    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("drop", handleDrop);
    return () => {
      window.removeEventListener("paste", handlePaste);
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("drop", handleDrop);
    };
  }, [openQuickAdd]);

  const value = useMemo<CardFormContextValue>(
    () => ({
      openEdit: (card) => setForm({ mode: "edit", card }),
      pickImage: () => fileRef.current?.click(),
    }),
    []
  );

  async function handleSave(values: CardFormValues) {
    if (!form) return;
    if (form.mode === "create") await actions.create(values);
    else await actions.edit(form.card, values);
  }

  return (
    <CardFormContext.Provider value={value}>
      {children}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) openQuickAdd(file);
        }}
      />
      {form && (
        <CardFormModal
          mode={form.mode}
          defaultSection={pathname === "/missing" ? "playables" : "aa_wishlist"}
          imageFile={form.mode === "create" ? form.imageFile : undefined}
          existingCard={form.mode === "edit" ? form.card : undefined}
          onSave={handleSave}
          onClose={() => setForm(null)}
        />
      )}
    </CardFormContext.Provider>
  );
}

export function useCardForm(): CardFormContextValue {
  const ctx = useContext(CardFormContext);
  if (!ctx) throw new Error("useCardForm must be used within CardFormProvider");
  return ctx;
}
