"use client";

import { useCallback, useRef, useState } from "react";
import { newSession, step, type Input, type Reply, type Session } from "@/lib/dialogue";
import { formatINR } from "@/lib/finance";

export type Item =
  | { id: number; who: "user"; text: string; via: "text" | "voice" }
  | { id: number; who: "app"; reply: Reply; batch: number };

/** How long the "सोच रहा है…" state shows before replies appear. Purely visual: the machine is synchronous. */
const THINK_MS = 350;

/**
 * Holds the session in browser memory only. Every turn goes through the pure lib/dialogue reducer;
 * the UI never computes or rewrites a number itself.
 */
export function useConversation() {
  const [session, setSession] = useState<Session>(() => newSession());
  const sessionRef = useRef<Session>(session);
  const [items, setItems] = useState<Item[]>([]);
  const [thinking, setThinking] = useState(false);
  const [batch, setBatch] = useState(0);
  const batchRef = useRef(0);
  const nextId = useRef(1);
  const busy = useRef(false);

  const send = useCallback((input: Input, via: "text" | "voice" = "text") => {
    if (busy.current) return;
    const prev = sessionRef.current;
    const res = step(prev, input);
    sessionRef.current = res.session;

    // Show what the machine stored for the user turn: sensitive numbers are already removed.
    const added = res.session.history.slice(input.type === "start" || input.type === "reset" ? 0 : prev.history.length);
    const userTurn = added.find((t) => t.who === "user");
    const userText = input.type === "keypad" ? formatINR(input.value) : userTurn?.display;
    if (input.type === "reset") {
      setItems([]);
      setSession(res.session);
      return;
    }
    if (userText) {
      const userItem: Item = { id: nextId.current++, who: "user", text: userText, via };
      setItems((xs) => [...xs, userItem]);
    }

    busy.current = true;
    setThinking(true);
    setTimeout(() => {
      const nb = ++batchRef.current;
      const appItems = res.replies.map((reply) => ({ id: nextId.current++, who: "app" as const, reply, batch: nb }));
      setItems((xs) => [...xs, ...appItems]);
      setBatch(nb);
      setSession(res.session);
      setThinking(false);
      busy.current = false;
    }, THINK_MS);
  }, []);

  const reset = useCallback(() => {
    sessionRef.current = newSession();
    setSession(sessionRef.current);
    setItems([]);
  }, []);

  const lastReplies = items.filter((i): i is Extract<Item, { who: "app" }> => i.who === "app" && i.batch === batch);
  const last = lastReplies.at(-1)?.reply;
  return { session, items, thinking, batch, lastReplies, last, send, reset };
}
