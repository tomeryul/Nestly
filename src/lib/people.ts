import type { Tone } from "./nav";

/**
 * Everyone in the home gets a colour of their own (their avatar, their task
 * list, the dot beside their name on a task). It comes from their place in the
 * home — who joined first — so every phone in the home shows the same colours.
 */
const PEOPLE_TONES: Tone[] = ["sky", "gum", "tang", "mint", "grape", "coral", "teal", "sun"];

type Person = { user_id: string; created_at?: string | null };

export function personTone(members: Person[], userId: string | null | undefined): Tone {
  if (!userId) return "slate";
  const ordered = [...members].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.user_id.localeCompare(b.user_id));
  const i = ordered.findIndex((m) => m.user_id === userId);
  return i === -1 ? "slate" : PEOPLE_TONES[i % PEOPLE_TONES.length];
}

/** "תומר", "תומר ונועה", "תומר, נועה ויואב", "תומר, נועה ועוד 3". */
export function namesLine(names: string[]): string {
  const n = names.filter(Boolean);
  if (n.length <= 1) return n[0] ?? "";
  if (n.length > 4) return `${n.slice(0, 2).join(", ")} ועוד ${n.length - 2}`;
  return `${n.slice(0, -1).join(", ")} ו${n[n.length - 1]}`;
}
