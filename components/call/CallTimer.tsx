"use client";

import { useEffect, useState } from "react";

/** mm:ss since the call started. */
export function CallTimer({ since, className = "" }: { since: number; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return (
    <span className={`num text-deep ${className}`} aria-label="कॉल का समय">
      {mm}:{ss}
    </span>
  );
}
