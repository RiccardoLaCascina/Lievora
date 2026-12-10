import { useState, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type BlockProps = {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  children?: ReactNode;
  /**
   * Riquadro facoltativo che si può chiudere: chiuso mostra solo titolo e `summary`
   * (es. "Impasto diretto"), così la pagina resta corta.
   */
  collapsible?: boolean;
  /** aperto al primo disegno (di solito: aperto se c'è già qualcosa dentro) */
  defaultOpen?: boolean;
  /** riga mostrata al posto del suggerimento quando è chiuso */
  summary?: string;
};

// Riquadro con icona, titolo e suggerimento, usato da tutte le schede.
// È un componente "di presentazione": riceve dati (props) e li disegna; l'unico stato è aperto/chiuso.
export function Block({ title, hint, icon: Icon, children, collapsible, defaultOpen = true, summary }: BlockProps) {
  const [open, setOpen] = useState(!collapsible || defaultOpen);

  const heading = (
    <div className="flex items-start gap-3">
      {Icon && (
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Icon className="size-[1.1rem]" />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <CardTitle className="font-heading text-lg">{title}</CardTitle>
        {open ? hint && <CardDescription>{hint}</CardDescription> : summary && <CardDescription>{summary}</CardDescription>}
      </div>
      {collapsible && <ChevronDown className={cn("mt-2 size-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />}
    </div>
  );

  return (
    <Card className="mb-4">
      <CardHeader>
        {collapsible ? (
          <button type="button" aria-expanded={open} className="-m-2 rounded-xl p-2 text-left" onClick={() => setOpen((o) => !o)}>
            {heading}
          </button>
        ) : (
          heading
        )}
      </CardHeader>
      {open && children && <CardContent>{children}</CardContent>}
    </Card>
  );
}
