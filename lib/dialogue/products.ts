// Product questions (Phase 4.1 A2.4): "मुद्रा loan के बारे में बताइए". Every answer is a reviewed text from
// data/explanations.json, built from the facts in data/schemes.json and data/options.json; nothing is
// generated.

import type { Topic } from "./answers";
import { EXPLAIN, type ExplainTopic } from "./offscript";
import { line, type Line } from "./templates.hi";

/**
 * Phase 5.3 0b: every spoken explanation comes from data/explanations.json, the same text the golden
 * answers use. At most 4 short sentences and 2 numbers, no tiers out loud (those stay on the card).
 */
const EXPLAIN_OF: Record<Topic, ExplainTopic> = {
  mudra: "mudra",
  svanidhi: "svanidhi",
  vishwakarma: "vishwakarma",
  pmegp: "pmegp",
  standup: "standup",
  gold: "gold",
  fd: "fd",
  personal: "personal",
  cibil: "cibil",
  apr: "apr",
};

export function productAnswer(t: Topic): Line {
  const e = EXPLAIN[EXPLAIN_OF[t]];
  return line(e.hi, e.en);
}

/** Schemes lead to the schemes path; the rest to the new-loan questions. */
export const SCHEME_TOPICS: Topic[] = ["mudra", "svanidhi", "vishwakarma", "pmegp", "standup"];
