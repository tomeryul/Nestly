import type { CSSProperties } from "react";
import { useHome } from "../context/HomeContext";
import { initialOf, memberColor, memberName } from "../lib/members";

/** A person's initial on their own colour. Renders nothing for an unknown person. */
export default function MemberAvatar({ userId, size = 26, title }: { userId: string | null | undefined; size?: number; title?: string }) {
  const { members } = useHome();
  const color = memberColor(members, userId);
  const name = memberName(members, userId);
  if (!color) return null;
  const style: CSSProperties = { width: size, height: size, fontSize: Math.round(size * 0.46), ["--mem" as string]: color };
  return (
    <span className="nst-member" style={style} title={title ?? name} aria-label={title ?? name} role="img">
      {initialOf(name)}
    </span>
  );
}

/** The whole household as an overlapping row of avatars. */
export function MemberStack({ size = 30, max = 5 }: { size?: number; max?: number }) {
  const { members } = useHome();
  const shown = [...members].sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(0, max);
  return (
    <span className="nst-member-stack" aria-label={shown.map((m) => m.profile?.display_name ?? "").join(", ")}>
      {shown.map((m) => (
        <MemberAvatar key={m.user_id} userId={m.user_id} size={size} />
      ))}
    </span>
  );
}
