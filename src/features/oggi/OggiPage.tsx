import { FlaskConical, Layers } from "lucide-react";
import { Block } from "@/components/Block";
import { PageTitle } from "@/components/PageTitle";
import { AddChips } from "@/components/AddChips";
import { EmptyHint } from "@/components/EmptyHint";
import { PREFERMENT_TYPES } from "@/domain/model";
import { PREFERMENT_SHORT_LABEL, flourDisplayName } from "@/domain/presets";
import { fmt } from "@/domain/format";
import { useFlourArchive } from "@/state/flours";
import { useDoughAnalysis, useDoughStore } from "@/state/doughStore";
import { BlendEditor } from "@/features/impasto/BlendEditor";
import { PrefermentCard } from "@/features/impasto/PrefermentCard";
import { ResetDough } from "@/features/impasto/ResetDough";
import { AdviceCard } from "@/features/risultati/AdviceCard";
import { SizingBlock } from "./SizingBlock";
import { DayBlock } from "./DayBlock";
import { RecipeBlock } from "./RecipeBlock";
import { WeighBlock } from "./WeighBlock";

/*
  Oggi: l'impasto della giornata, nell'ordine in cui ragiona il pizzaiolo.
  Quanto impasto → com'è la giornata → farine → ricetta (in %) → prefermenti → cosa pesare.
  Non si scrivono mai grammi: li calcola l'app dalle percentuali.
*/
export function OggiPage() {
  const dough = useDoughStore((s) => s.dough);
  const setField = useDoughStore((s) => s.setField);
  const addPreferment = useDoughStore((s) => s.addPreferment);
  const c = useDoughAnalysis().composition;
  const { flours } = useFlourArchive();

  // cosa si legge sui riquadri facoltativi quando sono chiusi
  const floursSummary = dough.flourBlend.length
    ? dough.flourBlend.map((b) => {
        const f = flours.find((x) => x.id === b.flourId);
        return `${f ? flourDisplayName(f) : "farina"} ${fmt(b.percent ?? 0)} %`;
      }).join(" · ")
    : "Nessuna scelta · facoltativo";
  const prefermentsSummary = dough.preferments.length
    ? dough.preferments.map((p) => `${PREFERMENT_SHORT_LABEL[p.type]} ${fmt(p.flourPercent ?? 0)} %`).join(" · ")
    : "Impasto diretto · facoltativo";

  return (
    <>
      <PageTitle title="Oggi" subtitle="Dimmi quanto impasto ti serve e com’è la giornata: i grammi li calcolo io." />

      <SizingBlock />
      <DayBlock />

      <Block
        icon={Layers}
        title="Le farine"
        collapsible
        defaultOpen={dough.flourBlend.length > 0}
        summary={floursSummary}
        hint="Quali usi e in che parte (in totale 100). Dalla scheda tecnica ricavo forza e acqua consigliata.">
        <BlendEditor
          parts={dough.flourBlend}
          onChange={(parts) => setField("flourBlend", parts)}
          context="dell’impasto"
          totalGrams={c.flour}
          emptyText="Facoltativo, ma utile: aggiungi le farine che usi e ti suggerisco l’idratazione giusta per loro."
        />
      </Block>

      <RecipeBlock />

      <Block
        icon={FlaskConical}
        title="Biga, poolish, lievito madre"
        collapsible
        defaultOpen={dough.preferments.length > 0}
        summary={prefermentsSummary}
        hint="Facoltativo. Farina e acqua che contengono contano nel totale: in vasca ne metti di meno, da solo."
      >
        <div className="flex flex-col gap-3">
          {dough.preferments.length === 0 ? (
            <EmptyHint>Nessuno: impasto diretto. Se ne usi uno, aggiungilo qui sotto.</EmptyHint>
          ) : (
            dough.preferments.map((p) => <PrefermentCard key={p.id} preferment={p} />)
          )}
        </div>
        <AddChips chips={PREFERMENT_TYPES.map((t) => ({ key: t, label: PREFERMENT_SHORT_LABEL[t], onAdd: () => addPreferment(t) }))} />
      </Block>

      <WeighBlock />
      <AdviceCard />
      <ResetDough />
    </>
  );
}
