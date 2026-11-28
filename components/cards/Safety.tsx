import { ExternalIcon, PhoneIcon, ShieldCheckIcon } from "../Icons";

export type SafetyKind = "red_flag" | "distress";

/** Calm card with tap-to-call helplines. The numbers are fixed public helplines, not engine values. */
export function Safety({ kind, subtitles }: { kind: SafetyKind; subtitles: boolean }) {
  const red = kind === "red_flag";
  return (
    <section aria-labelledby="safe-title" className="animate-rise rounded-[20px] border border-warm-line bg-surface p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-tint text-primary">
          <ShieldCheckIcon className="size-[26px]" />
        </span>
        <h2 id="safe-title" className="m-0 text-[21px] font-bold leading-snug">
          आप अकेले नहीं हैं।
          <br />
          {red ? "पहले अपनी सुरक्षा।" : "मदद एक कॉल दूर है।"}
        </h2>
      </div>
      <p className="mt-3 text-[17px] leading-normal">
        {red
          ? "अगर कोई धमकाए या मारपीट करे, तुरंत 112 पर कॉल कीजिए। लोन ऐप परेशान करे तो 1930 पर शिकायत कीजिए।"
          : "टेली-मानस पर 14416 पर मुफ़्त बात कर सकते हैं, दिन-रात। खतरा हो तो 112 पर कॉल कीजिए।"}
        {subtitles && (
          <span className="mt-1 block text-[13px] text-ink-3">
            {red
              ? "If anyone threatens or hurts you, call 112. If a loan app harasses you, complain on 1930."
              : "Talk to Tele-MANAS free on 14416, day or night. In danger, call 112."}
          </span>
        )}
      </p>
      <div className="mt-3.5 flex flex-col gap-2.5">
        {red ? (
          <>
            <Tel n="112" hi="खतरा हो तो, पुलिस और इमरजेंसी" cls="bg-risky" icon="text-white" />
            <Tel n="1930" hi="साइबर क्राइम, लोन ऐप की परेशानी" cls="bg-primary" icon="text-accent" />
            <a
              href="https://sachet.rbi.org.in"
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-[52px] items-center justify-between rounded-2xl border-[1.5px] border-primary px-3.5 text-[16px] font-semibold text-primary"
            >
              RBI सचेत पोर्टल पर शिकायत
              <ExternalIcon className="size-[18px]" strokeWidth={2.2} />
            </a>
          </>
        ) : (
          <>
            <Tel n="14416" hi="टेली-मानस, मुफ़्त, दिन-रात" cls="bg-primary" icon="text-accent" />
            <Tel n="112" hi="खतरा हो तो, पुलिस और इमरजेंसी" cls="bg-risky" icon="text-white" />
          </>
        )}
      </div>
      <p className="mt-3 text-[14px] text-ink-2">जब आप तैयार हों, लोन का हिसाब फिर से शुरू कर सकते हैं।</p>
    </section>
  );
}

function Tel({ n, hi, cls, icon }: { n: string; hi: string; cls: string; icon: string }) {
  return (
    <a href={`tel:${n}`} className={`flex h-[60px] items-center gap-3 rounded-2xl px-3.5 text-white ${cls}`}>
      <PhoneIcon className={`size-[22px] ${icon}`} strokeWidth={2.2} />
      <span className="flex-1">
        <span className="num block text-[22px] font-bold leading-tight">{n}</span>
        <span className="text-[14px]">{hi}</span>
      </span>
    </a>
  );
}
