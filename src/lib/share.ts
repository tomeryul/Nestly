import { supabase } from "./supabase";
import { SUPABASE_URL } from "./config";

/**
 * Sharing to Nestly from the iPhone share sheet (see the `share` edge function):
 * an iOS Shortcut posts what was shared, signed with a personal connection code.
 * The code is shown once, when it's made; only its SHA-256 is stored.
 */
export const SHARE_URL = `${SUPABASE_URL}/functions/v1/share`;

async function sha256(s: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A new connection code for this person and home. Earlier codes stop working. */
export async function createShareCode(userId: string, homeId: string): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const code = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await revokeShareCodes(userId);
  const { error } = await supabase.from("share_tokens").insert({ user_id: userId, home_id: homeId, token_hash: await sha256(code) });
  if (error) throw error;
  return code;
}

export async function revokeShareCodes(userId: string) {
  const { error } = await supabase.from("share_tokens").delete().eq("user_id", userId);
  if (error) throw error;
}

export async function shareCodeSince(userId: string): Promise<string | null> {
  const { data } = await supabase.from("share_tokens").select("created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1);
  return data?.[0]?.created_at ?? null;
}
