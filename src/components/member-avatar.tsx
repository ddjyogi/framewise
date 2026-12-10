import Image from "next/image";
import { safeEditorialImageUrl } from "@/lib/editorial-media";
import { avatarTone } from "@/lib/film-page";

/**
 * A member's picture, or their initial on a colour chosen from their handle. Decorative:
 * the name is always written next to it.
 */
export function MemberAvatar({ handle, name, url, size = 44 }: { handle: string; name?: string | null; url?: string | null; size?: number }) {
  const safe = url ? safeEditorialImageUrl(url) : null;
  if (safe) {
    return <Image unoptimized src={safe} width={size} height={size} alt="" className="memberChipAvatar" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className={`memberChipAvatar memberChipAvatar-${avatarTone(handle)}`}
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    >
      {(name || handle).trim().charAt(0).toUpperCase()}
    </span>
  );
}
