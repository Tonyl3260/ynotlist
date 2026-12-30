"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteNews, markNewsRead, type News } from "@/lib/announcements";
import { deleteMessage, markRead, type Message, type WatchedCard } from "@/lib/market-watch";
import { useMarketWatch } from "@/lib/market-watch-context";
import { formatMoney } from "@/lib/tcgplayer";
import { EmptyState } from "./CardGrid";
import { Loader } from "./Loader";
import { PageHeader } from "./PageHeader";
import { Icon } from "./ui/icons";
import { LoadError, useSaveWarning, WatchedCardPopout, WatchedCardRow } from "./WatchedCards";

/** Price drops and announcements. */
export default function NotificationsPage() {
  const { uid, messages, news, unread, error } = useMarketWatch();
  const orWarn = useSaveWarning();
  const [openCard, setOpenCard] = useState<WatchedCard | null>(null);

  if (error || !messages || !news) {
    return (
      <>
        <PageHeader title="Notifications" stats={[]} />
        {error ? <LoadError title="Your notifications didn't load" error={error} /> : <Loader />}
      </>
    );
  }

  const unreadIds = (list: { id: string; read: boolean }[]) => list.filter((m) => !m.read).map((m) => m.id);
  const inbox = [
    ...messages.map((message) => ({ message, at: message.createdAt.toMillis() })),
    ...news.map((item) => ({ item, at: Date.parse(item.sentAt) })),
  ].sort((a, b) => b.at - a.at);

  return (
    <>
      <PageHeader
        title="Notifications"
        stats={unread > 0 ? [{ value: String(unread), label: "unread" }] : []}
        actions={
          unread > 0 && (
            <button
              type="button"
              onClick={() => {
                orWarn(markRead(uid, unreadIds(messages)));
                orWarn(markNewsRead(uid, unreadIds(news)));
              }}
              className="btn btn-quiet"
            >
              Mark all as read
            </button>
          )
        }
      />
      <div className="w-full max-w-3xl">
        {inbox.length === 0 ? (
          <EmptyState
            title="No notifications yet"
            action={
              <Link href="/market-watch" className="btn btn-quiet">
                <Icon name="eye" className="h-4 w-4" />
                Open Market Watch
              </Link>
            }
          >
            Open a card and choose Market watch. You&apos;ll get a notification here when its price drops below the one you
            set.
          </EmptyState>
        ) : (
          <ul className="space-y-2 pt-2">
            {inbox.map((entry) => {
              if ("item" in entry) {
                const { item } = entry;
                return (
                  <NewsRow
                    key={item.id}
                    news={item}
                    onRead={() => orWarn(markNewsRead(uid, [item.id]))}
                    onDelete={() => orWarn(deleteNews(uid, item.id))}
                  />
                );
              }
              const m = entry.message;
              return (
                <MessageRow
                  key={m.id}
                  message={m}
                  onOpen={() => {
                    setOpenCard(m);
                    if (!m.read) orWarn(markRead(uid, [m.id]));
                  }}
                  onDelete={() => orWarn(deleteMessage(uid, m.id))}
                />
              );
            })}
          </ul>
        )}
      </div>
      {openCard && <WatchedCardPopout card={openCard} onClose={() => setOpenCard(null)} />}
    </>
  );
}

const formatDay = (date: Date) =>
  date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function UnreadDot() {
  return (
    <span className="mr-2 inline-block h-2 w-2 rounded-full bg-text align-middle">
      <span className="sr-only">Unread</span>
    </span>
  );
}

/** An announcement sent to every user. */
function NewsRow({ news, onRead, onDelete }: { news: News; onRead: () => void; onDelete: () => void }) {
  return (
    <li className={`flex items-center gap-1 rounded-lg border border-line pr-1 ${news.read ? "bg-surface" : "bg-raised"}`}>
      <div className="min-w-0 flex-1 p-3 text-sm">
        <p className={`whitespace-pre-line ${news.read ? "" : "font-semibold"}`}>
          {!news.read && <UnreadDot />}
          {news.text}
        </p>
        <p className="text-muted">Ynotlist · {formatDay(new Date(news.sentAt))}</p>
      </div>
      {!news.read && (
        <button type="button" onClick={onRead} className="btn btn-bare px-2!">
          Mark as read
        </button>
      )}
      <button
        type="button"
        onClick={onDelete}
        aria-label="Delete notification"
        title="Delete notification"
        className="btn btn-danger-quiet btn-icon"
      >
        <Icon name="trash" className="h-4 w-4" />
      </button>
    </li>
  );
}

function MessageRow({
  message,
  onOpen,
  onDelete,
}: {
  message: Message;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const { name, cardNumber, below, price, read, createdAt } = message;
  return (
    <WatchedCardRow card={message} highlighted={!read} onOpen={onOpen} deleteLabel="Delete notification" onDelete={onDelete}>
      <span className={`block ${read ? "" : "font-semibold"}`}>
        {!read && <UnreadDot />}
        {name} dropped below {formatMoney(below)}
      </span>
      <span className="block text-muted">
        {formatMoney(price)} on {formatDay(createdAt.toDate())} · {cardNumber}
      </span>
    </WatchedCardRow>
  );
}
