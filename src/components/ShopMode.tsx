import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Megaphone, ShoppingCart, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useDoneLast } from "../lib/doneLast";
import { haptic } from "../lib/motion";
import type { Member } from "../context/HomeContext";
import type { Tables } from "../types/database";

type Item = Tables<"shopping_items">;

const OTHER = "אחר";
const NOTIFY_GAP_MS = 20 * 60_000;

/** The order of the shop's aisles, as this phone last arranged them. */
const readAisles = (homeId: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(`nestly.aisles.${homeId}`) ?? "[]");
  } catch {
    return [];
  }
};

/**
 * In the shop, phone in one hand: the screen stays on, the list is in the
 * order of the aisles (arranged once, kept on this phone), a whole row is the
 * tap target, and what's in the cart sinks to the bottom. What someone at home
 * adds meanwhile shows up at once, marked new; "I'm at the shop" tells them to
 * add it now.
 */
export default function ShopMode({
  items,
  categories,
  homeId,
  listName,
  me,
  members,
  onToggle,
  onClose,
}: {
  items: Item[];
  categories: string[];
  homeId: string;
  listName: string;
  me: string | null;
  members: Member[];
  onToggle: (item: Item) => void;
  onClose: () => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const doneLast = useDoneLast(listRef);
  const [aisles, setAisles] = useState<string[]>(() => readAisles(homeId));
  const [arranging, setArranging] = useState(false);
  const [notifiedAt, setNotifiedAt] = useState(() => Number(localStorage.getItem(`nestly.atShop.${homeId}`) ?? 0));
  // What was on the list when the shop began: anything after it is new.
  const seen = useRef(new Set(items.map((i) => i.id)));

  // Keep the screen on while shopping (and again after the phone comes back).
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const get = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        lock = await navigator.wakeLock.request("screen");
      } catch {
        /* not allowed here (low battery, an older iOS): the list works without it */
      }
    };
    get();
    const onShow = () => document.visibilityState === "visible" && get();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      lock?.release().catch(() => {});
    };
  }, []);

  // The order: as arranged, then any category not arranged yet in the usual order, "other" last.
  const order = useMemo(() => {
    const all = [...categories, OTHER];
    return [...aisles.filter((a) => all.includes(a)), ...all.filter((c) => !aisles.includes(c))];
  }, [aisles, categories]);
  const saveOrder = (next: string[]) => {
    setAisles(next);
    try {
      localStorage.setItem(`nestly.aisles.${homeId}`, JSON.stringify(next));
    } catch {
      /* private mode: kept for this visit only */
    }
  };
  const shift = (cat: string, by: -1 | 1) => {
    const next = [...order];
    const at = next.indexOf(cat);
    const to = at + by;
    if (to < 0 || to >= next.length) return;
    [next[at], next[to]] = [next[to], next[at]];
    saveOrder(next);
  };

  const inCart = (i: Item) => doneLast.shownDone(i.id, i.is_checked);
  const collator = new Intl.Collator("he");
  const left = items.filter((i) => !inCart(i));
  const cart = items.filter(inCart).sort((a, b) => collator.compare(a.name, b.name));
  const sections = order
    .map((cat) => [cat, left.filter((i) => (i.category || OTHER) === cat).sort((a, b) => collator.compare(a.name, b.name))] as const)
    .filter(([, rows]) => rows.length);
  const done = items.length - items.filter((i) => !i.is_checked).length;

  const tap = (i: Item) => {
    haptic(8);
    doneLast.ticked(i.id, i.is_checked);
    onToggle(i);
  };

  const recentlyNotified = Date.now() - notifiedAt < NOTIFY_GAP_MS;
  const notify = async () => {
    const others = members.filter((m) => m.user_id !== me);
    if (!others.length) return toast("אין עוד בני בית להודיע להם");
    const myName = (members.find((m) => m.user_id === me)?.profile?.display_name ?? "").trim().split(" ")[0] || "מישהו";
    const { error } = await supabase.from("notifications").insert(
      others.map((m) => ({ home_id: homeId, user_id: m.user_id, type: "shopping", title: `${myName} בסופר 🛒`, body: "חסר משהו? הוסיפו עכשיו לרשימה", link: "/#/shopping" })),
    );
    if (error) return toast.error("לא הצלחנו לשלוח הודעה");
    const now = Date.now();
    setNotifiedAt(now);
    try {
      localStorage.setItem(`nestly.atShop.${homeId}`, String(now));
    } catch {
      /* fine */
    }
    toast.success(others.length === 1 ? "נשלחה הודעה" : `נשלחה הודעה ל-${others.length} בני הבית`, { description: "מה שיוסיפו יופיע כאן מיד" });
  };

  const row = (i: Item) => (
    <button key={i.id} data-flip={i.id} className={`nst-row shop-mode-row${i.is_checked ? " is-in" : ""}`} onClick={() => tap(i)} aria-pressed={i.is_checked}>
      <span className={`nst-check ${i.is_checked ? "on" : ""}`} aria-hidden>
        <Check size={14} />
      </span>
      <span className="shop-mode-name">{i.name}</span>
      {!seen.current.has(i.id) && !i.is_checked && <span className="nst-tag shop-mode-new">חדש</span>}
      {i.quantity > 1 && <span className="shop-mode-qty">×{i.quantity}</span>}
    </button>
  );

  // On the page's own layer: the app shell is a stacking context the tab bar sits above.
  return createPortal(
    <div className="shop-mode" role="dialog" aria-label="מצב סופר">
      <header className="shop-mode-top">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="shop-mode-title">מצב סופר</h1>
          <p className="shop-mode-sub">
            {listName} · {left.length ? `נשארו ${left.length}` : "הכל בעגלה 🎉"}
            {items.length > 0 && ` · ${done}/${items.length}`}
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={onClose}>
          <X size={16} /> סיום
        </button>
      </header>
      <div className="shop-mode-meter" aria-hidden>
        <span style={{ transform: `scaleX(${items.length ? done / items.length : 0})` }} />
      </div>

      <div className="shop-mode-tools">
        <button className={`btn btn-sm${recentlyNotified ? "" : " btn-primary"}`} onClick={notify} disabled={recentlyNotified}>
          <Megaphone size={15} /> {recentlyNotified ? "המשפחה יודעת שאתם בסופר ✓" : "אני בסופר"}
        </button>
        <button className={`btn btn-sm${arranging ? " btn-primary" : ""}`} onClick={() => setArranging((a) => !a)}>
          <ArrowUpDown size={15} /> {arranging ? "סיום סידור" : "סדר המחלקות"}
        </button>
      </div>

      <div className="shop-mode-body" ref={listRef}>
        {arranging ? (
          <>
            <p className="section-sub">סדרו את המחלקות לפי הסדר שבו אתם עוברים בחנות. הסדר נשמר בטלפון הזה.</p>
            <div className="nst-group">
              {order.map((cat, i) => (
                <div key={cat} className="nst-row" data-flip={`a:${cat}`}>
                  <span style={{ flex: 1, font: "400 17px var(--font-body)", color: "var(--text-bright)" }}>{cat}</span>
                  <button className="nst-del" onClick={() => shift(cat, -1)} disabled={i === 0} aria-label={`${cat} למעלה`}>
                    <ArrowUp size={17} />
                  </button>
                  <button className="nst-del" onClick={() => shift(cat, 1)} disabled={i === order.length - 1} aria-label={`${cat} למטה`}>
                    <ArrowDown size={17} />
                  </button>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            {sections.map(([cat, rows]) => (
              <div key={cat}>
                <div className="nst-group-header" data-flip={`h:${cat}`}>
                  {cat} · {rows.length}
                </div>
                <div className="nst-group">{rows.map(row)}</div>
              </div>
            ))}
            {!items.length && <p className="section-sub" style={{ textAlign: "center", padding: "2rem 0" }}>הרשימה ריקה.</p>}
            {cart.length > 0 && (
              <div>
                <div className="nst-group-header" data-flip="h:cart">
                  <ShoppingCart size={12} /> בעגלה · {cart.length}
                </div>
                <div className="nst-group">{cart.map(row)}</div>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
