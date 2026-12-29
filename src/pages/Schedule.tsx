import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { Plus, Trash2, ChevronRight, ChevronLeft, Check, Clock, Repeat, X, CalendarDays, ListChecks, Pencil, GripVertical, Library, History, ListTodo, TriangleAlert, UtensilsCrossed, CalendarArrowDown, CalendarRange, UserRound, Copy } from "lucide-react";
import ActionSheet, { type SheetAction } from "../components/ActionSheet";
import { useLongPress } from "../lib/longPress";
import { toast } from "sonner";
import { AiButton, PickRow, usePicks } from "../components/AiParts";
import { aiErrorText, callAi } from "../lib/ai";
import { useDoneLast } from "../lib/doneLast";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useOnResume, useSeedFromCache, writeCache } from "../lib/cache";
import { useHome } from "../context/HomeContext";
import { useAuth } from "../context/AuthContext";
import { Modal, EmptyState, FullPageSpinner } from "../components/ui";
import { DAYS_HE, DAYS_HE_SHORT, MEAL_LABEL, MEAL_ORDER, TASK_CATEGORIES, type TaskCategory } from "../lib/constants";
import { addDays, carriedLabel, formatDayMonth, formatTime, isToday, parseISODate, startOfWeek, toISODate, weekDates } from "../lib/dates";
import { reinsert, removeWithUndo } from "../lib/undo";
import { bgWrite, newId } from "../lib/optimistic";
import { useDragReorder } from "../lib/dragReorder";
import type { Tables } from "../types/database";
import { Sticker } from "../components/Stickers";
import { usePlannedCleaning } from "../lib/cleaningDay";
import PlannedCleaningRow from "../components/PlannedCleaningRow";

// The week's meals, shown on their day (display only: a dinner isn't a task to
// tick off, carry over or be reminded about).
type DayMeal = { id: string; day_of_week: number | null; meal_type: string | null; all_week: boolean; dishes: { name: string } | null };

type Task = Tables<"schedule_tasks">;
type RecurringTask = Tables<"recurring_tasks">;

export default function Schedule() {
  const { homeId, members } = useHome();
  const { user } = useAuth();
  // Other screens can open the schedule on a given day (navigate state { date }).
  const opened = (useLocation().state as { date?: string } | null)?.date;
  const [weekStart, setWeekStart] = useState(() => startOfWeek(opened ? parseISODate(opened) : new Date()));
  const [selected, setSelected] = useState(() => (opened ? parseISODate(opened) : new Date()));
  const [tasks, setTasks] = useState<Task[]>([]);
  const [subCounts, setSubCounts] = useState<Record<string, { done: number; total: number }>>({});
  const [meals, setMeals] = useState<DayMeal[]>([]);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [showRecurring, setShowRecurring] = useState(false);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [editTask, setEditTask] = useState<Task | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  // The task whose quick actions are open (long press).
  const [menuFor, setMenuFor] = useState<Task | null>(null);
  const longPress = useLongPress();
  const [templates, setTemplates] = useState<Tables<"task_templates">[]>([]);

  const days = weekDates(weekStart);
  const weekFrom = toISODate(weekStart);
  const weekTo = toISODate(addDays(weekStart, 6));
  const selectedIso = toISODate(selected);
  // Cleaning tasks planned for a day of this week show under that day's tasks.
  const cleaning = usePlannedCleaning(homeId, weekFrom, weekTo, user?.id ?? null);
  const dayCleaning = cleaning.items.filter((c) => c.date === selectedIso);

  const load = useCallback(async () => {
    if (!homeId) return;
    const [{ data }, { data: mealRows }] = await Promise.all([
      supabase.from("schedule_tasks").select("*").eq("home_id", homeId).gte("scheduled_date", weekFrom).lte("scheduled_date", weekTo).order("position").order("start_time", { nullsFirst: true }),
      // The schedule's week starts on Sunday, as the menu's does.
      supabase.from("weekly_meals").select("id, day_of_week, meal_type, all_week, dishes(name)").eq("home_id", homeId).eq("week_start", weekFrom),
    ]);
    const list = data ?? [];
    const weekMeals = (mealRows as unknown as DayMeal[]) ?? [];
    setTasks(list);
    setMeals(weekMeals);
    const ids = list.map((t) => t.id);
    let counts: Record<string, { done: number; total: number }> = {};
    if (ids.length) {
      const { data: subs } = await supabase.from("task_subtasks").select("task_id, is_done").in("task_id", ids);
      const c: Record<string, { done: number; total: number }> = {};
      (subs ?? []).forEach((s) => {
        c[s.task_id] = c[s.task_id] ?? { done: 0, total: 0 };
        c[s.task_id].total++;
        if (s.is_done) c[s.task_id].done++;
      });
      counts = c;
    }
    setSubCounts(counts);
    setLoading(false);
    writeCache(`sched.${homeId}.${weekFrom}`, { tasks: list, subCounts: counts, meals: weekMeals });
  }, [homeId, weekFrom, weekTo]);
  useSeedFromCache<{ tasks: Task[]; subCounts: Record<string, { done: number; total: number }>; meals?: DayMeal[] }>(homeId && `sched.${homeId}.${weekFrom}`, (c) => {
    setTasks(c.tasks);
    setSubCounts(c.subCounts);
    setMeals(c.meals ?? []);
    setLoading(false);
  });
  useEffect(() => {
    load();
  }, [load]);
  useOnResume(load);

  const loadTemplates = useCallback(async () => {
    if (!homeId) return;
    const { data } = await supabase.from("task_templates").select("*").eq("home_id", homeId).order("position").order("created_at");
    setTemplates(data ?? []);
    writeCache(`tmpl.${homeId}`, data ?? []);
  }, [homeId]);
  useSeedFromCache<Tables<"task_templates">[]>(homeId && `tmpl.${homeId}`, setTemplates);
  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const nameFor = (uid: string | null) => members.find((m) => m.user_id === uid)?.profile?.display_name ?? "";
  const listRef = useRef<HTMLDivElement>(null);
  // A ticked task sinks to the bottom of the day once the ticking stops.
  const doneLast = useDoneLast(listRef);
  // Manual order wins; tasks never dragged all sit at position 0 and fall back to time order.
  const dayTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.scheduled_date === selectedIso)
        .sort((a, b) => a.position - b.position || (a.start_time ?? "99").localeCompare(b.start_time ?? "99")),
    [tasks, selectedIso]
  );
  const countFor = (iso: string) => tasks.filter((t) => t.scheduled_date === iso).length + cleaning.items.filter((c) => c.date === iso).length;
  // The selected day's meals, grouped by meal in the order of the day.
  const dayMeals = useMemo(() => {
    const onDay = meals.filter((m) => !m.all_week && m.day_of_week === selected.getDay());
    return MEAL_ORDER.map((t) => [t, onDay.filter((m) => (m.meal_type ?? "other") === t).map((m) => m.dishes?.name ?? "מאכל")] as const).filter(([, names]) => names.length);
  }, [meals, selected]);

  const toggle = (t: Task) => {
    doneLast.ticked(t.id, t.is_done);
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, is_done: !x.is_done } : x)));
    bgWrite(supabase.from("schedule_tasks").update({ is_done: !t.is_done }).eq("id", t.id), load);
  };
  const remove = (id: string) => {
    const at = tasks.findIndex((x) => x.id === id);
    const row = tasks[at];
    if (!row) return;
    setTasks((prev) => prev.filter((x) => x.id !== id));
    // The delete cascades over the task's checklist, so keep a copy to put back.
    let subs: Tables<"task_subtasks">[] = [];
    removeWithUndo({
      message: "המשימה נמחקה",
      description: row.title,
      remove: async () => {
        subs = (await supabase.from("task_subtasks").select("*").eq("task_id", id)).data ?? [];
        return supabase.from("schedule_tasks").delete().eq("id", id);
      },
      undoLocal: () => setTasks((prev) => reinsert(prev, [row], at)),
      restore: async () => {
        const r = await supabase.from("schedule_tasks").insert(row);
        return r.error || !subs.length ? r : supabase.from("task_subtasks").insert(subs);
      },
      reload: load,
    });
  };

  const reorder = useCallback(
    async (ids: string[]) => {
      await Promise.all(ids.map((id, i) => supabase.from("schedule_tasks").update({ position: i }).eq("id", id)));
      load();
    },
    [load]
  );
  // A day only has meaningful positions once it has been dragged; until then every
  // row sits at 0 and sorts by time, so a new task must join them at 0 rather than
  // land beneath them. Computed for the date being saved, not the day on screen.
  const positionFor = useCallback(
    (iso: string) => {
      const onDay = tasks.filter((t) => t.scheduled_date === iso);
      const max = onDay.reduce((m, t) => Math.max(m, t.position), 0);
      return max === 0 ? 0 : max + 1;
    },
    [tasks]
  );
  /** To another day, keeping its time; it goes on that day as a new task would. */
  const moveTo = (t: Task, iso: string) => {
    const position = positionFor(iso);
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, scheduled_date: iso, position, carried_from: null } : x)));
    bgWrite(supabase.from("schedule_tasks").update({ scheduled_date: iso, position, carried_from: null, reminded: false }).eq("id", t.id), load);
    const day = parseISODate(iso);
    toast.success(`"${t.title}" עברה ליום ${DAYS_HE[day.getDay()]}`, {
      action: { label: "למשימה", onClick: () => { setWeekStart(startOfWeek(day)); setSelected(day); } },
    });
  };
  const assign = (t: Task, uid: string | null) => {
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, assigned_to: uid } : x)));
    bgWrite(supabase.from("schedule_tasks").update({ assigned_to: uid }).eq("id", t.id), load);
  };
  /** Another one like it, the same day: without its checklist, a repeat link or a list twin. */
  const duplicate = (t: Task) => {
    const id = newId();
    const row: Task = { ...t, id, is_done: false, carried_from: null, recurring_id: null, personal_task_id: null, reminded: false, position: positionFor(t.scheduled_date), created_at: new Date().toISOString() };
    setTasks((prev) => [...prev, row]);
    const { created_at: _c, ...insert } = row;
    bgWrite(supabase.from("schedule_tasks").insert(insert), load);
  };
  const actionsFor = (t: Task): SheetAction[] => {
    const todayIso = toISODate(new Date());
    // From the task's day, or from today for one still waiting from an earlier day.
    const from = parseISODate(t.scheduled_date < todayIso ? todayIso : t.scheduled_date);
    const next = toISODate(addDays(from, 1));
    const tomorrow = toISODate(addDays(new Date(), 1));
    const nextWeek = toISODate(addDays(parseISODate(t.scheduled_date), 7));
    return [
      { label: next === tomorrow ? "העברה למחר" : `העברה ליום ${DAYS_HE[parseISODate(next).getDay()]}`, icon: <CalendarArrowDown />, run: () => moveTo(t, next) },
      { label: "שבוע קדימה", icon: <CalendarRange />, hint: `ליום ${DAYS_HE[parseISODate(nextWeek).getDay()]} ${formatDayMonth(parseISODate(nextWeek))}`, run: () => moveTo(t, nextWeek) },
      {
        label: "שיוך ל…",
        icon: <UserRound />,
        hint: nameFor(t.assigned_to) || "לא משויכת",
        options: [
          ...members.map((m) => ({ label: m.profile?.display_name ?? "בן הבית", current: t.assigned_to === m.user_id, run: () => assign(t, m.user_id) })),
          { label: "בלי שיוך", current: !t.assigned_to, run: () => assign(t, null) },
        ],
      },
      { label: "שכפול", icon: <Copy />, hint: "עוד אחת כמוה, באותו יום", run: () => duplicate(t) },
      { label: "עריכה", icon: <Pencil />, run: () => setEditTask(t) },
      { label: "מחיקה", icon: <Trash2 />, danger: true, run: () => remove(t.id) },
    ];
  };

  const shownDay = useMemo(() => doneLast.sort(dayTasks, (t) => t.id, (t) => t.is_done), [dayTasks, doneLast.sort]);
  const dr = useDragReorder(shownDay, reorder);
  const byId = useMemo(() => new Map(dayTasks.map((t) => [t.id, t])), [dayTasks]);

  if (loading) return <FullPageSpinner />;

  return (
    <section className="tab-content" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <span className="page-title-group">
          <h1 className="page-title">לוז שבועי</h1>
          <Sticker name="calendar" size={36} />
        </span>
        <button className="btn btn-sm" onClick={() => setShowRecurring(true)}>
          <Repeat size={15} /> משימות קבועות
        </button>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button className="nst-iconbtn plain" onClick={() => setWeekStart((w) => addDays(w, -7))}>
          <ChevronRight />
        </button>
        <div className="nst-daypick" style={{ flex: 1 }}>
          {days.map((d) => {
            const iso = toISODate(d);
            const cls = `${iso === selectedIso ? "sel" : ""} ${isToday(d) ? "today" : ""}`;
            return (
              <button key={iso} className={`nst-day ${cls}`} onClick={() => setSelected(d)}>
                <span className="dow">{DAYS_HE_SHORT[d.getDay()]}</span>
                <span className="dnum">{d.getDate()}</span>
                {countFor(iso) > 0 && <span className="dot" />}
              </button>
            );
          })}
        </div>
        <button className="nst-iconbtn plain" onClick={() => setWeekStart((w) => addDays(w, 7))}>
          <ChevronLeft />
        </button>
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn btn-primary" style={{ flex: 1, justifyContent: "center", padding: 13 }} onClick={() => setAdding(true)}>
          <Plus size={18} /> משימה ל{DAYS_HE[selected.getDay()]}
        </button>
        <button className="btn" style={{ padding: "0 14px" }} onClick={() => setShowLibrary(true)} title="מאגר משימות קבוע">
          <Library size={16} /> מהמאגר
        </button>
      </div>

      {dayMeals.length > 0 && (
        <div className="nst-group">
          <button className="nst-row sched-meal" onClick={() => navigate("/cooking", { state: { week: weekFrom, day: selected.getDay() } })} title="לתפריט השבועי">
            <span className="nst-tile" style={{ background: "var(--cat-3-bg)", color: "var(--cat-3-fg)" }}>
              <UtensilsCrossed size={18} />
            </span>
            <span className="sched-meal-lines">
              {dayMeals.map(([type, names]) => (
                <p key={type}>
                  <span className="sched-meal-type">{MEAL_LABEL[type]}</span>
                  {names.join(" · ")}
                </p>
              ))}
            </span>
            <ChevronLeft size={16} style={{ flex: "none", color: "var(--text-faint)" }} aria-hidden />
          </button>
        </div>
      )}

      {dayTasks.length === 0 && dayCleaning.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={42} />}
          title="אין משימות ליום זה"
          // The nightly cleanup (supabase 0041) deletes a day's tasks 30 days after it.
          hint={selectedIso < toISODate(addDays(new Date(), -30)) ? "משימות בלוז נמחקות אוטומטית 30 יום אחרי היום שלהן." : undefined}
        />
      ) : dayTasks.length > 0 && (
        <div className="nst-group" ref={listRef}>
          {dr.order.map((id) => {
            const t = byId.get(id);
            if (!t) return null;
            const cat = TASK_CATEGORIES[t.category as TaskCategory] ?? TASK_CATEGORIES.general;
            const who = nameFor(t.assigned_to);
            const carried = carriedLabel(t.carried_from, t.scheduled_date);
            return (
              <div className="task-item lp" key={t.id} data-flip={t.id} ref={dr.setItemRef(t.id)} style={{ opacity: t.is_done ? 0.55 : 1, ...dr.itemStyle(t.id) }} {...longPress(() => setMenuFor(t))}>
                {dayTasks.length > 1 && (
                  <span className="nst-grip" {...dr.handleProps(t.id)} title="גרירה לסידור">
                    <GripVertical size={17} />
                  </span>
                )}
                <span style={{ width: 5, height: 38, borderRadius: 5, background: t.color ?? cat.color, flex: "none" }} />
                <button className={`nst-check ${t.is_done ? "on" : ""}`} onClick={() => toggle(t)}>
                  <Check size={14} />
                </button>
                <button
                  onClick={() => setDetailTask(t)}
                  style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", textAlign: "right", cursor: "pointer" }}
                >
                  <p style={{ font: "400 17px var(--font-body)", color: "var(--text-bright)", textDecoration: t.is_done ? "line-through" : "none" }}>{t.title}</p>
                  <div className="nst-meta" style={{ marginTop: 3 }}>
                    {carried && (
                      <span className="nst-tag nst-tag-carried" title="לא סומנה כבוצעה, אז עברה להיום">
                        <History /> {carried}
                      </span>
                    )}
                    {t.start_time && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                        <Clock size={12} />
                        {formatTime(t.start_time)}
                        {t.end_time && `–${formatTime(t.end_time)}`}
                      </span>
                    )}
                    {t.personal_task_id && (
                      <span className="nst-tag" title="גם ברשימת המשימות — סימון כאן מסמן גם שם">
                        <ListTodo /> גם במשימות
                      </span>
                    )}
                    <span className="nst-tag" style={{ color: cat.ink, background: cat.color + "1f" }}>{cat.label}</span>
                    {subCounts[t.id] && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 3, color: subCounts[t.id].done === subCounts[t.id].total ? "var(--accent)" : "var(--text-muted)" }}>
                        <ListChecks size={12} />
                        {subCounts[t.id].done}/{subCounts[t.id].total}
                      </span>
                    )}
                    {who && <span className="nst-meta-who" dir="auto" title={who}>{who}</span>}
                  </div>
                </button>
                <button className="nst-del" onClick={() => remove(t.id)}>
                  <Trash2 />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {dayCleaning.length > 0 && (
        <div>
          <div className="nst-group-header">ניקיון</div>
          <div className="nst-group">
            {dayCleaning.map((c) => (
              <PlannedCleaningRow key={`${c.taskId}:${c.periodKey}`} item={c} onToggle={() => cleaning.toggle(c)} />
            ))}
          </div>
        </div>
      )}

      {menuFor && <ActionSheet title={menuFor.title} actions={actionsFor(menuFor)} onClose={() => setMenuFor(null)} />}
      {(adding || editTask) && (
        <TaskModal
          homeId={homeId!}
          dateIso={selectedIso}
          initial={editTask}
          positionFor={positionFor}
          templates={templates}
          onClose={() => {
            setAdding(false);
            setEditTask(null);
          }}
          onSaved={(savedDate) => {
            setAdding(false);
            setEditTask(null);
            const d = new Date(savedDate + "T00:00:00");
            setSelected(d);
            setWeekStart(startOfWeek(d));
            load();
          }}
        />
      )}
      {showRecurring && <RecurringTaskModal homeId={homeId!} onClose={() => setShowRecurring(false)} />}
      {showLibrary && (
        <TaskLibraryModal
          homeId={homeId!}
          dateIso={selectedIso}
          dayLabel={DAYS_HE[selected.getDay()]}
          positionFor={positionFor}
          onClose={() => {
            setShowLibrary(false);
            loadTemplates();
          }}
          onAdded={() => {
            setShowLibrary(false);
            loadTemplates();
            load();
          }}
        />
      )}
      {detailTask && (
        <TaskDetailModal
          task={detailTask}
          onEdit={(t) => {
            setDetailTask(null);
            setEditTask(t);
          }}
          onClose={() => {
            setDetailTask(null);
            load();
          }}
        />
      )}
    </section>
  );
}

function TaskDetailModal({ task, onEdit, onClose }: { task: Task; onEdit: (t: Task) => void; onClose: () => void }) {
  const [subs, setSubs] = useState<Tables<"task_subtasks">[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const doneLast = useDoneLast(listRef);
  const [title, setTitle] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase.from("task_subtasks").select("*").eq("task_id", task.id).order("position").order("created_at");
    setSubs(data ?? []);
  }, [task.id]);
  useEffect(() => {
    load();
  }, [load]);

  // Past the highest position rather than the count: after a delete the count
  // falls behind, and a new row would land among the existing ones.
  const nextPosition = subs.reduce((m, s) => Math.max(m, s.position + 1), 0);
  const add = () => {
    if (!title.trim()) return;
    const id = newId();
    const row: Tables<"task_subtasks"> = { id, task_id: task.id, home_id: task.home_id, title: title.trim(), is_done: false, position: nextPosition, created_at: new Date().toISOString() };
    setSubs((prev) => [...prev, row]);
    setTitle("");
    bgWrite(supabase.from("task_subtasks").insert({ id, task_id: task.id, home_id: task.home_id, title: row.title, position: row.position }), load);
  };
  const toggle = (s: Tables<"task_subtasks">) => {
    doneLast.ticked(s.id, s.is_done);
    setSubs((prev) => prev.map((x) => (x.id === s.id ? { ...x, is_done: !x.is_done } : x)));
    bgWrite(supabase.from("task_subtasks").update({ is_done: !s.is_done }).eq("id", s.id), load);
  };
  const remove = (id: string) => {
    setSubs((prev) => prev.filter((x) => x.id !== id));
    bgWrite(supabase.from("task_subtasks").delete().eq("id", id), load);
  };
  const reorder = (ids: string[]) => {
    const at = new Map(ids.map((id, i) => [id, i]));
    const moved = subs.filter((s) => at.has(s.id) && at.get(s.id) !== s.position);
    setSubs((prev) => prev.map((s) => ({ ...s, position: at.get(s.id) ?? s.position })).sort((a, b) => a.position - b.position));
    bgWrite(
      Promise.all(moved.map((s) => supabase.from("task_subtasks").update({ position: at.get(s.id)! }).eq("id", s.id))).then((rs) => ({ error: rs.find((r) => r.error)?.error })),
      load,
    );
  };
  const shown = useMemo(() => doneLast.sort(subs, (s) => s.id, (s) => s.is_done), [subs, doneLast.sort]);
  const dr = useDragReorder(shown, reorder);
  const byId = useMemo(() => new Map(subs.map((s) => [s.id, s])), [subs]);

  // AI: break the task into steps. Proposed steps are picked, then added to the
  // checklist after what's already there.
  const [steps, setSteps] = useState<string[] | null>(null);
  const [stepsBusy, setStepsBusy] = useState(false);
  const [stepsError, setStepsError] = useState("");
  const picks = usePicks();
  const keptSteps = steps ? steps.filter((_, i) => picks.kept(`s:${i}`)) : [];
  const suggestSteps = async () => {
    setStepsBusy(true);
    setStepsError("");
    try {
      const r = await callAi<{ steps: string[] }>("breakdown", task.home_id, { title: task.title, description: task.description ?? "", existing: subs.map((s) => s.title) });
      if (!r.steps.length) setStepsError("לא מצאתי שלבים להוסיף למשימה הזו.");
      else {
        setSteps(r.steps);
        picks.reset();
      }
    } catch (e) {
      setStepsError(aiErrorText(e));
    } finally {
      setStepsBusy(false);
    }
  };
  const addSteps = async () => {
    if (!keptSteps.length) return;
    setStepsBusy(true);
    const rows = keptSteps.map((title, i) => ({ id: newId(), task_id: task.id, home_id: task.home_id, title, is_done: false, position: nextPosition + i, created_at: new Date().toISOString() }));
    setSubs((prev) => [...prev, ...rows]);
    const { error } = await supabase.from("task_subtasks").insert(rows.map(({ created_at: _c, is_done: _d, ...r }) => r));
    setStepsBusy(false);
    if (error) {
      toast.error("לא הצלחנו להוסיף את השלבים");
      load();
      return;
    }
    setSteps(null);
  };

  const done = subs.filter((s) => s.is_done).length;

  return (
    <Modal open onClose={onClose} title={task.title}>
      <button className="btn btn-block" style={{ marginBottom: "1rem" }} onClick={() => onEdit(task)}>
        <Pencil size={15} /> עריכת המשימה
      </button>
      <p className="section-sub" style={{ marginBottom: "1rem" }}>
        רשימת תת‑משימות להשלמת המשימה{subs.length ? ` · ${done}/${subs.length} הושלמו` : ""}
      </p>

      <div style={{ display: "flex", gap: 8, marginBottom: "1rem" }}>
        <input placeholder="הוספת תת‑משימה…" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button className="btn btn-primary" style={{ padding: "0 16px" }} onClick={add}>
          <Plus size={18} />
        </button>
      </div>

      {steps ? (
        <div className="nst-ai-panel" style={{ marginBottom: "1rem" }}>
          <p className="section-sub">שלבים מוצעים — הורידו את מה שלא צריך:</p>
          <div className="nst-group">
            {steps.map((s, i) => (
              <PickRow key={i} kept={picks.kept(`s:${i}`)} onToggle={() => picks.toggle(`s:${i}`)} title={s} />
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn btn-primary btn-sm" onClick={addSteps} disabled={stepsBusy || !keptSteps.length}>
              {keptSteps.length === 1 ? "הוספת שלב אחד" : `הוספת ${keptSteps.length} שלבים`}
            </button>
            <button className="btn btn-sm" onClick={() => setSteps(null)} disabled={stepsBusy}>
              ביטול
            </button>
          </div>
        </div>
      ) : (
        <div style={{ marginBottom: "1rem", display: "flex", flexDirection: "column", gap: 8 }}>
          <AiButton block busy={stepsBusy} busyLabel="מפרק לשלבים…" onClick={suggestSteps}>
            פירוק לשלבים עם AI
          </AiButton>
          {stepsError && (
            <p className="alert qa-error" role="alert">
              <TriangleAlert /> {stepsError}
            </p>
          )}
        </div>
      )}

      {subs.length === 0 ? (
        <p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 13, padding: "0.5rem 0" }}>אין תת‑משימות עדיין</p>
      ) : (
        <div className="nst-group" ref={listRef}>
          {dr.order.map((id) => {
            const s = byId.get(id);
            if (!s) return null;
            return (
              <div className="nst-row" key={s.id} data-flip={s.id} ref={dr.setItemRef(s.id)} style={{ opacity: s.is_done ? 0.55 : 1, ...dr.itemStyle(s.id) }}>
                {subs.length > 1 && (
                  <span className="nst-grip" {...dr.handleProps(s.id)} title="גרירה לסידור">
                    <GripVertical size={17} />
                  </span>
                )}
                <button className={`nst-check ${s.is_done ? "on" : ""}`} onClick={() => toggle(s)}>
                  <Check size={14} />
                </button>
                <span style={{ flex: 1, font: "400 17px var(--font-body)", color: "var(--text-bright)", textDecoration: s.is_done ? "line-through" : "none" }}>{s.title}</span>
                <button className="nst-del" onClick={() => remove(s.id)}>
                  <X size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

/**
 * A reusable library of tasks, the schedule's counterpart to `dishes` feeding the
 * weekly menu: manage the templates here, then drop one onto the selected day as
 * a real schedule_tasks row.
 */
function TaskLibraryModal({
  homeId,
  dateIso,
  dayLabel,
  positionFor,
  onClose,
  onAdded,
}: {
  homeId: string;
  dateIso: string;
  dayLabel: string;
  positionFor: (iso: string) => number;
  onClose: () => void;
  onAdded: () => void;
}) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Tables<"task_templates">[]>([]);
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [category, setCategory] = useState<TaskCategory>("general");

  const load = useCallback(async () => {
    const { data } = await supabase.from("task_templates").select("*").eq("home_id", homeId).order("position").order("created_at");
    setRows(data ?? []);
  }, [homeId]);
  useEffect(() => {
    load();
  }, [load]);

  const addTemplate = () => {
    if (!title.trim()) return;
    const id = newId();
    const row: Tables<"task_templates"> = {
      id, home_id: homeId, title: title.trim(), category, start_time: start || null, end_time: null,
      position: rows.length, created_by: user?.id ?? null, created_at: new Date().toISOString(),
    };
    setRows((prev) => [...prev, row]);
    setTitle("");
    setStart("");
    bgWrite(
      supabase.from("task_templates").insert({ id, home_id: homeId, title: row.title, category, start_time: row.start_time, position: row.position, created_by: user?.id ?? null }),
      load
    );
  };
  const removeTemplate = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
    bgWrite(supabase.from("task_templates").delete().eq("id", id), load);
  };
  const useTemplate = async (r: Tables<"task_templates">) => {
    await supabase.from("schedule_tasks").insert({
      home_id: homeId,
      title: r.title,
      scheduled_date: dateIso,
      start_time: r.start_time,
      end_time: r.end_time,
      category: r.category,
      position: positionFor(dateIso),
      created_by: user?.id ?? null,
    });
    onAdded();
  };

  return (
    <Modal open onClose={onClose} title="מאגר משימות">
      <p className="section-sub" style={{ marginTop: "-0.3rem", marginBottom: "1rem" }}>
        משימות ששמורות אצלכם קבוע. הקישו על משימה כדי להוסיף אותה ליום {dayLabel}.
      </p>

      <div style={{ background: "var(--surface-2)", borderRadius: 16, padding: 12, display: "flex", flexDirection: "column", gap: 10, marginBottom: "1rem" }}>
        <input placeholder="שם המשימה (למשל: הוצאת זבל)" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addTemplate()} />
        <div style={{ display: "flex", gap: 8 }}>
          <input type="time" style={{ width: 120 }} value={start} onChange={(e) => setStart(e.target.value)} title="שעה (רשות)" />
          <select style={{ flex: 1 }} value={category} onChange={(e) => setCategory(e.target.value as TaskCategory)}>
            {(Object.keys(TASK_CATEGORIES) as TaskCategory[]).map((k) => (
              <option key={k} value={k}>
                {TASK_CATEGORIES[k].label}
              </option>
            ))}
          </select>
        </div>
        <button className="btn btn-primary btn-block" style={{ padding: 11 }} onClick={addTemplate}>
          <Plus size={16} /> הוספה למאגר
        </button>
      </div>

      {rows.length === 0 ? (
        <p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 13, padding: "0.5rem 0" }}>המאגר ריק — הוסיפו משימה קבועה למעלה</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {rows.map((r) => {
            const cat = TASK_CATEGORIES[r.category as TaskCategory] ?? TASK_CATEGORIES.general;
            return (
              <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--surface)", borderRadius: 12, padding: "9px 12px", boxShadow: "var(--shadow-sm)" }}>
                <button
                  onClick={() => useTemplate(r)}
                  style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8, border: "none", background: "transparent", textAlign: "right", cursor: "pointer" }}
                  title={`הוספה ליום ${dayLabel}`}
                >
                  <Plus size={15} style={{ color: "var(--accent)", flex: "none" }} />
                  <span style={{ flex: 1, minWidth: 0, fontSize: 15, color: "var(--text-2)", fontWeight: 600 }}>{r.title}</span>
                  {r.start_time && <span className="nst-tag">{formatTime(r.start_time)}</span>}
                  <span className="nst-tag" style={{ color: cat.ink, background: cat.color + "1f" }}>{cat.label}</span>
                </button>
                <button className="nst-del" onClick={() => removeTemplate(r.id)} title="מחיקה מהמאגר">
                  <X size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

function MemberSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { members } = useHome();
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">ללא אחראי</option>
      {members.map((m) => (
        <option key={m.user_id} value={m.user_id}>
          {m.profile?.display_name ?? "חבר"}
        </option>
      ))}
    </select>
  );
}

function TaskModal({ homeId, dateIso, initial, positionFor, templates, onClose, onSaved }: { homeId: string; dateIso: string; initial?: Task | null; positionFor: (iso: string) => number; templates: Tables<"task_templates">[]; onClose: () => void; onSaved: (savedDate: string) => void }) {
  const { user } = useAuth();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [date, setDate] = useState(initial?.scheduled_date ?? dateIso);
  const [start, setStart] = useState(initial?.start_time ? initial.start_time.slice(0, 5) : "");
  const [end, setEnd] = useState(initial?.end_time ? initial.end_time.slice(0, 5) : "");
  const [category, setCategory] = useState<TaskCategory>((initial?.category as TaskCategory) ?? "general");
  const [assigned, setAssigned] = useState(initial?.assigned_to ?? "");
  const [focused, setFocused] = useState(false);

  // Suggest from the saved library as soon as the user starts typing, so a
  // recurring task can be filled in (title, time, category) without opening it.
  const suggestions = useMemo(() => {
    const q = title.trim();
    if (!q) return [];
    const lower = q.toLowerCase();
    return templates.filter((t) => t.title.toLowerCase().includes(lower) && t.title !== title).slice(0, 5);
  }, [title, templates]);

  const applyTemplate = (t: Tables<"task_templates">) => {
    setTitle(t.title);
    if (t.start_time) setStart(t.start_time.slice(0, 5));
    if (t.end_time) setEnd(t.end_time.slice(0, 5));
    setCategory((t.category as TaskCategory) ?? "general");
    setFocused(false);
  };

  const save = async () => {
    if (!title.trim()) return;
    if (initial) {
      // Moving it to a day by hand is a fresh plan, not a carry-over any more.
      const replanned = date !== initial.scheduled_date ? { carried_from: null } : {};
      await supabase.from("schedule_tasks").update({ title: title.trim(), scheduled_date: date, start_time: start || null, end_time: end || null, category, assigned_to: assigned || null, ...replanned }).eq("id", initial.id);
    } else {
      await supabase.from("schedule_tasks").insert({ home_id: homeId, title: title.trim(), scheduled_date: date, start_time: start || null, end_time: end || null, category, assigned_to: assigned || null, position: positionFor(date), created_by: user?.id ?? null });
    }
    onSaved(date);
  };

  return (
    <Modal open onClose={onClose} title={initial ? "עריכת משימה" : "משימה חדשה"} done={{ label: "שמירה", onClick: save }}>
      <div className="nst-fields">
        <div>
          <label>כותרת המשימה</label>
          <input
            placeholder="למשל: הוצאת זבל"
            autoComplete="off"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
          />
          {focused && suggestions.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
              {suggestions.map((t) => {
                const cat = TASK_CATEGORIES[t.category as TaskCategory] ?? TASK_CATEGORIES.general;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyTemplate(t)}
                    style={{ display: "flex", alignItems: "center", gap: 7, background: "var(--surface-2)", border: "none", borderRadius: 10, padding: "9px 12px", cursor: "pointer", textAlign: "right" }}
                  >
                    <Library size={14} style={{ color: "var(--accent)", flex: "none" }} />
                    <span style={{ flex: 1, minWidth: 0, font: "400 16px var(--font-body)", color: "var(--text-bright)" }}>{t.title}</span>
                    {t.start_time && <span className="nst-tag">{formatTime(t.start_time)}</span>}
                    <span className="nst-tag" style={{ color: cat.ink, background: cat.color + "1f" }}>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div>
          <label>תאריך {initial ? "(אפשר להעביר ליום אחר)" : ""}</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <div style={{ flex: 1 }}>
            <label>משעה</label>
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div style={{ flex: 1 }}>
            <label>עד שעה</label>
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        <div>
          <label>קטגוריה</label>
          <div style={{ display: "flex", gap: 7 }}>
            {(Object.keys(TASK_CATEGORIES) as TaskCategory[]).map((k) => (
              <button
                key={k}
                className={`nst-chip ${category === k ? "active" : ""}`}
                style={{ flex: 1, justifyContent: "center", ...(category === k ? { background: TASK_CATEGORIES[k].color + "26", color: TASK_CATEGORIES[k].ink, boxShadow: `inset 0 0 0 1.5px ${TASK_CATEGORIES[k].color}` } : {}) }}
                onClick={() => setCategory(k)}
              >
                {TASK_CATEGORIES[k].label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label>אחראי</label>
          <MemberSelect value={assigned} onChange={setAssigned} />
        </div>
      </div>
    </Modal>
  );
}

function RecurringTaskModal({ homeId, onClose }: { homeId: string; onClose: () => void }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<RecurringTask[]>([]);
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(0);
  const [start, setStart] = useState("");
  const [category, setCategory] = useState<TaskCategory>("general");
  const [assigned, setAssigned] = useState("");
  const [intervalWeeks, setIntervalWeeks] = useState(1);

  const intervalLabel = (n: number) => (n === 1 ? "כל שבוע" : n === 2 ? "כל שבועיים" : "כל 4 שבועות");

  const load = useCallback(async () => {
    const { data } = await supabase.from("recurring_tasks").select("*").eq("home_id", homeId).order("day_of_week");
    setRows(data ?? []);
  }, [homeId]);
  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    if (!title.trim()) return;
    await supabase.from("recurring_tasks").insert({ home_id: homeId, title: title.trim(), day_of_week: day, start_time: start || null, category, assigned_to: assigned || null, interval_weeks: intervalWeeks, created_by: user?.id ?? null });
    setTitle("");
    setStart("");
    load();
  };
  const remove = async (id: string) => {
    await supabase.from("recurring_tasks").delete().eq("id", id);
    load();
  };

  return (
    <Modal open onClose={onClose} title="משימות קבועות">
      <p className="section-sub" style={{ marginTop: "-0.3rem", marginBottom: "1rem" }}>משימות שייכנסו ללוז אוטומטית בכל שבוע ביום ובשעה שתגדירו.</p>
      <div style={{ background: "var(--surface-2)", borderRadius: 16, padding: 12, display: "flex", flexDirection: "column", gap: 10, marginBottom: "1rem" }}>
        <input placeholder="כותרת" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div style={{ display: "flex", gap: 8 }}>
          <select style={{ flex: 1 }} value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {DAYS_HE.map((d, i) => (
              <option key={i} value={i}>
                יום {d}
              </option>
            ))}
          </select>
          <input type="time" style={{ width: 120 }} value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <select style={{ flex: 1 }} value={intervalWeeks} onChange={(e) => setIntervalWeeks(Number(e.target.value))}>
            {[1, 2, 4].map((n) => (
              <option key={n} value={n}>
                {intervalLabel(n)}
              </option>
            ))}
          </select>
          <select style={{ flex: 1 }} value={category} onChange={(e) => setCategory(e.target.value as TaskCategory)}>
            {(Object.keys(TASK_CATEGORIES) as TaskCategory[]).map((k) => (
              <option key={k} value={k}>
                {TASK_CATEGORIES[k].label}
              </option>
            ))}
          </select>
        </div>
        <MemberSelect value={assigned} onChange={setAssigned} />
        <button className="btn btn-primary btn-block" style={{ padding: 11 }} onClick={add}>
          <Plus size={16} /> הוספה
        </button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.length === 0 && <p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 13, padding: "0.5rem 0" }}>אין משימות קבועות</p>}
        {rows.map((r) => (
          <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--surface)", borderRadius: 12, padding: "9px 12px", boxShadow: "var(--shadow-sm)" }}>
            <span style={{ flex: 1, fontSize: 15, color: "var(--text-2)", fontWeight: 500 }}>{r.title}</span>
            <span className="badge b-wt">
              {intervalLabel(r.interval_weeks)} · {DAYS_HE[r.day_of_week]} {formatTime(r.start_time)}
            </span>
            <button className="nst-del" onClick={() => remove(r.id)}>
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
