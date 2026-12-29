import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Check, Sparkles, DoorOpen, X, GripVertical, ChevronDown, Printer, Pencil, Hand, CalendarDays } from "lucide-react";
import { useDoneLast } from "../lib/doneLast";
import { supabase } from "../lib/supabase";
import { useOnResume, useSeedFromCache, writeCache } from "../lib/cache";
import { useHome } from "../context/HomeContext";
import { useAuth } from "../context/AuthContext";
import { Collapse, EmptyState, FullPageSpinner, SegLens } from "../components/ui";
import { startOfWeek, addDays, dayLabel, formatDayMonth } from "../lib/dates";
import { useDragReorder } from "../lib/dragReorder";
import { reinsert, removeWithUndo } from "../lib/undo";
import { bgWrite, newId } from "../lib/optimistic";
import { exportChecklistPdf } from "../lib/checklistPdf";
import type { Tables } from "../types/database";
import { Sticker } from "../components/Stickers";
import { periodKeyFor } from "../lib/cleaningDay";
import CleaningPlanSheet, { type CleaningPlan } from "../components/CleaningPlanSheet";
import PersonTag from "../components/PersonTag";

type CleaningTask = Tables<"cleaning_tasks">;
type Room = Tables<"cleaning_rooms">;
const ROOM_SUGGESTIONS = ["מטבח", "סלון", "חדר שינה", "חדר שינה הורים", "חדר ילדים", "שירותים", "שירותים הורים", "מקלחת", "מרפסת", "כניסה"];

type Plans = Record<string, CleaningPlan>;
const NO_PLAN: CleaningPlan = { user_id: null, planned_date: null };

export default function Cleaning() {
  const { homeId } = useHome();
  const { user } = useAuth();
  const [tab, setTab] = useState<"weekly" | "monthly">("weekly");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tasks, setTasks] = useState<CleaningTask[]>([]);
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());
  // Who took each task this period, and for which day.
  const [plans, setPlans] = useState<Plans>({});
  const planEdits = useRef(0);
  const [planFor, setPlanFor] = useState<CleaningTask | null>(null);
  const [loading, setLoading] = useState(true);
  const [newRoom, setNewRoom] = useState("");
  const [exporting, setExporting] = useState(false);

  const periodKey = useMemo(() => periodKeyFor(tab), [tab]);

  const load = useCallback(async () => {
    if (!homeId) return;
    const editsBefore = planEdits.current;
    const [r, t] = await Promise.all([
      supabase.from("cleaning_rooms").select("*").eq("home_id", homeId).eq("frequency", tab).order("position").order("created_at"),
      supabase.from("cleaning_tasks").select("*").eq("home_id", homeId).eq("frequency", tab).order("position").order("created_at"),
    ]);
    setRooms(r.data ?? []);
    const list = t.data ?? [];
    setTasks(list);
    let done: string[] = [];
    const planned: Plans = {};
    if (list.length) {
      const [{ data: comps }, { data: planRows }] = await Promise.all([
        supabase.from("cleaning_completions").select("cleaning_task_id").eq("period_key", periodKey).in("cleaning_task_id", list.map((x) => x.id)),
        supabase.from("cleaning_plans").select("cleaning_task_id, user_id, planned_date").eq("home_id", homeId).eq("period_key", periodKey),
      ]);
      done = (comps ?? []).map((c) => c.cleaning_task_id);
      (planRows ?? []).forEach((p) => (planned[p.cleaning_task_id] = { user_id: p.user_id, planned_date: p.planned_date }));
    }
    setDoneIds(new Set(done));
    // A choice made while this was loading is newer than what came back.
    if (planEdits.current === editsBefore) setPlans(planned);
    setLoading(false);
    writeCache(`clean.${homeId}.${tab}.${periodKey}`, { rooms: r.data ?? [], tasks: list, done, plans: planned });
  }, [homeId, tab, periodKey]);
  useSeedFromCache<{ rooms: Room[]; tasks: CleaningTask[]; done: string[]; plans?: Plans }>(homeId && `clean.${homeId}.${tab}.${periodKey}`, (c) => {
    setRooms(c.rooms);
    setTasks(c.tasks);
    setDoneIds(new Set(c.done));
    setPlans(c.plans ?? {});
    setLoading(false);
  });

  useEffect(() => {
    load();
  }, [load]);
  useOnResume(load);

  const addRoom = () => {
    if (!newRoom.trim() || !homeId) return;
    const id = newId();
    const row: Room = { id, home_id: homeId, name: newRoom.trim(), frequency: tab, position: rooms.length, created_at: new Date().toISOString() };
    setRooms((prev) => [...prev, row]);
    setNewRoom("");
    bgWrite(supabase.from("cleaning_rooms").insert({ id, home_id: homeId, name: row.name, frequency: tab, position: row.position }), load);
  };
  const removeRoom = (id: string) => {
    const at = rooms.findIndex((r) => r.id === id);
    const room = rooms[at];
    if (!room) return;
    const local = tasks.filter((t) => t.room_id === id);
    setRooms((prev) => prev.filter((r) => r.id !== id));
    setTasks((prev) => prev.filter((t) => t.room_id !== id));
    // Deleting a room un-files its tasks (room_id → null) in every period, not just
    // the one on screen; remember which they were so Undo can file them back.
    let filed: string[] = [];
    removeWithUndo({
      message: "החדר נמחק",
      description: room.name,
      remove: async () => {
        filed = ((await supabase.from("cleaning_tasks").select("id").eq("room_id", id)).data ?? []).map((t) => t.id);
        return supabase.from("cleaning_rooms").delete().eq("id", id);
      },
      undoLocal: () => {
        setRooms((prev) => reinsert(prev, [room], at));
        setTasks((prev) => reinsert(prev, local));
      },
      restore: async () => {
        const r = await supabase.from("cleaning_rooms").insert(room);
        return r.error || !filed.length ? r : supabase.from("cleaning_tasks").update({ room_id: id }).in("id", filed);
      },
      reload: load,
    });
  };
  const renameRoom = (id: string, name: string) => {
    const n = name.trim();
    if (!n) return;
    setRooms((prev) => prev.map((r) => (r.id === id ? { ...r, name: n } : r)));
    bgWrite(supabase.from("cleaning_rooms").update({ name: n }).eq("id", id), load);
  };
  const addTask = (roomId: string | null, title: string) => {
    if (!title.trim() || !homeId) return;
    const id = newId();
    const row: CleaningTask = { id, home_id: homeId, title: title.trim(), room_id: roomId, room: null, frequency: tab, position: tasks.length, assigned_to: null, created_by: user?.id ?? null, created_at: new Date().toISOString() };
    setTasks((prev) => [...prev, row]);
    bgWrite(supabase.from("cleaning_tasks").insert({ id, home_id: homeId, title: row.title, room_id: roomId, frequency: tab, created_by: user?.id ?? null }), load);
  };
  const toggle = (t: CleaningTask) => {
    const has = doneIds.has(t.id);
    setDoneIds((prev) => {
      const n = new Set(prev);
      if (has) n.delete(t.id);
      else n.add(t.id);
      return n;
    });
    if (has) {
      bgWrite(supabase.from("cleaning_completions").delete().eq("cleaning_task_id", t.id).eq("period_key", periodKey), load);
    } else {
      bgWrite(supabase.from("cleaning_completions").insert({ cleaning_task_id: t.id, home_id: t.home_id, period_key: periodKey, done_by: user?.id ?? null }), load);
    }
  };
  const changePlan = (t: CleaningTask, change: Partial<CleaningPlan>) => {
    planEdits.current++;
    setPlans((prev) => ({ ...prev, [t.id]: { ...(prev[t.id] ?? NO_PLAN), ...change } }));
    // Only what changed is sent, so quick taps on the person and the day can't undo each other.
    bgWrite(supabase.from("cleaning_plans").upsert({ cleaning_task_id: t.id, home_id: t.home_id, period_key: periodKey, ...change }, { onConflict: "cleaning_task_id,period_key" }), load);
  };
  const openPlan = (t: CleaningTask) => {
    setPlanFor(t);
    load(); // someone else may have taken it since this screen loaded
  };
  const removeTask = (id: string) => {
    const at = tasks.findIndex((t) => t.id === id);
    const row = tasks[at];
    if (!row) return;
    const wasDone = doneIds.has(id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    // The delete cascades over the task's ticks and plans in every period; keep them.
    let ticks: Tables<"cleaning_completions">[] = [];
    let kept: Tables<"cleaning_plans">[] = [];
    removeWithUndo({
      message: "המשימה נמחקה",
      description: row.title,
      remove: async () => {
        [ticks, kept] = await Promise.all([
          supabase.from("cleaning_completions").select("*").eq("cleaning_task_id", id).then((r) => r.data ?? []),
          supabase.from("cleaning_plans").select("*").eq("cleaning_task_id", id).then((r) => r.data ?? []),
        ]);
        return supabase.from("cleaning_tasks").delete().eq("id", id);
      },
      undoLocal: () => {
        setTasks((prev) => reinsert(prev, [row], at));
        if (wasDone) setDoneIds((prev) => new Set(prev).add(id));
      },
      restore: async () => {
        const r = await supabase.from("cleaning_tasks").insert(row);
        if (r.error) return r;
        const back = await Promise.all([
          ticks.length ? supabase.from("cleaning_completions").insert(ticks) : r,
          kept.length ? supabase.from("cleaning_plans").insert(kept) : r,
        ]);
        return back.find((b) => b.error) ?? r;
      },
      reload: load,
    });
  };
  const renameTask = (id: string, title: string) => {
    const n = title.trim();
    if (!n) return;
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, title: n } : t)));
    bgWrite(supabase.from("cleaning_tasks").update({ title: n }).eq("id", id), load);
  };
  const reorderRooms = useCallback(
    async (ids: string[]) => {
      await Promise.all(ids.map((id, i) => supabase.from("cleaning_rooms").update({ position: i }).eq("id", id)));
      load();
    },
    [load]
  );
  const reorderTasks = useCallback(
    async (ids: string[]) => {
      await Promise.all(ids.map((id, i) => supabase.from("cleaning_tasks").update({ position: i }).eq("id", id)));
      load();
    },
    [load]
  );

  const tasksByRoom = useMemo(() => {
    const m = new Map<string, CleaningTask[]>();
    tasks.forEach((t) => {
      const key = t.room_id ?? "__none__";
      (m.get(key) ?? m.set(key, []).get(key)!).push(t);
    });
    return m;
  }, [tasks]);

  const roomDrag = useDragReorder(rooms, reorderRooms);
  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);

  const doneCount = tasks.filter((t) => doneIds.has(t.id)).length;
  const noRoomTasks = tasksByRoom.get("__none__") ?? [];

  const periodLabel = (() => {
    if (tab === "weekly") {
      const s = startOfWeek(new Date());
      return `שבוע ${formatDayMonth(s)} – ${formatDayMonth(addDays(s, 6))}`;
    }
    return new Date().toLocaleDateString("he-IL", { month: "long", year: "numeric" });
  })();

  const exportSheet = async () => {
    // Follow the order shown on screen, including a drag that has not been reloaded yet.
    const sections = [
      ...roomDrag.order
        .map((rid) => roomById.get(rid))
        .filter((r): r is Room => !!r)
        .map((r) => ({ title: r.name, items: (tasksByRoom.get(r.id) ?? []).map((t) => t.title) })),
      { title: "ללא חדר", items: noRoomTasks.map((t) => t.title) },
    ];
    setExporting(true);
    try {
      await exportChecklistPdf({
        title: `דף ניקיון ${tab === "weekly" ? "שבועי" : "חודשי"}`,
        subtitle: periodLabel,
        sections,
        filename: `דף-ניקיון-${tab === "weekly" ? "שבועי" : "חודשי"}.pdf`,
      });
    } catch (e) {
      console.error(e);
      toast.error("לא הצלחנו להכין את ה-PDF", { description: "נסו שוב בעוד רגע." });
    } finally {
      setExporting(false);
    }
  };

  if (loading) return <FullPageSpinner />;

  return (
    <section className="tab-content" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span className="page-title-group">
          <h1 className="page-title">ניקיון</h1>
          <Sticker name="bubbles" size={36} />
        </span>
        <button className="btn btn-sm" onClick={exportSheet} disabled={exporting} title="הורדת דף PDF להדפסה">
          <Printer size={15} /> {exporting ? "מכין…" : "הורדת PDF"}
        </button>
      </div>
      <div className="nst-seg">
        <SegLens />
        <button className={tab === "weekly" ? "active" : ""} onClick={() => setTab("weekly")}>
          משימות השבוע
        </button>
        <button className={tab === "monthly" ? "active" : ""} onClick={() => setTab("monthly")}>
          משימות החודש
        </button>
      </div>

      {tasks.length > 0 && (
        <div className="next-action is-calm">
          <span className="next-action-ico">
            <Sparkles />
          </span>
          <div className="next-action-body">
            <div className="next-action-kicker">{tab === "weekly" ? "השבוע" : "החודש"}</div>
            <div className="next-action-title">
              {doneCount}/{tasks.length} הושלמו · {Math.round((doneCount / tasks.length) * 100)}%
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 7 }}>
              <span className="nst-meter">
                <i style={{ transform: `translateX(${100 - (doneCount / tasks.length) * 100}%)` }} />
              </span>
              {doneCount === tasks.length && <span style={{ fontSize: 15 }}>🎉</span>}
            </div>
          </div>
        </div>
      )}

      {/* add room */}
      <div className="nst-card" style={{ padding: "1rem 1.1rem", display: "flex", gap: 8 }}>
        <input style={{ flex: 1 }} list="room-suggestions" placeholder="הוספת חדר חדש…" value={newRoom} onChange={(e) => setNewRoom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addRoom()} />
        <datalist id="room-suggestions">
          {ROOM_SUGGESTIONS.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <button className="btn btn-primary" style={{ padding: "0 16px" }} onClick={addRoom}>
          <DoorOpen size={18} />
        </button>
      </div>

      {rooms.length === 0 && noRoomTasks.length === 0 ? (
        <EmptyState icon={<Sparkles size={42} />} title="בואו נבנה את רשימת הניקיון" hint="הוסיפו חדרים, ותחת כל חדר את המשימות שחוזרות כל תקופה" />
      ) : (
        <>
          {roomDrag.order.map((rid) => {
            const room = roomById.get(rid);
            if (!room) return null;
            return (
            <RoomSection
              key={room.id}
              collapseKey={`${tab}:${room.id}`}
              name={room.name}
              dragRef={roomDrag.setItemRef(room.id)}
              dragHandle={rooms.length > 1 ? roomDrag.handleProps(room.id) : undefined}
              dragStyle={roomDrag.itemStyle(room.id)}
              tasks={tasksByRoom.get(room.id) ?? []}
              doneIds={doneIds}
              onAddTask={(title) => addTask(room.id, title)}
              onToggle={toggle}
              onRemoveTask={removeTask}
              onReorder={reorderTasks}
              onRemoveRoom={() => removeRoom(room.id)}
              onRename={(name) => renameRoom(room.id, name)}
              onRenameTask={renameTask}
              plans={plans}
              onPlan={openPlan}
            />
            );
          })}
          {noRoomTasks.length > 0 && (
            <RoomSection collapseKey={`${tab}:none`} name="ללא חדר" tasks={noRoomTasks} doneIds={doneIds} onAddTask={(title) => addTask(null, title)} onToggle={toggle} onRemoveTask={removeTask} onReorder={reorderTasks} onRenameTask={renameTask} plans={plans} onPlan={openPlan} />
          )}
        </>
      )}
      {planFor && <CleaningPlanSheet title={planFor.title} frequency={tab} plan={plans[planFor.id] ?? NO_PLAN} onChange={(c) => changePlan(planFor, c)} onClose={() => setPlanFor(null)} />}
    </section>
  );
}

function RoomSection({
  collapseKey,
  name,
  dragRef,
  dragHandle,
  dragStyle,
  tasks,
  doneIds,
  onAddTask,
  onToggle,
  onRemoveTask,
  onReorder,
  onRemoveRoom,
  onRename,
  onRenameTask,
  plans,
  onPlan,
}: {
  collapseKey: string;
  name: string;
  dragRef?: (el: HTMLElement | null) => void;
  dragHandle?: Record<string, unknown>;
  dragStyle?: React.CSSProperties;
  tasks: CleaningTask[];
  doneIds: Set<string>;
  onAddTask: (title: string) => void;
  onToggle: (t: CleaningTask) => void;
  onRemoveTask: (id: string) => void;
  onReorder: (ids: string[]) => void;
  onRemoveRoom?: () => void;
  onRename?: (name: string) => void;
  onRenameTask?: (id: string, title: string) => void;
  plans: Plans;
  onPlan: (t: CleaningTask) => void;
}) {
  const { members } = useHome();
  const [title, setTitle] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [editingTask, setEditingTask] = useState<string | null>(null);
  const [taskDraft, setTaskDraft] = useState("");
  const storageKey = `nestly.cleanCollapse.${collapseKey}`;
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(storageKey) === "1");
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      localStorage.setItem(storageKey, c ? "0" : "1");
      return !c;
    });
  const listRef = useRef<HTMLDivElement>(null);
  const doneLast = useDoneLast(listRef);
  const shown = useMemo(() => doneLast.sort(tasks, (t) => t.id, (t) => doneIds.has(t.id)), [tasks, doneIds, doneLast.sort]);
  // Ticks reset every week/month but the order is for good, so a drag made while
  // some tasks sit at the bottom as done must not file them there permanently:
  // the open tasks take the new order and the done ones keep the slots they had.
  const commitOrder = useCallback(
    (ids: string[]) => {
      const open = ids.filter((id) => !doneIds.has(id));
      let next = 0;
      onReorder(tasks.map((t) => (doneIds.has(t.id) ? t.id : open[next++])));
    },
    [tasks, doneIds, onReorder],
  );
  const dr = useDragReorder(shown, commitOrder);
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const submit = () => {
    onAddTask(title);
    setTitle("");
  };
  const startEdit = () => {
    setDraft(name);
    setEditing(true);
  };
  const saveEdit = () => {
    if (draft.trim() && draft.trim() !== name) onRename?.(draft);
    setEditing(false);
  };
  const done = tasks.filter((t) => doneIds.has(t.id)).length;

  return (
    <div className="nst-card" ref={dragRef} style={{ padding: "1rem 1.1rem", display: "flex", flexDirection: "column", gap: 9, ...dragStyle }}>
      {/* A long room name keeps the line; the badge and actions drop beneath it
          rather than crushing it to one word per line. */}
      <div className="room-head">
        <div className="room-head-lead">
          {dragHandle && (
            <span className="nst-grip" {...dragHandle} title="גרירה לסידור החדרים">
              <GripVertical size={17} />
            </span>
          )}
          <button onClick={toggleCollapsed} title={collapsed ? "הרחבה" : "צמצום"} style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--accent)", display: "flex", padding: 0, lineHeight: 0, flex: "none" }}>
            <ChevronDown size={18} style={{ transition: "transform 200ms var(--ease-out)", transform: collapsed ? "rotate(90deg)" : "none" }} />
          </button>
          <DoorOpen size={16} style={{ color: "var(--text-3)", flex: "none" }} />
          {editing ? (
            <>
              <input
                autoFocus
                style={{ flex: 1, minWidth: 0, font: "400 17px var(--font-body)" }}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveEdit();
                  if (e.key === "Escape") setEditing(false);
                }}
              />
              <button className="nst-check on" onClick={saveEdit} title="שמירה">
                <Check size={14} />
              </button>
            </>
          ) : (
            <h2 onClick={toggleCollapsed} style={{ font: "600 20px var(--font-display)", color: "var(--text-bright)", margin: 0, flex: 1, minWidth: 0, overflowWrap: "anywhere", cursor: "pointer" }}>{name}</h2>
          )}
        </div>
        {!editing && (
          <div className="room-head-ctrl">
            {tasks.length > 0 && (
              <span className="badge b-wt" style={{ borderRadius: 30 }}>
                {done}/{tasks.length}
              </span>
            )}
            {onRename && (
              <button className="nst-del" onClick={startEdit} title="עריכת שם החדר">
                <Pencil size={15} />
              </button>
            )}
            {onRemoveRoom && (
              <button className="nst-del" onClick={onRemoveRoom} title="מחיקת חדר">
                <Trash2 size={16} />
              </button>
            )}
          </div>
        )}
      </div>

      {tasks.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: -2 }}>
          <span className="nst-meter">
            <i style={{ transform: `translateX(${100 - (done / tasks.length) * 100}%)` }} />
          </span>
          <span style={{ font: "400 13px var(--font-body)", color: done === tasks.length ? "var(--ok)" : "var(--text-muted)", minWidth: 34, textAlign: "left" }}>
            {Math.round((done / tasks.length) * 100)}%
          </span>
        </div>
      )}

      <Collapse open={!collapsed}>
        <div ref={listRef} style={{ display: "contents" }}>
        {dr.order.map((id) => {
        const t = byId.get(id);
        if (!t) return null;
        const isDone = doneIds.has(t.id);
        const plan = plans[t.id] ?? NO_PLAN;
        const taken = members.some((m) => m.user_id === plan.user_id);
        const hasPlan = taken || !!plan.planned_date;
        return (
          <div key={t.id} className="nst-line" data-flip={t.id} ref={dr.setItemRef(t.id)} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 44, opacity: isDone ? 0.55 : 1, ...dr.itemStyle(t.id) }}>
            {editingTask === t.id ? (
              <>
                <input
                  autoFocus
                  style={{ flex: 1, font: "400 17px var(--font-body)" }}
                  value={taskDraft}
                  onChange={(e) => setTaskDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      if (taskDraft.trim() && taskDraft.trim() !== t.title) onRenameTask?.(t.id, taskDraft);
                      setEditingTask(null);
                    }
                    if (e.key === "Escape") setEditingTask(null);
                  }}
                />
                <button
                  className="nst-check on"
                  title="שמירה"
                  onClick={() => {
                    if (taskDraft.trim() && taskDraft.trim() !== t.title) onRenameTask?.(t.id, taskDraft);
                    setEditingTask(null);
                  }}
                >
                  <Check size={14} />
                </button>
              </>
            ) : (
              <>
                {tasks.length > 1 && (
                  <span className="nst-grip" {...dr.handleProps(t.id)} title="גרירה לסידור">
                    <GripVertical size={17} />
                  </span>
                )}
                <button
                  className={`nst-check ${isDone ? "on" : ""}`}
                  onClick={() => {
                    doneLast.ticked(t.id, isDone);
                    onToggle(t);
                  }}
                >
                  <Check size={14} />
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                <span
                  onClick={() => {
                    if (!onRenameTask) return;
                    setTaskDraft(t.title);
                    setEditingTask(t.id);
                  }}
                  style={{ display: "block", overflowWrap: "anywhere", font: "400 17px var(--font-body)", color: "var(--text-bright)", textDecoration: isDone ? "line-through" : "none", cursor: onRenameTask ? "pointer" : "default" }}
                >
                  {t.title}
                </span>
                {hasPlan && (
                  <button className="nst-meta clean-plan" onClick={() => onPlan(t)} title="מי עושה ובאיזה יום">
                    <PersonTag members={members} userId={plan.user_id} />
                    {plan.planned_date && (
                      <span className="nst-tag">
                        <CalendarDays /> {dayLabel(plan.planned_date)}
                      </span>
                    )}
                  </button>
                )}
                </div>
                {!hasPlan && !isDone && (
                  <button className="nst-del clean-take" onClick={() => onPlan(t)} title="לקחת על עצמי או לקבוע יום" aria-label={`לקחת על עצמי או לקבוע יום: ${t.title}`}>
                    <Hand />
                  </button>
                )}
                {onRenameTask && (
                  <button
                    className="nst-del"
                    title="עריכת המשימה"
                    onClick={() => {
                      setTaskDraft(t.title);
                      setEditingTask(t.id);
                    }}
                  >
                    <Pencil size={14} />
                  </button>
                )}
                <button className="nst-del" onClick={() => onRemoveTask(t.id)}>
                  <X size={16} />
                </button>
              </>
            )}
          </div>
        );
        })}
        </div>

        <div style={{ display: "flex", gap: 8, marginTop: 2 }}>
          <input style={{ flex: 1 }} placeholder="הוספת משימה…" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
          <button className="btn" style={{ padding: "0 14px" }} onClick={submit}>
            <Plus size={16} />
          </button>
        </div>
      </Collapse>
    </div>
  );
}
