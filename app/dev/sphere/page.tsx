import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SphereLab } from "./SphereLab";

export const metadata: Metadata = {
  title: "Voice sphere (dev)",
  robots: { index: false, follow: false },
};

/** Dev page for the voice sphere (HANDOFF §8 step 6). Not linked from the app, and 404 in production. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <SphereLab />;
}
