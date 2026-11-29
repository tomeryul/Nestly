import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Modal } from "./ui";

export type SheetAction = {
  label: string;
  icon?: ReactNode;
  /** A second line, e.g. where it would move to. */
  hint?: string;
  danger?: boolean;
  /** The row's current value, among `options`. */
  current?: boolean;
  /** Run it (the sheet closes first)… */
  run?: () => void;
  /** …or open a second step to pick from (a person, a list). */
  options?: SheetAction[];
};

/**
 * The quick actions of a row, opened by a long press: one tap each. An action
 * with options opens a second step in the same sheet, with a way back.
 */
export default function ActionSheet({ title, actions, onClose }: { title: string; actions: SheetAction[]; onClose: () => void }) {
  const [step, setStep] = useState<SheetAction | null>(null);
  const shown = step?.options ?? actions;
  const pick = (a: SheetAction) => {
    if (a.options) return setStep(a);
    onClose();
    a.run?.();
  };
  return (
    <Modal open onClose={onClose} title={step ? step.label : title}>
      {step && (
        <button className="btn btn-sm" style={{ marginBottom: "0.75rem" }} onClick={() => setStep(null)}>
          <ChevronRight size={15} /> חזרה
        </button>
      )}
      <div className="nst-group action-sheet">
        {shown.map((a) => (
          <button key={a.label} className={`nst-row action-row${a.danger ? " is-danger" : ""}`} aria-current={a.current || undefined} onClick={() => pick(a)}>
            {a.icon && <span className="action-ico">{a.icon}</span>}
            <span className="action-text">
              <span>{a.label}</span>
              {a.hint && <small>{a.hint}</small>}
            </span>
            {a.options && <ChevronLeft size={16} className="action-more" />}
            {a.current && <span className="nst-tag">עכשיו</span>}
          </button>
        ))}
      </div>
    </Modal>
  );
}
