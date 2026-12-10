import { describe, expect, it } from "vitest";
import { DoughSchema, type Dough } from "./model";
import { createDefaultDough, createPreferment } from "./presets";
import { computeComposition } from "./impasto";
import { applyRecipe, gramsFromRecipe, prefermentYeastPercentFromGrams, toPercentRecipe, yeastPercentFromGrams } from "./ricetta";
import { recommendRecipe } from "./consigliata";
import type { Trial } from "./prova";

const base = (over: Partial<Dough> = {}): Dough => applyRecipe({ ...createDefaultDough(new Date(2026, 11, 10, 8)), ...over });

describe("ricetta in percentuale", () => {
  it("6 panetti da 280 g al 65 %: 1000 g di farina e 650 g d'acqua", () => {
    const d = base();
    expect(d.flour).toBe(1000);
    expect(d.water).toBe(650);
    expect(d.salt).toBe(28);
    expect(d.yeast).toBe(2);
    expect(computeComposition(d).totalWeight).toBeCloseTo(1680, 0);
  });

  it("impasto totale: 5 kg danno 5 kg, e i grammi per panetto seguono", () => {
    const d = base();
    const t = applyRecipe({ ...d, recipe: { ...d.recipe, sizing: "total", totalWeight: 5000 } });
    expect(computeComposition(t).totalWeight).toBeCloseTo(5000, -1);
    expect(gramsFromRecipe(t)?.pieces).toBeCloseTo(5000 / 280);
  });

  it("con la biga al 30 % l'idratazione totale resta quella voluta", () => {
    const d = base();
    const withBiga = applyRecipe({ ...d, preferments: [createPreferment("biga")] });
    const c = computeComposition(withBiga);
    expect(c.prefermentFlour / c.totalFlour).toBeCloseTo(0.3);
    expect(c.hydration).toBeCloseTo(65, 0);
    expect(c.totalWeight).toBeCloseTo(1680, 0);
    // lievito della biga all'1 % sulla sua farina
    expect(c.prefermentYeast / c.prefermentFlour).toBeCloseTo(0.01);
  });

  it("il lievito madre al 20 % pesa il 20 % della farina totale", () => {
    const d = base();
    const withLm = applyRecipe({ ...d, preferments: [createPreferment("lmSolid")] });
    const c = computeComposition(withLm);
    expect(c.sourdoughWeight / c.totalFlour).toBeCloseTo(0.2);
  });

  it("una bozza vecchia a grammi diventa in percentuale senza cambiare l'impasto", () => {
    const old = DoughSchema.parse({
      ...createDefaultDough(),
      flour: 1200,
      water: 800,
      salt: 33,
      yeast: 1.5,
      preferments: [{ id: "b", type: "biga", weight: 450, hydration: 45, yeast: 3, flourBlend: [] }],
      recipe: undefined,
    });
    const before = computeComposition(old);
    const now = toPercentRecipe(old);
    const after = computeComposition(now);
    expect(now.recipe.mode).toBe("percent");
    expect(after.totalWeight).toBeCloseTo(before.totalWeight, -1);
    expect(after.hydration).toBeCloseTo(before.hydration, 0);
    expect(after.prefermentFlour).toBeCloseTo(before.prefermentFlour, -1);
    expect(now.preferments[0]?.hours).toBe(16);
  });
});

describe("ricetta consigliata dal diario", () => {
  const trial = (id: string, temp: number, hours: number, vote: number, hydration: number): Trial =>
    ({
      id,
      createdAt: 1,
      title: id,
      measured: { ambientTemp: temp, waterTemp: null, doughTemp: null, ambientHumidity: null },
      summary: { totalHours: hours },
      ratings: { extensibility: vote, rim: vote, crumb: vote, bake: vote },
      dough: { ...base(), recipe: { ...base().recipe, hydration } },
    }) as unknown as Trial;

  const trials = [trial("estate", 30, 30, 5, 60), trial("simile", 23, 28, 4, 68), trial("simile-peggio", 24, 30, 3, 70)];

  it("sceglie la prova migliore tra quelle simili a oggi", () => {
    const r = recommendRecipe(trials, { ambientTemp: 24, totalHours: 30, flourIds: [] });
    expect(r?.trial.id).toBe("simile");
    expect(r?.similar).toBe(true);
    expect(r?.hydration).toBe(68);
  });

  it("se nessuna è simile, propone la migliore in assoluto", () => {
    const r = recommendRecipe(trials, { ambientTemp: 12, totalHours: 30, flourIds: [] });
    expect(r?.trial.id).toBe("estate");
    expect(r?.similar).toBe(false);
  });

  it("senza prove valutate non consiglia niente", () => {
    expect(recommendRecipe([], { ambientTemp: 24, totalHours: 30, flourIds: [] })).toBeNull();
  });
});

describe("lievito scritto in grammi", () => {
  it("3,5 g in vasca diventano la % giusta e restano 3,5 g", () => {
    const d = base();
    const yeast = yeastPercentFromGrams(d, 3.5);
    const now = applyRecipe({ ...d, recipe: { ...d.recipe, yeast } });
    const g = gramsFromRecipe(now)!;
    expect((g.totalFlour * yeast!) / 100).toBeCloseTo(3.5, 6);
    expect(g.targetWeight).toBe(1680);
  });

  it("raddoppiando i panetti raddoppiano anche i grammi", () => {
    const d = base();
    const yeast = yeastPercentFromGrams(d, 3.5);
    const doubled = applyRecipe({ ...d, recipe: { ...d.recipe, yeast, pieces: 12 } });
    expect(doubled.yeast).toBeCloseTo(7, 1);
  });

  it("biga: 5 g di lievito fresco sulla sua farina", () => {
    const d = base({ preferments: [{ ...createPreferment("biga"), id: "b" }] });
    const yp = prefermentYeastPercentFromGrams(d, "b", 5);
    const now = applyRecipe({ ...d, preferments: d.preferments.map((p) => ({ ...p, yeastPercent: yp })) });
    expect(gramsFromRecipe(now)!.preferments[0]!.yeast).toBeCloseTo(5, 6);
    expect(gramsFromRecipe(now)!.targetWeight).toBe(1680);
  });

  it("senza peso dell'impasto non si può calcolare", () => {
    const d = base({ pieceWeight: null });
    expect(yeastPercentFromGrams(d, 3)).toBeNull();
  });
});
