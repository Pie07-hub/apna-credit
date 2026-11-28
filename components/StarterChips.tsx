export type StarterId = "demo" | "type" | "offer";

const CHIPS: { id: StarterId; label: string; en: string; primary?: boolean }[] = [
  { id: "demo", label: "Demo dekhein: Ramesh", en: "Watch the demo", primary: true },
  { id: "type", label: "Type karke", en: "Type instead" },
  { id: "offer", label: "Ek app loan de raha hai, le loon?", en: "An app is offering a loan. Should I take it?" },
];

export function StarterChips({ subtitles, onPick }: { subtitles: boolean; onPick?: (id: StarterId) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Shuru karne ke tareeke">
      {CHIPS.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onPick?.(c.id)}
          title={c.en}
          className={`min-h-12 rounded-[var(--radius-chip)] border px-4 py-2 text-[16px] font-semibold leading-tight transition-colors ${
            c.primary
              ? "border-accent bg-accent/15 text-ink hover:bg-accent/25"
              : "border-line bg-surface text-ink hover:border-primary/30"
          }`}
        >
          {c.label}
          {subtitles && <span className="block text-[12px] font-normal text-ink-2">{c.en}</span>}
        </button>
      ))}
    </div>
  );
}
