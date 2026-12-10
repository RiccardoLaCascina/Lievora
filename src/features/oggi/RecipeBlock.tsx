import { useMemo } from "react";
import { Link } from "react-router";
import { BookOpenCheck, Percent, Star } from "lucide-react";
import { toast } from "sonner";
import { Block } from "@/components/Block";
import { Button } from "@/components/ui/button";
import { NumberField } from "@/components/form/NumberField";
import { SelectField } from "@/components/form/SelectField";
import type { YeastType } from "@/domain/model";
import { fmt, fmtGrams } from "@/domain/format";
import { gramsFromRecipe, suggestedHydration, yeastPercentFor, yeastPercentFromGrams } from "@/domain/ricetta";
import { recommendRecipe, type RecommendedRecipe } from "@/domain/consigliata";
import { useDoughAnalysis, useDoughStore } from "@/state/doughStore";
import { useTrials } from "@/state/trials";

const YEAST_OPTIONS: { value: YeastType; label: string }[] = [
  { value: "fresh", label: "Birra fresco" },
  { value: "dry", label: "Birra secco" },
  { value: "none", label: "Nessuno" },
];

const pct = (v: number | null, decimals = 1) => (v == null ? "—" : `${fmt(v, decimals)} %`);
const pctYeast = (v: number | null) => (v == null ? "—" : `${fmt(v, v < 0.1 ? 3 : 2)} %`);
/** grammi di lievito con 2 decimali al massimo (es. 3,36 g) */
const yeastGrams = (totalFlour: number, percent: number | null) => Math.round(totalFlour * (percent ?? 0)) / 100;
const fmtYeast = (g: number) => `${fmt(g, g < 10 ? 2 : 1)} g`;

/** La ricetta, sempre in percentuale sulla farina totale: in cima quella consigliata dal diario. */
export function RecipeBlock() {
  const dough = useDoughStore((s) => s.dough);
  const setRecipe = useDoughStore((s) => s.setRecipe);
  const setYeastType = useDoughStore((s) => s.setYeastType);
  const a = useDoughAnalysis();
  const r = dough.recipe;
  const g = gramsFromRecipe(dough);
  const sugg = a.flours.loading ? null : suggestedHydration(a.flours.profile.absorption?.value);
  const noYeast = dough.yeastType === "none";
  // con il lievito madre la dose di birra consigliata non vale
  const yeastSugg = a.yeast && !noYeast && a.composition.sourdoughWeight === 0 ? yeastPercentFor(a.yeast.percent, dough.yeastType) : null;
  const on = (v: number | null) => (g && v ? `= ${fmtGrams((g.totalFlour * v) / 100)} g in tutto` : undefined);

  return (
    <Block icon={Percent} title="La ricetta" hint="Tutto in % sulla farina totale (biga e poolish comprese). I grammi sono sotto, in “Da pesare”.">
      <Recommended />

      <div className="mt-4 grid grid-cols-2 gap-3">
        <NumberField
          label="Idratazione"
          unit="%"
          value={r.hydration}
          onChange={(v) => setRecipe({ hydration: v })}
          hint={r.hydration ? `${fmt(r.hydration)} g d’acqua ogni 100 g di farina` : "acqua ogni 100 g di farina"}
        />
        <NumberField label="Sale" unit="%" value={r.salt} onChange={(v) => setRecipe({ salt: v })} hint={on(r.salt) ?? "di solito 2,5–3 %"} />
        <SelectField label="Lievito" value={dough.yeastType} options={YEAST_OPTIONS} onChange={setYeastType} />
        <NumberField
          label={noYeast ? "Lievito" : dough.yeastType === "dry" ? "Secco" : "Fresco"}
          unit="g"
          value={noYeast || !g ? null : yeastGrams(g.totalFlour, r.yeast)}
          disabled={noYeast || !g}
          onChange={(v) => setRecipe({ yeast: yeastPercentFromGrams(dough, v) })}
          hint={noYeast ? "solo lievito madre" : !g ? "scrivi prima quanto impasto" : r.yeast ? `= ${pctYeast(r.yeast)} sulla farina` : "in vasca, per tutto l’impasto"}
        />
        <NumberField label="Olio / grassi" unit="%" value={r.fat} onChange={(v) => setRecipe({ fat: v })} hint={on(r.fat) ?? "0 se non lo usi"} />
      </div>

      {yeastSugg !== null && (
        <Suggestion
          text={
            <>
              Per i tempi di oggi il lievito giusto è circa{" "}
              <strong className="text-foreground">{g ? fmtYeast(yeastGrams(g.totalFlour, yeastSugg)) : pctYeast(yeastSugg)}</strong>.
            </>
          }
          action={
            r.yeast !== yeastSugg
              ? { label: `Usa ${g ? fmtYeast(yeastGrams(g.totalFlour, yeastSugg)) : pctYeast(yeastSugg)}`, onClick: () => setRecipe({ yeast: yeastSugg }) }
              : null
          }
        />
      )}
      {sugg && (
        <Suggestion
          text={
            <>
              Le tue farine assorbono circa il <strong className="text-foreground">{fmt(sugg.value)} %</strong> d’acqua (scheda tecnica). {sugg.note}
            </>
          }
          action={r.hydration !== sugg.value ? { label: `Usa ${fmt(sugg.value)} %`, onClick: () => setRecipe({ hydration: sugg.value }) } : null}
        />
      )}
    </Block>
  );
}

function Suggestion({ text, action }: { text: React.ReactNode; action: { label: string; onClick: () => void } | null }) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
      <span className="min-w-0 flex-1 basis-48">{text}</span>
      {action && (
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

/** Ricetta consigliata dal diario: la prova valutata meglio, in condizioni simili a oggi. */
function Recommended() {
  const dough = useDoughStore((s) => s.dough);
  const setRecipe = useDoughStore((s) => s.setRecipe);
  const setField = useDoughStore((s) => s.setField);
  const totalHours = useDoughAnalysis().maturation.totalHours;
  const { trials, loaded } = useTrials();
  const g = gramsFromRecipe(dough);

  const best = useMemo(() => {
    const flourIds = [...new Set([...dough.flourBlend, ...dough.preferments.flatMap((p) => p.flourBlend)].map((b) => b.flourId))];
    return recommendRecipe(trials, { ambientTemp: dough.ambientTemp, totalHours: totalHours || null, flourIds });
  }, [trials, dough.flourBlend, dough.preferments, dough.ambientTemp, totalHours]);

  if (!loaded) return null;
  if (!best)
    return (
      <div className="rounded-xl border border-dashed px-3 py-3 text-sm text-muted-foreground">
        <p className="flex items-center gap-2 font-medium text-foreground">
          <BookOpenCheck className="size-4" /> Ricetta consigliata dal diario
        </p>
        <p className="mt-1">
          Salva le prove e dai i voti nel{" "}
          <Link to="/diario" className="font-medium text-foreground underline underline-offset-4">
            Diario
          </Link>
          : qui ti proporrò la ricetta venuta meglio in giornate simili a oggi. Intanto parti dai valori standard.
        </p>
      </div>
    );

  const r = dough.recipe;
  const same =
    r.hydration === best.hydration && r.salt === best.salt && r.fat === best.fat && r.yeast === best.yeast && dough.yeastType === best.yeastType;

  const use = () => {
    // prima il tipo di lievito, poi le percentuali (così la % del lievito non viene convertita)
    if (dough.yeastType !== best.yeastType) setField("yeastType", best.yeastType);
    setRecipe({ hydration: best.hydration, salt: best.salt, fat: best.fat, yeast: best.yeast });
    toast.success("Ricetta del diario applicata: i grammi sono già aggiornati.");
  };

  return (
    <div className="rounded-xl bg-primary/10 px-3 py-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 font-heading text-base font-bold">
          <BookOpenCheck className="size-4 shrink-0" /> Consigliata dal diario
        </p>
        <span className="flex shrink-0 items-center gap-1 font-bold tabular-nums">
          <Star className="size-4 fill-primary text-primary" /> {fmt(best.score, 1)}
        </span>
      </div>
      <p className="mt-1 text-muted-foreground">{explain(best)}</p>
      <dl className="mt-2 grid grid-cols-4 gap-2 text-center tabular-nums">
        <Pill label="Acqua" value={pct(best.hydration, 0)} />
        <Pill label="Sale" value={pct(best.salt)} />
        <Pill label="Olio" value={pct(best.fat)} />
        <Pill
          label={best.yeastType === "dry" ? "Secco" : best.yeastType === "none" ? "Lievito" : "Fresco"}
          value={best.yeastType === "none" ? "madre" : g ? fmtYeast(yeastGrams(g.totalFlour, best.yeast)) : pctYeast(best.yeast)}
        />
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" size="sm" className="rounded-full" disabled={same} onClick={use}>
          {same ? "La stai già usando" : "Usa questa ricetta"}
        </Button>
        <Button type="button" variant="ghost" size="sm" className="rounded-full" asChild>
          <Link to={`/diario/${best.trial.id}`}>Apri la prova</Link>
        </Button>
      </div>
    </div>
  );
}

function explain(b: RecommendedRecipe): string {
  const name = b.trial.title || `la prova del ${new Date(b.trial.createdAt).toLocaleDateString("it-IT", { day: "numeric", month: "long" })}`;
  const among = b.compared === 1 ? "l’unica prova" : `la migliore di ${b.compared} prove`;
  const why = b.reasons.length ? ` (${b.reasons.join(", ")})` : "";
  return b.similar
    ? `È ${name}: ${among} valutate in condizioni simili a oggi${why}.`
    : `È ${name}: nessuna prova è simile a oggi, questa è ${among === "l’unica prova" ? "l’unica valutata" : `la migliore di ${b.compared} valutate`}.`;
}

function Pill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-card px-1 py-1.5">
      <dt className="text-[0.68rem] text-muted-foreground">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}
