import { useCallback, useEffect, useState, type CSSProperties, useRef } from "react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { ShoppingCart, ChefHat, CalendarDays, BellRing, Check, Clock, Sparkles, History, ListTodo, X } from "lucide-react";
import { useDoneLast } from "../lib/doneLast";
import { bgWrite } from "../lib/optimistic";
import TodaySummary from "../components/TodaySummary";
import MemberAvatar, { MemberStack } from "../components/MemberAvatar";
import { memberColor } from "../lib/members";
import { supabase } from "../lib/supabase";
import { useHome } from "../context/HomeContext";
import { useAuth } from "../context/AuthContext";
import { AREAS, DAYS_HE, TASK_CATEGORIES, type AreaKey, type TaskCategory } from "../lib/constants";
import { carriedLabel, formatTime, toISODate, startOfWeek } from "../lib/dates";
import { periodKeyFor } from "./Cleaning";
import { enablePush, pushEnabled, pushSupported } from "../lib/push";
import { readCache, useOnResume, writeCache } from "../lib/cache";
import type { Tables } from "../types/database";

type Task = Tables<"schedule_tasks">;

const PUSH_SNOOZE = "nestly.pushPromptSnoozedUntil";

export default function Dashboard() {
  const { homeId, myResponsibilities, members } = useHome();
  const { user } = useAuth();
  const navigate = useNavigate();
  // Last time's numbers for today, straight from the device, until fresh ones land.
  type Snap = { todayTasks: Task[]; shopCount: number; mealCount: number; cleanLeft: number };
  const snapKey = homeId ? `dash.${homeId}.${toISODate(new Date())}` : null;
  const [snap] = useState(() => readCache<Snap>(snapKey));
  const [todayTasks, setTodayTasks] = useState<Task[]>(snap?.todayTasks ?? []);
  const [shopCount, setShopCount] = useState(snap?.shopCount ?? 0);
  const [mealCount, setMealCount] = useState(snap?.mealCount ?? 0);
  const [cleanLeft, setCleanLeft] = useState(snap?.cleanLeft ?? 0);
  const [pushOn, setPushOn] = useState<boolean | null>(null);
  const [loaded, setLoaded] = useState(false); // fresh numbers have landed (not just the device copy)
  const [pushBusy, setPushBusy] = useState(false);
  // "Not now" on the notifications prompt hides it for a month, so it doesn't
  // sit at the top of the home screen every single visit.
  const [pushSnoozed, setPushSnoozed] = useState(() => {
    try {
      return Date.now() < Number(localStorage.getItem(PUSH_SNOOZE) ?? 0);
    } catch {
      return false;
    }
  });
  const snoozePush = () => {
    setPushSnoozed(true);
    try {
      localStorage.setItem(PUSH_SNOOZE, String(Date.now() + 30 * 864e5));
    } catch {
      /* private mode: hidden for this visit only */
    }
  };

  const todayIso = toISODate(new Date());
  const weekIso = toISODate(startOfWeek(new Date()));
  const me = members.find((m) => m.user_id === user?.id);
  const meFirst = (me?.profile?.display_name ?? "").split(" ")[0] || "בבית";

  const load = useCallback(async () => {
    if (!homeId) return;
    const [t, s, m] = await Promise.all([
      supabase.from("schedule_tasks").select("*").eq("home_id", homeId).eq("scheduled_date", todayIso).order("start_time", { nullsFirst: true }),
      supabase.from("shopping_items").select("id", { count: "exact", head: true }).eq("home_id", homeId).eq("is_checked", false),
      supabase.from("weekly_meals").select("id", { count: "exact", head: true }).eq("home_id", homeId).eq("week_start", weekIso),
    ]);
    setTodayTasks(t.data ?? []);
    setShopCount(s.count ?? 0);
    setMealCount(m.count ?? 0);
    let left = 0;

    // cleaning: count tasks not yet completed for the current week/month
    const { data: ct } = await supabase.from("cleaning_tasks").select("id, frequency").eq("home_id", homeId);
    const all = ct ?? [];
    if (all.length) {
      const weekKey = periodKeyFor("weekly");
      const monthKey = periodKeyFor("monthly");
      const { data: comps } = await supabase
        .from("cleaning_completions")
        .select("cleaning_task_id, period_key")
        .in("cleaning_task_id", all.map((x) => x.id))
        .in("period_key", [weekKey, monthKey]);
      const doneW = new Set((comps ?? []).filter((c) => c.period_key === weekKey).map((c) => c.cleaning_task_id));
      const doneM = new Set((comps ?? []).filter((c) => c.period_key === monthKey).map((c) => c.cleaning_task_id));
      left = all.filter((x) => (x.frequency === "weekly" ? !doneW.has(x.id) : !doneM.has(x.id))).length;
    }
    setCleanLeft(left);
    setLoaded(true);
    writeCache(`dash.${homeId}.${todayIso}`, { todayTasks: t.data ?? [], shopCount: s.count ?? 0, mealCount: m.count ?? 0, cleanLeft: left });
  }, [homeId, todayIso, weekIso]);

  useEffect(() => {
    load();
  }, [load]);
  useOnResume(load);
  useEffect(() => {
    if (pushSupported()) pushEnabled().then(setPushOn);
    else setPushOn(false);
  }, []);

  const turnOnPush = async () => {
    if (!user) return;
    setPushBusy(true);
    const res = await enablePush(user.id);
    setPushBusy(false);
    if (res.ok) setPushOn(true);
    else toast.error(res.error);
  };

  const dow = new Date().getDay();
  // Ticks show at once (the write follows in the background), and a ticked task
  // sinks to the bottom of today's list once the ticking stops.
  const listRef = useRef<HTMLDivElement>(null);
  const doneLast = useDoneLast(listRef);
  const toggle = (t: Task) => {
    doneLast.ticked(t.id, t.is_done);
    setTodayTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, is_done: !x.is_done } : x)));
    bgWrite(supabase.from("schedule_tasks").update({ is_done: !t.is_done }).eq("id", t.id), load);
  };
  const nameFor = (uid: string | null) => members.find((m) => m.user_id === uid)?.profile?.display_name ?? "";

  const nextTask = todayTasks.find((t) => !t.is_done);
  const openCount = todayTasks.filter((t) => !t.is_done).length;

  const tile = (bg: string, fg: string): CSSProperties => ({ ["--cat-bg" as string]: bg, ["--cat-fg" as string]: fg });
  // One compact row, so today's tasks are on screen without scrolling.
  const stats = [
    { label: "לקנייה", aria: "מצרכים לקנייה", value: shopCount, icon: ShoppingCart, to: "/shopping", bg: "var(--cat-1-bg)", fg: "var(--cat-1-fg)" },
    { label: "ארוחות", aria: "ארוחות השבוע", value: mealCount, icon: ChefHat, to: "/cooking", bg: "var(--cat-3-bg)", fg: "var(--cat-3-fg)" },
    { label: "ניקיון", aria: "משימות ניקיון שנשארו", value: cleanLeft, icon: Sparkles, to: "/cleaning", bg: "var(--cat-6-bg)", fg: "var(--cat-6-fg)" },
    { label: "לוז היום", aria: "משימות היום", value: todayTasks.length, icon: CalendarDays, to: "/schedule", bg: "var(--cat-5-bg)", fg: "var(--cat-5-fg)" },
  ];

  return (
    <section className="tab-content" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div className="home-hero">
        <div className="home-hero-text">
          <p className="home-hero-kicker">
            יום {DAYS_HE[dow]} · {greeting()}
          </p>
          <h1 className="home-hero-title">שלום, {meFirst}</h1>
          <p className="home-hero-sub">{todaySummaryLine(todayTasks.length, openCount)}</p>
        </div>
        {members.length > 1 && <MemberStack size={30} />}
      </div>

      {homeId && <TodaySummary homeId={homeId} ready={loaded} cleanLeft={cleanLeft} mealCount={mealCount} />}

      <div className="section-overview">
        {stats.map((s) => (
          <button key={s.label} className="sec-tile" style={tile(s.bg, s.fg)} onClick={() => navigate(s.to)} aria-label={`${s.aria}: ${s.value}`}>
            <span className="sec-tile-top">
              <span className="sec-tile-count">{s.value}</span>
              <span className="sec-tile-ico">
                <s.icon />
              </span>
            </span>
            <span className="sec-tile-label">{s.label}</span>
          </button>
        ))}
      </div>

      {pushOn === false && !pushSnoozed && pushSupported() && (
        <div className="next-action">
          <span className="next-action-ico">
            <BellRing />
          </span>
          <div className="next-action-body">
            <div className="next-action-kicker">התראות</div>
            <div className="next-action-title">קבלו תזכורות למשימות ולקניות</div>
          </div>
          <button className="next-action-cta" onClick={turnOnPush} disabled={pushBusy}>
            הפעלה
          </button>
          <button className="next-action-close" onClick={snoozePush} aria-label="לא עכשיו" title="לא עכשיו">
            <X />
          </button>
        </div>
      )}

      {nextTask && (
        <div className="next-action is-calm">
          <span className="next-action-ico">
            <CalendarDays />
          </span>
          <div className="next-action-body">
            {/* The time rides in the kicker so clamping a long title can never cut it off. */}
            <div className="next-action-kicker">
              המשימה הבאה{nextTask.start_time ? ` · ${formatTime(nextTask.start_time)}` : ""}
            </div>
            <div className="next-action-title nst-clamp-3">{nextTask.title}</div>
          </div>
          <button className="next-action-cta" onClick={() => navigate("/schedule")}>
            ללוז
          </button>
        </div>
      )}


      <div className="nst-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem" }}>
          <h2 className="nst-card-title">
            <CalendarDays /> המשימות של היום
          </h2>
          <button className="nst-chip" style={{ boxShadow: "none", background: "transparent", color: "var(--accent)", padding: "4px 6px" }} onClick={() => navigate("/schedule")}>
            כל הלוז
          </button>
        </div>
        {todayTasks.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", padding: "0.5rem 0" }}>אין משימות להיום 🎉</p>
        ) : (
          <div className="nst-group" ref={listRef}>
            {doneLast.sort(todayTasks, (t) => t.id, (t) => t.is_done).map((t) => {
              const cat = TASK_CATEGORIES[t.category as TaskCategory] ?? TASK_CATEGORIES.general;
              const carried = carriedLabel(t.carried_from, t.scheduled_date);
              return (
                <div className="task-item" key={t.id} data-flip={t.id} style={{ opacity: t.is_done ? 0.55 : 1 }}>
                  <span className="task-stripe" style={{ background: memberColor(members, t.assigned_to) ?? t.color ?? cat.color }} />
                  <button className={`nst-check ${t.is_done ? "on" : ""}`} onClick={() => toggle(t)}>
                    <Check size={14} />
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ font: "400 17px var(--font-body)", color: "var(--text-bright)", textDecoration: t.is_done ? "line-through" : "none" }}>{t.title}</p>
                    <div className="nst-meta" style={{ marginTop: 2 }}>
                      {carried && (
                        <span className="nst-tag nst-tag-carried" title="לא סומנה כבוצעה, אז עברה להיום">
                          <History /> {carried}
                        </span>
                      )}
                      {t.start_time && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                          <Clock size={12} />
                          {formatTime(t.start_time)}
                        </span>
                      )}
                      {t.personal_task_id && (
                        <span className="nst-tag" title="גם ברשימת המשימות — סימון כאן מסמן גם שם">
                          <ListTodo /> גם במשימות
                        </span>
                      )}
                      <span className="nst-tag" style={{ color: cat.color, background: cat.color + "1f" }}>{cat.label}</span>
                    </div>
                  </div>
                  {nameFor(t.assigned_to) && <MemberAvatar userId={t.assigned_to} title={`באחריות ${nameFor(t.assigned_to)}`} />}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {myResponsibilities.length > 0 && (
        <div className="nst-card">
          <h2 className="nst-card-title" style={{ marginBottom: "0.9rem" }}>
            <Check /> התחומים שלי
          </h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {myResponsibilities.map((r) => (
              <span key={r} className="badge b-wt" style={{ padding: "7px 14px", borderRadius: 30, fontSize: 12 }}>
                {AREAS[r as AreaKey] ?? r}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function greeting(d = new Date()) {
  const h = d.getHours();
  if (h >= 5 && h < 12) return "בוקר טוב";
  if (h >= 12 && h < 17) return "צהריים טובים";
  if (h >= 17 && h < 22) return "ערב טוב";
  return "לילה טוב";
}

function todaySummaryLine(total: number, open: number) {
  if (total === 0) return "אין משימות בלוז היום.";
  if (open === 0) return "כל המשימות של היום בוצעו. כל הכבוד.";
  if (open === 1) return "נשארה עוד משימה אחת להיום.";
  return `נשארו עוד ${open} משימות להיום, מתוך ${total}.`;
}
