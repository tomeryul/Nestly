import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Mic, Share } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useHome } from "../context/HomeContext";
import { SHARE_URL, createShareCode, revokeShareCodes, shareCodeSince } from "../lib/share";
import { formatDayMonth } from "../lib/dates";

/**
 * Settings card for "share to Nestly" from the iPhone share sheet: makes the
 * personal connection code and walks through building the iOS Shortcut that
 * uses it. The code is shown only right after it's made (only its hash is kept).
 */
export default function ShareSetupCard() {
  const { user } = useAuth();
  const { homeId, homeName } = useHome();
  const [since, setSince] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (user) shareCodeSince(user.id).then(setSince);
  }, [user]);

  const copy = async (what: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 1800);
    } catch {
      toast.error("לא הצלחנו להעתיק");
    }
  };

  const make = async () => {
    if (!user || !homeId) return;
    setBusy(true);
    try {
      setCode(await createShareCode(user.id, homeId));
      setSince(new Date().toISOString());
    } catch (e) {
      console.error("[nestly] share code failed", e);
      toast.error("לא הצלחנו ליצור קוד");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await revokeShareCodes(user.id);
      setCode(null);
      setSince(null);
      toast.success("השיתוף מהאייפון נותק");
    } catch {
      toast.error("לא הצלחנו לנתק");
    } finally {
      setBusy(false);
    }
  };

  const CopyBtn = ({ what, value, label }: { what: string; value: string; label: string }) => (
    <button className="btn btn-sm" style={{ flex: "none" }} onClick={() => copy(what, value)}>
      {copied === what ? <Check size={14} /> : <Copy size={14} />} {copied === what ? "הועתק" : label}
    </button>
  );

  return (
    <div className="nst-card">
      <h2 className="nst-card-title" style={{ marginBottom: "0.4rem" }}>
        <Share /> שיתוף מהאייפון
      </h2>
      <p className="section-sub" style={{ marginBottom: "0.9rem" }}>
        שתפו הודעה או צילום מסך ישר ל-Nestly מתפריט "שתף", בלי לפתוח את האפליקציה. ה-AI יבין אם זו חבילה, קנייה או משהו ליומן ויוסיף את זה מיד. ההתראה של קיצור הדרך תגיד מה נוסף.
      </p>

      {code ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <p className="alert alert-info" style={{ margin: 0 }}>
            זה קוד החיבור שלך{homeName ? ` ל"${homeName}"` : ""}. הוא מוצג רק עכשיו — העתיקו אותו לקיצור הדרך. מי שיש לו את הקוד יכול להוסיף דברים לבית שלכם, אז אל תשתפו אותו.
          </p>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <code style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", fontSize: 13, background: "var(--surface-2)", borderRadius: 10, padding: "8px 10px", direction: "ltr", userSelect: "all" }}>{code}</code>
            <CopyBtn what="code" value={code} label="העתקה" />
          </div>
          <ol style={{ margin: 0, paddingInlineStart: "1.4rem", listStyle: "decimal", display: "flex", flexDirection: "column", gap: 8, fontSize: 14, color: "var(--text-2)", lineHeight: 1.5 }}>
            <li>פתחו באייפון את האפליקציה <b>קיצורים</b> (Shortcuts) ולחצו <b>+</b> ליצירת קיצור חדש. קראו לו <b>Nestly</b>.</li>
            <li>לחצו על ⓘ (פרטים) והפעילו <b>הצגה בגיליון השיתוף</b>. בשורה "מקבל" בחרו רק <b>תמונות</b> ו<b>טקסט</b>.</li>
            <li>
              הוסיפו פעולה <b>קבלת תוכן של כתובת URL</b> (Get Contents of URL), והדביקו בה את הכתובת:
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6 }}>
                <code style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", fontSize: 12, background: "var(--surface-2)", borderRadius: 10, padding: "6px 8px", direction: "ltr" }}>{SHARE_URL}</code>
                <CopyBtn what="url" value={SHARE_URL} label="העתקה" />
              </div>
            </li>
            <li>
              בפעולה הזו לחצו על <b>הצג עוד</b>: שיטה <b>POST</b>, גוף הבקשה <b>טופס</b> (Form). הוסיפו שני שדות:
              <br />• שדה <b>טקסט</b> בשם <code style={{ direction: "ltr" }}>token</code> עם קוד החיבור שלמעלה.
              <br />• שדה <b>קובץ</b> בשם <code style={{ direction: "ltr" }}>file</code>, ובערך בחרו את המשתנה <b>קלט קיצור דרך</b> (Shortcut Input).
            </li>
            <li>הוסיפו פעולה <b>הצג התראה</b> (Show Notification) עם <b>תוכן של כתובת URL</b> — כך תראו מה נוסף.</li>
            <li>זהו. בהודעה, בצילום מסך או בתמונה: <b>שתף</b> ← <b>Nestly</b>.</li>
          </ol>
          <p className="section-sub" style={{ margin: 0 }}>אפשר לשתף טקסט, צילומי מסך ותמונות. תמונה גדולה מהמצלמה תתווסף כשתפתחו את Nestly.</p>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {since && <span className="nst-tag">מחובר מ-{formatDayMonth(new Date(since))}</span>}
          <button className="btn btn-primary btn-sm" onClick={make} disabled={busy || !homeId}>
            {since ? "קוד חדש והוראות" : "חיבור והוראות"}
          </button>
          {since && (
            <button className="btn btn-sm" onClick={revoke} disabled={busy}>
              ניתוק
            </button>
          )}
        </div>
      )}

      {(code || since) && (
        <div style={{ marginTop: "1.1rem", paddingTop: "0.9rem", borderTop: "1px solid var(--border)" }}>
          <h3 style={{ display: "flex", alignItems: "center", gap: 6, font: "600 15px var(--font-body)", color: "var(--text-bright)", marginBottom: "0.4rem" }}>
            <Mic size={16} /> הוספה בקול עם סירי
          </h3>
          <p className="section-sub" style={{ marginBottom: "0.6rem" }}>
            "היי סירי, נסטלי" ואז, למשל: "חלב, ביצים ומחר בחמש חוג לנועה". זה נכנס ישר לרשימה וליומן. צריך קודם את קיצור הדרך Nestly מלמעלה.
          </p>
          <ol style={{ margin: 0, paddingInlineStart: "1.4rem", listStyle: "decimal", display: "flex", flexDirection: "column", gap: 8, fontSize: 14, color: "var(--text-2)", lineHeight: 1.5 }}>
            <li>בקיצורים, לחצו <b>+</b> לקיצור חדש וקראו לו <b>נסטלי</b> — זה מה שתגידו לסירי.</li>
            <li>הוסיפו פעולה <b>הכתבת טקסט</b> (Dictate Text). לחצו עליה ובחרו שפה <b>עברית</b>.</li>
            <li>הוסיפו פעולה <b>הפעלת קיצור דרך</b> (Run Shortcut), בחרו <b>Nestly</b>, ובקלט שלה בחרו את <b>הטקסט המוכתב</b> (Dictated Text).</li>
            <li>זהו. "היי סירי, נסטלי", ואחרי הצפצוף אמרו מה להוסיף.</li>
          </ol>
        </div>
      )}
    </div>
  );
}
