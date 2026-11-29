import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { callAi, aiErrorText } from "../lib/ai";
import { shrinkImage, type AiImage } from "../lib/images";
import { announceDataChanged, readCache } from "../lib/cache";
import { applyPlan, understand } from "../lib/quickAdd";
import { saveDeliveries, type DeliveryPlan } from "../lib/deliveries";
import { CATEGORIES } from "../lib/constants";
import type { Tables } from "../types/database";

type Shared = Tables<"share_inbox">;

/** Run undo from a toast's "ביטול", and say how it went. */
const undoAction = (undo: () => Promise<void>) => ({
  label: "ביטול",
  onClick: () =>
    undo().then(
      () => {
        announceDataChanged();
        toast("ההוספה בוטלה");
      },
      () => toast.error("לא הצלחנו לבטל"),
    ),
});

/**
 * What was shared from the iPhone (share sheet -> Shortcut -> `share` function)
 * waits in share_inbox until the app opens. Each item is added straight away,
 * without a review: shared from outside the app, a review sheet was one tap too
 * many. A parcel goes to the deliveries, anything else through quick add; a
 * toast says what was added and offers to undo it. If the AI can't be reached,
 * the item stays in the inbox, to try again from the toast or on the next open.
 */
export default function ShareInbox({ userId }: { userId: string }) {
  const busy = useRef(false);
  const retry = useRef<() => void>(() => {});

  const process = useCallback(async (item: Shared) => {
    const toastId = toast.loading("קורא את מה ששיתפת…");
    const text = item.text ?? "";
    let images: AiImage[] = [];
    if (item.image) {
      try {
        const bytes = Uint8Array.from(atob(item.image), (c) => c.charCodeAt(0));
        images = [await shrinkImage(new Blob([bytes], { type: item.media_type ?? "image/png" }))];
      } catch (e) {
        console.error("[nestly] shared image unreadable", e);
      }
    }
    const drop = () => supabase.from("share_inbox").delete().eq("id", item.id);
    if (!text.trim() && !images.length) {
      // A camera photo this browser can't open, with nothing else alongside.
      toast.error("לא הצלחתי לפתוח את התמונה ששיתפת", { id: toastId, description: "נסו לשתף צילום מסך שלה." });
      await drop();
      return true;
    }
    const pictures = images.map(({ media_type, data }) => ({ media_type, data }));
    try {
      // A parcel? The delivery reader says so by finding one.
      const parcels = await callAi<{ deliveries: DeliveryPlan[]; unclear: string }>("delivery", item.home_id, { text, images: pictures });
      if (parcels.deliveries.length) {
        const [{ count: position }, { count: points }] = await Promise.all([
          supabase.from("deliveries").select("id", { count: "exact", head: true }).eq("home_id", item.home_id),
          supabase.from("pickup_points").select("id", { count: "exact", head: true }).eq("home_id", item.home_id),
        ]);
        const { changed, undo } = await saveDeliveries(parcels.deliveries, { homeId: item.home_id, userId, position: position ?? 0, pointCount: points ?? 0 });
        await drop();
        announceDataChanged();
        toast.success(changed === 1 ? `משלוח: ${parcels.deliveries[0].name}` : `${changed} משלוחים עודכנו`, {
          id: toastId,
          description: [parcels.deliveries[0].point_name && `מחכה ב${parcels.deliveries[0].point_name}`, parcels.deliveries[0].code && `קוד ${parcels.deliveries[0].code}`].filter(Boolean).join(" · ") || undefined,
          duration: 8000,
          action: undoAction(undo),
        });
        return true;
      }
      // Anything else: shopping, schedule, tasks.
      const [{ data: custom }, { data: lists }] = await Promise.all([
        supabase.from("shopping_categories").select("name").eq("home_id", item.home_id),
        supabase.from("shopping_lists").select("id, is_default").eq("home_id", item.home_id).order("created_at"),
      ]);
      const categories = [...new Set([...CATEGORIES, ...(custom ?? []).map((c) => c.name)])];
      // The list last open on this phone, as quick add picks it; else the default one.
      const cached = readCache<string>(`activeList.${item.home_id}`);
      const listId: string | null = cached && (lists ?? []).some((l) => l.id === cached) ? cached : ((lists ?? []).find((l) => l.is_default) ?? lists?.[0])?.id ?? null;
      const plan = await understand(text, item.home_id, categories, images);
      const count = plan.shopping.length + plan.schedule.length + plan.tasks.length;
      if (!count) {
        await drop();
        toast("לא מצאתי מה להוסיף ממה ששיתפת", { id: toastId, description: plan.unclear || undefined, duration: 6000 });
        return true;
      }
      const { added, undo } = await applyPlan(plan, { homeId: item.home_id, userId, listId });
      await drop();
      announceDataChanged();
      const names = [...plan.shopping.map((s) => s.name), ...plan.schedule.map((s) => s.title), ...plan.tasks.map((t) => t.title)];
      toast.success(added === 1 ? "נוסף ממה ששיתפת" : `נוספו ${added} ממה ששיתפת`, {
        id: toastId,
        description: names.slice(0, 4).join(" · ") + (names.length > 4 ? "…" : ""),
        duration: 8000,
        action: undoAction(undo),
      });
    } catch (e) {
      // The AI or the network let us down: the item stays in the inbox for another try.
      console.error("[nestly] shared item failed", e);
      toast.error("לא הצלחתי להוסיף את מה ששיתפת", { id: toastId, description: aiErrorText(e), duration: Infinity, action: { label: "נסה שוב", onClick: () => retry.current() } });
      return false;
    }
    return true;
  }, [userId]);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      // One at a time, oldest first, until the inbox is empty.
      for (;;) {
        const { data } = await supabase.from("share_inbox").select("*").eq("user_id", userId).order("created_at").limit(1);
        // Stop at a failure rather than skip past it: it waits for "try again" or the next open.
        if (!data?.[0] || !(await process(data[0]))) break;
      }
    } finally {
      busy.current = false;
    }
  }, [userId, process]);

  retry.current = check;
  useEffect(() => {
    check();
    const onShow = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [check]);

  return null;
}
