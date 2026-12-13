"use client";

import { useSyncExternalStore } from "react";

/** Finale A4: what each Hindi error screen says. */
export const ERROR_COPY = {
  notFound: { title: "ये पेज नहीं मिला", body: "शायद लिंक पुराना है। होम से फिर से शुरू कीजिए।" },
  error: { title: "कुछ गड़बड़ हो गई", body: "माफ़ कीजिए। एक बार फिर से कोशिश कीजिए।" },
  offline: { title: "इंटरनेट नहीं चल रहा", body: "कनेक्शन देखकर फिर से कोशिश कीजिए।" },
} as const;
export const RETRY_LABEL = "फिर से कोशिश करें";

/** A full-screen Hindi message with one button that reloads the app from Home. */
export function ErrorScreen({ kind }: { kind: keyof typeof ERROR_COPY }) {
  const c = ERROR_COPY[kind];
  return (
    <div role="alert" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#FBFAFE] px-8 text-center text-deep">
      <h1 className="text-[24px] font-bold">{c.title}</h1>
      <p className="text-[17px] text-ink-2">{c.body}</p>
      <button
        type="button"
        onClick={() => window.location.replace(window.location.origin)}
        className="mt-2 h-14 rounded-full bg-primary px-8 text-[18px] font-bold text-white"
      >
        {RETRY_LABEL}
      </button>
    </div>
  );
}

function subscribe(f: () => void) {
  window.addEventListener("online", f);
  window.addEventListener("offline", f);
  return () => {
    window.removeEventListener("online", f);
    window.removeEventListener("offline", f);
  };
}

/** Shown over the app while the browser says it is offline. */
export function OfflineScreen() {
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  return offline ? <ErrorScreen kind="offline" /> : null;
}
