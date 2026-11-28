# Apna Credit · Voice Sphere: final look (liquid glass)

**This is the only version to build.** It replaces every earlier sphere (the CSS sphere in DESIGN_V3_NOTES §3, and the v4 / v4.1 versions with the ₹ and rings). Where anything else disagrees, this folder wins.

The sphere is a glass ball of flowing violet liquid with a soft glow. **No ₹ inside it and no rings around it.** The ₹ stays in the app logo only.

Read in this order:
1. `Voice-Sphere-Reference.pdf`: every reference image, the spec and the build prompt in one file.
2. `animation/voice-sphere-in-app.mp4` and `animation/voice-sphere-call-loop.mp4`: how it moves.
3. This file and `src/`: the code to drop in.

---

## 1. What's in this folder

| Path | What it is |
|---|---|
| `src/voice-sphere-engine.ts` | The sphere itself. Framework-free WebGL engine, no libraries, no textures. **Source of truth for the look.** |
| `src/VoiceSphere.tsx` | React client component wrapping the engine. Drop-in replacement for the old `VoiceSphere`. |
| `src/audio.ts` | Two helpers that turn the mic stream or the TTS `<audio>` element into an `AnalyserNode`. |
| `voice-sphere-demo.html` | Live demo. Open it in a browser: all four states, every size, the call screen. Reference only, never serve it from the app. |
| `Voice-Sphere-Reference.pdf` | 10-page visual reference and spec. |
| `reference/*.png` | The same reference pages as images. |
| `animation/*.mp4`, `animation/*.webm` | Recorded animations: the full call loop, each state on its own, the in-app call screen, and a transparent loop. |

The images and videos are references. If a rendering differs slightly from them, the code in `src/` is right.

---

## 2. The four states

| State | Word in the call bar | What moves | Driven by |
|---|---|---|---|
| `idle` | (none) | Slow 6 s breath (±1.4%), calm liquid flow, soft violet glow | Nothing |
| `listening` | सुन रहा है… | A thin band of marigold light wraps the glass edge and the glow turns warm; both brighten as the user speaks louder | Mic analyser |
| `thinking` | सोच रहा है… | The liquid twists into a vortex; a marigold light circles just inside the glass edge, clockwise, about 1.2 s per turn, and spills a soft glow outside as it passes. This is the loading state. | Nothing |
| `speaking` | बोल रहा है… | The liquid churns faster, the outline flexes like a water drop, the violet core and glow pulse with each syllable | TTS analyser, or a built-in speech rhythm for browser voice |

State changes blend smoothly in about 250 ms. Never remount the component to change state.

---

## 3. Component API

```tsx
import { VoiceSphere } from '@/components/VoiceSphere';

<VoiceSphere state="listening" size={170} analyser={micAnalyser} />
```

| Prop | Type | Default | Notes |
|---|---|---|---|
| `state` | `'idle' \| 'listening' \| 'thinking' \| 'speaking'` | `'idle'` | Animates on change. |
| `size` | `number` (CSS px) | `150` | Full square box. The sphere is 74% of it; the rest is its glow. Leave that space; don't clip it. |
| `analyser` | `AnalyserNode \| null` | `null` | Mic analyser while listening, TTS analyser while speaking. |
| `level` | `number \| null` (0..1) | `null` | Manual level. Overrides `analyser`. |
| `background` | hex string | `#EEE9FB` | Colour right behind the sphere; tints the glass rim. Use `#FFFFFF` inside the white call bar. |
| `label` | `string` | Hindi state word | Accessible name. Pass `''` when a visible state word sits next to it. |
| `className`, `style` | | | Passed to the wrapper `div`. |

With no `analyser` and no `level`: speaking uses a built-in speech rhythm (right for browser `speechSynthesis`), listening shows a calm gold edge, idle and thinking need no level.

Engine methods (non-React): `setState`, `setLevel`, `setAnalyser`, `setBackground`, `setReducedMotion`, `getState`, `destroy`, and `supported` (false → render the CSS fallback).

---

## 4. Sizes

| Where | Size (px) | `background` |
|---|---|---|
| Call bar / call header | 48 | `#FFFFFF` |
| Home, beside the greeting | 84 | page colour |
| Laptop | 120 | page colour |
| Welcome | 150 | page colour |
| Call view | 170 | page colour |

Below 64 px the glow is automatically kept tighter so the sphere reads clearly.

---

## 5. Wiring it to the call

| App moment | `state` | Level source |
|---|---|---|
| Before the call, after it ends, typing mode with nothing pending | `idle` | none |
| Mic open (push to talk held, or STT listening) | `listening` | `createMicAnalyser(stream)`. Pass the stream already used for STT so there is no second permission prompt. |
| Waiting for the engine, LLM or the first TTS audio | `thinking` | none |
| Agent audio playing | `speaking` | ElevenLabs or Sarvam audio through one `<audio>` element: `createPlaybackAnalyser(audio)`, created **once per call** (browsers allow one source per element). Browser `speechSynthesis`: leave `analyser` empty. |
| User taps mic while it speaks (interrupt) | `listening` | switch `analyser` to the mic |

TTS audio must be same-origin (blob: URLs are fine) or use `crossOrigin="anonymous"`, otherwise the analyser reads silence and the sphere stays calm.

Keep the state word (सुन रहा है… / सोच रहा है… / बोल रहा है…) visible next to the sphere at all times. Gold means listening and violet means speaking, and the word confirms it.

---

## 6. Visual spec (to tune or recreate)

Everything is one fragment shader drawn on a transparent canvas. Back to front:

1. **Glow**: soft halo outside the sphere. Violet; marigold-white while listening; grows with voice level; fades to zero before the canvas edge.
2. **Thinking spill**: a soft marigold glow outside the edge that follows the thinking light.
3. **Sphere** (radius 74% of the half-size), its outline gently deformed by low harmonics (2, 3, 5) so it moves like a water drop:
   - **Liquid**: 5-step sine domain warp mapped deep violet → brand violet → lavender, with silk highlights, a faint orchid veil and rare thin marigold filaments.
   - **Lens mapping**: the pattern compresses toward the rim, so it reads as a ball, not a disc.
   - **Vortex** (thinking): pattern twisted more at the centre and rotating.
   - **Light**: from the upper left. Absorption darkens the lower rim. A caustic glows lower right.
   - **Core**: a soft lavender glow in the middle for depth; pulses while speaking.
   - **Glass**: Fresnel blend to the page colour at the rim, a faint chromatic fringe, rim lights at the upper left and lower right, a sharp specular and a gloss sheet high on the upper-left shoulder, a thin dark edge where the light doesn't hit.
   - **Listening band**: thin marigold light along the inner edge.
   - **Thinking light**: marigold light with a fading tail in a lane just inside the edge.

**Palette**

| Token | Hex | Use |
|---|---|---|
| deep | `#170633` | absorption at the lower rim |
| dark | `#2E0A56` | liquid base, edge line |
| mid | `#4C2AAE` | liquid |
| brand | `#6C46D6` | liquid, glow |
| lite | `#8E6BE8` | liquid highlights, speaking core |
| mist | `#C9B8F8` | silk highlights, caustic, core |
| orchid | `#D17DE8` | faint veil |
| marigold | `#F7C55A` | listening band, thinking light, filaments |
| marigold hi | `#FFE8AD` | head of the thinking light, caustic while listening |
| page | `#EEE9FB` | default background behind the sphere |

**Per-state targets** (`TARGETS` in the engine)

| State | Flow speed | Outline wobble (+ per unit of level) | Vortex | Vortex rotation |
|---|---|---|---|---|
| idle | 0.30 | 0.010 | 0 | 0 |
| listening | 0.55 | 0.016 (+0.03) | 0 | 0 |
| speaking | 0.85 | 0.020 (+0.06) | 0 | 0 |
| thinking | 1.20 | 0.008 | 1 | 0.9 rad/s |

**Timing**: state blend uses exponential easing at 4.5/s (about 250 ms to settle). Breath: 6 s cycle. Thinking light: 5.2 rad/s (about 1.2 s per turn). Voice level: fast attack (22/s), soft release (6/s). Flow speeds up by up to 80% with level.

---

## 7. Performance and safety rules

- **Each sphere is one WebGL context.** Browsers cap them at about 16. Keep at most 3 mounted, and unmount the Home sphere when the call view opens.
- Pixel ratio is capped at 2. The loop pauses when the sphere is off-screen or the tab is hidden.
- `prefers-reduced-motion`: one still frame per state, colours only.
- No WebGL, or the shader fails to compile: `supported === false` and the component renders a static CSS sphere with a state-coloured glow.
- WebGL context loss (common on low-end Android) is handled; the sphere restores itself.
- Client component only. The engine starts in `useEffect`, so SSR is safe.
- **Do not** rewrite the shader in CSS or a library, add the ₹ or rings back, or crop the glow. Tune only through `TARGETS` and the palette constants.

---

## 8. Paste into Claude Code

From the repo root first:

```
unzip -o ~/Downloads/apna-credit-voice-sphere-FINAL.zip
```

That creates `docs/design/voice-sphere/` with everything in this folder. Then paste:

> VOICE SPHERE, FINAL LOOK (liquid glass, no ₹, no rings). Follow the standing rules. Read `docs/design/voice-sphere/HANDOFF.md` and `Voice-Sphere-Reference.pdf` first; they override DESIGN_V3_NOTES §3 and any earlier sphere notes. Do only this, then stop.
> 1. Copy `docs/design/voice-sphere/src/voice-sphere-engine.ts` to `lib/voice-sphere/engine.ts` and `src/audio.ts` to `lib/voice-sphere/audio.ts`. Replace the existing `VoiceSphere` component with `src/VoiceSphere.tsx`, keeping its current file path and export so every usage keeps working. Fix the one import path if the repo layout needs it. Do not rewrite the shader.
> 2. Keep every current size: Welcome 150, Home 84, call view 170, call bar 48 (`background="#FFFFFF"`, `label=""`), laptop 120. Remove the old sphere CSS, keyframes, ₹ glyph and rings.
> 3. Drive `state` from the call state (idle, listening, thinking, speaking) using the table in HANDOFF.md §5. Never remount the sphere on a state change.
> 4. Voice level: if the voice layer exists, pass the mic analyser while listening and the TTS audio analyser while speaking, using `lib/voice-sphere/audio.ts`. If Phase 3 voice is not built yet, leave `analyser` empty and add a TODO; the sphere animates on its own.
> 5. Keep at most one large sphere mounted at a time (unmount Home's when the call view opens).
> 6. Add a dev-only page `/dev/sphere` showing the four states at 170 and 48, not linked from the app.
>
> Acceptance: `npm test` green, `tsc` clean, no console errors. Screenshots of `/dev/sphere`, Welcome and the call view match `docs/design/voice-sphere/reference/`. With reduced motion on, the sphere is still. With WebGL off (`--disable-webgl`), the CSS fallback shows. Commit "feat: voice sphere final look" in small steps, push to origin main, no force push. Report with screenshots, then stop.
