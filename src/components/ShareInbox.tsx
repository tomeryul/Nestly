import { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "./ui";
import QuickAdd from "./QuickAdd";
import DeliveryAi, { type DeliveryPlan } from "./DeliveryAi";
import { supabase } from "../lib/supabase";
import { callAi } from "../lib/ai";
import { shrinkImage, type AiImage } from "../lib/images";
import { announceDataChanged } from "../lib/cache";
import type { Tables } from "../types/database";

type Shared = Tables<"share_inbox">;
type Routed =
  | { to: "delivery"; text: string; images: AiImage[]; plan: { deliveries: DeliveryPlan[]; unclear: string }; position: number; points: number }
  | { to: "quick"; text: string; images: AiImage[] };

/**
 * What was shared from the iPhone (share sheet -> Shortcut -> `share` function)
 * waits in share_inbox until the app opens. Each item is read once by the
 * parcel reader: a parcel opens on its review in the deliveries sheet,
 * anything else in quick add, filled in and read. Nothing is added without the
 * person confirming; the item leaves the inbox once its sheet closes.
 */
export default function ShareInbox({ userId }: { userId: string }) {
  const [item, setItem] = useState<Shared | null>(null);
  const [routed, setRouted] = useState<Routed | null>(null);
  const busy = useRef(false);

  const check = useCallback(async () => {
    if (busy.current) return;
    const { data } = await supabase.from("share_inbox").select("*").eq("user_id", userId).order("created_at").limit(1);
    if (data?.[0] && !busy.current) {
      busy.current = true;
      setItem(data[0]);
    }
  }, [userId]);

  useEffect(() => {
    check();
    const onShow = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [check]);

  useEffect(() => {
    if (!item) return;
    let cancelled = false;
    (async () => {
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
      if (!text.trim() && !images.length) {
        // A camera photo (HEIC) this browser can't open, with nothing else alongside.
        if (!cancelled) {
          toast.error("לא הצלחתי לפתוח את התמונה ששיתפת", { description: "נסו לשתף צילום מסך שלה." });
          finish(false);
        }
        return;
      }
      try {
        const plan = await callAi<{ deliveries: DeliveryPlan[]; unclear: string }>("delivery", item.home_id, {
          text,
          images: images.map(({ media_type, data }) => ({ media_type, data })),
        });
        if (cancelled) return;
        if (plan.deliveries.length) {
          const [{ count: position }, { count: points }] = await Promise.all([
            supabase.from("deliveries").select("id", { count: "exact", head: true }).eq("home_id", item.home_id),
            supabase.from("pickup_points").select("id", { count: "exact", head: true }).eq("home_id", item.home_id),
          ]);
          if (!cancelled) setRouted({ to: "delivery", text, images, plan, position: position ?? 0, points: points ?? 0 });
          return;
        }
      } catch (e) {
        // Not readable as a parcel (or the AI is unavailable): quick add reads it, and shows any error itself.
        console.error("[nestly] shared item routing failed", e);
      }
      if (!cancelled) setRouted({ to: "quick", text, images });
    })();
    return () => {
      cancelled = true;
    };
  }, [item]);

  const finish = async (changed: boolean) => {
    if (item) await supabase.from("share_inbox").delete().eq("id", item.id);
    if (changed) announceDataChanged();
    setRouted(null);
    setItem(null);
    busy.current = false;
    check(); // the next one, if more were shared
  };

  if (!item) return null;
  if (!routed)
    return (
      <Modal open onClose={() => finish(false)} title="שותף מהאייפון">
        <p className="section-sub" style={{ display: "flex", gap: 8, alignItems: "center" }} role="status">
          <Sparkles size={16} className="nst-ai-pulse" style={{ color: "var(--accent)", flex: "none" }} /> קורא את מה ששיתפת…
        </p>
      </Modal>
    );
  if (routed.to === "delivery")
    return (
      <DeliveryAi
        homeId={item.home_id}
        userId={userId}
        position={routed.position}
        pointCount={routed.points}
        initial={{ text: routed.text, images: routed.images, plan: routed.plan }}
        onClose={() => finish(false)}
        onDone={() => finish(true)}
      />
    );
  return <QuickAdd initial={{ text: routed.text, images: routed.images }} onClose={() => finish(true)} />;
}
