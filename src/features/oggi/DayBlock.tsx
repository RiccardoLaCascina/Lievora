import { Link } from "react-router";
import { CloudSun } from "lucide-react";
import { Block } from "@/components/Block";
import { NumberField } from "@/components/form/NumberField";
import { TextField } from "@/components/form/TextField";
import { fmt } from "@/domain/format";
import { formatScheduleTime, toLocalDateTimeValue } from "@/domain/programma";
import { useDoughAnalysis, useDoughStore } from "@/state/doughStore";

/** Com'è la giornata: quando serve l'impasto e com'è il laboratorio oggi. */
export function DayBlock() {
  const dough = useDoughStore((s) => s.dough);
  const setField = useDoughStore((s) => s.setField);
  const setPlan = useDoughStore((s) => s.setPlan);
  const a = useDoughAnalysis();
  const plan = a.schedule;
  const phases = a.maturation.phases.filter((p) => p.hours > 0);

  return (
    <Block icon={CloudSun} title="Com’è la giornata" hint="Quando ti serve l’impasto e quanto fa caldo in laboratorio.">
      <TextField
        label="Pronto da cuocere alle"
        type="datetime-local"
        // finché non la scrivi, mostra l'ora calcolata partendo da adesso (mai un campo vuoto)
        value={dough.plan.mode === "backward" && dough.plan.targetReady ? dough.plan.targetReady : plan ? toLocalDateTimeValue(plan.ready) : ""}
        // scrivendo l'ora in cui serve l'impasto, il programma si calcola all'indietro
        onChange={(v) => setPlan(v ? { mode: "backward", targetReady: v } : { mode: "forward", targetReady: "" })}
        hint={dough.plan.mode === "forward" ? "Calcolata dall’ora di inizio impasto: scrivi quando ti serve e ti dico quando iniziare." : undefined}
      />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <NumberField label="Laboratorio" unit="°C" allowNegative placeholder="es. 24" value={dough.ambientTemp} onChange={(v) => setField("ambientTemp", v)} />
        <NumberField label="Umidità" unit="%" placeholder="es. 60" value={dough.ambientHumidity} onChange={(v) => setField("ambientHumidity", v)} />
      </div>

      <div className="mt-4 rounded-xl bg-muted/50 px-3 py-2.5 text-sm">
        {plan ? (
          <p className="tabular-nums">
            {plan.preferments.map((p) => (
              <span key={p.id}>
                {p.label} <strong>{formatScheduleTime(p.at)}</strong> ·{" "}
              </span>
            ))}
            Impasta <strong>{formatScheduleTime(plan.start)}</strong>
            {plan.balling && (
              <>
                {" "}
                · staglio <strong>{formatScheduleTime(plan.balling)}</strong>
              </>
            )}
            {dough.plan.mode === "forward" && (
              <>
                {" "}
                · pronto <strong>{formatScheduleTime(plan.ready)}</strong>
              </>
            )}
          </p>
        ) : (
          <p className="text-muted-foreground">Scrivi quando ti serve l’impasto: ti dico a che ora impastare.</p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">
          {phases.length ? phases.map((p) => `${p.name} ${fmt(p.hours, 1)} h`).join(" · ") : "Nessuna fase di maturazione"} ·{" "}
          <Link to="/programma" className="font-medium text-foreground underline underline-offset-4">
            cambia le fasi
          </Link>
        </p>
      </div>
    </Block>
  );
}
