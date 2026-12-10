import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DoughSchema, type Dough, type Phase, type Plan, type Preferment, type PrefermentType, type Recipe, type YeastType } from "@/domain/model";
import { applyRecipe, toPercentRecipe } from "@/domain/ricetta";
import { DRY_TO_FRESH } from "@/domain/impasto";
import {
  PHASE_PRESETS,
  createDefaultDough,
  createPhaseFromPreset,
  createPreferment,
  nextQuarterHour,
} from "@/domain/presets";
import { DRAFT_VERSION, migrateDraft } from "@/data/draftMigration";
import { analyzeDough } from "@/domain/analisi";
import { readLegacyDraft } from "@/data/legacyDraft";
import { useFlourArchive } from "./flours";

/*
  Stato dell'impasto in lavorazione (la "bozza" di oggi), condiviso da tutte le schede.
  - Zustand: uno store piccolo e veloce; ogni componente si iscrive solo ai dati che usa.
  - persist: la bozza resta salvata sul telefono (localStorage) tra un'apertura e l'altra.
  - Al caricamento i dati salvati passano da DoughSchema: se non sono validi si riparte dall'esempio.
*/

export const DRAFT_STORAGE_KEY = "lievora-impasto-bozza";
/** Chiave usata quando l'app si chiamava Alveola: letta una volta, poi sostituita da quella nuova. */
export const OLD_DRAFT_STORAGE_KEY = "alveola-impasto-bozza";

/** localStorage che, se la chiave nuova manca, legge ancora quella vecchia; al primo salvataggio la vecchia sparisce. */
const draftStorage = {
  getItem: (key: string) => localStorage.getItem(key) ?? (key === DRAFT_STORAGE_KEY ? localStorage.getItem(OLD_DRAFT_STORAGE_KEY) : null),
  setItem: (key: string, value: string) => {
    localStorage.setItem(key, value);
    if (key === DRAFT_STORAGE_KEY) localStorage.removeItem(OLD_DRAFT_STORAGE_KEY);
  },
  removeItem: (key: string) => localStorage.removeItem(key),
};

type ScalarKey = Exclude<keyof Dough, "preferments" | "phases" | "plan" | "recipe">;

type DoughState = {
  dough: Dough;
  setField: <K extends ScalarKey>(key: K, value: Dough[K]) => void;
  addPreferment: (type: PrefermentType) => void;
  updatePreferment: (id: string, patch: Partial<Omit<Preferment, "id">>) => void;
  /** Cambiando tipo, quota, idratazione, lievito e tempi tornano ai valori tipici del nuovo prefermento. */
  changePrefermentType: (id: string, type: PrefermentType) => void;
  removePreferment: (id: string) => void;
  addPhase: (preset: (typeof PHASE_PRESETS)[number]) => void;
  setPlan: (patch: Partial<Plan>) => void;
  /** Cambia panetti o percentuali della ricetta (i grammi si ricalcolano da soli). */
  setRecipe: (patch: Partial<Omit<Recipe, "mode">>) => void;
  /** Cambia tipo di lievito convertendo la percentuale (1 g di secco ≈ 3 g di fresco). */
  setYeastType: (type: YeastType) => void;
  updatePhase: (id: string, patch: Partial<Omit<Phase, "id">>) => void;
  removePhase: (id: string) => void;
  reset: () => void;
  /** Sostituisce la bozza con un impasto (es. quello di una prova riuscita), con ora di inizio da adesso. */
  loadDough: (d: Dough) => void;
};

/** Le ricette scritte "a grammi" dalle versioni precedenti diventano in percentuale (stesso impasto). */
const initialDough = (): Dough => toPercentRecipe(readLegacyDraft() ?? createDefaultDough());

export const useDoughStore = create<DoughState>()(
  persist(
    (set) => {
      // Dopo ogni modifica, se la ricetta è in percentuale i grammi in vasca si ricalcolano
      // (es. aggiungi una biga: farina e acqua in vasca scendono, l'idratazione totale resta quella).
      const patch = (fn: (d: Dough) => Partial<Dough>) => set((s) => ({ dough: applyRecipe({ ...s.dough, ...fn(s.dough) }) }));
      return {
        dough: initialDough(),
        setField: (key, value) => patch(() => ({ [key]: value })),
        addPreferment: (type) => patch((d) => ({ preferments: [...d.preferments, createPreferment(type)] })),
        updatePreferment: (id, p) => patch((d) => ({ preferments: d.preferments.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
        changePrefermentType: (id, type) =>
          patch((d) => ({
            // il nuovo tipo riparte dai suoi valori tipici (id e miscela restano)
            preferments: d.preferments.map((x) => (x.id === id ? { ...createPreferment(type), id, flourBlend: x.flourBlend } : x)),
          })),
        removePreferment: (id) => patch((d) => ({ preferments: d.preferments.filter((x) => x.id !== id) })),
        addPhase: (preset) => patch((d) => ({ phases: [...d.phases, createPhaseFromPreset(preset)] })),
        setPlan: (p) => patch((d) => ({ plan: { ...d.plan, ...p } })),
        setRecipe: (p) => patch((d) => ({ recipe: { ...d.recipe, ...p } })),
        setYeastType: (type) =>
          patch((d) => {
            const y = d.recipe.yeast;
            const factor = d.yeastType === "fresh" && type === "dry" ? 1 / DRY_TO_FRESH : d.yeastType === "dry" && type === "fresh" ? DRY_TO_FRESH : 1;
            const yeast = y == null ? y : Math.round(y * factor * 1000) / 1000;
            return { yeastType: type, recipe: { ...d.recipe, yeast } };
          }),
        updatePhase: (id, p) => patch((d) => ({ phases: d.phases.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
        removePhase: (id) => patch((d) => ({ phases: d.phases.filter((x) => x.id !== id) })),
        reset: () => set({ dough: applyRecipe(createDefaultDough()) }),
        loadDough: (d) =>
          set({
            dough: toPercentRecipe(
              DoughSchema.parse({
                ...structuredClone(d),
                start: nextQuarterHour(),
                plan: { ...d.plan, targetReady: "" },
              }),
            ),
          }),
      };
    },
    {
      name: DRAFT_STORAGE_KEY,
      // le bozze salvate da versioni precedenti vengono aggiornate (vedi data/draftMigration.ts)
      version: DRAFT_VERSION,
      migrate: (persisted, fromVersion) => migrateDraft(persisted, fromVersion) as never,
      storage: createJSONStorage(() => draftStorage),
      partialize: (s) => ({ dough: s.dough }),
      merge: (persisted, current) => {
        const parsed = DoughSchema.safeParse((persisted as { dough?: unknown } | undefined)?.dough);
        if (!parsed.success) return current;
        const dough = parsed.data.start ? parsed.data : { ...parsed.data, start: nextQuarterHour() };
        return { ...current, dough: toPercentRecipe(dough) };
      },
    },
  ),
);

/** Analisi dell'impasto corrente, ricalcolata solo quando cambiano l'impasto o l'archivio farine. */
export function useDoughAnalysis() {
  const dough = useDoughStore((s) => s.dough);
  const { flours, loaded } = useFlourArchive();
  return useMemo(() => analyzeDough(dough, flours, { floursLoaded: loaded }), [dough, flours, loaded]);
}
