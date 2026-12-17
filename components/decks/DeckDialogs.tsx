import { deleteDeck, renameDeck, type Deck } from "@/lib/decks";
import { useCollection } from "@/lib/collection-context";
import { useToast } from "@/lib/toast-context";
import { ConfirmDialog } from "../ConfirmDialog";
import { PortfolioName } from "../portfolio/HoldingDialogs";

/* Shared by the list of decks and the deck itself. */

export function RenameDeck({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const { uid } = useCollection();
  return (
    <PortfolioName
      title="Rename deck"
      initial={deck.name}
      placeholder="Red Aggro"
      taken={[]}
      onSave={(name) => renameDeck(uid, deck.id, name)}
      onClose={onClose}
    />
  );
}

/** `onDelete` runs right before the deck is deleted. */
export function DeleteDeck({ deck, onDelete, onClose }: { deck: Deck; onDelete: () => void; onClose: () => void }) {
  const { uid } = useCollection();
  const { showToast } = useToast();
  return (
    <ConfirmDialog
      title={`Delete ${deck.name}?`}
      message="Only the deck is deleted. Cards on your other pages stay as they are. This can't be undone."
      onConfirm={() => {
        onDelete();
        deleteDeck(uid, deck.id).catch(() =>
          showToast({ message: "That didn't save. Check your connection and try again." })
        );
      }}
      onCancel={onClose}
    />
  );
}
