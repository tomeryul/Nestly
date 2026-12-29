import { useCallback, useEffect, useState, type CSSProperties, useRef } from "react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { ShoppingCart, ChefHat, CalendarDays, Check, Clock, Sparkles, History, ListTodo } from "lucide-react";
import { useDoneLast } from "../lib/doneLast";
import { bgWrite } from "../lib/optimistic";
import TodaySummary from "../components/TodaySummary";
import { supabase } from "../lib/supabase";
import { useHome } from "../context/HomeContext";
import { useAuth } from "../context/AuthContext";
import { AREAS, DAYS_HE, TASK_CATEGORIES, type AreaKey, type TaskCategory } from "../lib/constants";
import { carriedLabel, formatTime, toISODate, startOfWeek } from "../lib/dates";
import { periodKeyFor, usePlannedCleaning } from "../lib/cleaningDay";
import PlannedCleaningRow from "../components/PlannedCleaningRow";
import { enablePush, pushEnabled, pushSupported } from "../lib/push";
import { readCache, useOnResume, writeCache } from "../lib/cache";
import type { Tables } from "../types/database";
import { Pip, Sky, Sticker, type StickerName } from "../components/Stickers";
import { isNight, onThemeChange } from "../lib/theme";
import { namesLine, personTone } from "../lib/people";
import type { Tone } from "../lib/nav";

/** The greeting follows the clock. */
function greeting(h: number) {
  if (h >= 5 && h < 12) return "בוקר טוב";
  if (h >= 12 && h < 17) return "צהריים טובים";
  if (h >= 17 && h < 22) return "ערב טוב";
  return "לילה טוב";
}

/** "יום רביעי, 2 בדצמבר" — or, where the browser can't format it, "יום רביעי". */
function longDate(d: Date) {
  try {
    return d.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long" });
  } catch {
    return `יום ${DAYS_HE[d.getDay()]}`;
  }
}

const AREA_LOOK: Record<string, { icon: typeof ShoppingCart; tone: Tone }> = {
  shopping: { icon: ShoppingCart, tone: "mint" },
  cooking: { icon: ChefHat, tone: "tang" },
  schedule: { icon: CalendarDays, tone: "grape" },
  cleaning: { icon: Sparkles, tone: "sky" },
};

type Task = Tables<"schedule_tasks">;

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
  const [night, setNight] = useState(() => isNight());
  useEffect(() => onThemeChange((t) => setNight(isNight(t))), []);

  const todayIso = toISODate(new Date());
  const weekIso = toISODate(startOfWeek(new Date()));
  // Cleaning tasks planned for today sit among the day's tasks.
  const cleaning = usePlannedCleaning(homeId, todayIso, todayIso, user?.id ?? null);
  const me = members.find((m) => m.user_id === user?.id);
  const meFirst = (me?.profile?.display_name ?? "").split(" ")[0];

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

  const now = new Date();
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
  const dayCount = todayTasks.length + cleaning.items.length;
  const doneCount = todayTasks.filter((t) => t.is_done).length + cleaning.items.filter((c) => c.done).length;
  const leftCount = dayCount - doneCount;
  // Pip sleeps through the night (by the clock); the sky behind her follows the theme.
  const hour = now.getHours();
  const asleep = hour >= 22 || hour < 5;

  const stats: { label: string; value: number; sticker: StickerName; to: string; tone: Tone }[] = [
    { label: "מצרכים לקנייה", value: shopCount, sticker: "cart", to: "/shopping", tone: "mint" },
    { label: "מאכלים השבוע", value: mealCount, sticker: "pot", to: "/cooking", tone: "tang" },
    { label: "משימות ניקיון", value: cleanLeft, sticker: "bubbles", to: "/cleaning", tone: "sky" },
    { label: "משימות היום", value: dayCount, sticker: "calendar", to: "/schedule", tone: "grape" },
  ];
  const firstName = (uid: string) => (members.find((m) => m.user_id === uid)?.profile?.display_name ?? "").split(" ")[0];
  const people = [...members].sort((a, b) => (a.user_id === user?.id ? -1 : b.user_id === user?.id ? 1 : 0));

  return (
    <section className="tab-content" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <section className="dash-hero">
        <Sky night={night || asleep} />
        <div className="dash-hero-top">
          <div className="dash-hero-text">
            <p className="dash-kicker">{longDate(now)}</p>
            <h1 className="dash-hello">
              {greeting(hour)}
              {meFirst ? `, ${meFirst}` : ""}
            </h1>
            {(loaded || snap) && (
              <p className="dash-left">
                {dayCount === 0 ? (
                  "אין משימות להיום."
                ) : leftCount === 0 ? (
                  "כל המשימות של היום בוצעו."
                ) : leftCount === 1 ? (
                  <>
                    נשארה עוד <b>משימה אחת</b> להיום.
                  </>
                ) : (
                  <>
                    נשארו עוד <b>{leftCount} משימות</b> להיום.
                  </>
                )}
              </p>
            )}
          </div>
          <Pip asleep={asleep} />
        </div>
        {homeId && <TodaySummary homeId={homeId} ready={loaded} cleanLeft={cleanLeft} mealCount={mealCount} />}
      </section>

      {pushOn === false && pushSupported() && (
        <div className="next-action">
          <span className="next-action-ico is-sticker">
            <Sticker name="bell" size={42} />
          </span>
          <div className="next-action-body">
            <div className="next-action-kicker">התראות</div>
            <div className="next-action-title">קבלו תזכורות למשימות ולקניות</div>
          </div>
          <button className="next-action-cta" onClick={turnOnPush} disabled={pushBusy}>
            הפעלה
          </button>
        </div>
      )}

      {nextTask && (
        <div className="next-action is-calm">
          <span className="next-action-ico is-sticker">
            <Sticker name="clock" size={42} />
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

      <div className="section-overview">
        {stats.map((s) => (
          <button key={s.label} className={`sec-tile tone-${s.tone}`} onClick={() => navigate(s.to)}>
            <Sticker name={s.sticker} size={44} />
            <span className="sec-tile-count">{s.value}</span>
            <span className="sec-tile-label">{s.label}</span>
          </button>
        ))}
        <button className="sec-tile sec-tile-wide tone-sun" onClick={() => navigate("/settings")}>
          <span className="sec-tile-sum">
            <span className="sec-tile-count">{members.length}</span>
            <span style={{ minWidth: 0 }}>
              <span className="sec-tile-label">חברי הבית</span>
              {members.length > 0 && <span className="sec-tile-names">{namesLine(people.map((m) => firstName(m.user_id)))}</span>}
            </span>
          </span>
          <span className="nst-avatars" aria-hidden>
            {people
              .slice(0, 4)
              .reverse()
              .map((m) => (
                <span key={m.user_id} className={`nst-person tone-${personTone(members, m.user_id)}`}>
                  {(m.profile?.display_name || "?").charAt(0)}
                </span>
              ))}
          </span>
        </button>
      </div>

      <div className="nst-card dash-today tone-grape">
        <div className="dash-today-head">
          <h2 className="nst-card-title">
            <CalendarDays /> המשימות של היום
          </h2>
          <button className="dash-link" onClick={() => navigate("/schedule")}>
            כל הלוז
          </button>
        </div>
        {dayCount > 0 && (
          <div className="dash-prog">
            <span>
              {doneCount} מתוך {dayCount} בוצעו
            </span>
            <span className="nst-meter" role="progressbar" aria-valuemin={0} aria-valuemax={dayCount} aria-valuenow={doneCount} aria-label="התקדמות היום">
              <i style={{ transform: `translateX(${100 - (doneCount / dayCount) * 100}%)` }} />
            </span>
          </div>
        )}
        {dayCount === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", padding: "0.5rem 0" }}>אין משימות להיום 🎉</p>
        ) : (
          <div className="nst-group" ref={listRef}>
            {doneLast.sort(todayTasks, (t) => t.id, (t) => t.is_done).map((t) => {
              const cat = TASK_CATEGORIES[t.category as TaskCategory] ?? TASK_CATEGORIES.general;
              const carried = carriedLabel(t.carried_from, t.scheduled_date);
              return (
                <div className="task-item" key={t.id} data-flip={t.id} style={{ opacity: t.is_done ? 0.55 : 1, ["--cc" as string]: t.color ?? cat.color } as CSSProperties}>
                  <span style={{ width: 5, height: 34, borderRadius: 5, background: t.color ?? cat.color, flex: "none" }} />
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
                      <span className="nst-tag" style={{ color: cat.ink, background: cat.color + "1f" }}>{cat.label}</span>
                      {nameFor(t.assigned_to) && (
                        <span className={`nst-meta-who nst-who tone-${personTone(members, t.assigned_to)}`} title={nameFor(t.assigned_to)}>
                          <i aria-hidden>{nameFor(t.assigned_to).charAt(0)}</i>
                          <span dir="auto">{nameFor(t.assigned_to)}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {cleaning.items.map((c) => (
              <PlannedCleaningRow
                key={`${c.taskId}:${c.periodKey}`}
                item={c}
                onToggle={() => {
                  cleaning.toggle(c);
                  setCleanLeft((n) => Math.max(0, n + (c.done ? 1 : -1)));
                }}
              />
            ))}
          </div>
        )}
      </div>

      {myResponsibilities.length > 0 && (
        <div className="nst-card">
          <h2 className="nst-card-title tone tone-coral">
            <Check /> התחומים שלי
          </h2>
          <div className="dash-areas">
            {myResponsibilities.map((r) => {
              const look = AREA_LOOK[r];
              const Icon = look?.icon;
              return (
                <span key={r} className={`nst-tag tone-${look?.tone ?? "slate"}`}>
                  {Icon && <Icon />}
                  {AREAS[r as AreaKey] ?? r}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
