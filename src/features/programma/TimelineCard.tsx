import { useState } from "react";
import { Bell, BellOff, BookmarkPlus, CalendarPlus, Flame, FlaskConical, Scissors, Wheat } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flags } from "@/components/Flags";
import { Segmented } from "@/components/form/Segmented";
import { TextField } from "@/components/form/TextField";
import { BAND_BG } from "@/components/tempBand";
import type { PlanMode } from "@/domain/model";
import { fmt } from "@/domain/format";
import { tempBand } from "@/domain/lievito";
import { formatClock, type DoughPlan, type ScheduleStep } from "@/domain/programma";
import { buildIcs } from "@/domain/calendario";
import { useReminders } from "@/state/reminders";
import { useDoughAnalysis, useDoughStore } from "@/state/doughStore";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";
import { NewTrialSheet } from "@/features/diario/NewTrialSheet";

const MODE_OPTIONS: { value: PlanMode; label: string }[] = [
  { value: "backward", label: "Pronto alle…" },
  { value: "forward", label: "Parto alle…" },
];

const dayLabel = (d: Date) => {
  const t = d.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** "tra 3 h 20 min" / "tra 25 min" */
function inTime(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 60) return `tra ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `tra ${h} h ${m} min` : `tra ${h} h`;
}

/**
 * La giornata in una timeline: prefermenti, impasto, fasi, staglio, pronto.
 * Si sceglie l'ora in cui serve l'impasto (o l'ora di partenza); il resto si calcola.
 */
export function TimelineCard() {
  const dough = useDoughStore((s) => s.dough);
  const setField = useDoughStore((s) => s.setField);
  const setPlan = useDoughStore((s) => s.setPlan);
  const a = useDoughAnalysis();
  const plan = a.schedule;
  const backward = dough.plan.mode === "backward";
  const now = useNow();
  const [saving, setSaving] = useState(false);

  const first = plan?.steps[0];
  const startInPast = backward && first && first.at.getTime() < now;
  // il prossimo passo da fare (il primo nel futuro)
  const next = plan?.steps.find((s) => s.at.getTime() > now);

  return (
    <Card className="mb-4 gap-0 overflow-hidden py-0">
      <div className="bg-primary/10 px-5 py-5">
        <p className="text-sm text-muted-foreground">Pronto da cuocere</p>
        <p className="font-heading text-4xl leading-tight font-extrabold tabular-nums">{plan ? formatClock(plan.ready) : "—"}</p>
        <p className="text-sm text-muted-foreground">{plan ? dayLabel(plan.ready) : "Scegli quando ti serve l’impasto"}</p>
      </div>

      <CardContent className="py-5">
        <Segmented ariaLabel="Come pianificare" value={dough.plan.mode} options={MODE_OPTIONS} onChange={(mode) => setPlan({ mode })} />
        <div className="mt-3">
          {backward ? (
            <TextField label="Pronto da cuocere alle" type="datetime-local" value={dough.plan.targetReady} onChange={(v) => setPlan({ targetReady: v })} />
          ) : (
            <TextField label="Inizio impasto" type="datetime-local" value={dough.start} onChange={(v) => setField("start", v)} />
          )}
        </div>

        {plan ? (
          <ol className="relative mt-5 ml-3 border-l-2 border-border pl-6">
            {plan.steps.map((s, i) => (
              <Step key={i} step={s} next={s === next} now={now} waterTemp={s.kind === "start" ? a.waterTemp : null} />
            ))}
          </ol>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            {backward ? "Scegli giorno e ora in cui vuoi l’impasto pronto." : "Imposta l’ora di inizio."} Servono anche le fasi con la loro durata (qui sotto).
          </p>
        )}

        {startInPast && (
          <Flags
            className="mt-3"
            flags={[{ tone: "warning", message: "Il primo passo è già passato: sposta l’ora in cui ti serve l’impasto o accorcia le fasi." }]}
          />
        )}
        <Flags flags={a.planningFlags} className="mt-3" />

        {plan && <Reminders plan={plan} waterTemp={a.waterTemp} now={now} />}

        <Button size="lg" className="mt-5 h-12 w-full rounded-xl text-base" onClick={() => setSaving(true)}>
          <BookmarkPlus /> Salva nel diario
        </Button>
        <p className="mt-2 text-center text-xs text-muted-foreground">Quando impasti: dopo la cottura le darai i voti, e la prossima volta te la consiglio.</p>
      </CardContent>
      <NewTrialSheet open={saving} onOpenChange={setSaving} />
    </Card>
  );
}

function Step({ step: s, next, now, waterTemp }: { step: ScheduleStep; next: boolean; now: number; waterTemp: number | null }) {
  const done = s.at.getTime() <= now;
  const key = s.kind === "start" || s.kind === "balling" || s.kind === "ready" || s.kind === "preferment";
  const Icon = s.kind === "preferment" ? FlaskConical : s.kind === "start" ? Wheat : s.kind === "balling" ? Scissors : s.kind === "ready" ? Flame : null;

  return (
    <li className={cn("relative pb-5 last:pb-0", done && "opacity-55")}>
      <span
        className={cn(
          "absolute top-0.5 -left-[2.2rem] grid size-5 place-items-center rounded-full ring-4 ring-card",
          s.kind === "phase" ? BAND_BG[tempBand(s.temp)] : s.kind === "preferment" ? "bg-preferment" : "bg-primary text-primary-foreground",
        )}
      >
        {Icon && <Icon className="size-3" />}
      </span>
      <div className="flex items-baseline justify-between gap-3">
        <p className={cn("text-sm", key && "font-heading text-base font-bold")}>{s.label}</p>
        <p className={cn("shrink-0 text-right tabular-nums", key ? "font-heading text-lg font-extrabold" : "text-sm text-muted-foreground")}>
          {formatClock(s.at)}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        {dayLabel(s.at)}
        {s.kind === "phase" && ` · ${fmt(s.hours, 1)} h a ${fmt(s.temp, 0)} °C${s.balled ? " · in panetti" : ""}${s.adapted ? " · adattata a oggi" : ""}`}
        {s.kind === "preferment" && ` · matura ${fmt(s.hours, 1)} h a ${fmt(s.temp, 0)} °C`}
        {s.kind === "start" && waterTemp !== null && ` · acqua a ${fmt(waterTemp, 0)} °C`}
      </p>
      {next && (
        <span className="mt-1 inline-block rounded-full bg-primary px-2 py-0.5 text-[0.68rem] font-bold text-primary-foreground">
          Prossimo · {inTime(s.at.getTime() - now)}
        </span>
      )}
    </li>
  );
}

/** Promemoria: nel calendario del telefono (suona anche ad app chiusa) o avvisi con l'app aperta. */
function Reminders({ plan, waterTemp, now }: { plan: DoughPlan; waterTemp: number | null; now: number }) {
  const enabled = useReminders((s) => s.enabled);
  const setEnabled = useReminders((s) => s.setEnabled);
  const future = plan.steps.filter((s) => s.at.getTime() > now).length;

  const addToCalendar = () => {
    const ics = buildIcs(plan.steps, { now: new Date(now), waterTemp });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "lievora-programma.ics";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast.success(`${future} ${future === 1 ? "passo" : "passi"} nel calendario: apri il file scaricato per aggiungerli.`);
  };

  const toggleAlerts = async () => {
    if (enabled) {
      setEnabled(false);
      return;
    }
    if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission();
    setEnabled(true);
    toast.success(
      "Notification" in window && Notification.permission === "granted"
        ? "Ti avviso all’ora di ogni passo, finché l’app resta aperta."
        : "Notifiche non permesse: ti avviso solo con un messaggio qui nell’app, se è aperta.",
    );
  };

  return (
    <div className="mt-5 rounded-xl bg-muted/50 p-3">
      <p className="text-sm font-medium">Promemoria</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-11 rounded-xl" disabled={future === 0} onClick={addToCalendar}>
          <CalendarPlus /> Calendario
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-pressed={enabled}
          className={cn("h-11 rounded-xl", enabled && "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground dark:bg-primary dark:hover:bg-primary/90")}
          onClick={toggleAlerts}
        >
          {enabled ? <Bell /> : <BellOff />} {enabled ? "Avvisi accesi" : "Avvisi"}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Il calendario suona anche con l’app chiusa. Gli avvisi funzionano solo mentre l’app è aperta.
      </p>
    </div>
  );
}
