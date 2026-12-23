import { deleteDeck, renameDeck, restoreDeck, type Deck } from "@/lib/decks";
import { useCollection } from "@/lib/collection-context";
import { collapseOut } from "@/lib/motion";
import { useToast } from "@/lib/toast-context";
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

/**
 * Deletes a deck right away, with Undo on the toast. Only the deck goes:
 * cards on the other pages stay. `item` is its tile, which fades out.
 */
export function useDeleteDeck() {
  const { uid } = useCollection();
  const { showToast } = useToast();
  return (deck: Deck, item?: Element | null) => {
    collapseOut(item, () =>
      deleteDeck(uid, deck.id).catch(() =>
        showToast({ message: `${deck.name} wasn't deleted. Check your connection and try again.` })
      )
    );
    showToast({
      message: `Deleted ${deck.name}.`,
      action: {
        label: "Undo",
        onAction: () =>
          void restoreDeck(uid, deck).catch(() =>
            showToast({ message: `${deck.name} couldn't be brought back. Check your connection and try again.` })
          ),
      },
    });
  };
}
