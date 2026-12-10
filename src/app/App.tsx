import { lazy, Suspense } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router";
import { ThemeProvider } from "./theme";
import { Toaster } from "@/components/ui/sonner";
import { Layout } from "./Layout";

// Ogni scheda è un pezzo separato del codice, caricato solo quando la apri:
// l'avvio dell'app sul telefono resta leggero anche quando le schede crescono.
const named = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const OggiPage = named(() => import("@/features/oggi/OggiPage"), "OggiPage");
const ProgrammaPage = named(() => import("@/features/programma/ProgrammaPage"), "ProgrammaPage");
const FarinePage = named(() => import("@/features/farine/FarinePage"), "FarinePage");
const DiarioPage = named(() => import("@/features/diario/DiarioPage"), "DiarioPage");
const TrialDetailPage = named(() => import("@/features/diario/TrialDetailPage"), "TrialDetailPage");

const page = (el: React.ReactNode) => (
  <Suspense fallback={<p className="py-10 text-center text-sm text-muted-foreground">Caricamento…</p>}>{el}</Suspense>
);

// HashRouter (indirizzi tipo .../#/programma): funziona su GitHub Pages e in Capacitor
// senza configurare il server, perché il percorso dopo # non arriva mai al server.
// ThemeProvider gestisce chiaro/scuro/sistema mettendo la classe "dark" su <html>.
export function App() {
  return (
    <ThemeProvider>
      <HashRouter>
        <Routes>
          {/* Il reindirizzamento sta FUORI dal Layout: così all'avvio il Layout nasce già
              su /oggi e non parte una transizione da una pagina vuota. */}
          <Route index element={<Navigate to="/oggi" replace />} />
          {/* indirizzi delle versioni precedenti (segnalibri, icona sul telefono) */}
          <Route path="impasto" element={<Navigate to="/oggi" replace />} />
          <Route path="tempi" element={<Navigate to="/programma" replace />} />
          <Route path="risultati" element={<Navigate to="/programma" replace />} />
          <Route element={<Layout />}>
            <Route path="oggi" element={page(<OggiPage />)} />
            <Route path="programma" element={page(<ProgrammaPage />)} />
            <Route path="farine" element={page(<FarinePage />)} />
            <Route path="diario" element={page(<DiarioPage />)} />
            <Route path="diario/:id" element={page(<TrialDetailPage />)} />
          </Route>
          <Route path="*" element={<Navigate to="/oggi" replace />} />
        </Routes>
      </HashRouter>
      <Toaster position="top-center" />
    </ThemeProvider>
  );
}
