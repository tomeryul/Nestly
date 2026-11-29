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
const MAX_IMAGE_BYTES = 12_000_000; // a full-size camera photo; the app shrinks it before the AI reads it
const PER_HOUR = 30;
// HEIC is what the iPhone camera saves: the AI can't read it, but Safari can, so
// it is kept as shared and the app turns it into JPEG before the AI sees it.
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/heic", "image/heif"];

/** One or more bare photo/file names, as iOS sends a picture through a Text field. */
const FILE_NAME = /^(?:\s*(?:IMG_[A-Z]?\d+(?:\.\w{3,4})?|PHOTO-[\d-]+(?:\.\w{3,4})?|Screenshot[\w\- .,:]*?\.(?:png|jpe?g|heic)|[\w-]+\.(?:heic|heif|jpe?g|png|gif|webp)))+\s*$/i;

/** The type from the bytes, for files that arrive without one (or as octet-stream). */
function sniff(b: Uint8Array): string | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  const tag = new TextDecoder().decode(b.subarray(4, 12));
  if (tag.startsWith("ftyp") && /heic|heix|hevc|mif1|msf1|heif/.test(tag)) return "image/heic";
  if (new TextDecoder().decode(b.subarray(0, 4)) === "RIFF" && new TextDecoder().decode(b.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}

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
  let text = "";
  let image: string | null = null;
  let mediaType: string | null = null;
  let badType: string | undefined;
  // What arrived, without its content: shapes differ between iOS versions and how the field was set up.
  console.log("[share] fields", [...form.entries()].map(([k, v]) => (typeof v === "string" ? `${k}: text(${v.length})` : `${k}: file(${(v as File).type || "?"}, ${(v as File).size}b, ${(v as File).name})`)).join("; "));
  // The Shortcut sends the share sheet's input as one field: a file (text or image),
  // or plain text when the field was added as a Text field.
  for (const [key, value] of form.entries()) {
    if (key === "token") continue;
    if (typeof value === "string") {
      // A picture put in a Text field arrives as just its file name ("IMG_5890"): that's a
      // Shortcut set up with the wrong field type, not something to add.
      if (FILE_NAME.test(value.trim())) badType = "text-field";
      else if (value.trim()) text = [text, value].filter(Boolean).join("\n");
      continue;
    }
    const file = value as File;
    if (!file.size) continue;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = IMAGE_TYPES.includes(file.type) ? file.type : sniff(bytes);
    if (kind && !image) {
      if (file.size > MAX_IMAGE_BYTES) return { token: String(form.get("token") ?? ""), text, image: null, mediaType: null, badType: "big" };
      image = toBase64(bytes);
      mediaType = kind;
    } else if (!kind && (file.type.startsWith("text/") || /\.(txt|rtf)$/i.test(file.name) || !file.type || file.type === "application/octet-stream")) {
      const t = new TextDecoder().decode(bytes);
      // Plain text only: a binary file read as text comes out full of replacement characters.
      if (!/\uFFFD|\u0000/.test(t.slice(0, 2000))) text = [text, t].filter(Boolean).join("\n");
      else badType = file.type || "unknown";
    } else if (!kind) badType = file.type || "unknown";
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
  if (share.badType === "text-field" && !share.image && !share.text.trim())
    return reply(400, "הגיע רק שם הקובץ, בלי התמונה. בקיצור הדרך מחקו את השדה file והוסיפו אותו מחדש מסוג קובץ (File), עם Shortcut Input.");
  if (share.badType && !share.image && !share.text.trim()) return reply(415, "אפשר לשתף טקסט או תמונה. הסוג הזה לא נתמך.");
  const text = share.text.trim().slice(0, MAX_TEXT);
  // Usually the Shortcut's "file" field was added as Text, which turns a picture into nothing.
  if (!text && !share.image) return reply(400, "לא הגיע כלום לשיתוף. בקיצור הדרך, השדה file צריך להיות מסוג קובץ (File) ולא טקסט.");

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
