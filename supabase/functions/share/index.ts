// Nestly — share edge function
//
// The iPhone share sheet can't offer a home-screen web app, so an iOS Shortcut
// ("Nestly" in the share sheet) posts what was shared here. It identifies the
// person with the connection code from Settings (no Supabase login inside a
// Shortcut), so this function runs without JWT verification and checks the code
// itself. What arrives is only parked in share_inbox: the app reads it with the
// AI the next time it opens, and asks before adding anything.
//
//   POST multipart/form-data { token, file? , text? }   (what the Shortcut sends)
//   POST application/json    { token, text?, image?, media_type? }
//   -> 200 "text for the Shortcut's notification"
//
// The reply is plain Hebrew text, shown as-is by the Shortcut's notification.
import { createClient } from "npm:@supabase/supabase-js@2";

const MAX_TEXT = 4000;
const MAX_IMAGE_BYTES = 6_000_000; // a full-size screenshot; the app shrinks it before the AI reads it
const PER_HOUR = 30;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

const reply = (status: number, text: string) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

async function sha256(s: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64(bytes: Uint8Array) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** What was shared: text and/or one image, however the Shortcut sent it. */
async function readShare(req: Request): Promise<{ token: string; text: string; image: string | null; mediaType: string | null; badType?: string }> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const b = await req.json().catch(() => ({}));
    const image = typeof b.image === "string" ? b.image.replace(/\s+/g, "") : "";
    return { token: String(b.token ?? ""), text: String(b.text ?? ""), image: image || null, mediaType: image ? String(b.media_type ?? "image/jpeg") : null };
  }
  const form = await req.formData();
  let text = String(form.get("text") ?? "");
  let image: string | null = null;
  let mediaType: string | null = null;
  let badType: string | undefined;
  // The Shortcut sends the share sheet's input as one file field, text or image.
  for (const [, value] of form.entries()) {
    if (typeof value === "string" || image) continue;
    const file = value as File;
    if (file.type.startsWith("text/") || /\.txt$/i.test(file.name)) text = [text, await file.text()].filter(Boolean).join("\n");
    else if (IMAGE_TYPES.includes(file.type)) {
      if (file.size > MAX_IMAGE_BYTES) return { token: String(form.get("token") ?? ""), text, image: null, mediaType: null, badType: "big" };
      image = toBase64(new Uint8Array(await file.arrayBuffer()));
      mediaType = file.type;
    } else if (file.size) badType = file.type || "unknown";
  }
  return { token: String(form.get("token") ?? ""), text, image, mediaType, badType };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, "שליחה ל-Nestly צריכה להגיע מקיצור הדרך.");
  let share;
  try {
    share = await readShare(req);
  } catch (e) {
    console.error("[share] unreadable request", e);
    return reply(400, "לא הצלחתי לקרוא את מה ששותף.");
  }
  const token = share.token.trim();
  if (token.length < 20) return reply(401, "חסר קוד חיבור. צרו קוד בהגדרות של Nestly והדביקו אותו בקיצור הדרך.");

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: link } = await admin.from("share_tokens").select("user_id, home_id").eq("token_hash", await sha256(token)).maybeSingle();
  if (!link) return reply(401, "קוד החיבור לא תקף. צרו קוד חדש בהגדרות של Nestly.");

  if (share.badType === "big") return reply(413, "התמונה גדולה מדי. נסו צילום מסך.");
  if (share.badType && !share.image && !share.text.trim()) return reply(415, "אפשר לשתף טקסט או צילום מסך. תמונה מהמצלמה? צלמו מסך שלה ושתפו אותו.");
  const text = share.text.trim().slice(0, MAX_TEXT);
  if (!text && !share.image) return reply(400, "לא הגיע כלום לשיתוף.");

  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from("share_inbox").select("id", { count: "exact", head: true }).eq("user_id", link.user_id).gte("created_at", since);
  if ((count ?? 0) >= PER_HOUR) return reply(429, "הרבה שיתופים בשעה האחרונה. פתחו את Nestly כדי לטפל בהם.");

  const { error } = await admin.from("share_inbox").insert({ user_id: link.user_id, home_id: link.home_id, text: text || null, image: share.image, media_type: share.mediaType });
  if (error) {
    console.error("[share] inbox insert failed", error);
    return reply(500, "לא הצלחתי לשמור. נסו שוב.");
  }
  return reply(200, "נשלח ל-Nestly ✓ פתחו את האפליקציה כדי לאשר.");
});
