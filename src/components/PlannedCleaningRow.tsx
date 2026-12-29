import { Check, History, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useHome } from "../context/HomeContext";
import { carriedLabel } from "../lib/dates";
import type { PlannedCleaning } from "../lib/cleaningDay";
import PersonTag from "./PersonTag";

/** A cleaning task on its planned day, among the day's other tasks. Its text opens the cleaning page. */
export default function PlannedCleaningRow({ item, onToggle }: { item: PlannedCleaning; onToggle: () => void }) {
  const { members } = useHome();
  const navigate = useNavigate();
  const carried = carriedLabel(item.plannedDate, item.date);
  return (
    <div className="task-item" style={{ opacity: item.done ? 0.55 : 1 }}>
      <span style={{ width: 5, height: 34, borderRadius: 5, background: "var(--sky)", flex: "none" }} />
      <button className={`nst-check ${item.done ? "on" : ""}`} onClick={onToggle} aria-label={`סימון: ${item.title}`} aria-pressed={item.done}>
        <Check size={14} />
      </button>
      <button onClick={() => navigate("/cleaning")} style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", padding: 0, textAlign: "right", cursor: "pointer" }}>
        <p style={{ font: "400 17px var(--font-body)", color: "var(--text-bright)", textDecoration: item.done ? "line-through" : "none" }}>{item.title}</p>
        <div className="nst-meta" style={{ marginTop: 2 }}>
          {carried && (
            <span className="nst-tag nst-tag-carried" title="היום שנקבע עבר והמשימה עוד פתוחה">
              <History /> {carried}
            </span>
          )}
          <span className="nst-tag tone-sky" style={{ background: "var(--tone-soft)", color: "var(--tone-ink)" }}>
            <Sparkles /> ניקיון{item.room ? ` · ${item.room}` : ""}
          </span>
          <PersonTag members={members} userId={item.userId} />
        </div>
      </button>
    </div>
  );
}
