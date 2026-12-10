// Prova di fumo su telefono emulato (Edge/Chrome headless via CDP):
// apre ogni scheda, fa screenshot a pagina intera, prova le interazioni principali e raccoglie gli errori.
// Uso: avvia l'app (npm run dev) ed Edge con --remote-debugging-port=9333, poi
//      node scripts/smoke-mobile.mjs http://localhost:5173/ 9333 <cartellaScreenshot> [light|dark]
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const [base, port, outDir, scheme = "dark"] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pending = new Map(); const errors = [];
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") errors.push("EXC " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
  if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) errors.push(m.params.type + " " + m.params.args.map((a) => a.value ?? a.description).join(" "));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (e) => {
  const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? "eval error");
  return r.result?.result?.value;
};

await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });

async function shot(name) {
  const { result } = await send("Page.getLayoutMetrics");
  const h = Math.ceil(result.cssContentSize.height);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: Math.max(844, h), deviceScaleFactor: 2, mobile: true });
  await sleep(300);
  const s = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, `${name}.png`), Buffer.from(s.result.data, "base64"));
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
}

// Trova l'input associato a un'etichetta (testo che termina con labelText).
const inputFor = (labelText) =>
  `document.getElementById([...document.querySelectorAll("label")].find((l) => l.textContent.trim().endsWith(${JSON.stringify(labelText)})).htmlFor)`;
// Scrive in un campo controllato da React (setter nativo + evento input).
const typeInto = (labelText, value) => evaluate(`(() => {
  const input = ${inputFor(labelText)};
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(value)});
  input.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
})()`);
const valueOf = (labelText) => evaluate(`${inputFor(labelText)}.value`);
const clickText = (text) => evaluate(`(() => { const b = [...document.querySelectorAll("button, a")].find((e) => e.textContent.trim() === ${JSON.stringify(text)}); if (!b) throw new Error("pulsante non trovato: " + ${JSON.stringify(text)}); b.click(); return true; })()`);
// Apre un riquadro facoltativo chiuso (titolo del riquadro).
const expand = (title) => evaluate(`(() => { const b = [...document.querySelectorAll("button[aria-expanded]")].find((e) => e.textContent.includes(${JSON.stringify(title)})); if (!b) throw new Error("riquadro non trovato: " + ${JSON.stringify(title)}); if (b.getAttribute("aria-expanded") === "false") b.click(); return true; })()`);
const summary = () => evaluate(`[...document.querySelectorAll("header dd")].map((d) => d.textContent).join(" | ")`);

// Aspetta che la pagina sia disegnata (al primo avvio Vite può ricaricarla per ottimizzare le dipendenze).
async function waitFor(selector, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await evaluate(`!!document.querySelector(${JSON.stringify(selector)})`).catch(() => false)) return;
    await sleep(250);
  }
  throw new Error("timeout in attesa di " + selector);
}
async function go(hash) {
  await send("Page.navigate", { url: base + hash });
  await waitFor("main h2");
  // "main h2" c'è già durante il cambio pagina (animazione): aspetta che la nuova sia disegnata
  await sleep(1200);
}

// stato pulito
await send("Page.navigate", { url: base });
await waitFor("main h2");
await sleep(3000); // lascia finire un'eventuale ricarica di Vite
await evaluate(`localStorage.clear(); true`);
await send("Page.reload");
await waitFor("main h2");
await sleep(500);

const report = {};
report.avvio = await summary();
await shot("1-oggi");

// ricetta in percentuale: 8 panetti invece di 6 → i grammi si ricalcolano
await typeInto("Panetti", "8");
await sleep(200);
report.dopo8Panetti = await summary();

// impasto totale: 5 kg
await clickText("Impasto totale");
await sleep(200);
report.totaleDopoCambioModo = await valueOf("Impasto totale");
await typeInto("Impasto totale", "5000");
await sleep(200);
report.dopo5kg = await summary();

// lievito in grammi: 10 g in vasca restano 10 g (la % la calcola l'app)
await typeInto("Fresco", "10");
await sleep(300);
report.lievitoGrammi = await valueOf("Fresco");

report.prefermentiChiuso = await evaluate(`[...document.querySelectorAll("button[aria-expanded]")].map((b) => b.getAttribute("aria-expanded") + " " + b.textContent.trim()).join(" | ")`);
report.oraPronto = await valueOf("Pronto da cuocere alle");
await expand("Biga, poolish");
await sleep(200);
await clickText("Biga");
await sleep(300);
report.prefermentiDopoBiga = await evaluate(`document.querySelectorAll('[aria-label="Rimuovi prefermento"]').length`);
report.dopoBiga = await summary();
report.daPesare = await evaluate(`[...document.querySelectorAll("table")].at(-1)?.innerText.replace(/\\s+/g, " ") ?? null`);
await shot("2-oggi-con-biga");

report.bigaPercentuale = await valueOf("Farina in biga");
await typeInto("Lievito fresco", "15");
await sleep(300);
report.bigaLievitoGrammi = await valueOf("Lievito fresco");
report.bigaDaPesare = await evaluate(`[...document.querySelectorAll("dl")].map((d) => d.innerText.replace(/\s+/g, " ")).find((t) => t.startsWith("Farina")) ?? null`);
await clickText("24 h in frigo a 4 °C");
await sleep(200);
report.bigaOre = await valueOf("Ore");
// pronto domani alle 19:30
await typeInto("Pronto da cuocere alle", await evaluate(`(() => { const d = new Date(Date.now() + 864e5); const p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T19:30"; })()`));
await sleep(300);
report.quandoBiga = await evaluate(`[...document.querySelectorAll("p")].find((p) => /^Preparala/.test(p.textContent.trim()))?.textContent.trim() ?? null`);
// "Condividi la ricetta": il testo che parte (navigator.share finto per leggerlo)
await evaluate(`navigator.share = async (d) => { window.__shared = d.text; }; true`);
await clickText("Condividi la ricetta");
await sleep(300);
report.condiviso = await evaluate(`window.__shared ?? null`);

await go("#/programma");
report.timeline = await evaluate(`[...document.querySelectorAll("ol li")].map((li) => li.querySelector("p")?.textContent + " " + li.querySelectorAll("p")[1]?.textContent).join(" | ")`);
// promemoria: il file .ics (letto intercettando il download) e gli avvisi in app
await evaluate(`(() => { const orig = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then((t) => (window.__ics = t)); return orig(b); }; HTMLAnchorElement.prototype.click = function () {}; return true; })()`);
await clickText("Calendario");
await sleep(300);
report.calendario = await evaluate(`window.__ics ? (window.__ics.match(/SUMMARY:[^\\r]*/g) ?? []).join(" | ") : null`);
await clickText("Avvisi");
await sleep(800);
report.avvisi = await evaluate(`[...document.querySelectorAll("button[aria-pressed]")].find((b) => b.textContent.includes("Avvisi"))?.textContent ?? null`);
await clickText("Salva nel diario");
await sleep(600);
report.schedaDiarioAperta = await evaluate(`!!document.querySelector('[role="dialog"]')`);
await shot("3b-salva-nel-diario");
await evaluate(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); true`);
await sleep(400);
await clickText("Usa questa dose nell’impasto");
await sleep(500);
report.toast = await evaluate(`document.querySelector("[data-sonner-toast]")?.textContent ?? null`);
await shot("3-programma");

await go("#/oggi");
report.lievitoDopoUsaDose = await valueOf("Fresco");

await send("Page.reload");
await waitFor("main h2");
await sleep(500);
report.dopoRicarica = await summary();

// bozza salvata da una versione precedente (ricetta a grammi, biga solo in grammi): si apre senza cambiare l'impasto
await evaluate(`(() => {
  const k = "lievora-impasto-bozza";
  const saved = JSON.parse(localStorage.getItem(k));
  const d = saved.state.dough;
  d.recipe = { mode: "grams", pieces: null, hydration: null, salt: null, fat: null };
  d.flour = 1200; d.water = 800; d.salt = 33; d.yeast = 1.5;
  d.preferments = [{ id: "old", type: "biga", weight: 450, hydration: 45, yeast: 3, flourBlend: [] }];
  localStorage.setItem(k, JSON.stringify(saved));
  return true;
})()`);
await send("Page.reload");
await waitFor("main h2");
await sleep(800);
report.bozzaVecchia = await summary();
report.bozzaVecchiaBiga = await valueOf("Farina in biga");

// i vecchi indirizzi portano alle schede nuove
await go("#/impasto");
report.vecchioImpasto = await evaluate(`location.hash`);
await go("#/tempi");
report.vecchioTempi = await evaluate(`location.hash`);

await go("#/diario");
await shot("4-diario");

report.overflowX = await evaluate(`document.documentElement.scrollWidth > innerWidth`);
console.log(JSON.stringify(report, null, 2));
console.log("errori:", errors.length ? errors : "nessuno");
ws.close(); process.exit(0);
