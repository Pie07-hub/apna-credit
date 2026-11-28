import { BagIcon, ChevronIcon, LedgerIcon } from "./Icons";

export type DoorId = "naya" | "purana";

const DOORS: { id: DoorId; title: string; sub: string; en: string; Icon: typeof BagIcon }[] = [
  {
    id: "naya",
    title: "Naya loan chahiye?",
    sub: "Le loon? Sabse sasta, sahi raasta jaaniye",
    en: "Need a new loan? Find the cheapest right option",
    Icon: BagIcon,
  },
  {
    id: "purana",
    title: "Purana loan chal raha hai?",
    sub: "Asli byaaj aur bachat jaaniye",
    en: "Already have a loan? See its real interest and what you could save",
    Icon: LedgerIcon,
  },
];

export function DoorCards({ subtitles, onPick }: { subtitles: boolean; onPick?: (door: DoorId) => void }) {
  return (
    <div className="grid gap-3">
      {DOORS.map(({ id, title, sub, en, Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => onPick?.(id)}
          className="group flex min-h-24 w-full items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-left shadow-[0_1px_2px_rgba(28,26,23,0.04)] transition-colors hover:border-primary/30 active:bg-bg"
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary/8 text-primary">
            <Icon className="size-7" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[20px] font-bold leading-snug text-ink">{title}</span>
            <span className="block text-[16px] leading-snug text-ink-2">{sub}</span>
            {subtitles && <span className="mt-0.5 block text-[13px] leading-snug text-ink-2/80">{en}</span>}
          </span>
          <ChevronIcon className="size-5 shrink-0 text-ink-2 transition-transform group-hover:translate-x-0.5" />
        </button>
      ))}
    </div>
  );
}
