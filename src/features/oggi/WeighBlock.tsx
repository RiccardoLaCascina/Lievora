import { ClipboardList, Droplet, Share2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { buildShareText } from "./shareText";
import { Block } from "@/components/Block";
import { EmptyHint } from "@/components/EmptyHint";
import { Flags } from "@/components/Flags";
import { fmt, fmtGrams } from "@/domain/format";
import { gramsFromRecipe } from "@/domain/ricetta";
import { normalizeBlend } from "@/domain/miscela";
import { PREFERMENT_ACTION, PREFERMENT_SHORT_LABEL, flourDisplayName, isSourdough } from "@/domain/presets";
import { grams } from "@/domain/impasto";
import { useDoughAnalysis, useDoughStore } from "@/state/doughStore";
import { useFlourArchive } from "@/state/flours";
import { cn } from "@/lib/utils";

type Line = { key: string; label: string; grams: number; strong?: boolean; sub?: boolean; small?: boolean };

/** Da pesare: i grammi per tutto l'impasto e per un panetto, calcolati dalle percentuali. */
export function WeighBlock() {
  const dough = useDoughStore((s) => s.dough);
  const { flours } = useFlourArchive();
  const a = useDoughAnalysis();
  const c = a.composition;
  const g = gramsFromRecipe(dough);

  if (!g)
    return (
      <Block icon={ClipboardList} title="Da pesare">
        <EmptyHint>Scrivi quanto impasto ti serve e l’idratazione: qui compaiono i grammi.</EmptyHint>
      </Block>
    );

  // per panetto = la stessa proporzione dell'impasto intero
  const piece = grams(dough.pieceWeight);
  const perPiece = piece > 0 ? piece / g.targetWeight : null;

  const blend = normalizeBlend(dough.flourBlend);
  const lines: Line[] = [
    ...c.preferments.map((p, i): Line => {
      const type = dough.preferments[i]?.type;
      return { key: p.id, label: `${type ? PREFERMENT_SHORT_LABEL[type] : "Prefermento"} (già matura)`, grams: p.flour + p.water + p.yeast };
    }),
    { key: "flour", label: "Farina", grams: c.flour, strong: true },
    ...(blend.length > 1
      ? blend.map((p): Line => {
          const f = flours.find((x) => x.id === p.flourId);
          return { key: p.flourId, label: f ? flourDisplayName(f) : "Farina eliminata", grams: c.flour * p.share, sub: true };
        })
      : []),
    { key: "water", label: "Acqua", grams: c.water, strong: true },
    { key: "salt", label: "Sale", grams: c.salt, small: true },
    ...(c.fat > 0 ? [{ key: "fat", label: "Olio / grassi", grams: c.fat, small: true }] : []),
    ...(c.yeastRaw > 0 ? [{ key: "yeast", label: dough.yeastType === "dry" ? "Lievito secco" : "Lievito fresco", grams: c.yeastRaw, small: true }] : []),
  ];
  const singleFlour = blend.length === 1 ? flours.find((x) => x.id === blend[0]?.flourId) : undefined;
  const show = (v: number, small?: boolean) => (small ? fmtGrams(v) : fmt(v));

  const share = async () => {
    const pieces = g.pieces;
    const title =
      dough.recipe.sizing === "pieces" && pieces
        ? `${fmt(pieces)} panetti da ${fmt(piece)} g · ${fmt(dough.recipe.hydration ?? 0)} % d’acqua`
        : `Impasto ${fmt(g.targetWeight)} g · ${fmt(dough.recipe.hydration ?? 0)} % d’acqua`;
    const text = buildShareText({
      title,
      schedule: a.schedule,
      preferments: dough.preferments.map((p, i) => ({
        action: PREFERMENT_ACTION[p.type],
        flour: g.preferments[i]?.flour ?? 0,
        water: g.preferments[i]?.water ?? 0,
        yeast: g.preferments[i]?.yeast ?? 0,
        sourdough: isSourdough(p.type),
      })),
      lines,
      total: c.totalWeight,
      waterTemp: a.waterTemp,
    });
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(text);
        toast.success("Ricetta copiata: incollala dove vuoi.");
      } catch {
        toast.error("Non riesco a condividere né a copiare da qui.");
      }
    };
    if (!navigator.share) return copy();
    try {
      await navigator.share({ title: "Impasto di oggi", text });
    } catch (e) {
      // chiudere il foglio di condivisione non è un errore; se la condivisione non va, copio
      if ((e as Error).name !== "AbortError") await copy();
    }
  };

  return (
    <Block icon={ClipboardList} title="Da pesare" hint={c.preferments.length ? "In vasca, insieme alla biga o al poolish già maturi." : "In vasca, nell’ordine che preferisci."}>
      {g.prefermentTooBig && (
        <p className="mb-3 flex gap-2 rounded-lg bg-warm/15 px-2.5 py-2 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />I prefermenti contengono già più farina o acqua di quella che serve: aumenta l’impasto o
          riduci il prefermento.
        </p>
      )}

      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="pb-2 text-left font-normal" />
            <th className="pb-2 text-right font-normal">Tutto</th>
            {perPiece && <th className="w-24 pb-2 text-right font-normal">Per panetto</th>}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key} className={cn(!l.sub && "border-t border-border/70", l.sub && "text-xs text-muted-foreground")}>
              <td className={cn("py-2", l.sub && "py-0.5 pl-3")}>
                {l.label}
                {l.key === "flour" && singleFlour && <span className="text-muted-foreground"> · {flourDisplayName(singleFlour)}</span>}
              </td>
              <td className={cn("py-2 text-right", l.strong && "font-heading text-base font-extrabold", l.sub && "py-0.5")}>{show(l.grams, l.small)} g</td>
              {perPiece && <td className={cn("py-2 text-right text-muted-foreground", l.sub && "py-0.5")}>{show(l.grams * perPiece, true)} g</td>}
            </tr>
          ))}
          <tr className="border-t-2 border-border font-bold">
            <td className="pt-2.5">Impasto</td>
            <td className="pt-2.5 text-right">{fmt(c.totalWeight)} g</td>
            {perPiece && <td className="pt-2.5 text-right">{fmt(piece)} g</td>}
          </tr>
        </tbody>
      </table>

      <p className="mt-3 text-xs text-muted-foreground tabular-nums">
        Farina totale {fmt(g.totalFlour)} g · acqua totale {fmt(g.totalWater)} g
        {c.preferments.length > 0 && " (prefermenti compresi)"}
      </p>

      {a.waterTemp !== null && (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-water/15 px-3 py-2.5 text-sm">
          <Droplet className="size-4 shrink-0" />
          <span>
            Usa l’acqua a <strong>{fmt(a.waterTemp, 0)} °C</strong> per arrivare a {fmt(dough.targetDoughTemp ?? 0, 0)} °C a fine impasto.
          </span>
        </p>
      )}
      <Flags flags={a.compositionFlags.filter((f) => f.tone === "warning")} className="mt-3" />

      <Button type="button" variant="outline" className="mt-4 h-11 w-full rounded-xl" onClick={share}>
        <Share2 className="size-4" /> Condividi la ricetta
      </Button>
    </Block>
  );
}
