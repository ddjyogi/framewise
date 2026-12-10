import { formatScore } from "@/lib/film-page";

const CIRCUMFERENCE = 314;

/** The FRAMEWISE score as a ring out of 10. Always drawn on a dark picture, in both themes. */
export function ScoreRing({ value, size = 88 }: { value: number | null; size?: number }) {
  const label = value === null ? "No FRAMEWISE score yet" : `FRAMEWISE score ${formatScore(value)} out of 10`;
  const dash = value === null ? 0 : Math.round((Math.min(10, Math.max(0, value)) / 10) * CIRCUMFERENCE);
  return (
    <svg className="scoreRing" width={size} height={size} viewBox="0 0 112 112" role="img" aria-label={label}>
      <circle cx="56" cy="56" r="50" className="scoreRingTrack" strokeWidth="8" />
      {dash > 0 && (
        <circle
          cx="56" cy="56" r="50" fill="none" className="scoreRingArc" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={`${dash} ${CIRCUMFERENCE}`} transform="rotate(-90 56 56)"
        />
      )}
      <text x="56" y="68" textAnchor="middle" className="scoreRingValue">{value === null ? "–" : formatScore(value)}</text>
    </svg>
  );
}
