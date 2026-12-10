import type { Dough, Preferment, Recipe } from "./model";
import { DRY_TO_FRESH, computeComposition, grams, splitPreferment } from "./impasto";
import { percent } from "./format";
import { PREFERMENT_PRESETS, isSourdough } from "./presets";

/*
  Ricetta in percentuale → grammi da pesare.

  Il pizzaiolo dice: "voglio 6 panetti da 280 g (oppure 1,7 kg di impasto), al 65 % d'acqua,
  2,8 % di sale, 0,2 % di lievito". Tutte le percentuali sono sulla FARINA TOTALE (= 100 %),
  prefermenti compresi.

  Anche i prefermenti sono in percentuale: la farina della biga è una quota della farina totale
  (biga al 30 % = 30 g ogni 100 g di farina totale) e il suo lievito è in % sulla sua farina.
  Quindi il lievito della biga vale "farina totale × quota × lievito %", e:

  Peso totale = farina totale × (1 + idratazione + sale + olio + lievito + Σ quota × lievito della biga)
  quindi:      farina totale = peso totale / (1 + idratazione + sale + olio + lievito + Σ quota × lievito della biga)

  Poi in vasca va solo quello che manca: farina e acqua dei prefermenti sono già "dentro".
*/

export type RecipeGrams = {
  /** grammi da mettere in vasca */
  flour: number;
  water: number;
  salt: number;
  fat: number;
  /** lievito in vasca, del tipo scelto (fresco o secco) */
  yeast: number;
  /** farina e acqua totali (vasca + prefermenti) */
  totalFlour: number;
  totalWater: number;
  /** peso dell'impasto voluto */
  targetWeight: number;
  /** panetti che escono (con "impasto totale" può avere decimali); null se manca il peso del panetto */
  pieces: number | null;
  /** true se i prefermenti contengono già più farina o acqua di quella che serve */
  prefermentTooBig: boolean;
  /** grammi di ogni prefermento (stesso ordine di dough.preferments) */
  preferments: { id: string; flour: number; water: number; yeast: number; weight: number }[];
};

/**
 * Quota della farina totale che sta nel prefermento (0,3 = 30 %).
 * Per il lievito madre la % è sul suo PESO: la sua farina è peso / (1 + idratazione).
 */
export function prefermentFlourShare(p: Preferment): number {
  const pct = grams(p.flourPercent) / 100;
  return isSourdough(p.type) ? pct / (1 + grams(p.hydration) / 100) : pct;
}

const round = (v: number, decimals: number) => Math.round(v * 10 ** decimals) / 10 ** decimals;

/** Peso dell'impasto voluto: panetti × peso del panetto, oppure il totale scritto a mano. */
export function targetWeight(d: Dough): number {
  const r = d.recipe;
  return r.sizing === "total" ? grams(r.totalWeight) : grams(r.pieces) * grams(d.pieceWeight);
}

/** Grammi per la ricetta in percentuale. null se manca il peso dell'impasto o l'idratazione. */
export function gramsFromRecipe(d: Dough): RecipeGrams | null {
  const r = d.recipe;
  const target = targetWeight(d);
  if (target <= 0 || r.hydration == null || r.hydration <= 0) return null;

  const h = r.hydration / 100;
  const s = grams(r.salt) / 100;
  const o = grams(r.fat) / 100;
  const y = d.yeastType === "none" ? 0 : grams(r.yeast) / 100;
  // lievito dei prefermenti, per grammo di farina totale
  const pfYeast = d.preferments.reduce((sum, p) => sum + (isSourdough(p.type) ? 0 : (prefermentFlourShare(p) * grams(p.yeastPercent)) / 100), 0);

  const totalFlour = Math.max(0, target / (1 + h + s + o + y + pfYeast));
  const totalWater = totalFlour * h;
  const preferments = d.preferments.map((p) => {
    const pfFlour = totalFlour * prefermentFlourShare(p);
    const pfWater = (pfFlour * grams(p.hydration)) / 100;
    const yeast = isSourdough(p.type) ? 0 : (pfFlour * grams(p.yeastPercent)) / 100;
    return { id: p.id, flour: pfFlour, water: pfWater, yeast, weight: pfFlour + pfWater };
  });
  const flour = totalFlour - preferments.reduce((sum, p) => sum + p.flour, 0);
  const water = totalWater - preferments.reduce((sum, p) => sum + p.water, 0);
  const piece = grams(d.pieceWeight);

  return {
    flour: Math.max(0, round(flour, 0)),
    water: Math.max(0, round(water, 0)),
    salt: round(totalFlour * s, 1),
    fat: round(totalFlour * o, 1),
    yeast: round(totalFlour * y, 1),
    totalFlour,
    totalWater,
    targetWeight: target,
    pieces: piece > 0 ? (r.sizing === "pieces" ? grams(r.pieces) : target / piece) : null,
    prefermentTooBig: flour < 0 || water < 0,
    preferments,
  };
}

/*
  Lievito scritto in GRAMMI → percentuale da salvare (così, cambiando i panetti, i grammi scalano).
  Il lievito sta anche nel peso totale, quindi la farina cambia un poco con lui:
    G = T·k / (D + k)   →   k = G·D / (T − G)
  con T peso totale, D il resto del divisore (1 + idratazione + sale + …) e k il lievito per grammo di farina totale.
*/
function yeastFractionForGrams(d: Dough, wanted: number, current: number): number | null {
  const g = gramsFromRecipe(d);
  if (!g || g.totalFlour <= 0 || wanted < 0 || wanted >= g.targetWeight) return null;
  const rest = g.targetWeight / g.totalFlour - current;
  return (wanted * rest) / (g.targetWeight - wanted);
}

/** % di lievito dell'impasto che dà esattamente `wanted` grammi in vasca. null se manca il peso dell'impasto. */
export function yeastPercentFromGrams(d: Dough, wanted: number | null): number | null {
  if (wanted == null) return null;
  const k = yeastFractionForGrams(d, wanted, d.yeastType === "none" ? 0 : grams(d.recipe.yeast) / 100);
  return k == null ? null : k * 100;
}

/** % di lievito sulla farina del prefermento che dà `wanted` grammi. null se non si può calcolare. */
export function prefermentYeastPercentFromGrams(d: Dough, id: string, wanted: number | null): number | null {
  if (wanted == null) return null;
  const p = d.preferments.find((x) => x.id === id);
  const share = p ? prefermentFlourShare(p) : 0;
  if (!p || share <= 0) return null;
  const k = yeastFractionForGrams(d, wanted, (share * grams(p.yeastPercent)) / 100);
  return k == null ? null : (k / share) * 100;
}

/** Riscrive i grammi in vasca a partire dalla ricetta in percentuale (le ricette a grammi restano come sono). */
export function applyRecipe(d: Dough): Dough {
  if (d.recipe.mode !== "percent") return d;
  const g = gramsFromRecipe(d);
  if (!g) return d;
  // i grammi dei prefermenti (peso e lievito) si ricavano dalle loro percentuali
  const preferments = d.preferments.map((p, i) => {
    const pg = g.preferments[i];
    return pg ? { ...p, weight: round(pg.weight, 1), yeast: isSourdough(p.type) ? p.yeast : round(pg.yeast, 2) } : p;
  });
  return { ...d, flour: g.flour, water: g.water, salt: g.salt, fat: g.fat, yeast: g.yeast, preferments };
}

/**
 * Prefermenti salvati solo in grammi (versioni precedenti): ricava percentuali e tempi tipici,
 * così la biga resta della stessa misura.
 */
export function withPrefermentPercents(d: Dough): Dough {
  if (d.preferments.every((p) => p.flourPercent != null)) return d;
  const c = computeComposition(d);
  const preferments = d.preferments.map((p) => {
    if (p.flourPercent != null) return p;
    const preset = PREFERMENT_PRESETS[p.type];
    const weight = grams(p.weight);
    const { flour } = splitPreferment(weight, grams(p.hydration));
    const sourdough = isSourdough(p.type);
    const share = c.totalFlour > 0 ? (sourdough ? weight : flour) / c.totalFlour : 0;
    return {
      ...p,
      flourPercent: c.totalFlour > 0 ? round(share * 100, 1) : preset.flourPercent,
      yeastPercent: sourdough ? null : flour > 0 ? round(percent(grams(p.yeast), flour), 2) : preset.yeastPercent,
      hours: p.hours ?? preset.hours,
      temp: p.temp ?? preset.temp,
    };
  });
  return { ...d, preferments };
}

/**
 * Percentuali che corrispondono ai grammi di un impasto: servono per convertire
 * le bozze e le prove scritte "a grammi", così l'impasto non cambia sotto gli occhi.
 */
export function recipeFromGrams(d: Dough): Omit<Recipe, "mode" | "sizing" | "totalWeight"> {
  const c = computeComposition(d);
  const piece = grams(d.pieceWeight);
  const round1 = (v: number) => round(v, 1);
  const on = (v: number, decimals: number) => (c.totalFlour > 0 ? round(percent(v, c.totalFlour), decimals) : null);
  return {
    pieces: piece > 0 && c.totalWeight > 0 ? Math.max(1, Math.round(c.totalWeight / piece)) : d.recipe.pieces,
    hydration: c.totalFlour > 0 ? round1(c.hydration) : d.recipe.hydration,
    salt: on(c.salt, 2) ?? d.recipe.salt,
    fat: on(c.fat, 2) ?? d.recipe.fat,
    // il lievito è piccolo: due decimali (0,15 %)
    yeast: on(c.yeastRaw, 2) ?? d.recipe.yeast,
  };
}

/**
 * Converte una ricetta scritta "a grammi" (versioni precedenti) in percentuale.
 * Se i panetti non tornano esatti, tiene il peso totale: l'impasto resta identico.
 */
export function toPercentRecipe(input: Dough): Dough {
  const d = withPrefermentPercents(input);
  if (d.recipe.mode === "percent") return d === input ? input : applyRecipe(d);
  const c = computeComposition(d);
  const r = recipeFromGrams(d);
  const piece = grams(d.pieceWeight);
  const exactPieces = piece > 0 && r.pieces != null && Math.abs(r.pieces * piece - c.totalWeight) < 1;
  const recipe: Recipe = {
    ...d.recipe,
    ...r,
    mode: "percent",
    sizing: exactPieces || c.totalWeight <= 0 ? "pieces" : "total",
    totalWeight: c.totalWeight > 0 ? Math.round(c.totalWeight) : d.recipe.totalWeight,
  };
  return applyRecipe({ ...d, recipe });
}

/**
 * Idratazione consigliata dalla scheda tecnica: l'assorbimento al farinografo è l'acqua
 * che la farina "tiene" senza diventare appiccicosa. È un punto di partenza, non un limite.
 */
export function suggestedHydration(absorption: number | null | undefined): { value: number; note: string } | null {
  if (absorption == null || !Number.isFinite(absorption) || absorption <= 0) return null;
  const value = Math.round(absorption);
  return {
    value,
    note: `Fino al ${value + 5} % resta gestibile con qualche piega; oltre serve più tecnica.`,
  };
}

/** Lievito consigliato (in fresco, % sulla farina) espresso nel tipo scelto dal pizzaiolo. */
export function yeastPercentFor(freshPercent: number, yeastType: Dough["yeastType"]): number {
  const v = yeastType === "dry" ? freshPercent / DRY_TO_FRESH : freshPercent;
  // sotto lo 0,1 % servono tre decimali per non arrotondare a zero
  return round(v, v < 0.1 ? 3 : 2);
}
