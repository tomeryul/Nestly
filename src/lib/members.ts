import type { Member } from "../context/HomeContext";

/**
 * Every person in a home keeps one colour everywhere in the app — their avatar,
 * the stripe on a task assigned to them — so "whose is this?" reads at a glance.
 * The colour follows the person's place in the home (the order they joined),
 * which is the same for everyone looking at the same home. Six muted tones,
 * defined per theme in index.css as --mem-1 … --mem-6.
 */
export const MEMBER_TONES = 6;

export function memberIndex(members: Member[], userId: string | null | undefined): number {
  if (!userId) return -1;
  const sorted = [...members].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.user_id.localeCompare(b.user_id));
  return sorted.findIndex((m) => m.user_id === userId);
}

/** The person's colour as a CSS value, or null for nobody / someone not in the home. */
export function memberColor(members: Member[], userId: string | null | undefined): string | null {
  const i = memberIndex(members, userId);
  return i < 0 ? null : `var(--mem-${(i % MEMBER_TONES) + 1})`;
}

export function memberName(members: Member[], userId: string | null | undefined): string {
  return members.find((m) => m.user_id === userId)?.profile?.display_name?.trim() ?? "";
}

/** First letter of the first name, for an avatar. */
export const initialOf = (name: string) => (name.trim().charAt(0) || "?").toUpperCase();
