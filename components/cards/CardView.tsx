"use client";

import type { Card } from "@/lib/dialogue";
import { Afford } from "./Afford";
import { Cost } from "./Cost";
import { NextSteps } from "./NextSteps";
import { Note } from "./Note";
import { Offer } from "./Offer";
import { Options } from "./Options";
import { ReadBack } from "./ReadBack";
import { Safety } from "./Safety";

export interface CardActions {
  /** True only for cards in the latest reply: older read-backs lose their buttons. */
  active: boolean;
  onYes: () => void;
  onChange: () => void;
  shareText: string;
}

/** One card from the machine, drawn from its engine props. Consent and slot chips are not shown (design v4). */
export function CardView({ card, subtitles, actions }: { card: Card; subtitles: boolean; actions: CardActions }) {
  switch (card.type) {
    case "consent":
    case "slotChips":
      return null;
    case "readBack":
      return <ReadBack card={card} subtitles={subtitles} active={actions.active} onYes={actions.onYes} onChange={actions.onChange} />;
    case "cost":
      return <Cost result={card.result} subtitles={subtitles} />;
    case "offer":
      return <Offer card={card} subtitles={subtitles} />;
    case "afford":
      return <Afford card={card} subtitles={subtitles} />;
    case "options":
      return <Options card={card} subtitles={subtitles} />;
    case "nextSteps":
      return <NextSteps option={card.option} schemeId={card.schemeId} subtitles={subtitles} shareText={actions.shareText} />;
    case "safety":
      return <Safety kind={card.kind} subtitles={subtitles} />;
    case "note":
      return <Note card={card} subtitles={subtitles} />;
  }
}

/** Cards that carry no visual weight in v4. */
export const isVisible = (c: Card) => c.type !== "consent" && c.type !== "slotChips";
