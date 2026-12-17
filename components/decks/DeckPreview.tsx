import { DECK_SIZE, type DeckRow } from "@/lib/decks";
import type { CatalogCard } from "@/lib/types";
import { Modal } from "../ui/Modal";

/** The whole deck as pictures, in the versions picked for it. */
export function DeckPreview({
  name,
  leader,
  rows,
  don,
  onClose,
}: {
  name: string;
  leader: CatalogCard | null;
  rows: DeckRow[];
  don: DeckRow[];
  onClose: () => void;
}) {
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  return (
    <Modal title={name} description={`${total}/${DECK_SIZE} cards`} width="sm:max-w-6xl" onClose={onClose}>
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
        {leader && (
          <li className="col-span-2 row-span-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={leader.imageUrl}
              alt={`Leader: ${leader.name}`}
              className="aspect-[5/7] w-full rounded-lg bg-raised object-cover ring-2 ring-straw"
            />
          </li>
        )}
        {[...rows, ...don].map(({ version, count }) => (
          <li key={version.cardNumber} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={version.imageUrl}
              alt={version.name}
              title={version.name}
              className="aspect-[5/7] w-full rounded-md bg-raised object-cover"
            />
            <span className="absolute bottom-1 right-1 rounded-md bg-ink/90 px-1.5 font-display text-lg font-extrabold leading-snug">
              ×{count}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
