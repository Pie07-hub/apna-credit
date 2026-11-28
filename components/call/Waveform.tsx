/** The listening waveform under the sphere. Static bars from the design; they pulse only without reduced motion. */
const HS = [6, 10, 14, 9, 18, 24, 16, 12, 20, 26, 22, 14, 10, 18, 24, 20, 12, 8, 16, 22, 26, 18, 12, 9, 14, 20, 16, 10, 7, 12, 9, 6, 8, 5];

export function Waveform({ active }: { active: boolean }) {
  return (
    <div aria-hidden className="flex h-[26px] items-center gap-[3px]">
      {HS.map((h, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-[2px] ${i > 7 && i < 26 ? "bg-primary" : "bg-[#B9A6EE]"} ${
            active ? "motion-safe:animate-[wave_1.1s_ease-in-out_infinite]" : "opacity-50"
          }`}
          style={{ height: h, animationDelay: `${(i % 7) * 90}ms` }}
        />
      ))}
    </div>
  );
}
