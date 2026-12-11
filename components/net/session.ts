"use client";

// Phase 5.2 C: a random id per browser (localStorage "ac_sid"), sent as x-ac-session on every API call so
// rate limits count per phone, not per shared venue IP. It is random, holds nothing about the user, and is
// never stored on the server beyond a one-minute rate-limit window.

const KEY = "ac_sid";
let cached: string | undefined;

function random(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "");
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

export function sessionId(): string {
  if (cached) return cached;
  try {
    const have = localStorage.getItem(KEY);
    if (have && /^[A-Za-z0-9_-]{8,64}$/.test(have)) return (cached = have);
    cached = random();
    localStorage.setItem(KEY, cached);
  } catch {
    cached ??= random();
  }
  return cached;
}

/** fetch() for our own /api routes, with the session header added. */
export function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("x-ac-session", sessionId());
  return fetch(url, { ...init, headers });
}
