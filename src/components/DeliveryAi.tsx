import { useRef, useState } from "react";
import { ImagePlus, Sparkles, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "./ui";
import { PickRow } from "./AiParts";
import { aiErrorText, callAi } from "../lib/ai";
import { imageFiles, shrinkImage, type AiImage } from "../lib/images";
import { saveDeliveries, type DeliveryPlan } from "../lib/deliveries";
import { formatDayMonth, parseISODate } from "../lib/dates";

const MAX_IMAGES = 3;

export type { DeliveryPlan };

/**
 * Add parcels from an SMS, email or notification, as a screenshot or pasted
 * text: the AI reads what the parcel is, where it waits, the pickup code and
 * the last day to collect it. A parcel already listed as ordered moves on to
 * "arrived" instead of being added twice; an unknown pickup point is created.
 * Nothing is written until the person confirms what was understood.
 */
export default function DeliveryAi({
  homeId,
  userId,
  position,
  pointCount,
  onClose,
  onDone,
}: {
  homeId: string;
  userId: string | null;
  position: number;
  pointCount: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [images, setImages] = useState<AiImage[]>([]);
  const [reading, setReading] = useState(false);
  const [stage, setStage] = useState<"write" | "thinking" | "review" | "saving">("write");
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<{ deliveries: DeliveryPlan[]; unclear: string } | null>(null);
  const [skipped, setSkipped] = useState<Set<number>>(() => new Set());
  const fileInput = useRef<HTMLInputElement | null>(null);

  const addFiles = async (files: File[]) => {
    if (!files.length) return;
    const room = MAX_IMAGES - images.length;
    if (room <= 0) return setError(`אפשר עד ${MAX_IMAGES} תמונות בכל פעם.`);
    setError("");
    setReading(true);
    try {
      const shrunk = await Promise.all(files.slice(0, room).map(shrinkImage));
      setImages((prev) => [...prev, ...shrunk].slice(0, MAX_IMAGES));
    } catch (e) {
      console.error("[nestly] image read failed", e);
      setError("לא הצלחנו לקרוא את התמונה. נסו צילום מסך אחר.");
    } finally {
      setReading(false);
    }
  };

  const run = async () => {
    if ((!text.trim() && !images.length) || reading) return;
    setError("");
    setStage("thinking");
    try {
      const p = await callAi<{ deliveries: DeliveryPlan[]; unclear: string }>("delivery", homeId, {
        text: text.trim(),
        images: images.map(({ media_type, data }) => ({ media_type, data })),
      });
      if (!p.deliveries.length) {
        setError(p.unclear ? `לא מצאתי חבילה: ${p.unclear}` : "לא מצאתי בהודעה חבילה להוסיף.");
        setStage("write");
        return;
      }
      setPlan(p);
      setSkipped(new Set());
      setStage("review");
    } catch (e) {
      setError(aiErrorText(e));
      setStage("write");
    }
  };

  const kept = plan ? plan.deliveries.filter((_, i) => !skipped.has(i)) : [];

  const save = async () => {
    if (!kept.length) return;
    setStage("saving");
    try {
      await saveDeliveries(kept, { homeId, userId, position, pointCount });
      toast.success(kept.length === 1 ? "המשלוח עודכן" : `עודכנו ${kept.length} משלוחים`);
      onDone();
    } catch (e) {
      console.error("[nestly] delivery save failed", e);
      toast.error("לא הצלחנו לשמור את המשלוח. נסו שוב.");
      setStage("review");
    }
  };

  const reviewing = stage === "review" || stage === "saving";
  const done = reviewing
    ? { label: stage === "saving" ? "שומר…" : kept.length === 1 ? "שמירה" : `שמירה (${kept.length})`, onClick: save, disabled: !kept.length || stage === "saving" }
    : { label: stage === "thinking" ? "קורא…" : "המשך", onClick: run, disabled: (!text.trim() && !images.length) || reading || stage === "thinking" };

  const describe = (d: DeliveryPlan) => {
    const tags: string[] = [];
    if (d.existing_id) tags.push(`עדכון: ${d.existing_name}`);
    if (d.arrived) tags.push(d.point_name ? `מחכה ב${d.point_name}${d.new_point ? " (נקודה חדשה)" : ""}` : "הגיעה לנקודת איסוף");
    else tags.push("בדרך");
    if (d.code) tags.push(`קוד ${d.code}`);
    if (d.return_by) tags.push(`עד ${formatDayMonth(parseISODate(d.return_by))}`);
    return tags;
  };

  return (
    <Modal open onClose={onClose} title="משלוח מהודעה" done={done}>
      {!reviewing ? (
        <div className="nst-fields">
          <textarea
            rows={3}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const files = imageFiles(e.clipboardData?.files);
              if (!files.length) return;
              e.preventDefault();
              addFiles(files);
            }}
            disabled={stage === "thinking"}
            placeholder="הדביקו כאן את ה-SMS או המייל על החבילה — או צרפו צילום מסך"
            style={{ resize: "none", font: "400 17px/1.45 var(--font-body)" }}
          />
          <div className="qa-shots">
            {images.map((im, i) => (
              <div key={im.preview.slice(-24) + i} className="qa-shot">
                <img src={im.preview} alt={`תמונה ${i + 1}`} />
                <button className="qa-shot-x" onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))} disabled={stage === "thinking"} aria-label={`הסרת תמונה ${i + 1}`}>
                  <X size={14} />
                </button>
              </div>
            ))}
            {images.length < MAX_IMAGES && (
              <button className="btn btn-sm qa-attach" onClick={() => fileInput.current?.click()} disabled={reading || stage === "thinking"}>
                <ImagePlus size={16} className={reading ? "nst-ai-pulse" : undefined} /> {reading ? "מכין…" : images.length ? "עוד צילום" : "צילום מסך"}
              </button>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                addFiles(imageFiles(e.target.files));
                e.target.value = "";
              }}
            />
          </div>
          <p className="section-sub" style={{ display: "flex", gap: 6 }}>
            <Sparkles size={15} style={{ flex: "none", marginTop: 2, color: "var(--accent)" }} />
            <span>מה החבילה, איפה היא מחכה, קוד האיסוף ועד מתי אפשר לאסוף. חבילה שכבר רשומה כ"הזמנה בוצעה" תתעדכן ולא תתווסף פעמיים. לפני שמשהו נשמר תראו מה הובן.</span>
          </p>
          {error && (
            <p className="alert qa-error" role="alert">
              <TriangleAlert /> {error}
            </p>
          )}
        </div>
      ) : (
        plan && (
          <div className="qa-review">
            <div className="nst-group">
              {plan.deliveries.map((d, i) => (
                <PickRow
                  key={i}
                  kept={!skipped.has(i)}
                  onToggle={() =>
                    setSkipped((prev) => {
                      const next = new Set(prev);
                      if (next.has(i)) next.delete(i);
                      else next.add(i);
                      return next;
                    })
                  }
                  title={d.name}
                  tags={describe(d).map((t) => (
                    <span key={t} className="nst-tag">
                      {t}
                    </span>
                  ))}
                />
              ))}
            </div>
            {plan.unclear && (
              <p className="alert alert-info">
                <TriangleAlert /> לא הבנתי: {plan.unclear}
              </p>
            )}
            <button className="btn btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setStage("write")} disabled={stage === "saving"}>
              עריכת ההודעה
            </button>
          </div>
        )
      )}
    </Modal>
  );
}
