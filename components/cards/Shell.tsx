import type { ReactNode } from "react";

/** The card frame from the design: white, violet hairline, 20 to 22px radius. */
export function CardShell({ children, label, className = "" }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <section aria-label={label} className={`animate-rise shadow-hair overflow-hidden rounded-[20px] border border-line bg-surface ${className}`}>
      {children}
    </section>
  );
}

/** A label, a dotted leader and a value: the read-back and offer rows. */
export function Leader({
  k,
  v,
  unit,
  en,
  subtitles,
  size = "lg",
}: {
  k: string;
  v: string;
  unit?: string;
  en?: string;
  subtitles: boolean;
  size?: "lg" | "md";
}) {
  return (
    <div className={`flex items-baseline gap-2 ${size === "lg" ? "py-2.5" : "py-2"}`}>
      <dt className={`text-ink-2 ${size === "lg" ? "text-[17px]" : "text-[15px]"}`}>
        {k}
        {subtitles && en && <span className="block text-[12px] leading-tight text-ink-3">{en}</span>}
      </dt>
      <span aria-hidden className="flex-1 border-b-[1.5px] border-dotted border-brand-border" />
      <dd className={`m-0 ${size === "lg" ? "text-[17px]" : "text-[15px]"}`}>
        <b className={`num font-bold ${size === "lg" ? "text-[24px]" : "text-[18px]"}`}>{v}</b>
        {unit && <> {unit}</>}
      </dd>
    </div>
  );
}

export function SampleTag({ subtitles }: { subtitles: boolean }) {
  return (
    <span className="text-[12px] text-ink-3">
      सैंपल रेट, बैंक से पक्का करें
      {subtitles && <span className="block">Sample rate, confirm with the bank</span>}
    </span>
  );
}
