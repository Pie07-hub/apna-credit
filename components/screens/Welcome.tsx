import { BookIcon, PhoneIcon, PlayIcon, ShieldIcon, TrendIcon } from "../Icons";
import { Brand } from "../ui/Brand";
import { VoiceSphere } from "../voice/VoiceSphere";

const STEPS = [
  { Icon: PhoneIcon, title: "कॉल बटन दबाइए", sub: "लोन एक्सपर्ट साक्षी से हिंदी में बात कीजिए", tone: "violet" },
  { Icon: BookIcon, title: "लोन की बात बताइए", sub: "कितना लिया, कितनी किस्त, किससे, या कितना चाहिए", tone: "violet" },
  { Icon: TrendIcon, title: "असली खर्च और सस्ता रास्ता पाइए", sub: "हर नंबर स्क्रीन पर भी, फ़ैसला आपका", tone: "gold" },
] as const;

/** Welcome (design 1). Shown once per browser tab. Starting here is the consent for the call. */
export function Welcome({ onStart, onDemo }: { onStart: () => void; onDemo: () => void }) {
  return (
    <div className="bg-app flex min-h-0 flex-1 flex-col overflow-y-auto">
      <header className="flex items-center justify-between px-5 pt-[18px]">
        <Brand />
        <span className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 text-[14px] text-ink-2">भाषा: हिंदी</span>
      </header>
      <div className="mt-[22px] flex justify-center">
        <VoiceSphere size={150} state="idle" background="#EEE8FC" label="साक्षी, आपकी AI लोन एक्सपर्ट" />
      </div>
      <section className="px-[26px] pt-3.5 text-center">
        <h1 className="text-[30px] font-bold leading-[1.22] text-deep">
          लोन लेने से पहले,
          <br />
          एक बार पूछिए।
        </h1>
        <p className="mt-2 text-[16px] text-ink-2">
          Ab Bharat बनेगा <span className="border-b-2 border-accent">financially smart.</span>
        </p>
      </section>
      <section aria-labelledby="how-title" className="shadow-soft mx-[18px] mt-[18px] rounded-[22px] border border-line bg-white/85 px-4 pb-1.5 pt-3.5">
        <h2 id="how-title" className="num text-[12px] font-bold tracking-[.8px] text-ink-3">
          ऐसे काम करता है
        </h2>
        <ol className="mt-1 list-none p-0">
          {STEPS.map(({ Icon, title, sub, tone }, i) => (
            <li key={title} className={`flex items-center gap-3 py-[9px] ${i < STEPS.length - 1 ? "border-b border-[#EDE7F8]" : ""}`}>
              <span
                aria-hidden
                className={`grid size-[38px] shrink-0 place-items-center rounded-xl ${tone === "gold" ? "bg-accent-soft text-[#B9730A]" : "bg-tint text-primary"}`}
              >
                <Icon className="size-[19px]" />
              </span>
              <span>
                <b className="block text-[17px]">{title}</b>
                <span className="text-[14px] text-ink-2">{sub}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <div className="mx-5 mt-2.5 flex items-start gap-2 text-[13px] leading-[1.45] text-ink-2">
        <ShieldIcon className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.2} />
        <span>आवाज़ सेव नहीं होती। बातचीत में आधार, पैन या OTP और अन्य जानकारी कभी साझा ना करें। आपकी जानकारी 100% सुरक्षित है।</span>
      </div>
      <div className="mt-auto flex flex-col gap-1.5 px-5 pb-[22px] pt-5">
        <button
          type="button"
          onClick={onStart}
          className="h-[60px] rounded-[18px] bg-primary text-[20px] font-bold text-white shadow-[0_8px_22px_rgba(108,70,214,.30)] active:bg-primary-hover"
        >
          शुरू करें
        </button>
        <button type="button" onClick={onDemo} className="flex h-11 items-center justify-center gap-2 text-[16px] font-semibold text-primary">
          <PlayIcon className="size-3.5 text-accent" />
          <span className="text-ink">डेमो वीडियो देखें</span>
        </button>
      </div>
    </div>
  );
}
