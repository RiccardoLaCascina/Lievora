import type { Dough, YeastType } from "./model";
import { averageRating, type Trial } from "./prova";
import { recipeFromGrams } from "./ricetta";

/*
  Ricetta consigliata dal diario.

  Idea: tra le prove già valutate, prendo quelle fatte in condizioni simili a oggi
  (temperatura del laboratorio e durata della maturazione) e propongo le percentuali
  di quella venuta meglio. "Meglio" = media dei 4 voti (estensibilità, cornicione,
  alveolatura, cottura). A parità di media vince la più simile, poi la più recente.

  Se nessuna prova è simile, uso la migliore in assoluto e lo dico.
  Se non c'è nessuna prova valutata, non consiglio niente: parti dai valori standard.
*/

/** Scarto massimo di temperatura del laboratorio per dire "simile", °C. */
export const SIMILAR_TEMP_DELTA = 4;
/** Rapporto massimo tra le durate di maturazione per dire "simile" (1,5 = fino al 50 % in più o in meno). */
export const SIMILAR_HOURS_RATIO = 1.5;

export type TodayConditions = {
  ambientTemp: number | null;
  /** durata totale della maturazione di oggi, ore */
  totalHours: number | null;
  /** farine dell'archivio usate oggi */
  flourIds: string[];
};

export type RecommendedRecipe = {
  trial: Trial;
  /** media dei voti, 1–5 */
  score: number;
  /** quante prove valutate sono state confrontate */
  compared: number;
  /** true se la prova scelta è in condizioni simili a oggi */
  similar: boolean;
  /** perché l'ho scelta, in parole */
  reasons: string[];
  /** percentuali da proporre */
  hydration: number | null;
  salt: number | null;
  fat: number | null;
  yeast: number | null;
  yeastType: YeastType;
};

const trialTemp = (t: Trial) => t.measured.ambientTemp ?? t.dough.ambientTemp;
const trialFlourIds = (d: Dough) => new Set([...d.flourBlend, ...d.preferments.flatMap((p) => p.flourBlend)].map((b) => b.flourId));

type Match = { similar: boolean; closeness: number; reasons: string[] };

/** Quanto una prova assomiglia a oggi. Un dato mancante (da una parte o dall'altra) non esclude la prova. */
function compare(t: Trial, today: TodayConditions): Match {
  const reasons: string[] = [];
  let similar = true;
  let closeness = 0;

  const temp = trialTemp(t);
  if (temp != null && today.ambientTemp != null) {
    const delta = Math.abs(temp - today.ambientTemp);
    if (delta > SIMILAR_TEMP_DELTA) similar = false;
    else reasons.push(delta < 1 ? `stessa temperatura (${Math.round(temp)} °C)` : `laboratorio a ${Math.round(temp)} °C`);
    closeness -= delta;
  }

  const hours = t.summary.totalHours;
  if (hours && today.totalHours) {
    const ratio = Math.max(hours, today.totalHours) / Math.min(hours, today.totalHours);
    if (ratio > SIMILAR_HOURS_RATIO) similar = false;
    else reasons.push(`maturazione di ${Math.round(hours)} h`);
    closeness -= (ratio - 1) * 4;
  }

  if (today.flourIds.length) {
    const ids = trialFlourIds(t.dough);
    const shared = today.flourIds.filter((id) => ids.has(id)).length;
    if (shared > 0) {
      reasons.push(shared === today.flourIds.length ? "stesse farine" : "in parte le stesse farine");
      closeness += shared / today.flourIds.length;
    }
  }

  return { similar, closeness, reasons };
}

/** Percentuali di una prova: dalla sua ricetta se era in percentuale, altrimenti ricavate dai grammi. */
function trialPercents(d: Dough) {
  const r = d.recipe.mode === "percent" ? d.recipe : { ...d.recipe, ...recipeFromGrams(d) };
  return { hydration: r.hydration, salt: r.salt, fat: r.fat, yeast: r.yeast, yeastType: d.yeastType };
}

export function recommendRecipe(trials: Trial[], today: TodayConditions): RecommendedRecipe | null {
  const rated = trials
    .map((t) => ({ t, score: averageRating(t.ratings) }))
    .filter((x): x is { t: Trial; score: number } => x.score != null);
  if (rated.length === 0) return null;

  const withMatch = rated.map((x) => ({ ...x, match: compare(x.t, today) }));
  const similar = withMatch.filter((x) => x.match.similar);
  const pool = similar.length ? similar : withMatch;

  const best = [...pool].sort(
    (a, b) => b.score - a.score || b.match.closeness - a.match.closeness || b.t.createdAt - a.t.createdAt,
  )[0];
  if (!best) return null;

  return {
    trial: best.t,
    score: best.score,
    compared: pool.length,
    similar: similar.length > 0,
    reasons: best.match.reasons,
    ...trialPercents(best.t.dough),
  };
}
