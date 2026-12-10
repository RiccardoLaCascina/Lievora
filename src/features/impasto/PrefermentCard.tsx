import { useState } from "react";
import { Clock, Trash2 } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { BlendEditor } from "./BlendEditor";
import { Button } from "@/components/ui/button";
import { NumberField } from "@/components/form/NumberField";
import { SelectField } from "@/components/form/SelectField";
import { PREFERMENT_TYPES, type Preferment } from "@/domain/model";
import { PREFERMENT_PRESETS, PREFERMENT_TIMINGS, isSourdough } from "@/domain/presets";
import { fmt } from "@/domain/format";
import { formatScheduleTime } from "@/domain/programma";
import { gramsFromRecipe, prefermentYeastPercentFromGrams } from "@/domain/ricetta";
import { useDoughAnalysis, useDoughStore } from "@/state/doughStore";
import { cn } from "@/lib/utils";

/** La voce scelta prende il colore principale, così si vede subito quale è attiva. */
const TOGGLE_ITEM =
  "h-11 flex-1 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground";

const TYPE_OPTIONS = PREFERMENT_TYPES.map((t) => ({ value: t, label: PREFERMENT_PRESETS[t].label }));

/** Come chiamarlo nelle frasi: articolo giusto e verbo al femminile o al maschile. */
const WORDS: Record<Preferment["type"], { the: string; short: string; prepare: string }> = {
  biga: { the: "la biga", short: "biga", prepare: "Preparala" },
  poolish: { the: "il poolish", short: "poolish", prepare: "Preparalo" },
  lmSolid: { the: "il lievito madre", short: "lievito madre", prepare: "Rinfrescalo" },
  lmLiquid: { the: "il lievito madre", short: "lievito madre", prepare: "Rinfrescalo" },
  custom: { the: "il prefermento", short: "prefermento", prepare: "Preparalo" },
};

/**
 * Un prefermento, tutto in percentuale: quanto (sulla farina totale), idratazione, lievito,
 * quanto matura. Sotto: quando prepararlo e cosa pesare.
 */
export function PrefermentCard({ preferment: p }: { preferment: Preferment }) {
  const update = useDoughStore((s) => s.updatePreferment);
  const changeType = useDoughStore((s) => s.changePrefermentType);
  const remove = useDoughStore((s) => s.removePreferment);
  const a = useDoughAnalysis();
  const breakdown = a.composition.preferments.find((b) => b.id === p.id);
  const prep = a.schedule?.preferments.find((x) => x.id === p.id);
  const sourdough = isSourdough(p.type);
  const preset = PREFERMENT_PRESETS[p.type];
  const name = preset.label.toLowerCase();
  const words = WORDS[p.type];
  const dough = useDoughStore((s) => s.dough);
  const mainBlend = dough.flourBlend;
  // farina esatta della ricetta (non quella arrotondata della composizione), così i grammi tornano precisi
  const pfFlour = gramsFromRecipe(dough)?.preferments.find((x) => x.id === p.id)?.flour ?? 0;
  // grammi di lievito con 2 decimali al massimo (es. 4,5 g)
  const yeastGrams = pfFlour > 0 ? Math.round(pfFlour * (p.yeastPercent ?? 0)) / 100 : null;
  // "Miscela propria" resta selezionata anche mentre è ancora vuota (finché il pizzaiolo sceglie le farine).
  const [ownEmpty, setOwnEmpty] = useState(false);
  const ownBlend = p.flourBlend.length > 0 || ownEmpty;
  const timings = PREFERMENT_TIMINGS[sourdough ? "sourdough" : "yeasted"];

  return (
    <div className="rounded-xl border border-l-4 border-l-preferment bg-muted/40 p-3">
      <div className="mb-3 flex items-end gap-2">
        <SelectField ariaLabel="Tipo di prefermento" value={p.type} options={TYPE_OPTIONS} onChange={(t) => changeType(p.id, t)} className="flex-1" />
        <Button type="button" variant="ghost" size="icon" className="size-12 text-muted-foreground" aria-label="Rimuovi prefermento" onClick={() => remove(p.id)}>
          <Trash2 className="size-5" />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label={sourdough ? "Lievito madre" : `Farina in ${words.short}`}
          unit="%"
          value={p.flourPercent}
          onChange={(v) => update(p.id, { flourPercent: v })}
          hint={sourdough ? "peso sulla farina totale" : "della farina totale"}
        />
        <NumberField
          label="Idratazione"
          unit="%"
          value={p.hydration}
          onChange={(v) => update(p.id, { hydration: v })}
          hint={p.hydration ? `${fmt(p.hydration)} g d’acqua ogni 100 g di farina` : "acqua ogni 100 g di farina"}
        />
        {!sourdough && (
          <NumberField
            label="Lievito fresco"
            unit="g"
            value={yeastGrams}
            disabled={pfFlour <= 0}
            onChange={(v) => update(p.id, { yeastPercent: prefermentYeastPercentFromGrams(dough, p.id, v) })}
            hint={
              pfFlour <= 0
                ? "scrivi prima quanto impasto"
                : `= ${fmt(p.yeastPercent ?? 0, (p.yeastPercent ?? 0) < 0.1 ? 3 : 2)} % sulla farina del ${words.short}${preset.yeastHint ? ` · ${preset.yeastHint}` : ""}`
            }
          />
        )}
      </div>

      <p className="mt-4 mb-2 text-sm font-medium">{sourdough ? "Dall’ultimo rinfresco all’impasto" : "Quanto matura"}</p>
      <div className="flex flex-wrap gap-2">
        {timings.map((t) => {
          const on = p.hours === t.hours && p.temp === t.temp;
          return (
            <Button
              key={t.label}
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={on}
              className={cn("rounded-full", on && "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground dark:bg-primary dark:hover:bg-primary/90")}
              onClick={() => update(p.id, { hours: t.hours, temp: t.temp })}
            >
              {t.label}
            </Button>
          );
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <NumberField label="Ore" unit="h" value={p.hours} onChange={(v) => update(p.id, { hours: v })} />
        <NumberField label="Temperatura" unit="°C" allowNegative value={p.temp} onChange={(v) => update(p.id, { temp: v })} />
      </div>

      <p className="mt-3 flex items-start gap-2 rounded-lg bg-card px-3 py-2.5 text-sm">
        <Clock className="mt-0.5 size-4 shrink-0 text-primary" />
        {prep ? (
          <span>
            {words.prepare} <strong className="tabular-nums">{formatScheduleTime(prep.at)}</strong>: {fmt(prep.hours, 1)} h prima di
            impastare.
          </span>
        ) : (
          <span className="text-muted-foreground">Scrivi in “Com’è la giornata” quando ti serve l’impasto: ti dico quando prepararlo.</span>
        )}
      </p>

      {breakdown && breakdown.flour > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-sm font-medium">Da pesare per {words.the}</p>
          <dl className="grid grid-cols-3 gap-2 text-center text-sm tabular-nums">
            <Weight label="Farina" value={`${fmt(breakdown.flour)} g`} />
            <Weight label="Acqua" value={`${fmt(breakdown.water)} g`} />
            {sourdough ? (
              <Weight label="Totale" value={`${fmt(breakdown.flour + breakdown.water)} g`} />
            ) : (
              <Weight label="Lievito" value={`${fmt(breakdown.yeast, breakdown.yeast < 10 ? 2 : 1)} g`} />
            )}
          </dl>
        </div>
      )}

      <div className="mt-4">
        <p className="mb-2 text-sm text-muted-foreground">Farina del prefermento</p>
        <ToggleGroup
          type="single"
          variant="outline"
          value={ownBlend ? "own" : "same"}
          onValueChange={(v) => {
            // v === "" quando si ritocca la voce già scelta: non cambia niente.
            if (v === "same") {
              update(p.id, { flourBlend: [] });
              setOwnEmpty(false);
            } else if (v === "own" && !ownBlend) {
              // si parte da una copia della miscela dell'impasto, da modificare
              if (mainBlend.length) update(p.id, { flourBlend: mainBlend.map((x) => ({ ...x })) });
              setOwnEmpty(true);
            }
          }}
          className="mb-3 w-full"
        >
          <ToggleGroupItem value="same" className={TOGGLE_ITEM}>
            Come l’impasto
          </ToggleGroupItem>
          <ToggleGroupItem value="own" className={TOGGLE_ITEM}>
            Miscela propria
          </ToggleGroupItem>
        </ToggleGroup>
        {ownBlend && (
          <BlendEditor
            parts={p.flourBlend}
            onChange={(parts) => update(p.id, { flourBlend: parts })}
            context={`del prefermento ${name}`}
            emptyText="Scegli le farine di questo prefermento (es. biga 100 % manitoba)."
            totalGrams={breakdown?.flour}
          />
        )}
      </div>
    </div>
  );
}

function Weight({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-card px-1 py-1.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}
