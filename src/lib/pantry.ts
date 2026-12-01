import { supabase } from "./supabase";
import type { Tables } from "../types/database";

type Item = Tables<"shopping_items">;
type List = Pick<Tables<"shopping_lists">, "id" | "name" | "is_default">;

/** The pantry is the list that says what's at home: "מחסן", "מזווה", "מלאי". */
export const isPantry = (l: Pick<List, "name">) => /מחסן|מזווה|מלאי/.test(l.name);
export const pantryOf = <L extends List>(lists: L[]) => lists.find(isPantry) ?? null;
/** Where things to buy go: the default list, unless that's the pantry. */
export const shoppingOf = <L extends List>(lists: L[]) => lists.find((l) => l.is_default && !isPantry(l)) ?? lists.find((l) => !isPantry(l)) ?? null;

const key = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Put a product on a list the way adding it by hand does: never a second row
 * with the same name. On a shopping list a bought one goes back on it and a
 * pending one is left alone; on the pantry the amount goes up. Returns what
 * happened and how to undo it.
 */
export async function putOnList(
  list: List,
  p: { homeId: string; userId: string | null; name: string; quantity?: number; category?: string | null },
): Promise<{ status: "added" | "back" | "already" | "more"; undo: () => Promise<void> }> {
  const quantity = p.quantity ?? 1;
  const { data: rows, error } = await supabase.from("shopping_items").select("*").eq("list_id", list.id);
  if (error) throw error;
  const have = (rows ?? []).find((r) => key(r.name) === key(p.name));
  const pantry = isPantry(list);
  if (have && pantry) {
    const before = { quantity: have.quantity, is_checked: have.is_checked };
    const { error: e } = await supabase.from("shopping_items").update({ quantity: have.is_checked ? quantity : have.quantity + quantity, is_checked: false }).eq("id", have.id);
    if (e) throw e;
    return { status: "more", undo: async () => void (await supabase.from("shopping_items").update(before).eq("id", have.id)) };
  }
  if (have && !have.is_checked) return { status: "already", undo: async () => {} };
  if (have) {
    const before = { is_checked: true, is_ordered: have.is_ordered, quantity: have.quantity };
    const { error: e } = await supabase.from("shopping_items").update({ is_checked: false, is_ordered: false, quantity }).eq("id", have.id);
    if (e) throw e;
    return { status: "back", undo: async () => void (await supabase.from("shopping_items").update(before).eq("id", have.id)) };
  }
  const { data: made, error: e } = await supabase
    .from("shopping_items")
    .insert({ list_id: list.id, home_id: p.homeId, name: p.name.trim(), quantity, category: p.category ?? null, source: "manual", position: rows?.length ?? 0, created_by: p.userId })
    .select("id")
    .single();
  if (e) throw e;
  return { status: "added", undo: async () => void (await supabase.from("shopping_items").delete().eq("id", made.id)) };
}

/**
 * One of a pantry item is used up: one fewer at home (the row goes when it was
 * the last), and it goes on the shopping list. Returns where it went and undo.
 */
export async function usedUp(item: Item, shopping: List, p: { homeId: string; userId: string | null }) {
  const last = item.quantity <= 1;
  const { error } = last
    ? await supabase.from("shopping_items").delete().eq("id", item.id)
    : await supabase.from("shopping_items").update({ quantity: item.quantity - 1 }).eq("id", item.id);
  if (error) throw error;
  const put = await putOnList(shopping, { ...p, name: item.name, category: item.category });
  return {
    status: put.status,
    last,
    undo: async () => {
      await put.undo();
      if (last) await supabase.from("shopping_items").insert(item);
      else await supabase.from("shopping_items").update({ quantity: item.quantity }).eq("id", item.id);
    },
  };
}

// ---- matching a scanned product to what's on a list --------------------------
// A barcode gives the catalogue's full name ("חלב תנובה 3% שומן 1 ליטר"); the
// pantry says "חלב". An item matches when each of its words starts a word of
// the scanned name, give or take Hebrew endings and prefixes.
const words = (s: string) =>
  s.normalize("NFD").replace(/[֑-ׇ'"׳״`]/g, "").replace(/[^\p{L}\p{N}%]+/gu, " ").trim().toLowerCase().split(" ").filter(Boolean);
const stem = (w: string) => (w.length > 3 ? w.replace(/(ים|ות|ית|יה|ה)$/, "") : w);
const sameWord = (a: string, b: string) => {
  const x = stem(a), y = stem(b);
  if (x === y) return true;
  const k = Math.min(x.length, y.length);
  return k >= 3 && (x.startsWith(y) || y.startsWith(x) || (y.length > 3 && /^[והבלמשכ]/.test(y) && y.slice(1).startsWith(x)));
};

/** The list's items that could be the scanned product, best first. */
export function matchScanned<T extends { name: string }>(scanned: string, items: T[]): T[] {
  const got = words(scanned);
  return items
    .map((it) => {
      const want = words(it.name);
      const hit = want.filter((w) => got.some((g) => sameWord(w, g))).length;
      return { it, score: want.length ? hit / want.length : 0, size: want.length };
    })
    .filter((m) => m.score === 1 || (m.score >= 0.5 && m.size > 1))
    .sort((a, b) => b.score - a.score || b.size - a.size)
    .map((m) => m.it);
}
