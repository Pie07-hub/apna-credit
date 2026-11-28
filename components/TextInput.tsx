"use client";

import { useState } from "react";
import { SendIcon } from "./Icons";

/** The text box: the backup whenever voice is not available. */
export function TextInput({
  onSend,
  placeholder = "Yahan likhiye, jaise: bees hazaar liye the…",
  inputRef,
}: {
  onSend?: (text: string) => void;
  placeholder?: string;
  inputRef?: React.Ref<HTMLInputElement>;
}) {
  const [text, setText] = useState("");
  return (
    <form
      className="flex min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-chip)] bg-white/95 py-1 pl-4 pr-1"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t) return;
        onSend?.(t);
        setText("");
      }}
    >
      <label htmlFor="ac-text" className="sr-only">
        Apni baat likhiye
      </label>
      <input
        id="ac-text"
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="send"
        className="h-11 min-w-0 flex-1 bg-transparent text-[17px] text-ink placeholder:text-ink-2/70 focus:outline-none"
      />
      <button
        type="submit"
        aria-label="Bhejiye"
        disabled={!text.trim()}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white transition-opacity disabled:opacity-40"
      >
        <SendIcon className="size-5" />
      </button>
    </form>
  );
}
