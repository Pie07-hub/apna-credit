import type { ReactNode } from "react";

/** The frame every card shares: white surface, soft border, a title and an optional English line. */
export function CardShell({
  title,
  en,
  subtitles,
  tone = "default",
  children,
  label,
}: {
  title?: string;
  en?: string;
  subtitles: boolean;
  tone?: "default" | "calm" | "muted";
  children: ReactNode;
  label?: string;
}) {
  const toneCls =
    tone === "calm" ? "border-primary/15 bg-primary/[0.03]" : tone === "muted" ? "border-line bg-muted" : "border-line bg-surface";
  return (
    <section
      aria-label={label ?? title}
      className={`animate-rise rounded-[var(--radius-card)] border p-4 shadow-[0_1px_2px_rgba(28,26,23,0.04)] ${toneCls}`}
    >
      {title && (
        <header className="mb-3">
          <h3 className="text-[17px] font-bold leading-snug text-ink">{title}</h3>
          {subtitles && en && <p className="text-[13px] leading-snug text-ink-2">{en}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

/** A label and a value on one line. The value is always set in money digits. */
export function Row({ k, v, en, subtitles, strong }: { k: string; v: string; en?: string; subtitles: boolean; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="text-[16px] text-ink-2">
        {k}
        {subtitles && en && <span className="block text-[12px] leading-tight text-ink-2/80">{en}</span>}
      </span>
      <span className={`num text-right ${strong ? "text-[22px] font-bold text-ink" : "text-[18px] font-semibold text-ink"}`}>{v}</span>
    </div>
  );
}

export function SampleTag({ subtitles }: { subtitles: boolean }) {
  return (
    <p className="mt-2 text-[12px] leading-snug text-ink-2">
      सैंपल रेट, बैंक से पक्का करें
      {subtitles && <span className="block">Sample rate, confirm with the bank</span>}
    </p>
  );
}
