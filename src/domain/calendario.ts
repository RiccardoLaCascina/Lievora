import { fmt } from "./format";
import type { ScheduleStep } from "./programma";

/*
  Il programma della giornata come file di calendario (.ics, lo standard che leggono
  Google Calendar, Calendario di iPhone e Outlook). Ogni passo diventa un evento con
  un avviso all'ora giusta: così il telefono suona anche con l'app chiusa.

  Le ore sono "locali" (senza fuso): il calendario le legge nell'ora del telefono.
*/

const pad = (n: number) => String(n).padStart(2, "0");
/** 2026-12-10 13:30 → 20261210T133000 (ora locale) */
const localStamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
/** stessa cosa in UTC, con la Z finale (serve per DTSTAMP) */
const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

/** Nel formato .ics virgole, punti e virgola e a capo vanno "protetti" con la barra. */
const escape = (t: string) => t.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");

/** 2 → "2", 1.5 → "1,5" */
const hrs = (h: number) => fmt(h, Number.isInteger(h) ? 0 : 1);

/** Cosa c'è da sapere su un passo, in una riga ("2 h a 22 °C · in panetti"). */
export function stepDetail(s: ScheduleStep, waterTemp: number | null = null): string {
  switch (s.kind) {
    case "preferment":
      return `Matura ${hrs(s.hours)} h a ${fmt(s.temp, 0)} °C`;
    case "phase":
      return `${hrs(s.hours)} h a ${fmt(s.temp, 0)} °C${s.balled ? " · in panetti" : ""}`;
    case "start":
      return waterTemp !== null ? `Acqua a ${fmt(waterTemp, 0)} °C` : "";
    default:
      return "";
  }
}

/**
 * File .ics con un evento (15 minuti, avviso all'ora esatta) per ogni passo ancora da fare.
 * `now` serve per saltare i passi già passati.
 */
export function buildIcs(steps: ScheduleStep[], opts: { now?: Date; waterTemp?: number | null } = {}): string {
  const now = opts.now ?? new Date();
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lievora//Programma impasto//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  steps.forEach((s, i) => {
    if (s.at.getTime() < now.getTime()) return;
    const end = new Date(s.at.getTime() + 15 * 60_000);
    const detail = stepDetail(s, opts.waterTemp ?? null);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.at.getTime()}-${i}@lievora`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART:${localStamp(s.at)}`,
      `DTEND:${localStamp(end)}`,
      `SUMMARY:${escape(`🍕 ${s.label}`)}`,
      ...(detail ? [`DESCRIPTION:${escape(detail)}`] : []),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(s.label)}`,
      "TRIGGER:PT0M",
      "END:VALARM",
      "END:VEVENT",
    );
  });
  lines.push("END:VCALENDAR");
  // lo standard vuole righe che finiscono con \r\n
  return lines.join("\r\n") + "\r\n";
}
