import { describe, expect, it } from "vitest";
import { buildIcs } from "./calendario";
import type { ScheduleStep } from "./programma";

const steps: ScheduleStep[] = [
  { kind: "preferment", id: "b", label: "Prepara la biga", at: new Date(2026, 11, 9, 13, 30), hours: 24, temp: 4 },
  { kind: "start", label: "Impasto", at: new Date(2026, 11, 10, 13, 30) },
  { kind: "phase", label: "Puntata", at: new Date(2026, 11, 10, 13, 30), hours: 2, temp: 22, balled: false, adapted: false },
  { kind: "ready", label: "Pronto da cuocere", at: new Date(2026, 11, 11, 19, 30) },
];

describe("programma nel calendario", () => {
  const ics = buildIcs(steps, { now: new Date(2026, 11, 10, 8), waterTemp: 18 });

  it("un evento con avviso per ogni passo ancora da fare", () => {
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(3); // la biga è già passata
    expect(ics.match(/BEGIN:VALARM/g)?.length).toBe(3);
    expect(ics).not.toContain("Prepara la biga");
  });

  it("ore locali e testo protetto", () => {
    expect(ics).toContain("DTSTART:20261210T133000");
    expect(ics).toContain("DTEND:20261210T134500");
    expect(ics).toContain("DESCRIPTION:Acqua a 18 °C");
    expect(ics).toContain("DESCRIPTION:2 h a 22 °C");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  });
});
