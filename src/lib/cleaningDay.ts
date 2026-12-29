import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { bgWrite } from "./optimistic";
import { readCache, useOnResume, writeCache } from "./cache";
import { startOfWeek, toISODate } from "./dates";

/** Ticks and plans belong to a week (its first day) or a month (YYYY-MM). */
export function periodKeyFor(freq: "weekly" | "monthly", d = new Date()) {
  if (freq === "weekly") return toISODate(startOfWeek(d));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** A cleaning task planned for a day, as the home screen and the schedule show it. */
export type PlannedCleaning = {
  taskId: string;
  title: string;
  room: string | null;
  userId: string | null;
  periodKey: string;
  plannedDate: string;
  /** The day it shows on: an open one whose day has passed waits on today while its week/month lasts. */
  date: string;
  done: boolean;
};

type Row = {
  cleaning_task_id: string;
  period_key: string;
  user_id: string | null;
  planned_date: string;
  cleaning_tasks: { title: string; position: number; cleaning_rooms: { name: string } | null } | null;
};

/** The cleaning tasks planned between two days (inclusive), and ticking them. */
export function usePlannedCleaning(homeId: string | null, from: string, to: string, userId: string | null) {
  const key = homeId ? `cleanplan.${homeId}.${from}.${to}` : null;
  const [state, setState] = useState<{ key: string | null; items: PlannedCleaning[] }>(() => ({ key, items: readCache<PlannedCleaning[]>(key) ?? [] }));
  // The range on screen changed (another week): never show the previous one's rows under it.
  const items = state.key === key ? state.items : readCache<PlannedCleaning[]>(key) ?? [];
  const current = useRef(key);
  current.current = key;

  const load = useCallback(async () => {
    if (!homeId || !key) return;
    const today = toISODate(new Date());
    const periods = [periodKeyFor("weekly"), periodKeyFor("monthly")];
    // Reach back to the start of the running week and month, for what is still waiting from an earlier day.
    const since = [from, periods[0], `${periods[1]}-01`].sort()[0];
    const { data, error } = await supabase
      .from("cleaning_plans")
      .select("cleaning_task_id, period_key, user_id, planned_date, cleaning_tasks(title, position, cleaning_rooms(name))")
      .eq("home_id", homeId)
      .gte("planned_date", since)
      .lte("planned_date", to)
      .order("planned_date");
    if (error) return;
    const rows = ((data as unknown as Row[]) ?? []).filter((r) => r.cleaning_tasks);
    const done = new Set<string>();
    if (rows.length) {
      const { data: comps, error: compsError } = await supabase
        .from("cleaning_completions")
        .select("cleaning_task_id, period_key")
        .in("cleaning_task_id", [...new Set(rows.map((r) => r.cleaning_task_id))])
        .in("period_key", [...new Set(rows.map((r) => r.period_key))]);
      if (compsError) return;
      (comps ?? []).forEach((c) => done.add(`${c.cleaning_task_id}:${c.period_key}`));
    }
    const list = rows
      .map((r): PlannedCleaning => {
        const isDone = done.has(`${r.cleaning_task_id}:${r.period_key}`);
        const waiting = !isDone && r.planned_date < today && periods.includes(r.period_key);
        return {
          taskId: r.cleaning_task_id,
          title: r.cleaning_tasks!.title,
          room: r.cleaning_tasks!.cleaning_rooms?.name ?? null,
          userId: r.user_id,
          periodKey: r.period_key,
          plannedDate: r.planned_date,
          date: waiting ? today : r.planned_date,
          done: isDone,
        };
      })
      .filter((p) => p.date >= from && p.date <= to)
      .sort((a, b) => Number(a.done) - Number(b.done));
    writeCache(key, list);
    if (current.current === key) setState({ key, items: list });
  }, [homeId, key, from, to]);

  useEffect(() => {
    load();
  }, [load]);
  useOnResume(load);

  const toggle = (p: PlannedCleaning) => {
    setState({ key, items: items.map((x) => (x.taskId === p.taskId && x.periodKey === p.periodKey ? { ...x, done: !p.done } : x)) });
    bgWrite(
      p.done
        ? supabase.from("cleaning_completions").delete().eq("cleaning_task_id", p.taskId).eq("period_key", p.periodKey)
        : supabase.from("cleaning_completions").insert({ cleaning_task_id: p.taskId, home_id: homeId!, period_key: p.periodKey, done_by: userId }),
      load,
    );
  };

  return { items, toggle };
}
