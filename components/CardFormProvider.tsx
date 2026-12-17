"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useCollection } from "@/lib/collection-context";
import type { Card } from "@/lib/types";
import { CardFormModal } from "./CardFormModal";

interface CardFormContextValue {
  openEdit: (card: Card) => void;
}

const CardFormContext = createContext<CardFormContextValue | undefined>(undefined);

/** The edit form, available from every page. */
export function CardFormProvider({ children }: { children: ReactNode }) {
  const { actions } = useCollection();
  const [card, setCard] = useState<Card | null>(null);
  const value = useMemo<CardFormContextValue>(() => ({ openEdit: setCard }), []);

  return (
    <CardFormContext.Provider value={value}>
      {children}
      {card && (
        <CardFormModal card={card} onSave={(values) => actions.edit(card, values)} onClose={() => setCard(null)} />
      )}
    </CardFormContext.Provider>
  );
}

export function useCardForm(): CardFormContextValue {
  const ctx = useContext(CardFormContext);
  if (!ctx) throw new Error("useCardForm must be used within CardFormProvider");
  return ctx;
}
