// Typed access to data/schemes.json: government loan schemes, paraphrased from official sources.
// Facts only. The app never promises eligibility: "बैंक या पोर्टल पर पात्रता पूछिए".

import raw from "../../data/schemes.json";

export type SchemeIcon = "shop" | "cart" | "tools" | "sprout" | "flag" | "shield" | "cap" | "house";

export interface SchemeTier {
  label_hi: string;
  amount_hi: string;
  note_hi?: string;
}

export interface Scheme {
  id: string;
  name_hi: string;
  name_en: string;
  for_hi: string;
  icon: SchemeIcon;
  line_hi: string;
  tiers: SchemeTier[];
  facts_hi: string[];
  apply_hi: string;
  portal_url: string;
  apply_url?: string;
  sources: string[];
}

interface SchemesFile {
  last_checked: string;
  disclaimer_hi: string;
  note_en: string;
  schemes: Scheme[];
}

const data = raw as SchemesFile;

export const SCHEMES: Scheme[] = data.schemes;
export const SCHEMES_LAST_CHECKED = data.last_checked;
export const SCHEMES_DISCLAIMER_HI = data.disclaimer_hi;

export function getScheme(id: string | undefined): Scheme | undefined {
  return id ? SCHEMES.find((s) => s.id === id) : undefined;
}

/** Schemes for a shop, a cart or a trade. Asking about one of these starts Door 1 for business. */
const BUSINESS = new Set(["pm_mudra", "pm_svanidhi", "pm_vishwakarma", "pmegp", "stand_up_india", "cgtmse"]);

export function isBusinessScheme(id: string): boolean {
  return BUSINESS.has(id);
}
