import type { Card } from "@/lib/dialogue";

type NoteCard = Extract<Card, { type: "note" }>;

const NOTES: Record<NoteCard["kind"], { hi: string; en: string }> = {
  personal_no_formal: {
    hi: "घर के काम के लिए इनमें से कोई सरकारी योजना नहीं है। कोई भी लोन लेने से पहले उसका असली खर्च ज़रूर जाँचिए।",
    en: "None of these schemes cover household needs. Check the real cost of any loan before you take it.",
  },
  gold_loss: {
    hi: "गोल्ड लोन की किस्त न भरी तो गहने जा सकते हैं।",
    en: "If gold loan instalments are missed, the jewellery can be lost.",
  },
  svanidhi_subsidy: {
    hi: "पीएम स्वनिधि में समय पर किस्त भरने पर ब्याज में छूट मिल सकती है।",
    en: "PM SVANidhi can give an interest subsidy for paying on time.",
  },
  app_rbi_list: {
    hi: "ऐप से लेने से पहले देखिए कि वो RBI की डिजिटल लेंडिंग ऐप सूची में है या नहीं।",
    en: "Before borrowing from an app, check it is on RBI's digital lending app list.",
  },
};

export function Note({ card, subtitles }: { card: NoteCard; subtitles: boolean }) {
  const n = NOTES[card.kind];
  return (
    <p className="animate-rise rounded-2xl bg-accent-soft px-4 py-3 text-[15px] text-accent-ink">
      {n.hi}
      {subtitles && <span className="block text-[12px]">{n.en}</span>}
    </p>
  );
}
