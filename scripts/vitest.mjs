// Avvia vitest con la lettera del disco maiuscola.
// Su Windows VS Code apre il terminale in "c:\..." (minuscola): vitest finisce caricato due volte
// e nessun test parte ("Cannot read properties of undefined (reading 'config')").
// Altrove (Linux, CI) non cambia niente.
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
const bin = join(cwd, "node_modules", "vitest", "vitest.mjs");
const r = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(r.status ?? 1);
