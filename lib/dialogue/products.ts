// Product questions (Phase 4.1 A2.4): "मुद्रा loan के बारे में बताइए". Every answer is built only from
// data/schemes.json, data/options.json and fixed lines; nothing is generated. 2 to 3 short sentences.

import { getOption } from "../recommend";
import { getScheme } from "../schemes";
import type { Topic } from "./answers";
import { line, type Line } from "./templates.hi";

const SCHEME_ID: Partial<Record<Topic, string>> = {
  mudra: "pm_mudra",
  svanidhi: "pm_svanidhi",
  vishwakarma: "pm_vishwakarma",
  pmegp: "pmegp",
  standup: "stand_up_india",
};

const rate = (n: number) => `₹${n}`;

export function productAnswer(t: Topic): Line {
  const id = SCHEME_ID[t];
  if (id) {
    const s = getScheme(id)!;
    const tiers = s.tiers.map((x) => `${x.label_hi} ${x.amount_hi}`).join(", ");
    return line(`${s.name_hi}: ${s.line_hi}। ${tiers}। आवेदन ${s.apply_hi}।`, `${s.name_en}: see the card for limits; apply at your bank or the official portal.`);
  }
  switch (t) {
    case "gold": {
      const o = getOption("gold_loan_bank");
      const [a, b, c] = o.ltv_tiers!;
      return line(
        `बैंक का गोल्ड लोन सोने के गहने गिरवी रखकर उसी दिन मिल सकता है। सोने की कीमत का ₹2.5 लाख तक के लोन पर ${Math.round(a.ltv * 100)}%, ₹5 लाख तक ${Math.round(b.ltv * 100)}%, उससे ऊपर ${Math.round(c.ltv * 100)}% तक, सैंपल रेट लगभग ${rate(o.rate_max)} हर सौ पे सालाना। ध्यान रहे, किस्त न भरी तो सोना नीलाम हो सकता है।`,
        `A bank gold loan is given against jewellery, often the same day, for up to 85, 80 or 75 percent of the gold's value by loan size, at a sample rate of about ${o.rate_max} per ₹100 a year. If it isn't repaid, the gold can be auctioned.`,
      );
    }
    case "fd": {
      const o = getOption("fd_loan_bank");
      return line(
        `FD पर लोन में FD तोड़नी नहीं पड़ती, उसकी कीमत के ${Math.round((o.ltv ?? 0) * 100)}% तक ओवरड्राफ़्ट मिलता है। ब्याज FD की दर से लगभग 1% ज़्यादा, सैंपल रेट लगभग ${rate(o.rate_max)} हर सौ पे सालाना। जिस बैंक में FD है, वहीं पूछिए।`,
        `A loan against an FD keeps the FD intact: an overdraft up to 90 percent of its value at about 1 percent above the FD rate (sample ${o.rate_max} per ₹100 a year). Ask the bank that holds the FD.`,
      );
    }
    case "personal": {
      const o = getOption("bank_unsecured");
      return line(
        `बैंक या NBFC के बिना गारंटी लोन में कुछ गिरवी नहीं रखना पड़ता, पर ब्याज ज़्यादा होता है, सैंपल रेट ${rate(o.rate_min)} से ${rate(o.rate_max)} हर सौ पे सालाना। समय पर चुकाने का अच्छा record या अच्छा CIBIL score हो तो मिलना आसान होता है।`,
        `A bank or NBFC unsecured loan needs no collateral but costs more: sample ${o.rate_min} to ${o.rate_max} per ₹100 a year. A good repayment record or CIBIL score makes it easier to get.`,
      );
    }
    case "cibil":
      return line(
        "CIBIL score 300 से 900 के बीच का नंबर है, जो बताता है कि आपने पहले loan समय पर चुकाए या नहीं। अच्छे score पर bank जल्दी और सस्ता loan देता है। साल में एक बार अपनी credit report मुफ़्त देख सकते हैं।",
        "A CIBIL score is a number from 300 to 900 that shows whether you repaid loans on time. A good score gets faster, cheaper loans. You can see your credit report free once a year.",
      );
    case "apr":
      return line(
        "सालाना लागत का मतलब है, हर ₹100 पर साल भर में कितना ब्याज और फ़ीस लगती है। रोज़, हफ़्ते या महीने की किस्त वाले हर loan को हम इसी से तौलते हैं, ताकि सही तुलना हो।",
        "Yearly cost means how much interest and fees you pay on every ₹100 over a year. We compare every loan this way, whatever its instalment schedule.",
      );
    default:
      return line("इसकी पक्की जानकारी अभी मेरे पास नहीं है, बैंक या सरकारी पोर्टल पर पूछ लीजिए।", "I don't have confirmed details on this; please ask a bank or the government portal.");
  }
}

/** Schemes lead to the schemes path; the rest to the new-loan questions. */
export const SCHEME_TOPICS: Topic[] = ["mudra", "svanidhi", "vishwakarma", "pmegp", "standup"];
