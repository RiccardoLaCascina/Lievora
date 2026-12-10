import { useEffect } from "react";
import { toast } from "sonner";
import { stepDetail } from "@/domain/calendario";
import { useDoughAnalysis } from "@/state/doughStore";
import { useReminders } from "@/state/reminders";

/** Mostra la notifica di sistema (dal service worker se c'è: su Android è l'unico modo). */
async function notify(title: string, body: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  // percorso completo dell'icona: l'app vive sotto /Lievora/ su GitHub Pages
  const icon = new URL("icons/icon-192.png", document.baseURI).href;
  const options = { body, icon, badge: icon, tag: title };
  if (reg) await reg.showNotification(title, options);
  else new Notification(title, options);
}

/**
 * Avvisi dei passi del programma mentre l'app è aperta: notifica + messaggio in app all'ora di ogni passo.
 * (Con l'app chiusa il telefono sospende la pagina: per quello c'è "Aggiungi al calendario".)
 */
export function useStepReminders() {
  const enabled = useReminders((s) => s.enabled);
  const a = useDoughAnalysis();
  const steps = a.schedule?.steps;
  const waterTemp = a.waterTemp;

  useEffect(() => {
    if (!enabled || !steps) return;
    const now = Date.now();
    const timers = steps
      // solo i passi futuri nei prossimi 3 giorni (i timer del browser non vanno oltre i 24 giorni)
      .filter((s) => s.at.getTime() > now && s.at.getTime() - now < 3 * 86_400_000)
      .map((s) =>
        window.setTimeout(() => {
          const body = stepDetail(s, waterTemp) || "È l’ora di questo passo.";
          toast(`🍕 ${s.label}`, { description: body, duration: 60_000 });
          void notify(`🍕 ${s.label}`, body);
        }, s.at.getTime() - now),
      );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [enabled, steps, waterTemp]);
}
