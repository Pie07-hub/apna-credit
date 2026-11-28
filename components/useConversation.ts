"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { newSession, step, type Input, type Reply, type Session } from "@/lib/dialogue";
import { formatINR } from "@/lib/finance";
import { speakMs } from "./voice/capabilities";

export type Item =
  | { id: number; who: "user"; text: string; via: "text" | "voice" }
  | { id: number; who: "app"; reply: Reply; batch: number };
export type AppItem = Extract<Item, { who: "app" }>;

/** thinking: the machine is working (the loading state). speaking: the reply is being said. listening: waiting for the user. */
export type TurnState = "idle" | "thinking" | "speaking" | "listening";

const THINK_MS = 350;

/**
 * Holds one call's session in browser memory only. Every turn goes through the pure lib/dialogue reducer;
 * the UI never computes or rewrites a number itself.
 */
export function useConversation() {
  const [session, setSession] = useState<Session>(() => newSession());
  const sessionRef = useRef<Session>(session);
  const [items, setItems] = useState<Item[]>([]);
  const [turn, setTurn] = useState<TurnState>("idle");
  const [batch, setBatch] = useState(0);
  /** The call has reached a listening turn at least once (used to decide when typing must take over). */
  const [listened, setListened] = useState(false);
  const batchRef = useRef(0);
  const nextId = useRef(1);
  const busy = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = () => {
    for (const t of timers.current) clearTimeout(t);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const send = useCallback((input: Input, via: "text" | "voice" = "text") => {
    if (busy.current && input.type !== "start") return;
    clearTimers();
    const prev = input.type === "start" ? newSession() : sessionRef.current;
    const res = step(prev, input);
    sessionRef.current = res.session;

    if (input.type === "start") {
      setListened(false);
      setItems([]);
      batchRef.current = 0;
      setBatch(0);
    }
    // Show what the machine stored for the user turn: sensitive numbers are already removed.
    const added = res.session.history.slice(input.type === "start" ? 0 : prev.history.length);
    const userTurn = added.find((t) => t.who === "user");
    const userText = input.type === "keypad" ? formatINR(input.value) : userTurn?.display;
    if (userText) {
      const userItem: Item = { id: nextId.current++, who: "user", text: userText, via };
      setItems((xs) => [...xs, userItem]);
    }

    busy.current = true;
    setTurn("thinking");
    timers.current.push(
      setTimeout(() => {
        const nb = ++batchRef.current;
        const appItems = res.replies.map((reply) => ({ id: nextId.current++, who: "app" as const, reply, batch: nb }));
        setItems((xs) => [...xs, ...appItems]);
        setBatch(nb);
        setSession(res.session);
        busy.current = false;
        setTurn("speaking");
        const said = res.replies.map((r) => r.display).join(" ");
        timers.current.push(
          setTimeout(() => {
            setTurn("listening");
            setListened(true);
          }, speakMs(said)),
        );
      }, THINK_MS),
    );
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    busy.current = false;
    sessionRef.current = newSession();
    setSession(sessionRef.current);
    setItems([]);
    setTurn("idle");
    setListened(false);
  }, []);

  const lastReplies = items.filter((i): i is AppItem => i.who === "app" && i.batch === batch);
  const last = lastReplies.at(-1)?.reply;
  return { session, items, turn, batch, listened, lastReplies, last, send, reset };
}

export type Conversation = ReturnType<typeof useConversation>;
