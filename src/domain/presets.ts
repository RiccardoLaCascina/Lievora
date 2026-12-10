import type { Dough, Flour, FlourType, MixerType, Phase, Preferment, PrefermentType } from "./model";

export const FLOUR_TYPE_LABEL: Record<FlourType, string> = {
  "00": "Tipo 00",
  "0": "Tipo 0",
  "1": "Tipo 1",
  "2": "Tipo 2",
  integrale: "Integrale",
  semola: "Semola",
  manitoba: "Manitoba",
  altro: "Altro",
};

type PrefermentPreset = {
  label: string;
  /** vedi PrefermentSchema.flourPercent */
  flourPercent: number;
  hydration: number;
  /** lievito fresco, % sulla farina del prefermento */
  yeastPercent: number;
  hours: number;
  temp: number;
  /** lievito madre: lievita da solo, niente lievito di birra */
  sourdough: boolean;
  /** suggerimento sulla dose di lievito */
  yeastHint: string;
};

export const PREFERMENT_PRESETS: Record<PrefermentType, PrefermentPreset> = {
  biga: { label: "Biga", flourPercent: 30, hydration: 45, yeastPercent: 1, hours: 16, temp: 18, sourdough: false, yeastHint: "di solito 1 % (16–18 h a 16–18 °C)" },
  poolish: { label: "Poolish", flourPercent: 20, hydration: 100, yeastPercent: 0.2, hours: 16, temp: 18, sourdough: false, yeastHint: "0,1–0,2 % per 12–16 h, 1 % per 3–4 h" },
  lmSolid: { label: "Lievito madre solido", flourPercent: 20, hydration: 50, yeastPercent: 0, hours: 4, temp: 26, sourdough: true, yeastHint: "" },
  lmLiquid: { label: "Lievito madre liquido", flourPercent: 20, hydration: 100, yeastPercent: 0, hours: 3, temp: 26, sourdough: true, yeastHint: "" },
  custom: { label: "Altro prefermento", flourPercent: 15, hydration: 60, yeastPercent: 0.5, hours: 12, temp: 18, sourdough: false, yeastHint: "" },
};

/** Tempi tipici di maturazione da scegliere al volo. */
export const PREFERMENT_TIMINGS: Record<"yeasted" | "sourdough", { hours: number; temp: number; label: string }[]> = {
  yeasted: [
    { hours: 16, temp: 18, label: "16 h a 18 °C" },
    { hours: 18, temp: 16, label: "18 h a 16 °C" },
    { hours: 24, temp: 4, label: "24 h in frigo a 4 °C" },
  ],
  sourdough: [
    { hours: 3, temp: 28, label: "3 h a 28 °C" },
    { hours: 4, temp: 26, label: "4 h a 26 °C" },
    { hours: 12, temp: 18, label: "12 h a 18 °C" },
  ],
};

/** Cosa fare per preparare il prefermento, per il programma. */
export const PREFERMENT_ACTION: Record<PrefermentType, string> = {
  biga: "Prepara la biga",
  poolish: "Prepara il poolish",
  lmSolid: "Rinfresca il lievito madre",
  lmLiquid: "Rinfresca il lievito madre liquido",
  custom: "Prepara il prefermento",
};

/** Nome breve per i pulsanti "aggiungi". */
export const PREFERMENT_SHORT_LABEL: Record<PrefermentType, string> = {
  biga: "Biga",
  poolish: "Poolish",
  lmSolid: "Madre solido",
  lmLiquid: "Madre liquido",
  custom: "Altro",
};

/** Riscaldamento dell'impasto dovuto all'impastatrice, °C. */
export const MIXERS: Record<MixerType, { label: string; heatRise: number }> = {
  hand: { label: "A mano", heatRise: 1 },
  fork: { label: "Forcella", heatRise: 3 },
  diving: { label: "Bracci tuffanti", heatRise: 3.5 },
  planetary: { label: "Planetaria", heatRise: 4 },
  spiral: { label: "Spirale", heatRise: 5 },
};

type PhasePreset = { label: string; name: string; hours: number; temp: number; ambient: boolean; balled: boolean };

/** Fasi tipiche: puntata e appretto a temperatura ambiente, frigo a temperatura fissa; l'appretto è in panetti. */
export const PHASE_PRESETS: PhasePreset[] = [
  { label: "Puntata", name: "Puntata", hours: 2, temp: 22, ambient: true, balled: false },
  { label: "Frigo", name: "Maturazione in frigo", hours: 24, temp: 4, ambient: false, balled: false },
  { label: "Appretto", name: "Appretto", hours: 4, temp: 22, ambient: true, balled: true },
  { label: "Altra", name: "Nuova fase", hours: 1, temp: 20, ambient: false, balled: false },
];

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function isSourdough(type: PrefermentType): boolean {
  return PREFERMENT_PRESETS[type].sourdough;
}

/** Nuovo prefermento con i valori tipici; i grammi li calcola la ricetta (applyRecipe). */
export function createPreferment(type: PrefermentType): Preferment {
  const p = PREFERMENT_PRESETS[type];
  return {
    id: newId(),
    type,
    weight: null,
    hydration: p.hydration,
    yeast: null,
    flourPercent: p.flourPercent,
    yeastPercent: p.sourdough ? null : p.yeastPercent,
    hours: p.hours,
    temp: p.temp,
    flourBlend: [],
  };
}

/** Nuova farina vuota per il modulo di inserimento. */
export function createFlour(now: number = Date.now()): Flour {
  return {
    id: newId(),
    name: "",
    mill: "",
    type: "0",
    w: null,
    pl: null,
    protein: null,
    proteinBasis: "tq",
    absorption: null,
    notes: "",
    createdAt: now,
    updatedAt: now,
  };
}

/** Nome leggibile di una farina: prima il nome (la parte che distingue), poi il molino. */
export function flourDisplayName(f: Pick<Flour, "name" | "mill">): string {
  const name = f.name.trim() || "Farina senza nome";
  return f.mill.trim() ? `${name} · ${f.mill.trim()}` : name;
}

export function createPhase(name: string, hours: number, temp: number, flags: { ambient?: boolean; balled?: boolean } = {}): Phase {
  return { id: newId(), name, hours, temp, ambient: flags.ambient ?? false, balled: flags.balled ?? false };
}

/**
 * Per gli impasti salvati prima che esistessero i flag "ambiente" e "in panetti":
 * li deduciamo dal nome della fase (puntata/appretto/lievitazione → ambiente; appretto/panetti → in panetti).
 */
export function inferPhaseFlags(name: string): { ambient: boolean; balled: boolean } {
  const n = name.toLowerCase();
  return {
    ambient: /puntata|appretto|lievitaz/.test(n),
    balled: /appretto|panett|pallin|stagli/.test(n),
  };
}

export function createPhaseFromPreset(p: PhasePreset): Phase {
  return createPhase(p.name, p.hours, p.temp, { ambient: p.ambient, balled: p.balled });
}

/** Ora locale arrotondata al quarto d'ora successivo, nel formato di <input type="datetime-local">. */
export function nextQuarterHour(now: Date = new Date()): string {
  const d = new Date(now);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Impasto di esempio con cui parte l'app (stessi valori della prima versione). */
export function createDefaultDough(now: Date = new Date()): Dough {
  return {
    flour: 1000,
    flourBlend: [],
    water: 650,
    salt: 28,
    fat: 0,
    yeastType: "fresh",
    yeast: 2,
    // 6 panetti da 280 g = 1680 g: con 65 % d'acqua, 2,8 % di sale e 2 g di lievito
    // la ricetta in percentuale dà esattamente 1000 g di farina e 650 g d'acqua (i grammi qui sopra).
    pieceWeight: 280,
    preferments: [],
    phases: [
      createPhase("Puntata", 2, 22, { ambient: true }),
      createPhase("Maturazione in frigo", 24, 4),
      createPhase("Appretto", 4, 22, { ambient: true, balled: true }),
    ],
    targetDoughTemp: 24,
    flourTemp: 20,
    prefermentTemp: 18,
    mixer: "spiral",
    flourW: null,
    start: nextQuarterHour(now),
    ambientTemp: null,
    ambientHumidity: null,
    plan: { mode: "forward", targetReady: "", adapt: "yeast" },
    recipe: { mode: "percent", sizing: "pieces", pieces: 6, totalWeight: null, hydration: 65, salt: 2.8, fat: 0, yeast: 0.2 },
  };
}
