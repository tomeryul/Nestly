// Nestly — share edge function
//
// The iPhone share sheet can't offer a home-screen web app, so an iOS Shortcut
// ("Nestly" in the share sheet) posts what was shared here. It identifies the
// person with the connection code from Settings (no Supabase login inside a
// Shortcut), so this function runs without JWT verification and checks the code
// itself. What arrives is read by the AI (the ai function's share action, called
// on the person's behalf) and added at once, so nothing waits for the app to be
// opened; the Shortcut's notification says what was added. Anything that can't be
// read here (a HEIC camera photo, the AI busy) is parked in share_inbox, and the
// app reads it the next time it opens.
//
//   POST multipart/form-data { token, file? , text? }   (what the Shortcut sends)
//   POST application/json    { token, text?, image?, media_type? }
//   -> 200 "text for the Shortcut's notification"
//
// The reply is plain Hebrew text, shown as-is by the Shortcut's notification.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
// The Deno build: the npm one loads a native codec the edge runtime refuses.
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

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

/**
 * RTF -> plain text. Sharing a message from the iPhone Messages app sends it as
 * RTFD ("rich text with attachments"): a small binary wrapper around an RTF
 * document. Reads the outermost RTF group only, dropping font/colour tables and
 * hidden field instructions (a link's visible text stays).
 */
function rtfToText(rtf: string) {
  const SKIP = new Set(["fonttbl", "colortbl", "expandedcolortbl", "stylesheet", "info", "pict", "header", "footer", "listtable", "listoverridetable", "themedata", "colorschememapping", "datastore", "latentstyles"]);
  let out = "";
  const stack: { skip: boolean; uc: number }[] = [];
  let skip = false, uc = 1, pendingSkip = 0, i = 0;
  while (i < rtf.length) {
    const c = rtf[i];
    if (c === "{") { stack.push({ skip, uc }); i++; continue; }
    if (c === "}") { const s = stack.pop(); if (s) { skip = s.skip; uc = s.uc; } i++; if (!stack.length) break; continue; }
    if (c === "\\") {
      const next = rtf[i + 1];
      if (next === "\\" || next === "{" || next === "}") { if (pendingSkip) pendingSkip--; else if (!skip) out += next; i += 2; continue; }
      if (next === "\n" || next === "\r") { if (!skip) out += "\n"; i += 2; continue; }
      if (next === "*") { skip = true; i += 2; continue; }
      if (next === "'") { const ch = String.fromCharCode(parseInt(rtf.substr(i + 2, 2), 16)); if (pendingSkip) pendingSkip--; else if (!skip) out += ch; i += 4; continue; }
      const m = /^([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i + 1, i + 40));
      if (!m) { i += 2; continue; }
      i += 1 + m[0].length;
      const word = m[1], arg = m[2] === undefined ? null : Number(m[2]);
      if (SKIP.has(word)) skip = true;
      else if (word === "uc") uc = arg ?? 1;
      else if (word === "u" && arg !== null) { if (!skip) out += String.fromCharCode(arg < 0 ? arg + 65536 : arg); pendingSkip = uc; }
      else if (!skip && (word === "par" || word === "line")) out += "\n";
      else if (!skip && word === "tab") out += "\t";
      continue;
    }
    if (c === "\n" || c === "\r") { i++; continue; }
    if (pendingSkip) { pendingSkip--; i++; continue; }
    if (!skip) out += c;
    i++;
  }
  return out.replace(/[\u0000-\u0008\u000B-\u001F]/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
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
async function readShare(req: Request): Promise<{ token: string; text: string; image: string | null; mediaType: string | null; bytes?: Uint8Array; badType?: string }> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const b = await req.json().catch(() => ({}));
    const image = typeof b.image === "string" ? b.image.replace(/\s+/g, "") : "";
    const bytes = image ? Uint8Array.from(atob(image), (c) => c.charCodeAt(0)) : undefined;
    return { token: String(b.token ?? ""), text: String(b.text ?? ""), image: image || null, mediaType: image ? String(b.media_type ?? "image/jpeg") : null, bytes };
  }
  const form = await req.formData();
  let text = "";
  let image: string | null = null;
  let mediaType: string | null = null;
  let imageBytes: Uint8Array | undefined;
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
    // Rich text (a Messages share is RTFD): its RTF part, read as plain text.
    const raw = kind ? "" : new TextDecoder("latin1").decode(bytes);
    const rtfAt = raw.indexOf("{\\rtf");
    if (rtfAt >= 0) {
      const t = rtfToText(raw.slice(rtfAt));
      if (t) text = [text, t].filter(Boolean).join("\n");
      else badType = "rtf";
      continue;
    }
    if (kind && !image) {
      if (file.size > MAX_IMAGE_BYTES) return { token: String(form.get("token") ?? ""), text, image: null, mediaType: null, badType: "big" };
      image = toBase64(bytes);
      imageBytes = bytes;
      mediaType = kind;
    } else if (!kind && (file.type.startsWith("text/") || /\.(txt|rtf)$/i.test(file.name) || !file.type || file.type === "application/octet-stream")) {
      const t = new TextDecoder().decode(bytes);
      // Plain text only: a binary file read as text comes out full of replacement characters.
      if (!/\uFFFD|\u0000/.test(t.slice(0, 2000))) text = [text, t].filter(Boolean).join("\n");
      else badType = file.type || "unknown";
    } else if (!kind) badType = file.type || "unknown";
  }
  return { token: String(form.get("token") ?? ""), text, image, mediaType, bytes: imageBytes, badType };
}

// ---- reading it now: the AI, on the person's behalf ------------------------------

const CATEGORIES = ["כללי", "ירקות ופירות", "מוצרי חלב", "בשר ודגים", "מאפייה", "יבשים", "קפואים", "ניקיון", "טואלטיקה"];

/** Width × height from a PNG or JPEG header, without decoding the picture. */
function dimensions(b: Uint8Array, type: string): [number, number] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (type === "image/png" && b.length > 24) return [v.getUint32(16), v.getUint32(20)];
  if (type === "image/jpeg") {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      // SOF0..SOF15, except DHT (C4), JPG (C8) and DAC (CC), carry the frame size.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [v.getUint16(i + 7), v.getUint16(i + 5)];
      i += 2 + v.getUint16(i + 2);
    }
  }
  return null;
}

/**
 * A picture the AI can read. Most go as they are: the AI scales a large picture
 * down itself, and decoding a 12-megapixel photo here runs past the function's
 * CPU and memory limits (it was killed mid-request). Only a picture too heavy to
 * send but small enough to decode is shrunk here; anything else is left to the
 * app, which shrinks it on the phone. null: not readable here.
 */
async function forAi(bytes: Uint8Array, type: string): Promise<{ media_type: string; data: string } | null> {
  if (type === "image/heic" || type === "image/heif") return null; // no HEIC decoder here: the app (Safari) reads it
  if (bytes.length <= 3_600_000) return { media_type: type, data: toBase64(bytes) };
  const size = type === "image/png" || type === "image/jpeg" ? dimensions(bytes, type) : null;
  if (!size || size[0] * size[1] > 4_500_000) return null;
  const img = await Image.decode(bytes);
  const scale = Math.min(1, 1568 / Math.max(img.width, img.height));
  if (scale < 1) img.resize(Math.round(img.width * scale), Math.round(img.height * scale));
  return { media_type: "image/jpeg", data: toBase64(await img.encodeJPEG(85)) };
}

/** Today and the time in Israel, as the app would send them. */
function israelNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  return { today: `${parts.year}-${parts.month}-${parts.day}`, now: `${parts.hour}:${parts.minute}` };
}

type Plan = {
  shopping: { name: string; quantity: number; category: string }[];
  schedule: { title: string; date: string; start_time: string | null; assigned_to: string | null }[];
  tasks: { title: string; owner_id: string | null }[];
  deliveries: { name: string; existing_id: string | null; arrived: boolean; point_id: string | null; point_name: string | null; new_point: { name: string; location: string | null; hold_days: number | null } | null; code: string | null; arrived_on: string | null; return_by: string | null; hold_days: number | null }[];
  unclear: string;
};

const addDaysIso = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Write what the AI read, the way the app's quick add and deliveries sheet do:
 * an item already on the list isn't added twice (a bought one goes back on it),
 * a schedule entry takes its day's next position, a parcel already listed moves
 * on to "arrived", a pickup point that isn't listed is created. Returns the names
 * of what was added, for the notification.
 */
async function apply(db: SupabaseClient, plan: Plan, homeId: string, userId: string, today: string): Promise<string[]> {
  const added: string[] = [];
  if (plan.shopping.length) {
    const { data: lists } = await db.from("shopping_lists").select("id, is_default").eq("home_id", homeId).order("created_at");
    const listId = ((lists ?? []).find((l) => l.is_default) ?? lists?.[0])?.id;
    if (listId) {
      const { data: existing, error } = await db.from("shopping_items").select("id, name, is_checked").eq("list_id", listId);
      if (error) throw error;
      const byName = new Map((existing ?? []).map((i) => [i.name.trim().toLowerCase(), i]));
      const rows = [];
      const reticked: string[] = [];
      for (const it of plan.shopping) {
        const have = byName.get(it.name.trim().toLowerCase());
        if (have?.is_checked) reticked.push(have.id);
        if (!have) rows.push({ list_id: listId, home_id: homeId, name: it.name, quantity: it.quantity, category: it.category, source: "manual", position: (existing?.length ?? 0) + rows.length, created_by: userId });
        if (!have || have.is_checked) added.push(it.name);
      }
      if (reticked.length) {
        const { error: e } = await db.from("shopping_items").update({ is_checked: false, is_ordered: false }).in("id", reticked);
        if (e) throw e;
      }
      if (rows.length) {
        const { error: e } = await db.from("shopping_items").insert(rows);
        if (e) throw e;
      }
    }
  }
  if (plan.schedule.length) {
    // The schedule's rule: an untouched day stays in time order (0); a reordered day takes new tasks at the end.
    const next = new Map<string, number>();
    for (const date of new Set(plan.schedule.map((s) => s.date))) {
      const { data: top } = await db.from("schedule_tasks").select("position").eq("home_id", homeId).eq("scheduled_date", date).order("position", { ascending: false }).limit(1);
      const max = top?.[0]?.position ?? 0;
      next.set(date, max === 0 ? 0 : max + 1);
    }
    const rows = plan.schedule.map((s) => {
      const position = next.get(s.date) ?? 0;
      if (position) next.set(s.date, position + 1);
      return { home_id: homeId, title: s.title, category: "general", scheduled_date: s.date, start_time: s.start_time, assigned_to: s.assigned_to, position, created_by: userId };
    });
    const { error } = await db.from("schedule_tasks").insert(rows);
    if (error) throw error;
    added.push(...plan.schedule.map((s) => s.title));
  }
  if (plan.tasks.length) {
    const rows = plan.tasks.map((t, i) => ({ home_id: homeId, scope: t.owner_id ? "personal" : "general", owner_id: t.owner_id, title: t.title, position: 1000 + i, created_by: userId }));
    const { error } = await db.from("personal_tasks").insert(rows);
    if (error) throw error;
    added.push(...plan.tasks.map((t) => t.title));
  }
  if (plan.deliveries.length) {
    const [{ count: position }, { count: points }] = await Promise.all([
      db.from("deliveries").select("id", { count: "exact", head: true }).eq("home_id", homeId),
      db.from("pickup_points").select("id", { count: "exact", head: true }).eq("home_id", homeId),
    ]);
    const made = new Map<string, { id: string; hold: number }>();
    let pointAt = points ?? 0;
    let at = position ?? 0;
    for (const d of plan.deliveries) {
      if (d.arrived && !d.point_id && d.new_point && !made.has(d.new_point.name)) {
        const hold = d.new_point.hold_days ?? 3;
        const { data, error } = await db.from("pickup_points").insert({ home_id: homeId, name: d.new_point.name, location: d.new_point.location, hold_days: hold, position: pointAt++ }).select("id").single();
        if (error) throw error;
        made.set(d.new_point.name, { id: data.id, hold });
      }
      const point = d.new_point ? made.get(d.new_point.name) : undefined;
      const pointId = d.arrived ? d.point_id ?? point?.id ?? null : null;
      const arrivedOn = d.arrived_on ?? today;
      const arrival = pointId ? { stage: 1, pickup_point_id: pointId, arrived_on: arrivedOn, return_by: d.return_by ?? addDaysIso(arrivedOn, d.hold_days ?? point?.hold ?? 3) } : {};
      const code = d.code ? { pickup_code: d.code } : {};
      if (d.existing_id) {
        if (!pointId && !d.code) continue;
        const { error } = await db.from("deliveries").update({ ...arrival, ...code }).eq("id", d.existing_id);
        if (error) throw error;
      } else {
        const { error } = await db.from("deliveries").insert({ home_id: homeId, name: d.name, stage: 0, position: at++, created_by: userId, ...arrival, ...code });
        if (error) throw error;
      }
      added.push(`📦 ${d.name}${d.code ? ` (קוד ${d.code})` : ""}`);
    }
  }
  return added;
}

/** Read and add the share now. null: it couldn't be read here, so the app should take it. */
async function readNow(admin: SupabaseClient, link: { user_id: string; home_id: string }, text: string, bytes: Uint8Array | undefined, mediaType: string | null) {
  const images = [];
  if (bytes && mediaType) {
    const pic = await forAi(bytes, mediaType);
    if (!pic) return null;
    images.push(pic);
  }
  const { data: custom } = await admin.from("shopping_categories").select("name").eq("home_id", link.home_id);
  const categories = [...new Set([...CATEGORIES, ...(custom ?? []).map((c) => c.name)])];
  const { today, now } = israelNow();
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ai`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "share", home_id: link.home_id, as_user: link.user_id, today, now, text, images, categories }),
  });
  if (!res.ok) throw new Error(`ai ${res.status}: ${await res.text()}`);
  const plan = (await res.json()) as Plan;
  return { added: await apply(admin, plan, link.home_id, link.user_id, today), unclear: plan.unclear };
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

  try {
    const done = await readNow(admin, link, text, share.bytes, share.mediaType);
    if (done) {
      if (!done.added.length) return reply(200, `לא מצאתי מה להוסיף${done.unclear ? `: ${done.unclear}` : "."}`);
      return reply(200, `✓ נוסף ל-Nestly: ${done.added.slice(0, 5).join(", ")}${done.added.length > 5 ? "…" : ""}`);
    }
  } catch (e) {
    // The AI or a write failed: park it, and the app adds it when it next opens.
    console.error("[share] reading now failed", e);
  }
  const { error } = await admin.from("share_inbox").insert({ user_id: link.user_id, home_id: link.home_id, text: text || null, image: share.image, media_type: share.mediaType });
  if (error) {
    console.error("[share] inbox insert failed", error);
    return reply(500, "לא הצלחתי לשמור. נסו שוב.");
  }
  return reply(200, "נשמר ✓ יתווסף כשתפתחו את Nestly.");
});
