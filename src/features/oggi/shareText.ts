import { fmt, fmtGrams } from "@/domain/format";
import { formatScheduleTime, type DoughPlan } from "@/domain/programma";

export type ShareLine = { label: string; grams: number; small?: boolean; sub?: boolean };

/**
 * Il foglio "da pesare" come testo semplice, da mandare su WhatsApp o da stampare:
 * quanto impasto, quando, i prefermenti e la vasca.
 */
export function buildShareText(input: {
  title: string;
  schedule: DoughPlan | null;
  preferments: { action: string; flour: number; water: number; yeast: number; sourdough: boolean }[];
  lines: ShareLine[];
  total: number;
  waterTemp: number | null;
}): string {
  const g = (v: number, small?: boolean) => `${small ? fmtGrams(v) : fmt(v)} g`;
  const out = [`🍕 ${input.title}`];
  const s = input.schedule;
  if (s) out.push(`Impasta ${formatScheduleTime(s.start)} · pronto ${formatScheduleTime(s.ready)}`);

  for (const [i, p] of input.preferments.entries()) {
    const when = s?.preferments[i] ? ` (${formatScheduleTime(s.preferments[i].at)})` : "";
    const parts = [`farina ${g(p.flour)}`, `acqua ${g(p.water)}`];
    if (!p.sourdough && p.yeast > 0) parts.push(`lievito ${fmt(p.yeast, p.yeast < 10 ? 2 : 1)} g`);
    out.push("", `${p.action}${when}:`, parts.join(" · "));
  }

  out.push("", "In vasca:");
  for (const l of input.lines) out.push(`${l.sub ? "   " : "• "}${l.label} ${g(l.grams, l.small)}`);
  out.push(`Impasto ${g(input.total)}`);
  if (input.waterTemp !== null) out.push(`Acqua a ${fmt(input.waterTemp, 0)} °C`);
  return out.join("\n");
}
