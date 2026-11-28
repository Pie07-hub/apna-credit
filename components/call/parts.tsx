"use client";

import { useState } from "react";
import { SendIcon } from "../Icons";

/** Placeholder voice visual: a plain 64px violet circle until the v3 Orb lands. */
export function VoiceCircle({ size = 64, listening }: { size?: number; listening?: boolean }) {
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden>
      {listening && <span className="absolute inset-0 animate-pulse-ring rounded-full bg-voice-2" />}
      <span className="relative block size-full rounded-full bg-voice" />
    </span>
  );
}

export type CallState = "listening" | "thinking" | "idle";

export const STATE_WORD: Record<CallState, { hi: string; en: string }> = {
  listening: { hi: "सुन रहा है…", en: "Listening…" },
  thinking: { hi: "सोच रहा है…", en: "Thinking…" },
  idle: { hi: "कॉल खत्म", en: "Call ended" },
};

/** The quick-reply pills under the latest question. */
export function QuickReplies({ chips, onPick, disabled }: { chips: string[]; onPick: (t: string) => void; disabled?: boolean }) {
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="जल्दी जवाब">
      {chips.map((c) => (
        <button
          key={c}
          type="button"
          disabled={disabled}
          onClick={() => onPick(c)}
          className="min-h-11 rounded-[var(--radius-chip)] border border-primary/25 bg-surface px-4 text-[16px] font-semibold text-primary active:bg-primary/8 disabled:opacity-50"
        >
          {c}
        </button>
      ))}
    </div>
  );
}

/** The text box: the backup whenever voice is not available, and the only input in this step. */
export function Composer({ onSend, disabled, autoFocus }: { onSend: (t: string) => void; disabled?: boolean; autoFocus?: boolean }) {
  const [text, setText] = useState("");
  return (
    <form
      className="flex min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-chip)] border border-line bg-surface py-1 pl-4 pr-1 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t || disabled) return;
        onSend(t);
        setText("");
      }}
    >
      <label htmlFor="ac-compose" className="sr-only">
        अपनी बात लिखिए
      </label>
      <input
        id="ac-compose"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="send"
        placeholder="यहाँ लिखिए, जैसे: बीस हज़ार लिए थे…"
        className="min-h-11 min-w-0 flex-1 bg-transparent text-[17px] text-ink outline-none focus-visible:outline-none placeholder:text-ink-2/60"
      />
      <button
        type="submit"
        aria-label="भेजिए"
        disabled={disabled || !text.trim()}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white disabled:opacity-40"
      >
        <SendIcon className="size-5" />
      </button>
    </form>
  );
}

/** Round control button used by the call controls. */
export function CtrlButton({
  label,
  onClick,
  children,
  tone = "plain",
  pressed,
  disabled,
  size = 48,
}: {
  label: string;
  onClick?: () => void;
  children: React.ReactNode;
  tone?: "plain" | "end" | "mic";
  pressed?: boolean;
  disabled?: boolean;
  size?: number;
}) {
  const cls =
    tone === "end"
      ? "bg-end text-white"
      : tone === "mic"
        ? "bg-voice text-white"
        : pressed
          ? "bg-primary text-white"
          : "bg-surface text-ink border border-line";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      style={{ width: size, height: size }}
      className={`grid shrink-0 place-items-center rounded-full text-[14px] font-bold disabled:opacity-45 ${cls}`}
    >
      {children}
    </button>
  );
}
