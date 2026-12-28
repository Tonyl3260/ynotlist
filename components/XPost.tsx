"use client";

import { useEffect, useRef, useState } from "react";
import type { LeakPost } from "@/lib/leaks";
import { Icon } from "./ui/icons";

interface XWidgets {
  widgets: {
    createTweet: (id: string, target: HTMLElement, options: Record<string, unknown>) => Promise<HTMLElement | undefined>;
  };
}

const SCRIPT = "https://platform.twitter.com/widgets.js";
let loading: Promise<XWidgets> | null = null;

/** X's own script for showing posts. Loaded the first time one is needed. */
function loadWidgets(): Promise<XWidgets> {
  loading ??= new Promise<XWidgets>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => {
      const { twttr } = window as unknown as { twttr?: XWidgets };
      if (twttr?.widgets) resolve(twttr);
      else reject(new Error("X's script didn't start"));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("X's script didn't load"));
    };
    document.head.append(script);
  }).catch((err) => {
    // So the next post tries again.
    loading = null;
    throw err;
  });
  return loading;
}

/** A post on X, shown by X itself with its picture. Until it loads, or if it can't, its text and a link. */
export function XPost({ post }: { post: LeakPost }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"waiting" | "shown" | "failed">("waiting");

  useEffect(() => {
    const box = boxRef.current!;
    // React must not manage what X puts in here, so each try gets its own element.
    const target = document.createElement("div");
    let current = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        box.append(target);
        loadWidgets()
          .then((x) => x.widgets.createTweet(post.id, target, { theme: "dark", dnt: true, conversation: "none" }))
          // Nothing comes back for a deleted post.
          .then((shown) => current && setState(shown ? "shown" : "failed"))
          .catch(() => current && setState("failed"));
      },
      { rootMargin: "600px" }
    );
    observer.observe(box);
    return () => {
      current = false;
      observer.disconnect();
      target.remove();
    };
  }, [post.id]);

  return (
    <div>
      {state !== "shown" && (
        <div className="rounded-lg border border-line bg-surface p-4 text-sm">
          <p className="text-muted">{[post.cardNumber, `@${post.author} on X`].filter(Boolean).join(" · ")}</p>
          {post.text && <p className="mt-2 whitespace-pre-line">{post.text}</p>}
          <p role="status" className="mt-2 text-muted">
            {state === "failed" ? "The post didn't load here." : "Loading the picture…"}
          </p>
          <a href={post.url} target="_blank" rel="noopener noreferrer" className="btn btn-quiet mt-3">
            Open on X
            <Icon name="external" className="h-4 w-4 text-muted" />
          </a>
        </div>
      )}
      {/* X adds margins, and its frame gets white corners on a dark page unless it's marked light. */}
      <div ref={boxRef} className="[&_.twitter-tweet]:my-0! [&_iframe]:[color-scheme:light]" />
    </div>
  );
}
