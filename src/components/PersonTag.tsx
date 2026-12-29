import type { Member } from "../context/HomeContext";
import { personTone } from "../lib/people";

/** Someone's dot and name, in their own colour. Nothing when nobody (or someone who left the home). */
export default function PersonTag({ members, userId }: { members: Member[]; userId: string | null | undefined }) {
  const member = userId ? members.find((m) => m.user_id === userId) : undefined;
  if (!member) return null;
  const name = member.profile?.display_name || "בן הבית";
  return (
    <span className={`nst-meta-who nst-who tone-${personTone(members, member.user_id)}`} title={name}>
      <i aria-hidden>{name.charAt(0)}</i>
      <span dir="auto">{name}</span>
    </span>
  );
}
