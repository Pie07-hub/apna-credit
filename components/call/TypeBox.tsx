"use client";

import { useEffect, useRef, useState } from "react";
import { MicIcon, SendIcon } from "../Icons";

/**
 * Finale A2: the one text box for a live call. Shown on every call screen and on the transcript whenever
 * typing is the answer, and focused when it appears, so "लिखकर जवाब दीजिए" never shows without a place to write.
 */
export function TypeBox({ onSend, onMic, id = "type-box" }: { onSend: (text: string) => void; onMic?: () => void; id?: string }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <form
      className="mx-4 mb-2 flex items-center gap-2"
      data-testid="type-box"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t) return;
        onSend(t);
        setText("");
      }}
    >
      {onMic && (
        <button type="button" onClick={onMic} aria-label="बोलकर जवाब दीजिए" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-deep">
          <MicIcon className="size-5" strokeWidth={2.2} />
        </button>
      )}
      <label htmlFor={id} className="sr-only">
        यहाँ लिखिए
      </label>
      <input
        ref={ref}
        id={id}
        name={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="यहाँ लिखिए…"
        autoComplete="off"
        enterKeyHint="send"
        className="h-12 min-w-0 flex-1 rounded-[14px] border-[1.5px] border-[#D9CFBE] bg-white px-3.5 text-[17px] outline-none focus-visible:border-primary"
      />
      <button type="submit" aria-label="भेजिए" disabled={!text.trim()} className="grid size-12 place-items-center rounded-[14px] bg-primary text-accent disabled:opacity-50">
        <SendIcon className="size-5" strokeWidth={2.4} />
      </button>
    </form>
  );
}
