import type { BadgeKey, BadgeState } from "@/lib/badges";
import { badgeTone } from "@/lib/film-page";
import type { IconName } from "@/lib/site-nav";
import { SiteIcon } from "./site-icons";

const ICON: Record<BadgeKey, IconName> = {
  critic: "star",
  verified: "check",
  "reviewer-5": "pen",
  "reviewer-25": "pen",
  "reviewer-100": "pen",
  helpful: "thumb",
  "genre-specialist": "bolt",
  "spoiler-safe": "eye",
  founding: "flag",
};

/** One earned badge: an icon and its name, so it never relies on colour alone. */
export function BadgeChip({ badge, small = false }: { badge: Pick<BadgeState, "key" | "name">; small?: boolean }) {
  return (
    <span className={`badgeChip badgeChip-${badgeTone(badge.key)}${small ? " badgeChipSmall" : ""}`} title={badge.name}>
      <SiteIcon name={ICON[badge.key]} size={small ? 11 : 12} />
      {badge.name}
    </span>
  );
}

export function BadgeChips({ badges, small = false }: { badges: readonly Pick<BadgeState, "key" | "name">[]; small?: boolean }) {
  if (!badges.length) return null;
  return (
    <span className="badgeChips">
      {badges.map((badge) => <BadgeChip key={badge.key} badge={badge} small={small} />)}
    </span>
  );
}
