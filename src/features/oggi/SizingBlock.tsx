import { Scale } from "lucide-react";
import { Block } from "@/components/Block";
import { NumberField } from "@/components/form/NumberField";
import { Segmented } from "@/components/form/Segmented";
import type { RecipeSizing } from "@/domain/model";
import { fmt } from "@/domain/format";
import { gramsFromRecipe } from "@/domain/ricetta";
import { useDoughStore } from "@/state/doughStore";

const SIZING_OPTIONS: { value: RecipeSizing; label: string }[] = [
  { value: "pieces", label: "A panetti" },
  { value: "total", label: "Impasto totale" },
];

/** Quanto impasto: numero di panetti × peso, oppure il peso dell'impasto intero. */
export function SizingBlock() {
  const dough = useDoughStore((s) => s.dough);
  const setRecipe = useDoughStore((s) => s.setRecipe);
  const setField = useDoughStore((s) => s.setField);
  const r = dough.recipe;
  const g = gramsFromRecipe(dough);
  const byPieces = r.sizing === "pieces";

  // Cambiando modo, il peso resta quello di prima: 6 × 280 g diventano 1680 g e viceversa.
  const changeSizing = (sizing: RecipeSizing) => {
    if (sizing === r.sizing) return;
    const piece = dough.pieceWeight ?? 0;
    if (sizing === "total") setRecipe({ sizing, totalWeight: g ? Math.round(g.targetWeight) : r.totalWeight });
    else setRecipe({ sizing, pieces: g && piece > 0 ? Math.max(1, Math.round(g.targetWeight / piece)) : r.pieces });
  };

  return (
    <Block icon={Scale} title="Quanto impasto" hint="Per panetti o per peso totale: farina e acqua le calcolo io.">
      <Segmented ariaLabel="Come scegli la quantità" value={r.sizing} options={SIZING_OPTIONS} onChange={changeSizing} />
      <div className="mt-4 grid grid-cols-2 gap-3">
        {byPieces ? (
          <NumberField label="Panetti" unit="pz" value={r.pieces} onChange={(v) => setRecipe({ pieces: v })} />
        ) : (
          <NumberField label="Impasto totale" unit="g" value={r.totalWeight} onChange={(v) => setRecipe({ totalWeight: v })} />
        )}
        <NumberField
          label="Peso panetto"
          unit="g"
          value={dough.pieceWeight}
          onChange={(v) => setField("pieceWeight", v)}
          hint={byPieces ? undefined : "facoltativo: serve per i grammi a panetto"}
        />
      </div>
      {g && (
        <p className="mt-3 text-sm text-muted-foreground tabular-nums">
          {byPieces ? (
            <>
              Impasto totale <strong className="text-foreground">{fmt(g.targetWeight)} g</strong>
            </>
          ) : g.pieces != null ? (
            <>
              Escono <strong className="text-foreground">{fmt(Math.floor(g.pieces))} panetti</strong>
              {g.pieces - Math.floor(g.pieces) > 0.01 && ` (avanzano ${fmt((g.pieces - Math.floor(g.pieces)) * (dough.pieceWeight ?? 0))} g)`}
            </>
          ) : null}
        </p>
      )}
    </Block>
  );
}
