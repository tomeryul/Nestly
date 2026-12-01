import { Home, ShoppingCart, ChefHat, Sparkles, WashingMachine, CalendarDays, ListTodo, Package, Settings } from "lucide-react";
import type { ComponentType } from "react";

export type NavItem = {
  to: string;
  label: string;
  title: string;
  icon: ComponentType<{ size?: number | string }>;
  end?: boolean;
};

/** Every section in the app. The hamburger menu shows all of these. */
export const NAV: NavItem[] = [
  { to: "/", label: "בית", title: "בית", icon: Home, end: true },
  { to: "/shopping", label: "קניות", title: "קניות", icon: ShoppingCart },
  { to: "/cooking", label: "בישולים", title: "בישולים", icon: ChefHat },
  { to: "/cleaning", label: "ניקיון", title: "ניקיון", icon: Sparkles },
  { to: "/laundry", label: "כביסות", title: "כביסות", icon: WashingMachine },
  { to: "/schedule", label: "לוז", title: "לוז שבועי", icon: CalendarDays },
  { to: "/personal", label: "משימות", title: "משימות אישיות", icon: ListTodo },
  { to: "/deliveries", label: "משלוחים", title: "משלוחים", icon: Package },
  { to: "/settings", label: "הגדרות", title: "הגדרות", icon: Settings },
];

export const navItem = (to: string) => NAV.find((n) => n.to === to);

/**
 * Every section owns a colour, like a list in Reminders: it tints the tab bar's
 * lens, the section's buttons and its menu row. The names are the colour
 * families in playroom.css.
 */
export type Tone = "coral" | "sun" | "mint" | "tang" | "sky" | "grape" | "gum" | "teal" | "slate";
const SECTION_TONE: Record<string, Tone> = {
  home: "coral",
  shopping: "mint",
  cooking: "tang",
  cleaning: "sky",
  laundry: "teal",
  schedule: "grape",
  personal: "gum",
  deliveries: "sun",
  settings: "slate",
};
/** "/shopping" → "shopping", "/" → "home". */
export const sectionKey = (to: string) => (to === "/" ? "home" : to.replace(/^\//, "").split("/")[0]);
export const sectionTone = (to: string): Tone => SECTION_TONE[sectionKey(to)] ?? "grape";

/** How many sections sit in the bottom bar on a phone: two each side of the menu button. */
export const BOTTOM_MAX = 4;

const KEY = "nestly.bottomNav";
const DEFAULT_BOTTOM = ["/", "/shopping", "/schedule", "/personal"];

/** The sections pinned to the bottom bar, newest-valid-first and capped at BOTTOM_MAX. */
export function getBottomNav(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_BOTTOM;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_BOTTOM;
    const valid = parsed.filter((p): p is string => typeof p === "string" && !!navItem(p)).slice(0, BOTTOM_MAX);
    return valid.length ? valid : DEFAULT_BOTTOM;
  } catch {
    return DEFAULT_BOTTOM;
  }
}

export function setBottomNav(paths: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(paths.slice(0, BOTTOM_MAX)));
  } catch {
    /* private mode — the bar just falls back to the default next load */
  }
}
