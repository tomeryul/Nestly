/**
 * The playroom's illustrations: small stickers with a white die-cut edge (like
 * stickers in a notebook) that stand for a section, and Pip, the Nestly bird,
 * who sits in her nest on the home screen. All of it is static artwork drawn
 * here, so it is set as markup rather than built element by element.
 */

export type StickerName =
  | "cart"
  | "pot"
  | "bubbles"
  | "calendar"
  | "bell"
  | "clock"
  | "priceTag"
  | "clipboard"
  | "washer"
  | "parcel"
  | "gear";

const STICKERS: Record<StickerName, { body: string; extra?: string; rot?: number }> = {
  cart: {
    body: `
      <rect x="9" y="9" width="10" height="26" rx="5" fill="#E8B57A" transform="rotate(-24 14 22)"/>
      <path d="M11 14l5 -2 M12 19l5 -2 M13 24l5 -2" stroke="#C98E4E" stroke-width="1.8" stroke-linecap="round" transform="rotate(-6 14 20)"/>
      <path d="M36 13 Q41.5 9 47 13 L42.5 33 Z" fill="#EE9550"/>
      <path d="M38.5 18h4 M39.5 23h3" stroke="#D07A34" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M40 11 q-4 -6 0 -9 q2 4 1.5 9z M43 11 q2 -7 7 -6 q-1 5 -6 7z" fill="#4FA97A"/>
      <circle cx="27" cy="23" r="9" fill="#E5685F"/><path d="M27 14.5 q0.5 -4 3.5 -5.5" stroke="#7A4A2A" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M29 13 q5 -4 9 -0.5 q-4.5 3.5 -9 0.5z" fill="#4FA97A"/><circle cx="24" cy="20" r="2.2" fill="#F0A39C"/>
      <path d="M7 26 H57 L51.2 46.2 Q50.3 49.3 47 49.3 H17 Q13.7 49.3 12.8 46.2 Z" fill="#3FAE85"/>
      <path d="M12.5 33.5 H51.5 M14.5 41 H49.5" stroke="#A6DEC6" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M7 26 L3.5 17.5" stroke="#1F6F52" stroke-width="4.2" stroke-linecap="round"/>
      <circle cx="21" cy="55.5" r="4.6" fill="#2A2638"/><circle cx="43" cy="55.5" r="4.6" fill="#2A2638"/>
      <circle cx="21" cy="55.5" r="1.6" fill="#fff"/><circle cx="43" cy="55.5" r="1.6" fill="#fff"/>`,
  },
  pot: {
    body: `
      <path d="M22 17 q-4 -4 0 -8 q3.5 -3.5 0 -7" stroke="#EFC4A0" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <path d="M32 15 q-4 -4 0 -8 q3.5 -3.5 0 -6" stroke="#EFC4A0" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <path d="M42 17 q-4 -4 0 -8" stroke="#EFC4A0" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <circle cx="24" cy="23" r="3.4" fill="#4FA97A"/><circle cx="35" cy="22" r="3.6" fill="#F2C65A"/><circle cx="43" cy="23.5" r="2.8" fill="#E5685F"/>
      <rect x="3" y="31" width="11" height="6.5" rx="3.25" fill="#D57A35"/><rect x="50" y="31" width="11" height="6.5" rx="3.25" fill="#D57A35"/>
      <path d="M11 27 H53 V46 Q53 55 44 55 H20 Q11 55 11 46 Z" fill="#EE9550"/>
      <rect x="8" y="23.5" width="48" height="8.5" rx="4.25" fill="#D57A35"/>
      <rect x="16" y="35" width="4.2" height="13" rx="2.1" fill="#F6C9A0"/>
      <path d="M36 49 c-5 -3 -8 -5.5 -8 -8.5 a3.2 3.2 0 0 1 8 -1.4 a3.2 3.2 0 0 1 8 1.4 c0 3 -3 5.5 -8 8.5z" fill="#FFF3E8"/>`,
  },
  bubbles: {
    body: `
      <rect x="7" y="39" width="40" height="18" rx="6" fill="#F2C65A"/>
      <path d="M7 45 V44 Q7 39 13 39 H41 Q47 39 47 44 V45 Z" fill="#55B48C"/>
      <circle cx="16" cy="51" r="1.9" fill="#D9A93A"/><circle cx="26" cy="49.5" r="1.5" fill="#D9A93A"/><circle cx="36" cy="52" r="2" fill="#D9A93A"/><circle cx="42" cy="48.5" r="1.3" fill="#D9A93A"/>
      <circle cx="41" cy="23" r="13.5" fill="#DCEBF8" stroke="#4C98DB" stroke-width="2.6"/>
      <circle cx="19" cy="24" r="8" fill="#DCEBF8" stroke="#4C98DB" stroke-width="2.3"/>
      <circle cx="55" cy="43" r="5.5" fill="#DCEBF8" stroke="#4C98DB" stroke-width="2.1"/>`,
    extra: `
      <path d="M34 17.5 q2.5 -4.5 7.5 -5" stroke="#fff" stroke-width="2.8" fill="none" stroke-linecap="round"/>
      <path d="M15.5 21 q1.5 -2.5 4 -3" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M9 6 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" fill="#F2B940"/>
      <path d="M58 56 l1 2.6 2.6 1 -2.6 1 -1 2.6 -1 -2.6 -2.6 -1 2.6 -1z" fill="#F2B940"/>`,
  },
  calendar: {
    body: `
      <rect x="8" y="12" width="48" height="45" rx="11" fill="#fff" stroke="#DCD5F6" stroke-width="1.5"/>
      <path d="M8 25 V22 Q8 12 18 12 H46 Q56 12 56 22 V25 Z" fill="#7D6AE0"/>
      <rect x="18" y="5.5" width="5.5" height="12" rx="2.75" fill="#5240B8"/><rect x="40.5" y="5.5" width="5.5" height="12" rx="2.75" fill="#5240B8"/>
      <path d="M21.5 40 l7 7 l14 -14" stroke="#7D6AE0" stroke-width="5.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  bell: {
    rot: 6,
    body: `
      <circle cx="32" cy="8" r="3.4" fill="#EE9550"/>
      <circle cx="32" cy="49" r="5.4" fill="#EE9550"/>
      <path d="M32 9 C21.5 9 16 17 16 26 V34 L10.5 42.5 Q9.5 45 12.5 45 H51.5 Q54.5 45 53.5 42.5 L48 34 V26 C48 17 42.5 9 32 9Z" fill="#F2B940"/>
      <path d="M21.5 25 q1 -7 7.5 -9.5" stroke="#F8E2A8" stroke-width="3.4" fill="none" stroke-linecap="round"/>`,
    extra: `<path d="M6.5 18 q-4.5 8 0 16 M58 18 q4.5 8 0 16" stroke="#EE9550" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  },
  clock: {
    body: `
      <circle cx="15" cy="14" r="8" fill="#7D6AE0"/><circle cx="49" cy="14" r="8" fill="#7D6AE0"/>
      <path d="M19 52 l-5 6 M45 52 l5 6" stroke="#5240B8" stroke-width="4.2" stroke-linecap="round"/>
      <circle cx="32" cy="34" r="21.5" fill="#7D6AE0"/><circle cx="32" cy="34" r="16" fill="#fff"/>
      <circle cx="32" cy="21.5" r="1.6" fill="#C8BEF0"/><circle cx="44.5" cy="34" r="1.6" fill="#C8BEF0"/><circle cx="32" cy="46.5" r="1.6" fill="#C8BEF0"/><circle cx="19.5" cy="34" r="1.6" fill="#C8BEF0"/>
      <path d="M32 34 L32 44.5 M32 34 L26.8 28.8" stroke="#2A2638" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <circle cx="32" cy="34" r="2.4" fill="#E46C9A"/>`,
  },
  priceTag: {
    rot: -8,
    body: `
      <path d="M55 19 V45 Q55 51 49 51 H27 Q24.5 51 23 49 L10.5 34.5 Q9 32 10.5 29.5 L23 15 Q24.5 13 27 13 H49 Q55 13 55 19Z" fill="#F2B940"/>
      <circle cx="21" cy="32" r="3.8" fill="#FFF2C9"/>
      <path d="M33.5 25 V38 Q33.5 40 35.5 40 H40 M38 25 V34 M33.5 25 H42 Q45.5 25 45.5 28.5 V40" stroke="#7C5600" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  clipboard: {
    body: `
      <rect x="11" y="10" width="42" height="49" rx="10" fill="#E46C9A"/>
      <rect x="16.5" y="17" width="31" height="37" rx="6" fill="#fff"/>
      <rect x="23.5" y="5.5" width="17" height="10" rx="5" fill="#A23A66"/>
      <circle cx="40.5" cy="27" r="3.6" fill="#3FAE85"/><path d="M39 27 l1.2 1.2 2.2 -2.4" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="21" y="25.5" width="14" height="3" rx="1.5" fill="#F3C6D8"/>
      <circle cx="40.5" cy="36" r="3.6" fill="#3FAE85"/><path d="M39 36 l1.2 1.2 2.2 -2.4" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="23" y="34.5" width="12" height="3" rx="1.5" fill="#F3C6D8"/>
      <circle cx="40.5" cy="45" r="3.2" fill="none" stroke="#EDA6C2" stroke-width="1.8"/>
      <rect x="20" y="43.5" width="15" height="3" rx="1.5" fill="#F3C6D8"/>`,
  },
  washer: {
    body: `
      <rect x="10" y="6" width="44" height="53" rx="10" fill="#34A8A8"/>
      <rect x="10" y="6" width="44" height="13" rx="6" fill="#1D7C7C"/>
      <circle cx="18" cy="12.5" r="2.4" fill="#BFEAE8"/><circle cx="25.5" cy="12.5" r="2.4" fill="#BFEAE8"/>
      <rect x="35" y="10.5" width="13" height="4" rx="2" fill="#F2B940"/>
      <circle cx="32" cy="38" r="15" fill="#EAF7F7"/>
      <circle cx="32" cy="38" r="11.5" fill="#8DD0EC"/>
      <path d="M20.5 39 q3 -3 6 0 t6 0 t6 0 t5 0 V44 Q40 50 32 49.5 Q24 49 21 44 Z" fill="#4C98DB"/>
      <circle cx="28" cy="44" r="1.6" fill="#fff"/><circle cx="35.5" cy="42.5" r="1.2" fill="#fff"/>`,
    extra: `<path d="M26 31 q2.5 -3 6.5 -3.5" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  },
  parcel: {
    body: `
      <path d="M8 22 L32 32 L32 58 L8 47 Z" fill="#DDA568"/>
      <path d="M56 22 L32 32 L32 58 L56 47 Z" fill="#C68B4E"/>
      <path d="M8 22 L32 11.5 L56 22 L32 32 Z" fill="#EDC48E"/>
      <path d="M19.5 17 L43.5 27.2 V36 L49 33.6 V24.6 L25 14.4 Z" fill="#F2B940"/>
      <path d="M12 37.5 L22 41.8 V48.8 L12 44.5 Z" fill="#FFF6E6"/>
      <path d="M14 40.5 l5.5 2.3 M14 43.3 l3.8 1.6" stroke="#C68B4E" stroke-width="1.4" stroke-linecap="round"/>`,
  },
  gear: {
    body: `
      <g fill="#8A86A0">
        <rect x="27" y="4" width="10" height="13" rx="3"/><rect x="27" y="47" width="10" height="13" rx="3"/>
        <rect x="4" y="27" width="13" height="10" rx="3"/><rect x="47" y="27" width="13" height="10" rx="3"/>
        <rect x="27" y="4" width="10" height="13" rx="3" transform="rotate(45 32 32)"/><rect x="27" y="47" width="10" height="13" rx="3" transform="rotate(45 32 32)"/>
        <rect x="27" y="4" width="10" height="13" rx="3" transform="rotate(-45 32 32)"/><rect x="27" y="47" width="10" height="13" rx="3" transform="rotate(-45 32 32)"/>
        <circle cx="32" cy="32" r="19"/>
      </g>
      <circle cx="32" cy="32" r="9.5" fill="#fff"/>
      <circle cx="32" cy="32" r="5" fill="#F2B940"/>`,
    extra: `<path d="M20 22 q3 -5 9 -6.5" stroke="#B9B5CC" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
  },
};

/** The shared filter and gradients. Rendered once, in the layout. */
export function StickerDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden focusable="false">
      <defs>
        <filter id="nst-stk" x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
          <feMorphology in="SourceAlpha" operator="dilate" radius="2" result="d" />
          <feFlood floodColor="#fff" />
          <feComposite in2="d" operator="in" result="edge" />
          <feGaussianBlur in="d" stdDeviation="2.2" result="b" />
          <feOffset in="b" dy="2.5" result="bo" />
          <feFlood floodColor="#2A2638" floodOpacity=".11" />
          <feComposite in2="bo" operator="in" result="sh" />
          <feMerge>
            <feMergeNode in="sh" />
            <feMergeNode in="edge" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="nst-magic" gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="22" y2="22">
          <stop offset="0" stopColor="#6F5FD6" />
          <stop offset="1" stopColor="#C9568A" />
        </linearGradient>
        <radialGradient id="nst-bird-body" cx="45%" cy="30%" r="75%">
          <stop offset="0" stopColor="#8DC1EC" />
          <stop offset="1" stopColor="#4A8FD6" />
        </radialGradient>
        <radialGradient id="nst-sun-g" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#F8DA88" />
          <stop offset="1" stopColor="#F2B940" />
        </radialGradient>
      </defs>
    </svg>
  );
}

export function Sticker({ name, size = 44, className }: { name: StickerName; size?: number; className?: string }) {
  const s = STICKERS[name];
  return (
    <svg
      className={`nst-sticker${className ? ` ${className}` : ""}`}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      style={s.rot ? { transform: `rotate(${s.rot}deg)` } : undefined}
      aria-hidden
      focusable="false"
      dangerouslySetInnerHTML={{ __html: `<g filter="url(#nst-stk)">${s.body}</g>${s.extra ?? ""}` }}
    />
  );
}

const PIP_AWAKE = `
  <path d="M47 78 C30 74 20 57 26 43 C35 50 46 60 55 69 Z" fill="#3F80C8"/>
  <ellipse cx="79" cy="57" rx="4.8" ry="5.6" fill="#2A2638"/><ellipse cx="98" cy="56" rx="4.4" ry="5.3" fill="#2A2638"/>
  <circle cx="77.6" cy="55" r="1.7" fill="#fff"/><circle cx="96.7" cy="54" r="1.5" fill="#fff"/>`;
const PIP_ASLEEP = `
  <path d="M44 80 C34 74 34 62 42 58 C48 64 52 70 54 78 Z" fill="#3F80C8"/>
  <path d="M74 58 q4.5 4 9 0 M92 57 q4 3.6 8 0" stroke="#2A2638" stroke-width="2.6" fill="none" stroke-linecap="round"/>
  <path d="M112 30 h8 l-8 9 h8" stroke="#C8BEF0" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M124 14 h10 l-10 12 h10" stroke="#C8BEF0" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Pip, the Nestly bird, in her nest on a branch: waving by day, asleep at night. */
export function Pip({ asleep = false, className }: { asleep?: boolean; className?: string }) {
  const html = `
    <path d="M-6 124 Q60 108 156 120" stroke="#A0714A" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M126 118 q10 -14 24 -10 q-8 14 -24 10z" fill="#55B48C"/><path d="M128 117 q10 -6 18 -7" stroke="#3E9A72" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M10 120 q-2 -16 10 -22 q4 14 -10 22z" fill="#55B48C"/>
    <g filter="url(#nst-stk)">
      <circle cx="72" cy="66" r="37" fill="url(#nst-bird-body)"/>
      <ellipse cx="82" cy="80" rx="23" ry="19" fill="#E8F2FB"/>
      <path d="M66 31 C61 19 70 14 73 24" stroke="#4A8FD6" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <path d="M73 30 C75 18 86 19 80 28" stroke="#4A8FD6" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <path d="M20 92 Q22 128 74 129 Q126 128 128 92 Z" fill="#C49163"/>
      <ellipse cx="74" cy="92" rx="54" ry="9.5" fill="#B2804F"/>
    </g>
    <path d="M26 100 Q60 112 122 98 M30 110 Q70 120 116 108 M40 119 Q74 126 106 117" stroke="#8A6040" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M34 97 Q64 104 92 99 M52 115 Q78 118 98 112" stroke="#DDB283" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M20 91 l-8 -5 M128 91 l9 -4 M118 87 l7 -8" stroke="#8A6040" stroke-width="2.6" stroke-linecap="round"/>
    ${asleep ? PIP_ASLEEP : PIP_AWAKE}
    <path d="M85 63.5 L99 66 L87 72 Z" fill="#F0A04A" stroke="#F0A04A" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="72" cy="69" rx="5.5" ry="3.4" fill="#F2A0B8" opacity=".75"/><ellipse cx="104" cy="67" rx="3.4" ry="2.8" fill="#F2A0B8" opacity=".75"/>`;
  return (
    <svg className={`nst-pip${className ? ` ${className}` : ""}`} viewBox="0 0 150 136" aria-hidden focusable="false" dangerouslySetInnerHTML={{ __html: html }} />
  );
}

/** The sky behind Pip: a sun and a cloud by day, the moon and a few stars by night. */
export function Sky({ night }: { night: boolean }) {
  const html = night
    ? `<g opacity=".9" transform="translate(16 18)">
        <circle cx="30" cy="30" r="40" fill="#F8E2A8" opacity=".10"/><circle cx="30" cy="30" r="30" fill="#F8E2A8" opacity=".14"/>
        <path d="M42 6 A26 26 0 1 0 54 42 A20 20 0 1 1 42 6Z" fill="#F2D38A"/>
        <circle cx="26" cy="36" r="3" fill="#E2BE6A"/><circle cx="34" cy="48" r="2" fill="#E2BE6A"/>
      </g>
      <path d="M160 18 l2.4 7.6 7.6 2.4 -7.6 2.4 -2.4 7.6 -2.4 -7.6 -7.6 -2.4 7.6 -2.4z" fill="#F8E2A8" opacity=".7"/>
      <path d="M205 8 l1.6 5 5 1.6 -5 1.6 -1.6 5 -1.6 -5 -5 -1.6 5 -1.6z" fill="#F8E2A8" opacity=".5"/>
      <path d="M128 92 l1.6 5 5 1.6 -5 1.6 -1.6 5 -1.6 -5 -5 -1.6 5 -1.6z" fill="#F8E2A8" opacity=".5"/>`
    : `<circle cx="22" cy="22" r="30" fill="url(#nst-sun-g)"/>
      <path d="M172 34 Q160 34 161 25 Q162 17 171 18 Q173 9 183 9 Q193 9 195 17 Q203 14 208 20 Q216 21 215 28 Q214 34 205 34 Z" fill="#fff" opacity=".8" transform="translate(33.6 26.2) scale(.8)"/>`;
  return <svg className="dash-sky" viewBox="0 0 240 120" aria-hidden focusable="false" dangerouslySetInnerHTML={{ __html: html }} />;
}
