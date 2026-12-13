"use client";

import { OfflineScreen } from "./ui/ErrorScreen";

import { useEffect, useState, useSyncExternalStore } from "react";
import { newSession, step } from "@/lib/dialogue";
import type { Door } from "@/lib/nlu";
import { CallView } from "./call/CallView";
import { BookIcon, CoinIcon, GovIcon, HistoryIcon, SparkIcon, VideoIcon } from "./Icons";
import { Demo } from "./screens/Demo";
import { DesktopHome } from "./screens/DesktopHome";
import { Home, type StarterAction } from "./screens/Home";
import { Saved } from "./screens/Saved";
import { Schemes } from "./screens/Schemes";
import { Welcome } from "./screens/Welcome";
import { TranscriptView } from "./transcript/TranscriptView";
import { Brand } from "./ui/Brand";
import { useConversation } from "./useConversation";
import { isStage } from "./stage";
import { loadVoiceManifest, prefetchSpeech } from "./voice/speaker";
import { warmRoutes } from "./voice/warm";
import { useChain } from "./voice/status";

type View = "welcome" | "home" | "schemes" | "call" | "transcript" | "demo" | "saved";

const WELCOME_KEY = "apna-credit:welcome-seen";
const noop = () => () => {};
const readSeen = () => sessionStorage.getItem(WELCOME_KEY) === "1";

/**
 * One page. Welcome once per tab, then Home. The call session lives in browser memory only.
 * Phone: a single column. Laptop (lg): a left rail plus the view.
 */
export function AppShell() {
  const conv = useConversation();
  const seen = useSyncExternalStore(noop, readSeen, () => null);
  const [chosen, setChosen] = useState<View | null>(null);
  const [callLive, setCallLive] = useState(false);
  const [since, setSince] = useState(0);
  // Stage mode turns English subtitles on by default, for non-Hindi judges (Phase 5.1 B).
  const [subtitles, setSubtitles] = useState(isStage);
  const [name, setName] = useState<string | undefined>();
  const [schemeFocus, setSchemeFocus] = useState<string | undefined>();

  const view: View | "boot" = chosen ?? (seen === null ? "boot" : seen ? "home" : "welcome");
  // Typing takes over when voice input is not possible (no mic, mic denied, no STT, two misses in a row).
  const fallback = callLive && conv.inputMode === "text" && conv.listened;
  const go = (v: View) => setChosen(v);
  const chain = useChain();
  const { setHandsFree } = conv;

  // Hands-free listening only on the call screen; the transcript view is tap to talk.
  useEffect(() => setHandsFree(view === "call" && callLive), [view, callLive, setHandsFree]);

  // Phase 5.1 A6: wake the voice routes and load the voice cache's manifest once Home shows.
  useEffect(() => {
    if (view !== "home") return;
    warmRoutes();
    void loadVoiceManifest();
  }, [view]);

  // Cache the Call start greeting's audio once the voice provider is known, so the first word is instant.
  useEffect(() => {
    if (view !== "home" || !chain.health) return;
    const greet = step(newSession(), { type: "start", consented: true, userName: name }).replies[0];
    if (greet) prefetchSpeech(greet.speak);
  }, [view, chain.health, name]);

  const startCall = (opts: { door?: Door; schemeId?: string } = {}) => {
    // Consent was taken on Welcome. The mic permission is asked here, on the first call tap.
    conv.startCall({ type: "start", consented: true, userName: name, ...opts });
    setCallLive(true);
    setSince(Date.now());
    go("call");
  };
  const stopCall = () => {
    conv.endCall();
    setCallLive(false);
  };
  const endCall = () => {
    stopCall();
    go(conv.items.length ? "transcript" : "home");
  };
  // Sakshi's goodbye ends the call and shows it written down.
  const { onFarewell } = conv;
  useEffect(() => onFarewell(endCall));
  const leaveWelcome = (next: View) => {
    sessionStorage.setItem(WELCOME_KEY, "1");
    go(next);
  };
  const openSchemes = (id?: string) => {
    setSchemeFocus(id);
    go("schemes");
  };
  const starter = (a: StarterAction) => {
    if (a === "naya" || a === "purana") startCall({ door: a });
    else if (a === "schemes") openSchemes();
    else go("demo");
  };
  const homeProps = {
    name,
    subtitles,
    onSubtitles: () => setSubtitles((s) => !s),
    onStarter: starter,
    onScheme: openSchemes,
    onCall: () => startCall(),
    onSaved: () => go("saved"),
  };

  const rail: { id: string; label: string; Icon: typeof SparkIcon; active: boolean; onClick: () => void }[] = [
    {
      id: "talk",
      label: "बातचीत",
      Icon: SparkIcon,
      active: view === "home" || view === "call" || view === "transcript",
      onClick: () => go(callLive ? "call" : conv.items.length ? "transcript" : "home"),
    },
    { id: "naya", label: "नया लोन", Icon: CoinIcon, active: false, onClick: () => startCall({ door: "naya" }) },
    { id: "purana", label: "पुराना लोन", Icon: HistoryIcon, active: false, onClick: () => startCall({ door: "purana" }) },
    { id: "schemes", label: "सरकारी योजनाएँ", Icon: GovIcon, active: view === "schemes", onClick: () => openSchemes() },
    { id: "demo", label: "डेमो वीडियो", Icon: VideoIcon, active: view === "demo", onClick: () => go("demo") },
    { id: "saved", label: "मेरे हिसाब", Icon: BookIcon, active: view === "saved", onClick: () => go("saved") },
  ];
  const showRail = view !== "welcome" && view !== "boot";

  return (
    <div className="flex h-dvh w-full justify-center lg:justify-start">
      <OfflineScreen />
      {showRail && (
        <aside className="hidden w-[272px] shrink-0 flex-col border-r border-line-2 bg-white px-4 py-[22px] lg:flex">
          <div className="px-2">
            <button type="button" onClick={() => go("home")} aria-label="होम">
              <Brand size={34} />
            </button>
          </div>
          <nav aria-label="मेन्यू" className="mt-[26px] flex flex-col gap-1 text-[17px]">
            {rail.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={r.onClick}
                aria-current={r.active ? "page" : undefined}
                className={`flex h-[46px] items-center gap-3 rounded-[14px] px-3 text-left ${r.active ? "bg-tint font-semibold text-primary" : "text-ink-2 hover:bg-tint-3"}`}
              >
                <r.Icon className="size-5" />
                {r.label}
              </button>
            ))}
          </nav>
          <p className="mt-auto px-1.5 text-[12px] leading-snug text-ink-3">अपना क्रेडिट लोन नहीं देता। सारे रेट सैंपल हैं, बैंक से पक्का करें।</p>
        </aside>
      )}

      <div
        className={`flex min-h-0 w-full flex-col overflow-hidden bg-bg md:my-6 md:h-[calc(100dvh-3rem)] md:max-w-[420px] md:rounded-[32px] md:border md:border-line md:shadow-[0_8px_40px_rgba(46,10,86,0.08)] ${
          view === "home" ? "lg:hidden" : "lg:mx-auto lg:max-w-[460px]"
        }`}
      >
        {view === "boot" && <div className="bg-app flex-1" />}
        {view === "welcome" && <Welcome onStart={() => leaveWelcome("home")} onDemo={() => leaveWelcome("demo")} />}
        {view === "home" && <Home {...homeProps} />}
        {view === "saved" && <Saved onBack={() => go("home")} />}
        {view === "schemes" && <Schemes initial={schemeFocus} onBack={() => go("home")} onAsk={(id) => startCall({ schemeId: id })} />}
        {view === "demo" && (
          <Demo
            onClose={(n) => {
              setName(n);
              go("home");
            }}
          />
        )}
        {view === "call" && (
          <CallView
            conv={conv}
            since={since}
            subtitles={subtitles}
            onSubtitles={() => setSubtitles((s) => !s)}
            fallback={fallback}
            onTranscript={() => go("transcript")}
            onEnd={endCall}
            onHome={() => {
              stopCall();
              go("home");
            }}
          />
        )}
        {view === "transcript" && (
          <TranscriptView
            conv={conv}
            callLive={callLive}
            fallback={fallback}
            subtitles={subtitles}
            onBack={() => go(callLive ? "call" : "home")}
            onOpenCall={() => go("call")}
            onEnd={endCall}
            onCallAgain={() => startCall()}
          />
        )}
      </div>

      {view === "home" && (
        <main className="hidden min-w-0 flex-1 lg:flex">
          <DesktopHome {...homeProps} />
        </main>
      )}
    </div>
  );
}
