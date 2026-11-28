import type { Metadata } from "next";
import { SphereLab } from "./SphereLab";

export const metadata: Metadata = {
  title: "Voice sphere (dev)",
  robots: { index: false, follow: false },
};

/** Dev page for the voice sphere (HANDOFF §8 step 6). Not linked from the app. */
export default function Page() {
  return <SphereLab />;
}
