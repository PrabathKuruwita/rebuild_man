export type PaletteId =
  | "emerald"
  | "blue"
  | "purple"
  | "rose"
  | "amber"
  | "indigo"
  | "custom";

export type ColorShade =
  | "50"
  | "100"
  | "200"
  | "300"
  | "400"
  | "500"
  | "600"
  | "700"
  | "800"
  | "900"
  | "950";

export type ColorScale = Record<ColorShade, string>;

export interface PalettePreset {
  id: Exclude<PaletteId, "custom">;
  name: string;
  description: string;
  preview: [string, string, string];
  primary: string;
  accent: string;
  primaryRgb: string;
  primaryScale: ColorScale;
  secondaryScale: ColorScale;
  gradientEnd: string;
}

export const DEFAULT_PALETTE_ID: PaletteId = "emerald";
export const DEFAULT_CUSTOM_HEX = "#2563eb";
export const PALETTE_STORAGE_KEY = "needmap-color-palette";

const SHADES: ColorShade[] = [
  "50",
  "100",
  "200",
  "300",
  "400",
  "500",
  "600",
  "700",
  "800",
  "900",
  "950",
];

export const PRESET_PALETTES: PalettePreset[] = [
  {
    id: "emerald",
    name: "Emerald Green",
    description: "Original NeedMap clinical teal & emerald theme",
    preview: ["#0d9488", "#10b981", "#00B4D8"],
    primary: "#0d9488",
    accent: "#00B4D8",
    primaryRgb: "13 148 136",
    primaryScale: {
      "50": "#f0fdfa",
      "100": "#ccfbf1",
      "200": "#99f6e4",
      "300": "#5eead4",
      "400": "#2dd4bf",
      "500": "#14b8a6",
      "600": "#0d9488",
      "700": "#0f766e",
      "800": "#115e59",
      "900": "#134e4a",
      "950": "#042f2e",
    },
    secondaryScale: {
      "50": "#ecfdf5",
      "100": "#d1fae5",
      "200": "#a7f3d0",
      "300": "#6ee7b7",
      "400": "#34d399",
      "500": "#10b981",
      "600": "#059669",
      "700": "#047857",
      "800": "#065f46",
      "900": "#064e3b",
      "950": "#022c22",
    },
    gradientEnd: "#06b6d4",
  },
  {
    id: "blue",
    name: "Ocean Blue",
    description: "Crisp healthcare cobalt & sky blue palette",
    preview: ["#2563eb", "#0ea5e9", "#38bdf8"],
    primary: "#2563eb",
    accent: "#0ea5e9",
    primaryRgb: "37 99 235",
    primaryScale: {
      "50": "#eff6ff",
      "100": "#dbeafe",
      "200": "#bfdbfe",
      "300": "#93c5fd",
      "400": "#60a5fa",
      "500": "#3b82f6",
      "600": "#2563eb",
      "700": "#1d4ed8",
      "800": "#1e40af",
      "900": "#1e3a8a",
      "950": "#172554",
    },
    secondaryScale: {
      "50": "#f0f9ff",
      "100": "#e0f2fe",
      "200": "#bae6fd",
      "300": "#7dd3fc",
      "400": "#38bdf8",
      "500": "#0ea5e9",
      "600": "#0284c7",
      "700": "#0369a1",
      "800": "#075985",
      "900": "#0c4a6e",
      "950": "#082f49",
    },
    gradientEnd: "#38bdf8",
  },
  {
    id: "purple",
    name: "Royal Purple",
    description: "Modern violet & magenta accent palette",
    preview: ["#7c3aed", "#9333ea", "#d946ef"],
    primary: "#7c3aed",
    accent: "#c026d3",
    primaryRgb: "124 58 237",
    primaryScale: {
      "50": "#f5f3ff",
      "100": "#ede9fe",
      "200": "#ddd6fe",
      "300": "#c4b5fd",
      "400": "#a78bfa",
      "500": "#8b5cf6",
      "600": "#7c3aed",
      "700": "#6d28d9",
      "800": "#5b21b6",
      "900": "#4c1d95",
      "950": "#2e1065",
    },
    secondaryScale: {
      "50": "#faf5ff",
      "100": "#f3e8ff",
      "200": "#e9d5ff",
      "300": "#d8b4fe",
      "400": "#c084fc",
      "500": "#a855f7",
      "600": "#9333ea",
      "700": "#7e22ce",
      "800": "#6b21a8",
      "900": "#581c87",
      "950": "#3b0764",
    },
    gradientEnd: "#d946ef",
  },
  {
    id: "rose",
    name: "Crimson Rose",
    description: "High-visibility humanitarian rose & coral palette",
    preview: ["#e11d48", "#ec4899", "#fb7185"],
    primary: "#e11d48",
    accent: "#f43f5e",
    primaryRgb: "225 29 72",
    primaryScale: {
      "50": "#fff1f2",
      "100": "#ffe4e6",
      "200": "#fecdd3",
      "300": "#fda4af",
      "400": "#fb7185",
      "500": "#f43f5e",
      "600": "#e11d48",
      "700": "#be123c",
      "800": "#9f1239",
      "900": "#881337",
      "950": "#4c0519",
    },
    secondaryScale: {
      "50": "#fdf2f8",
      "100": "#fce7f3",
      "200": "#fbcfe8",
      "300": "#f9a8d4",
      "400": "#f472b6",
      "500": "#ec4899",
      "600": "#db2777",
      "700": "#be185d",
      "800": "#9d174d",
      "900": "#831843",
      "950": "#500724",
    },
    gradientEnd: "#fb7185",
  },
  {
    id: "amber",
    name: "Warm Amber",
    description: "Energetic golden amber & warm orange palette",
    preview: ["#d97706", "#f97316", "#fb923c"],
    primary: "#d97706",
    accent: "#f97316",
    primaryRgb: "217 119 6",
    primaryScale: {
      "50": "#fffbeb",
      "100": "#fef3c7",
      "200": "#fde68a",
      "300": "#fcd34d",
      "400": "#fbbf24",
      "500": "#f59e0b",
      "600": "#d97706",
      "700": "#b45309",
      "800": "#92400e",
      "900": "#78350f",
      "950": "#451a03",
    },
    secondaryScale: {
      "50": "#fff7ed",
      "100": "#ffedd5",
      "200": "#fed7aa",
      "300": "#fdba74",
      "400": "#fb923c",
      "500": "#f97316",
      "600": "#ea580c",
      "700": "#c2410c",
      "800": "#9a3412",
      "900": "#7c2d12",
      "950": "#431407",
    },
    gradientEnd: "#fb923c",
  },
  {
    id: "indigo",
    name: "Midnight Indigo",
    description: "Deep executive indigo & periwinkle palette",
    preview: ["#4f46e5", "#6366f1", "#818cf8"],
    primary: "#4f46e5",
    accent: "#6366f1",
    primaryRgb: "79 70 229",
    primaryScale: {
      "50": "#eef2ff",
      "100": "#e0e7ff",
      "200": "#c7d2fe",
      "300": "#a5b4fc",
      "400": "#818cf8",
      "500": "#6366f1",
      "600": "#4f46e5",
      "700": "#4338ca",
      "800": "#3730a3",
      "900": "#312e81",
      "950": "#1e1b4b",
    },
    secondaryScale: {
      "50": "#eff6ff",
      "100": "#dbeafe",
      "200": "#c7d2fe",
      "300": "#93c5fd",
      "400": "#818cf8",
      "500": "#6366f1",
      "600": "#4338ca",
      "700": "#3730a3",
      "800": "#312e81",
      "900": "#1e3a8a",
      "950": "#1e1b4b",
    },
    gradientEnd: "#818cf8",
  },
];

export function isValidHex(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

export function normalizeHex(hex: string): string {
  const trimmed = hex.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  return isValidHex(withHash) ? withHash.toLowerCase() : DEFAULT_CUSTOM_HEX;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex).slice(1);
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHsl(
  r: number,
  g: number,
  b: number,
): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lit = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * lit - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lit - c / 2;

  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (hue < 60) {
    rn = c;
    gn = x;
  } else if (hue < 120) {
    rn = x;
    gn = c;
  } else if (hue < 180) {
    gn = c;
    bn = x;
  } else if (hue < 240) {
    gn = x;
    bn = c;
  } else if (hue < 300) {
    rn = x;
    bn = c;
  } else {
    rn = c;
    bn = x;
  }

  const toHex = (val: number) =>
    Math.round((val + m) * 255)
      .toString(16)
      .padStart(2, "0");

  return `#${toHex(rn)}${toHex(gn)}${toHex(bn)}`;
}

export function generateScaleFromHex(hex: string): ColorScale {
  const safeHex = normalizeHex(hex);
  const [r, g, b] = hexToRgb(safeHex);
  const [h, s, baseL] = rgbToHsl(r, g, b);

  // Clamp 600 lightness so white text on primary buttons stays legible
  const l600 = Math.max(28, Math.min(50, baseL));
  const stops: Record<ColorShade, number> = {
    "50": 97,
    "100": 93,
    "200": 85,
    "300": 74,
    "400": 62,
    "500": Math.min(60, l600 + 8),
    "600": l600,
    "700": Math.max(22, l600 - 7),
    "800": Math.max(18, l600 - 14),
    "900": Math.max(14, l600 - 20),
    "950": 11,
  };

  const scale = {} as ColorScale;
  for (const shade of SHADES) {
    const shadeSat =
      shade === "50" || shade === "100"
        ? Math.max(18, Math.min(95, s))
        : Math.max(12, Math.min(98, s));
    scale[shade] = hslToHex(h, shadeSat, stops[shade]);
  }
  return scale;
}

export function shiftHueHex(hex: string, degrees: number): string {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  return hslToHex(h + degrees, s, l);
}

const MANAGED_PROPERTIES: string[] = [
  "--color-primary",
  "--color-accent",
  "--palette-primary-rgb",
  "--color-cyan-500",
  ...SHADES.map((s) => `--color-teal-${s}`),
  ...SHADES.map((s) => `--color-emerald-${s}`),
];

function updateFaviconForPalette(
  startHex: string,
  midHex: string,
  endHex: string,
): void {
  if (typeof document === "undefined" || !document.head) return;

  const svg = `<svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="p" x1="12" y1="6" x2="52" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${startHex}"/><stop offset="55%" stop-color="${midHex}"/><stop offset="100%" stop-color="${endHex}"/></linearGradient></defs><ellipse cx="32" cy="55.5" rx="15" ry="4.2" stroke="${endHex}" stroke-width="2.1" opacity="0.4"/><ellipse cx="32" cy="55.5" rx="7.5" ry="2.2" stroke="${midHex}" stroke-width="1.9" opacity="0.75"/><path d="M32 13C26.5 6 17 5.5 12.5 12.5C8 19.5 10.5 30 32 52C53.5 30 56 19.5 51.5 12.5C47 5.5 37.5 6 32 13Z" fill="url(#p)"/><rect x="29.75" y="17.5" width="4.5" height="13" rx="2" fill="#ffffff"/><rect x="25.5" y="21.75" width="13" height="4.5" rx="2" fill="#ffffff"/></svg>`;
  const dataUrl = `data:image/svg+xml,${encodeURIComponent(svg)}`;

  const existingLinks = document.head.querySelectorAll<HTMLLinkElement>(
    'link[rel="icon"], link[rel="shortcut icon"]',
  );

  if (existingLinks.length > 0) {
    existingLinks.forEach((link) => {
      link.type = "image/svg+xml";
      link.href = dataUrl;
    });
    return;
  }

  const link = document.createElement("link");
  link.rel = "icon";
  link.type = "image/svg+xml";
  link.href = dataUrl;
  document.head.appendChild(link);
}

export function applyPaletteToDOM(
  paletteId: PaletteId,
  customHex?: string,
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;

  if (paletteId === "emerald") {
    for (const prop of MANAGED_PROPERTIES) {
      root.style.removeProperty(prop);
    }
    root.dataset.palette = "emerald";
    updateFaviconForPalette("#2dd4bf", "#14b8a6", "#0d9488");
    return;
  }

  let primary: string;
  let accent: string;
  let primaryRgb: string;
  let primaryScale: ColorScale;
  let secondaryScale: ColorScale;
  let gradientEnd: string;

  if (paletteId === "custom") {
    const safeHex = normalizeHex(customHex || DEFAULT_CUSTOM_HEX);
    const [r, g, b] = hexToRgb(safeHex);
    primaryScale = generateScaleFromHex(safeHex);
    primary = primaryScale["600"];
    const secondaryHex = shiftHueHex(safeHex, 14);
    secondaryScale = generateScaleFromHex(secondaryHex);
    accent = shiftHueHex(safeHex, 28);
    gradientEnd = accent;
    primaryRgb = `${r} ${g} ${b}`;
  } else {
    const preset =
      PRESET_PALETTES.find((p) => p.id === paletteId) || PRESET_PALETTES[0];
    primary = preset.primary;
    accent = preset.accent;
    primaryRgb = preset.primaryRgb;
    primaryScale = preset.primaryScale;
    secondaryScale = preset.secondaryScale;
    gradientEnd = preset.gradientEnd;
  }

  root.style.setProperty("--color-primary", primary);
  root.style.setProperty("--color-accent", accent);
  root.style.setProperty("--palette-primary-rgb", primaryRgb);
  root.style.setProperty("--color-cyan-500", gradientEnd);

  for (const shade of SHADES) {
    root.style.setProperty(`--color-teal-${shade}`, primaryScale[shade]);
    root.style.setProperty(`--color-emerald-${shade}`, secondaryScale[shade]);
  }

  root.dataset.palette = paletteId;
  updateFaviconForPalette(primaryScale["400"], primaryScale["500"], primary);
}

const VALID_PALETTE_IDS = new Set<PaletteId>([
  "emerald",
  "blue",
  "purple",
  "rose",
  "amber",
  "indigo",
  "custom",
]);

export function getSavedPalette(): { id: PaletteId; customHex: string } {
  if (typeof window === "undefined") {
    return { id: DEFAULT_PALETTE_ID, customHex: DEFAULT_CUSTOM_HEX };
  }
  try {
    const raw = localStorage.getItem(PALETTE_STORAGE_KEY);
    if (!raw) {
      return { id: DEFAULT_PALETTE_ID, customHex: DEFAULT_CUSTOM_HEX };
    }
    const parsed = JSON.parse(raw) as { id?: unknown; customHex?: unknown };
    const id =
      typeof parsed.id === "string" &&
      VALID_PALETTE_IDS.has(parsed.id as PaletteId)
        ? (parsed.id as PaletteId)
        : DEFAULT_PALETTE_ID;
    const customHex =
      typeof parsed.customHex === "string" && isValidHex(parsed.customHex)
        ? parsed.customHex.toLowerCase()
        : DEFAULT_CUSTOM_HEX;
    return { id, customHex };
  } catch {
    return { id: DEFAULT_PALETTE_ID, customHex: DEFAULT_CUSTOM_HEX };
  }
}

export function savePalette(id: PaletteId, customHex: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      PALETTE_STORAGE_KEY,
      JSON.stringify({ id, customHex: normalizeHex(customHex) }),
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Generates a self-contained inline <head> bootstrap script that applies the saved
 * Admin color palette, browser favicon, and Light/Dark mode before first paint,
 * preventing any flash of default green or wrong theme on page refresh.
 */
export function getPaletteAndThemeInitScript(): string {
  const presetsPayload = Object.fromEntries(
    PRESET_PALETTES.filter((p) => p.id !== "emerald").map((p) => [
      p.id,
      {
        p: p.primary,
        a: p.accent,
        r: p.primaryRgb,
        g: p.gradientEnd,
        t: p.primaryScale,
        e: p.secondaryScale,
      },
    ]),
  );

  return `(function(){try{var root=document.documentElement;var isHome=window.location.pathname==="/";var savedTheme=localStorage.getItem("needmap-theme");var useDark=!isHome&&savedTheme==="dark";if(useDark){root.classList.remove("light");root.classList.add("dark");root.style.colorScheme="dark";}else{root.classList.remove("dark");root.classList.add("light");root.style.colorScheme="light";}var raw=localStorage.getItem(${JSON.stringify(PALETTE_STORAGE_KEY)});if(!raw)return;var parsed=JSON.parse(raw);var id=parsed&&typeof parsed.id==="string"?parsed.id:${JSON.stringify(DEFAULT_PALETTE_ID)};if(id==="emerald"){root.dataset.palette="emerald";return;}var presets=${JSON.stringify(presetsPayload)};var shades=${JSON.stringify(SHADES)};var setFav=function(s,m,e){var svg='<svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="p" x1="12" y1="6" x2="52" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="'+s+'"/><stop offset="55%" stop-color="'+m+'"/><stop offset="100%" stop-color="'+e+'"/></linearGradient></defs><ellipse cx="32" cy="55.5" rx="15" ry="4.2" stroke="'+e+'" stroke-width="2.1" opacity="0.4"/><ellipse cx="32" cy="55.5" rx="7.5" ry="2.2" stroke="'+m+'" stroke-width="1.9" opacity="0.75"/><path d="M32 13C26.5 6 17 5.5 12.5 12.5C8 19.5 10.5 30 32 52C53.5 30 56 19.5 51.5 12.5C47 5.5 37.5 6 32 13Z" fill="url(#p)"/><rect x="29.75" y="17.5" width="4.5" height="13" rx="2" fill="#ffffff"/><rect x="25.5" y="21.75" width="13" height="4.5" rx="2" fill="#ffffff"/></svg>';var url="data:image/svg+xml,"+encodeURIComponent(svg);var links=document.head?document.head.querySelectorAll('link[rel="icon"],link[rel="shortcut icon"]'):[];if(links&&links.length){links.forEach(function(l){l.type="image/svg+xml";l.href=url;});}else if(document.head){var lk=document.createElement("link");lk.rel="icon";lk.type="image/svg+xml";lk.href=url;document.head.appendChild(lk);}};if(id!=="custom"&&Object.prototype.hasOwnProperty.call(presets,id)){var pr=presets[id];root.style.setProperty("--color-primary",pr.p);root.style.setProperty("--color-accent",pr.a);root.style.setProperty("--palette-primary-rgb",pr.r);root.style.setProperty("--color-cyan-500",pr.g);shades.forEach(function(s){root.style.setProperty("--color-teal-"+s,pr.t[s]);root.style.setProperty("--color-emerald-"+s,pr.e[s]);});root.dataset.palette=id;setFav(pr.t["400"],pr.t["500"],pr.p);return;}if(id==="custom"){var hex=parsed&&typeof parsed.customHex==="string"&&/^#[0-9a-fA-F]{6}$/.test(parsed.customHex.trim())?parsed.customHex.trim().toLowerCase():${JSON.stringify(DEFAULT_CUSTOM_HEX)};var num=parseInt(hex.slice(1),16);var r=(num>>16)&255,g=(num>>8)&255,b=num&255;var toHsl=function(r0,g0,b0){var rn=r0/255,gn=g0/255,bn=b0/255,mx=Math.max(rn,gn,bn),mn=Math.min(rn,gn,bn),l=(mx+mn)/2,h=0,s=0;if(mx!==mn){var d=mx-mn;s=l>0.5?d/(2-mx-mn):d/(mx+mn);h=mx===rn?(gn-bn)/d+(gn<bn?6:0):mx===gn?(bn-rn)/d+2:(rn-gn)/d+4;h/=6;}return[Math.round(h*360),Math.round(s*100),Math.round(l*100)];};var hslToHex=function(H,S,L){var hue=((H%360)+360)%360,sat=Math.max(0,Math.min(100,S))/100,lit=Math.max(0,Math.min(100,L))/100,c=(1-Math.abs(2*lit-1))*sat,x=c*(1-Math.abs(((hue/60)%2)-1)),m=lit-c/2,rn=0,gn=0,bn=0;if(hue<60){rn=c;gn=x;}else if(hue<120){rn=x;gn=c;}else if(hue<180){gn=c;bn=x;}else if(hue<240){gn=x;bn=c;}else if(hue<300){rn=x;bn=c;}else{rn=c;bn=x;}var th=function(v){return Math.round((v+m)*255).toString(16).padStart(2,"0");};return"#"+th(rn)+th(gn)+th(bn);};var mkScale=function(h,s,baseL){var l6=Math.max(28,Math.min(50,baseL));var stops={"50":97,"100":93,"200":85,"300":74,"400":62,"500":Math.min(60,l6+8),"600":l6,"700":Math.max(22,l6-7),"800":Math.max(18,l6-14),"900":Math.max(14,l6-20),"950":11};var out={};shades.forEach(function(sh){var ss=sh==="50"||sh==="100"?Math.max(18,Math.min(95,s)):Math.max(12,Math.min(98,s));out[sh]=hslToHex(h,ss,stops[sh]);});return out;};var hsl=toHsl(r,g,b);var pScale=mkScale(hsl[0],hsl[1],hsl[2]);var sScale=mkScale(hsl[0]+14,hsl[1],hsl[2]);var acc=hslToHex(hsl[0]+28,hsl[1],hsl[2]);root.style.setProperty("--color-primary",pScale["600"]);root.style.setProperty("--color-accent",acc);root.style.setProperty("--palette-primary-rgb",r+" "+g+" "+b);root.style.setProperty("--color-cyan-500",acc);shades.forEach(function(sh){root.style.setProperty("--color-teal-"+sh,pScale[sh]);root.style.setProperty("--color-emerald-"+sh,sScale[sh]);});root.dataset.palette="custom";setFav(pScale["400"],pScale["500"],pScale["600"]);}}catch(_){}})();`;
}
