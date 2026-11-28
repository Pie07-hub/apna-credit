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
import { SlotChips } from "./SlotChips";

export interface CardActions {
  /** True only for cards in the latest reply: older read-backs lose their buttons. */
  active: boolean;
  onYes: () => void;
  onChange: () => void;
  shareText: string;
}

/** One card from the machine, drawn from its engine props. */
export function CardView({ card, subtitles, actions, layout }: { card: Card; subtitles: boolean; actions: CardActions; layout: "chat" | "call" }) {
  switch (card.type) {
    case "consent":
      return null;
    case "slotChips":
      return <SlotChips card={card} subtitles={subtitles} />;
    case "readBack":
      return (
        <ReadBack card={card} subtitles={subtitles} active={actions.active} onYes={actions.onYes} onChange={actions.onChange} big={layout === "call"} />
      );
    case "cost":
      return <Cost result={card.result} subtitles={subtitles} variant={layout === "call" ? "hero" : "inline"} />;
    case "offer":
      return <Offer card={card} subtitles={subtitles} />;
    case "afford":
      return <Afford card={card} subtitles={subtitles} />;
    case "options":
      return <Options rank={card.rank} subtitles={subtitles} />;
    case "nextSteps":
      return <NextSteps option={card.option} subtitles={subtitles} shareText={actions.shareText} />;
    case "safety":
      return <Safety card={card} subtitles={subtitles} />;
    case "note":
      return <Note card={card} subtitles={subtitles} />;
  }
}
