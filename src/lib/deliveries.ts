import { supabase } from "./supabase";
import { newId } from "./optimistic";
import { parseISODate, toISODate } from "./dates";
import type { TablesUpdate } from "../types/database";

/** A parcel as the AI read it from a message (the `delivery` AI action). */
export type DeliveryPlan = {
  name: string;
  existing_id: string | null;
  existing_name: string | null;
  arrived: boolean;
  point_id: string | null;
  point_name: string | null;
  new_point: { name: string; location: string | null; hold_days: number | null } | null;
  code: string | null;
  arrived_on: string | null;
  return_by: string | null;
  hold_days: number | null;
};

const addDaysIso = (iso: string, days: number) => {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
};

/**
 * Write parcels read from a message: a pickup point that isn't on the list is
 * created (once, however many parcels wait there); a parcel already listed moves
 * on to "arrived" and keeps its own name; a new one is added. Returns how many
 * parcels changed and an undo that puts everything back as it was.
 */
export async function saveDeliveries(
  plans: DeliveryPlan[],
  opts: { homeId: string; userId: string | null; position: number; pointCount: number },
): Promise<{ changed: number; undo: () => Promise<void> }> {
  const { homeId, userId } = opts;
  const createdPoints: string[] = [];
  const createdDeliveries: string[] = [];
  const before: { id: string; row: TablesUpdate<"deliveries"> }[] = [];
  const undo = async () => {
    for (const b of before) await supabase.from("deliveries").update(b.row).eq("id", b.id);
    if (createdDeliveries.length) await supabase.from("deliveries").delete().in("id", createdDeliveries);
    if (createdPoints.length) await supabase.from("pickup_points").delete().in("id", createdPoints);
  };

  // New pickup points first, once each, so two parcels at one new locker share it.
  const made = new Map<string, { id: string; hold: number }>();
  let pointAt = opts.pointCount;
  for (const d of plans) {
    if (!d.arrived || d.point_id || !d.new_point || made.has(d.new_point.name)) continue;
    const id = newId();
    const hold = d.new_point.hold_days ?? 3;
    const { error } = await supabase.from("pickup_points").insert({ id, home_id: homeId, name: d.new_point.name, location: d.new_point.location, hold_days: hold, position: pointAt++ });
    if (error) throw error;
    createdPoints.push(id);
    made.set(d.new_point.name, { id, hold });
  }

  let at = opts.position;
  let changed = 0;
  for (const d of plans) {
    const point = d.new_point ? made.get(d.new_point.name) : undefined;
    const pointId = d.arrived ? d.point_id ?? point?.id ?? null : null;
    const arrivedOn = d.arrived_on ?? toISODate(new Date());
    const hold = d.hold_days ?? point?.hold ?? 3;
    // At a pickup point: stage 1, and the return clock runs from the day it arrived.
    const arrival = pointId ? { stage: 1, pickup_point_id: pointId, arrived_on: arrivedOn, return_by: d.return_by ?? addDaysIso(arrivedOn, hold) } : {};
    const code = d.code ? { pickup_code: d.code } : {};
    if (d.existing_id) {
      // Already listed: it keeps its own name; only what the message adds changes.
      if (!pointId && !d.code) continue;
      const { data: was } = await supabase.from("deliveries").select("stage, pickup_point_id, arrived_on, return_by, pickup_code").eq("id", d.existing_id).maybeSingle();
      const { error } = await supabase.from("deliveries").update({ ...arrival, ...code }).eq("id", d.existing_id);
      if (error) throw error;
      if (was) before.push({ id: d.existing_id, row: was });
    } else {
      const id = newId();
      const { error } = await supabase.from("deliveries").insert({ id, home_id: homeId, name: d.name, stage: 0, position: at++, created_by: userId, ...arrival, ...code });
      if (error) throw error;
      createdDeliveries.push(id);
    }
    changed++;
  }
  return { changed, undo };
}
