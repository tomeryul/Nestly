import { CalendarX } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "./ui";
import PersonTag from "./PersonTag";
import { useHome } from "../context/HomeContext";
import { useAuth } from "../context/AuthContext";
import { DAYS_HE_SHORT } from "../lib/constants";
import { isToday, startOfWeek, toISODate, weekDates } from "../lib/dates";

export type CleaningPlan = { user_id: string | null; planned_date: string | null };

/**
 * Who does a cleaning task this week/month, and on which day. Every tap saves.
 * The day has to fall in the running week/month, since that is what a tick counts for.
 */
export default function CleaningPlanSheet({
  title,
  frequency,
  plan,
  onChange,
  onClose,
}: {
  title: string;
  frequency: "weekly" | "monthly";
  plan: CleaningPlan;
  onChange: (change: Partial<CleaningPlan>) => void;
  onClose: () => void;
}) {
  const { members } = useHome();
  const { user } = useAuth();
  const now = new Date();
  const today = toISODate(now);
  const monthEnd = toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const others = members.filter((m) => m.user_id !== user?.id);
  const owner = members.some((m) => m.user_id === plan.user_id) ? plan.user_id : null;

  // Picking a day for a task nobody took means doing it yourself.
  const pickDay = (iso: string) => onChange(owner || !user ? { planned_date: iso } : { planned_date: iso, user_id: user.id });

  return (
    <Modal open onClose={onClose} title={title}>
      <div className="nst-fields">
        <div>
          <label>מי עושה?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
            {user && (
              <button className={`nst-chip ${owner === user.id ? "active" : ""}`} aria-pressed={owner === user.id} onClick={() => onChange({ user_id: user.id })}>
                אני
              </button>
            )}
            {others.map((m) => (
              <button key={m.user_id} className={`nst-chip ${owner === m.user_id ? "active" : ""}`} aria-pressed={owner === m.user_id} onClick={() => onChange({ user_id: m.user_id })}>
                {owner === m.user_id ? m.profile?.display_name || "בן הבית" : <PersonTag members={members} userId={m.user_id} />}
              </button>
            ))}
            <button className={`nst-chip ${owner ? "" : "active"}`} aria-pressed={!owner} onClick={() => onChange({ user_id: null })}>
              עוד לא נקבע
            </button>
          </div>
        </div>
        <div>
          <label>באיזה יום?</label>
          {frequency === "weekly" ? (
            <div className="nst-daypick">
              {weekDates(startOfWeek(now)).map((d) => {
                const iso = toISODate(d);
                const past = iso < today;
                return (
                  <button
                    key={iso}
                    className={`nst-day ${iso === plan.planned_date ? "sel" : ""} ${isToday(d) ? "today" : ""}`}
                    style={past ? { opacity: 0.4 } : undefined}
                    disabled={past}
                    aria-pressed={iso === plan.planned_date}
                    onClick={() => pickDay(iso)}
                  >
                    <span className="dow">{DAYS_HE_SHORT[d.getDay()]}</span>
                    <span className="dnum">{d.getDate()}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <input
              type="date"
              aria-label="תאריך"
              min={today}
              max={monthEnd}
              value={plan.planned_date ?? ""}
              onChange={(e) => {
                const iso = e.target.value;
                if (!iso) return onChange({ planned_date: null });
                // iOS shows dates outside min/max as pickable, so check here too.
                if (iso < today || iso > monthEnd) return toast.error("אפשר לבחור תאריך מהיום ועד סוף החודש", { id: "clean-date-range" });
                pickDay(iso);
              }}
            />
          )}
          {plan.planned_date && (
            <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => onChange({ planned_date: null })}>
              <CalendarX size={15} /> בלי יום
            </button>
          )}
        </div>
        <p className="section-sub">
          {frequency === "weekly" ? "הבחירה היא לשבוע הזה. בשבוע הבא הרשימה מתחילה מחדש." : "הבחירה היא לחודש הזה. בחודש הבא הרשימה מתחילה מחדש."}
        </p>
      </div>
    </Modal>
  );
}
