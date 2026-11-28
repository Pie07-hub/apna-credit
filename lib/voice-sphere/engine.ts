/**
 * Copied verbatim from docs/design/voice-sphere/src/voice-sphere-engine.ts (HANDOFF §8 step 1). Do not rewrite the shader;
 * tune only TARGETS and the palette constants.
 *
 * Apna Credit · Voice Sphere engine (liquid glass, final look)
 *
 * Framework-free. One <canvas>, raw WebGL1, no libraries, no textures.
 * A glass sphere of flowing violet liquid with a soft glow and four voice states:
 *
 *   idle      slow 6s breath, calm flow
 *   listening a thin band of marigold light wraps the glass edge, the glow turns warm,
 *             both brighten with the mic level
 *   thinking  the liquid twists into a vortex; a marigold light circles just inside
 *             the glass edge (the loading cue)
 *   speaking  the liquid churns, the outline flexes like a water drop and the violet
 *             core pulses with the voice level
 *
 * Usage:
 *   const sphere = new VoiceSphereEngine(canvas, { state: 'idle' });
 *   if (!sphere.supported) showCssFallback();
 *   sphere.setState('listening');
 *   sphere.setAnalyser(micAnalyser);   // or sphere.setLevel(0..1), or nothing
 *   sphere.destroy();
 */

export type VoiceSphereState = 'idle' | 'listening' | 'speaking' | 'thinking';

export interface VoiceSphereOptions {
  state?: VoiceSphereState;
  /** Page colour behind the sphere (hex). Used to fake refraction at the glass rim. */
  background?: string;
  /** Cap on devicePixelRatio. 2 is sharp enough and keeps low-end Android phones cool. */
  maxDpr?: number;
  /** Force reduced motion. Defaults to the user's prefers-reduced-motion setting. */
  reducedMotion?: boolean;
  /** Multiplier applied to analyser RMS before it becomes the 0..1 level. */
  analyserGain?: number;
}

interface Params {
  flow: number;        // liquid flow speed
  wobble: number;      // base outline deformation
  wobbleLevel: number; // extra deformation per unit of voice level
  swirl: number;       // vortex twist (thinking)
  rot: number;         // vortex rotation speed, rad/s
}

const TARGETS: Record<VoiceSphereState, Params> = {
  idle:      { flow: 0.30, wobble: 0.010, wobbleLevel: 0.00, swirl: 0.0, rot: 0.0 },
  listening: { flow: 0.55, wobble: 0.016, wobbleLevel: 0.03, swirl: 0.0, rot: 0.0 },
  speaking:  { flow: 0.85, wobble: 0.020, wobbleLevel: 0.06, swirl: 0.0, rot: 0.0 },
  thinking:  { flow: 1.20, wobble: 0.008, wobbleLevel: 0.00, swirl: 1.0, rot: 0.9 },
};

const MIX: Record<VoiceSphereState, [number, number, number, number]> = {
  idle: [1, 0, 0, 0],
  listening: [0, 1, 0, 0],
  speaking: [0, 0, 1, 0],
  thinking: [0, 0, 0, 1],
};

const TAU = Math.PI * 2;
const PHASE_WRAP = 20 * Math.PI; // every time multiplier in the shader is a multiple of 0.1
const SMALL_BELOW = 64; // CSS px: below this the glow is kept tighter

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2  uRes;
uniform float uPhase;   // integrated liquid flow
uniform float uRot;     // integrated vortex rotation
uniform float uSpin;    // integrated angle of the thinking light
uniform float uLevel;   // smoothed voice level 0..1
uniform float uBreath;  // idle breathing, fraction of radius
uniform float uWobble;  // outline deformation
uniform float uSwirl;   // vortex twist 0..1
uniform float uSmall;   // 1 below 64 CSS px
uniform vec4  uMix;     // idle, listening, speaking, thinking weights
uniform vec3  uEnv;     // page colour behind the sphere

#define TAU 6.28318530718

const vec3 V_DEEP  = vec3(0.090, 0.024, 0.200);  // #170633
const vec3 V_DARK  = vec3(0.180, 0.039, 0.337);  // #2E0A56
const vec3 V_MID   = vec3(0.298, 0.165, 0.682);  // #4C2AAE
const vec3 V_BRAND = vec3(0.424, 0.275, 0.839);  // #6C46D6
const vec3 V_LITE  = vec3(0.557, 0.420, 0.910);  // #8E6BE8
const vec3 V_MIST  = vec3(0.788, 0.722, 0.973);  // #C9B8F8
const vec3 ORCHID  = vec3(0.820, 0.490, 0.910);  // #D17DE8
const vec3 GOLD    = vec3(0.969, 0.773, 0.353);  // #F7C55A
const vec3 GOLD_HI = vec3(1.000, 0.910, 0.680);  // #FFE8AD

const float R0 = 0.74;  // sphere radius; the canvas half-size is 1.0

mat2 rot2(float a) { float c = cos(a); float s = sin(a); return mat2(c, s, -s, c); }

void over(inout vec4 dst, vec3 c, float a) {
  a = clamp(a, 0.0, 1.0);
  dst.rgb = c * a + dst.rgb * (1.0 - a);
  dst.a = a + dst.a * (1.0 - a);
}

// Flowing liquid: 5-step sine domain warp mapped onto the violet palette.
vec3 liquid(vec2 uv, float t, float energy, float gold) {
  vec2 w = uv * 1.85;
  float ax = 0.62 + 0.30 * energy;
  float ay = 0.50 + 0.30 * energy;
  for (int i = 1; i < 6; i++) {
    float fi = float(i);
    w.x += ax / fi * sin(fi * w.y * 1.1 + t * 0.9 + 0.3 * fi);
    w.y += ay / fi * cos(fi * w.x * 1.0 - t * 0.7 + 1.7 * fi);
  }
  float a = 0.5 + 0.5 * sin(w.x * 1.2 + w.y * 0.8);
  float b = 0.5 + 0.5 * sin(w.y * 1.9 - w.x * 0.7 + t * 0.5);
  vec3 col = mix(V_DARK, V_MID, smoothstep(0.0, 0.45, a));
  col = mix(col, V_BRAND, smoothstep(0.30, 0.75, a));
  col = mix(col, V_LITE, smoothstep(0.70, 1.0, a) * 0.85);
  col = mix(col, V_MIST, pow(b, 7.0) * 0.6);
  col = mix(col, ORCHID, smoothstep(0.55, 1.0, b) * (1.0 - a) * 0.22);
  col = mix(col, GOLD, (1.0 - smoothstep(0.0, 0.04, abs(a - 0.88))) * gold);
  return col;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / (0.5 * uRes.y);
  float px = 2.0 / uRes.y;
  float r = length(p);
  float ang = atan(p.y, p.x);
  float lis = uMix.y;
  float spk = uMix.z;
  float thk = uMix.w;
  float L = uLevel;
  float voice = spk + lis;

  // Outline: low harmonics so it reads as a water drop, not a gear.
  float wob = uWobble * (0.55 * sin(3.0 * ang + uPhase * 1.3)
                       + 0.18 * sin(5.0 * ang - uPhase * 1.7)
                       + 0.35 * sin(2.0 * ang + uPhase * 0.9 + 1.0));
  float R = R0 * (1.0 + uBreath + wob + 0.045 * L * (spk + 0.6 * lis));

  vec4 outc = vec4(0.0);

  // ---- glow around the sphere (violet; warm marigold-white while listening)
  float d = max(r - R, 0.0);
  float edgeFade = 1.0 - smoothstep(0.82, 1.0, r);   // never reach the canvas edge
  vec3 haloCol = mix(V_BRAND, mix(GOLD, vec3(1.0), 0.3), lis);
  float haloAmt = 0.22 + 0.10 * spk + 0.14 * lis + 0.06 * thk + 0.45 * L * voice;
  over(outc, haloCol, exp(-d * (10.0 - 4.0 * L + 8.0 * uSmall)) * haloAmt
                      * smoothstep(R - 0.05, R + 0.02, r) * edgeFade);

  // ---- thinking: the light inside the glass spills a soft glow outside as it passes
  float daT = mod(ang + uSpin, TAU);   // angle behind the light's head (it moves clockwise)
  float dhT = min(daT, TAU - daT);     // angular distance to the head
  over(outc, GOLD, exp(-dhT * dhT * 6.0 - d * 14.0) * thk * 0.55
                   * smoothstep(R - 0.03, R + 0.01, r) * edgeFade);

  // ---- the glass sphere
  float aa = px * 1.25 / R;
  vec2 q = p / R;
  float rq = length(q);
  float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, rq);
  if (inside > 0.0) {
    float rqc = min(rq, 1.0);
    float z = sqrt(max(1.0 - rqc * rqc, 0.0));
    vec3 n = normalize(vec3(q, z + 0.0001));
    vec3 Ld = normalize(vec3(-0.45, 0.62, 0.72));
    vec2 qn = q / max(rq, 0.0001);

    // Lens mapping: the liquid compresses toward the rim like a real ball.
    vec2 uv = q / (0.52 + 0.48 * z);
    uv = rot2(uRot + uSwirl * 2.4 * (1.0 - rqc)) * uv;
    float energy = clamp(0.25 * lis + 0.45 * spk + 0.55 * thk + 0.7 * L, 0.0, 1.3);
    float gold = 0.08 + 0.22 * lis + 0.18 * thk + 0.10 * spk;
    vec3 col = liquid(uv, uPhase, energy, gold);

    // Volume light from the upper left, absorption at the lower rim.
    float diff = clamp(dot(n, Ld), 0.0, 1.0);
    col *= 0.58 + 0.62 * diff;
    float away = smoothstep(-0.3, 0.9, -dot(qn, vec2(-0.6, 0.8)));
    col = mix(col, V_DEEP, smoothstep(0.45, 1.0, rqc) * away * 0.5);

    // Caustic: light focused through the ball, lower right.
    vec2 cq = rot2(0.6) * (q - vec2(0.26, -0.52));
    cq *= vec2(1.4, 2.8);
    float caustic = exp(-dot(cq, cq) * 2.6);
    col += caustic * mix(V_MIST, GOLD_HI, 0.45 * lis + 0.25 * thk) * (0.32 + 0.25 * L);

    // Voice glow from the core.
    col += V_LITE * (0.12 * spk + 0.35 * L * spk) * z * z;

    // Glass: refracted page colour at the rim and a faint chromatic fringe.
    float fres = pow(1.0 - z, 2.4);
    col = mix(col, mix(uEnv, vec3(1.0), 0.25), fres * 0.50);
    vec3 iri = 0.5 + 0.5 * cos(TAU * (ang / TAU + vec3(0.0, 0.33, 0.67)) + uPhase * 0.5);
    col += (iri - 0.5) * pow(1.0 - z, 3.0) * 0.22;

    // Listening: a thin band of warm light wraps the glass edge, brighter with the voice.
    float rimIn = smoothstep(0.74, 0.985, rqc);
    col = mix(col, mix(GOLD, GOLD_HI, 0.45), rimIn * rimIn * lis * (0.40 + 0.50 * L));

    // Thinking: a marigold light circles just inside the glass edge.
    float trail = max(exp(-daT * 1.3) * smoothstep(0.0, 0.18, daT), exp(-dhT * dhT * 40.0));
    float lane = smoothstep(0.76, 0.88, rqc) * (1.0 - smoothstep(0.95, 0.99, rqc));
    col = mix(col, mix(GOLD, GOLD_HI, exp(-dhT * 6.0)), trail * lane * thk);

    // Soft lavender core for depth; pulses with the voice while speaking.
    col += V_MIST * pow(z, 5.0) * (0.06 + 0.10 * spk + 0.25 * L * spk);

    // Rim lights (upper left, lower right), specular and gloss high on the upper-left shoulder.
    float band = smoothstep(0.78, 0.96, rq) * (1.0 - smoothstep(0.985, 1.02, rq));
    float tl = pow(max(dot(qn, vec2(-0.6, 0.8)), 0.0), 2.5);
    float br = pow(max(dot(qn, vec2(0.7071, -0.7071)), 0.0), 3.0);
    col += band * (tl * 0.55 + br * 0.28);
    vec3 H = normalize(vec3(-0.46, 0.58, 0.67));
    float nh = max(dot(n, H), 0.0);
    col += pow(nh, 140.0) * 1.1 + pow(nh, 18.0) * 0.08;
    vec2 hq = rot2(-0.64) * (q - vec2(-0.40, 0.56));
    float gloss = 1.0 - smoothstep(0.0, 0.34, length(hq * vec2(1.0, 2.9)));
    col = mix(col, vec3(1.0), gloss * 0.24);

    // Thin dark edge for definition (not where the light hits).
    col = mix(col, V_DARK, smoothstep(0.93, 1.0, rq) * 0.28 * (1.0 - tl));

    over(outc, clamp(col, 0.0, 1.0), inside);
  }

  gl_FragColor = outc;
}
`;

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0.93, 0.91, 0.98];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Speech-like envelope for when no real audio level is available (e.g. browser TTS). */
export function syntheticSpeech(t: number): number {
  const syllable = 0.5 + 0.5 * Math.sin(t * TAU * 3.7 + 1.4 * Math.sin(t * 1.3));
  const word = 0.5 + 0.5 * Math.sin(t * TAU * 0.9 + 0.7 * Math.sin(t * 0.5));
  const phrase = smoothstep(-0.2, 0.5, Math.sin(t * 0.83) + 0.5 * Math.sin(t * 2.1 + 1.0));
  return Math.min(1, phrase * (0.18 + 0.55 * syllable * syllable * (0.5 + 0.5 * word)) + 0.04);
}

export class VoiceSphereEngine {
  readonly supported: boolean;

  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private buf: WebGLBuffer | null = null;
  private u: Record<string, WebGLUniformLocation | null> = {};

  private state: VoiceSphereState;
  private cur: Params;
  private mix: [number, number, number, number];
  private env: [number, number, number];
  private maxDpr: number;
  private reduced: boolean;
  private gain: number;
  private small = false;

  private level = 0;
  private manualLevel: number | null = null;
  private analyser: AnalyserNode | null = null;
  private timeData: Uint8Array | null = null;

  private phase = 0;
  private rotA = 0;
  private spin = 0;
  private breath = 0;
  private t0 = performance.now();
  private last = performance.now();

  private raf = 0;
  private visible = true;
  private onScreen = true;
  private destroyed = false;
  private io: IntersectionObserver | null = null;
  private ro: ResizeObserver | null = null;
  private mq: MediaQueryList | null = null;

  constructor(canvas: HTMLCanvasElement, opts: VoiceSphereOptions = {}) {
    this.canvas = canvas;
    this.state = opts.state ?? 'idle';
    this.cur = { ...TARGETS[this.state] };
    this.mix = [...MIX[this.state]] as [number, number, number, number];
    this.env = hexToRgb(opts.background ?? '#EEE9FB');
    this.maxDpr = opts.maxDpr ?? 2;
    this.gain = opts.analyserGain ?? 1;

    this.mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.reduced = opts.reducedMotion ?? !!this.mq?.matches;

    this.supported = this.initGL();
    if (!this.supported) return;

    canvas.addEventListener('webglcontextlost', this.onLost, false);
    canvas.addEventListener('webglcontextrestored', this.onRestored, false);
    document.addEventListener('visibilitychange', this.onVisibility);
    if (opts.reducedMotion === undefined) this.mq?.addEventListener?.('change', this.onMotionPref);

    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas);
    }
    if (typeof IntersectionObserver !== 'undefined') {
      this.io = new IntersectionObserver((entries) => {
        this.onScreen = entries.some((e) => e.isIntersecting);
        this.kick();
      });
      this.io.observe(canvas);
    }
    this.resize();
    this.kick();
  }

  // ---------------------------------------------------------------- public API

  setState(state: VoiceSphereState): void {
    if (state === this.state || !TARGETS[state]) return;
    this.state = state;
    if (this.reduced) this.snapToTarget();
    this.kick();
  }

  getState(): VoiceSphereState {
    return this.state;
  }

  /** Drive the level yourself (0..1). Pass null to go back to the analyser or the automatic level. */
  setLevel(level: number | null): void {
    this.manualLevel = level === null ? null : Math.min(1, Math.max(0, level));
  }

  /** Mic analyser while listening, TTS analyser while speaking. null = automatic level. */
  setAnalyser(analyser: AnalyserNode | null): void {
    this.analyser = analyser;
    this.timeData = analyser ? new Uint8Array(analyser.fftSize) : null;
  }

  setBackground(hex: string): void {
    this.env = hexToRgb(hex);
    if (this.reduced) this.draw();
    this.kick();
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    if (reduced) this.snapToTarget();
    this.kick();
  }

  destroy(): void {
    this.destroyed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.io?.disconnect();
    this.ro?.disconnect();
    this.mq?.removeEventListener?.('change', this.onMotionPref);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    const gl = this.gl;
    if (gl) {
      if (this.buf) gl.deleteBuffer(this.buf);
      if (this.prog) gl.deleteProgram(this.prog);
    }
    this.gl = null;
  }

  // ---------------------------------------------------------------- GL setup

  private initGL(): boolean {
    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    }) as WebGLRenderingContext | null;
    if (!gl) return false;
    this.gl = gl;
    return this.initResources();
  }

  private initResources(): boolean {
    const gl = this.gl;
    if (!gl) return false;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('[VoiceSphere] shader error:', gl.getShaderInfoLog(s));
        gl.deleteShader(s);
        return null;
      }
      return s;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    const prog = gl.createProgram();
    if (!prog) return false;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[VoiceSphere] link error:', gl.getProgramInfoLog(prog));
      return false;
    }
    this.prog = prog;
    gl.useProgram(prog);

    this.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const names = [
      'uRes', 'uPhase', 'uRot', 'uSpin', 'uLevel', 'uBreath', 'uWobble', 'uSwirl', 'uSmall', 'uMix', 'uEnv',
    ];
    this.u = {};
    for (const n of names) this.u[n] = gl.getUniformLocation(prog, n);
    gl.clearColor(0, 0, 0, 0);
    return true;
  }

  // ---------------------------------------------------------------- loop

  private kick(): void {
    if (this.destroyed || !this.gl || this.raf) return;
    if (!this.visible || !this.onScreen) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number): void => {
    this.raf = 0;
    if (this.destroyed || !this.gl) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (!this.reduced) this.update(dt, (now - this.t0) / 1000);
    this.draw();
    // Reduced motion renders one still frame per change; otherwise keep looping while visible.
    if (!this.reduced && this.visible && this.onScreen) this.raf = requestAnimationFrame(this.frame);
  };

  private update(dt: number, t: number): void {
    const target = TARGETS[this.state];
    const k = 1 - Math.exp(-dt * 4.5); // ~250 ms to settle
    (Object.keys(target) as (keyof Params)[]).forEach((key) => {
      this.cur[key] += (target[key] - this.cur[key]) * k;
    });
    const m = MIX[this.state];
    for (let i = 0; i < 4; i++) this.mix[i] += (m[i] - this.mix[i]) * k;

    const raw = this.rawLevel(t);
    const rate = raw > this.level ? 22 : 6; // fast attack, soft release
    this.level += (raw - this.level) * (1 - Math.exp(-dt * rate));

    this.phase = (this.phase + dt * this.cur.flow * (1 + 0.8 * this.level)) % PHASE_WRAP;
    this.rotA = (this.rotA + dt * this.cur.rot) % TAU;
    this.spin = (this.spin + dt * 5.2) % TAU; // ~1.2 s per turn
    this.breath = 0.014 * Math.sin((t * TAU) / 6) * (0.4 + 0.6 * this.mix[0]);
  }

  private rawLevel(t: number): number {
    if (this.manualLevel !== null) return this.manualLevel;
    if (this.analyser && this.timeData) {
      this.analyser.getByteTimeDomainData(
        this.timeData as Parameters<AnalyserNode['getByteTimeDomainData']>[0],
      );
      let sum = 0;
      for (let i = 0; i < this.timeData.length; i++) {
        const v = (this.timeData[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / this.timeData.length) * this.gain;
      return Math.min(1, Math.max(0, (rms - 0.012) * 5.5));
    }
    if (this.state === 'speaking') return syntheticSpeech(t);
    if (this.state === 'listening') return 0.08 + 0.05 * Math.sin(t * 2.1);
    return 0;
  }

  private snapToTarget(): void {
    this.cur = { ...TARGETS[this.state] };
    this.mix = [...MIX[this.state]] as [number, number, number, number];
    this.level = 0;
    this.breath = 0;
  }

  private draw(): void {
    const gl = this.gl;
    if (!gl || gl.isContextLost()) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const u = this.u;
    const L = this.reduced ? 0 : this.level;
    gl.uniform2f(u.uRes, w, h);
    gl.uniform1f(u.uPhase, this.reduced ? 2.0 : this.phase);
    gl.uniform1f(u.uRot, this.rotA);
    gl.uniform1f(u.uSpin, this.reduced ? 1.2 : this.spin);
    gl.uniform1f(u.uLevel, L);
    gl.uniform1f(u.uBreath, this.breath);
    gl.uniform1f(u.uWobble, this.reduced ? 0 : this.cur.wobble + this.cur.wobbleLevel * L);
    gl.uniform1f(u.uSwirl, this.cur.swirl);
    gl.uniform1f(u.uSmall, this.small ? 1 : 0);
    gl.uniform4f(u.uMix, this.mix[0], this.mix[1], this.mix[2], this.mix[3]);
    gl.uniform3f(u.uEnv, this.env[0], this.env[1], this.env[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private resize(): void {
    const dpr = Math.min(this.maxDpr, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    const cssW = this.canvas.clientWidth || this.canvas.width;
    const cssH = this.canvas.clientHeight || this.canvas.height;
    this.small = Math.min(cssW, cssH) < SMALL_BELOW;
    const size = Math.max(16, Math.round(Math.min(cssW, cssH) * dpr));
    if (this.canvas.width !== size || this.canvas.height !== size) {
      this.canvas.width = size;
      this.canvas.height = size;
    }
    if (this.reduced) this.draw();
    this.kick();
  }

  // ---------------------------------------------------------------- events

  private onVisibility = (): void => {
    this.visible = document.visibilityState !== 'hidden';
    this.kick();
  };

  private onMotionPref = (e: MediaQueryListEvent): void => {
    this.setReducedMotion(e.matches);
  };

  private onLost = (e: Event): void => {
    e.preventDefault();
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  };

  private onRestored = (): void => {
    if (this.initResources()) this.kick();
  };
}
