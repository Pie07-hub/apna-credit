// Small inline icons drawn from docs/design. No icon library, to keep the bundle light on 2G.

import type { SchemeIcon } from "@/lib/schemes";

type P = { className?: string; strokeWidth?: number };

const S = ({ className, children, strokeWidth = 2, fill = "none" }: P & { children: React.ReactNode; fill?: string }) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    aria-hidden
    fill={fill}
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

export const PhoneIcon = (p: P) => (
  <S {...p}>
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
  </S>
);
export const EndCallIcon = (p: P) => (
  <S {...p}>
    <path d="M3 14.5c5-4.6 13-4.6 18 0l-2.2 2.4-3.3-1.4v-2.6a10.5 10.5 0 0 0-7 0v2.6L5.2 16.9z" />
  </S>
);
export const TranscriptIcon = (p: P) => (
  <S {...p}>
    <path d="M4 5h16v11H9l-5 4z" />
    <path d="M8 9h8M8 12h5" />
  </S>
);
export const MicIcon = (p: P) => (
  <S {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </S>
);
export const MuteIcon = (p: P) => (
  <S {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16" />
  </S>
);
export const BackIcon = (p: P) => (
  <S {...p}>
    <path d="M15 6l-6 6 6 6" />
  </S>
);
export const SendIcon = (p: P) => (
  <S {...p}>
    <path d="M4 12l16-8-6 16-2.5-6.5z" />
  </S>
);
export const ShieldIcon = (p: P) => (
  <S {...p}>
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
  </S>
);
export const ShieldAlertIcon = (p: P) => (
  <S {...p}>
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
    <path d="M12 9v4M12 16h.01" />
  </S>
);
export const ShieldCheckIcon = (p: P) => (
  <S {...p}>
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
    <path d="M9 12l2 2 4-4" />
  </S>
);
export const CheckIcon = (p: P) => (
  <S {...p}>
    <path d="M5 12l4 4 10-10" />
  </S>
);
export const ExternalIcon = (p: P) => (
  <S {...p}>
    <path d="M7 17L17 7M9 7h8v8" />
  </S>
);
export const ShareIcon = (p: P) => (
  <S {...p}>
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
    <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
  </S>
);
export const CopyIcon = (p: P) => (
  <S {...p}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V5a1 1 0 0 1 1-1h9" />
  </S>
);
export const CoinIcon = (p: P) => (
  <S {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 8h5M9.5 10.5h5M11 8c2.5 0 2.5 5 0 5h-1.5l4 3.5" />
  </S>
);
export const HistoryIcon = (p: P) => (
  <S {...p}>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
    <path d="M3.5 4.5V9H8" />
    <path d="M12 8v4l3 2" />
  </S>
);
export const GovIcon = (p: P) => (
  <S {...p}>
    <path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
  </S>
);
export const VideoIcon = (p: P) => (
  <S {...p}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="M10.5 9.5l4 2.5-4 2.5z" fill="currentColor" />
  </S>
);
export const SparkIcon = (p: P) => (
  <S {...p}>
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
  </S>
);
export const BookIcon = (p: P) => (
  <S {...p}>
    <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" />
    <path d="M9 8h6M9 11h4" />
  </S>
);
export const TrendIcon = (p: P) => (
  <S {...p}>
    <path d="M4 17l6-6 4 4 6-7" />
    <path d="M15 8h5v5" />
  </S>
);
export const RupeeIcon = (p: P) => (
  <S {...p}>
    <path d="M12 2v20M17 6.5c0-1.9-2.2-3-5-3s-5 1.1-5 3 2 2.7 5 3.3 5 1.4 5 3.4-2.2 3.3-5 3.3-5-1.3-5-3.3" />
  </S>
);
export const PlayIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
    <path d="M8 5l11 7-11 7z" />
  </svg>
);
export const PauseIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </svg>
);
export const NextIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
    <path d="M5 5l10 7-10 7z" />
    <rect x="16" y="5" width="3" height="14" rx="1" />
  </svg>
);
export const StarIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
    <path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z" />
  </svg>
);
export const BarsIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
    <rect x="4" y="10" width="3" height="10" rx="1" />
    <rect x="10.5" y="6" width="3" height="14" rx="1" />
    <rect x="17" y="3" width="3" height="17" rx="1" />
  </svg>
);

const SCHEME_PATHS: Record<SchemeIcon, string[]> = {
  shop: ["M4 9l1.6-5h12.8L20 9M4 9h16v1.2a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0 2.7 2.7 0 0 1-5.3 0z", "M5.5 12.5V20h13v-7.5"],
  cart: [
    "M3 4h2l2.4 10.2a1.5 1.5 0 0 0 1.5 1.2h8.2a1.5 1.5 0 0 0 1.5-1.1L20 8H6",
    "M7.6 19.5a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M15.6 19.5a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0",
  ],
  tools: ["M14 6l4 4M12.5 7.5l-8 8a1.8 1.8 0 0 0 2.5 2.5l8-8", "M13 4.5l3-1.5 5 5-1.5 3z"],
  sprout: ["M12 20v-8", "M12 12c0-4 3-6 7-6 0 4-3 6-7 6zM12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5z"],
  flag: ["M5 21V4", "M5 4h12l-2 4 2 4H5"],
  shield: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", "M9 12l2 2 4-4"],
  cap: ["M2 9l10-5 10 5-10 5z", "M6 11v5c3 2 9 2 12 0v-5M22 9v6"],
  house: ["M3 11l9-7 9 7", "M5 10v10h14V10M10 20v-6h4v6"],
};

export function SchemeGlyph({ icon, className }: { icon: SchemeIcon; className?: string }) {
  const [a, b] = SCHEME_PATHS[icon] ?? SCHEME_PATHS.shop;
  return (
    <S className={className}>
      <path d={a} />
      <path d={b} />
    </S>
  );
}
