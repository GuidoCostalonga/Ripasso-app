// Modello linguistico sul dispositivo (WebLLM): si scarica una volta, poi
// lavora senza internet. Le foto si leggono con Tesseract, sempre sul
// dispositivo, perché i modelli piccoli non vedono le immagini.

const WEBLLM = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.87/+esm";
const TESSERACT = "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js";
const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/build/pdf.min.mjs";
const PDFJS_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/build/pdf.worker.min.mjs";

// Contesto più ampio di quello predefinito (4096) per far stare lezione e risposta.
const CONTESTO = 6144;
const MAX_CARATTERI = 9000;
const MAX_RISPOSTA = 2200;
const PAGINE_PDF_MAX = 20;

export const MODELLI_LOCALI = [
  { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", nome: "Qwen2.5 1,5B", peso: "circa 1,6 GB", licenza: "Apache 2.0", nota: "il più leggero: per telefoni recenti" },
  { id: "Llama-3.2-3B-Instruct-q4f16_1-MLC", nome: "Llama 3.2 3B", peso: "circa 2,3 GB", licenza: "Llama 3.2 Community License", nota: "più preciso, serve più memoria" },
  { id: "Phi-3.5-mini-instruct-q4f16_1-MLC", nome: "Phi-3.5 mini", peso: "circa 3,7 GB", licenza: "MIT", nota: "il più capace: meglio su computer o tablet" },
];

let webllm = null;
const caricaWebllm = () => (webllm ||= import(WEBLLM));

// Il motore resta aperto finché si usa lo stesso modello.
let motore = null;
let modelloAperto = null;

export async function supportoWebGPU() {
  if (!("gpu" in navigator)) return { ok: false, motivo: "Questo browser non supporta WebGPU: serve Chrome o Edge aggiornati (su Android, Windows, Mac) oppure Safari recente." };
  try {
    const adattatore = await navigator.gpu.requestAdapter();
    if (!adattatore) return { ok: false, motivo: "Il dispositivo non mette a disposizione la scheda grafica per WebGPU." };
    return { ok: true };
  } catch {
    return { ok: false, motivo: "Il dispositivo non mette a disposizione la scheda grafica per WebGPU." };
  }
}

export async function modelloPresente(id) {
  try { return await (await caricaWebllm()).hasModelInCache(id); } catch { return false; }
}

export async function spazioLibero() {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return quota - usage;
  } catch {
    return null;
  }
}

async function apriMotore(id, avanzamento) {
  if (motore && modelloAperto === id) return motore;
  if (motore) { await motore.unload().catch(() => {}); motore = null; }
  const m = await caricaWebllm();
  // chiede al browser di non cancellare il modello quando manca spazio
  navigator.storage?.persist?.().catch(() => {});
  const lavoratore = new Worker(new URL("./llm-worker.js", import.meta.url), { type: "module" });
  motore = await m.CreateWebWorkerMLCEngine(lavoratore, id, {
    initProgressCallback: (p) => avanzamento?.(p.progress ?? 0, p.text || ""),
  }, { context_window_size: CONTESTO });
  modelloAperto = id;
  return motore;
}

// Scarica il modello (o lo apre, se è già nel dispositivo).
export async function scaricaModello(id, avanzamento) {
  const sup = await supportoWebGPU();
  if (!sup.ok) throw new Error(sup.motivo);
  try {
    await apriMotore(id, avanzamento);
  } catch (errore) {
    motore = null;
    modelloAperto = null;
    throw new Error(/memory|OOM|allocate/i.test(String(errore?.message)) ? "Il dispositivo non ha abbastanza memoria per questo modello: provane uno più leggero." : "Download non riuscito: controlla la connessione e lo spazio libero, poi riprova.");
  }
}

export async function eliminaModello(id) {
  if (modelloAperto === id && motore) { await motore.unload().catch(() => {}); motore = null; modelloAperto = null; }
  await (await caricaWebllm()).deleteModelAllInfoInCache(id);
}

// Aggiorna il messaggio d'attesa visibile, per i calcoli lunghi.
function attesa(testo) {
  const el = [...document.querySelectorAll(".attesa")].pop();
  if (!el) return;
  const rotella = el.querySelector(".rotella");
  el.textContent = " " + testo;
  if (rotella) el.prepend(rotella);
}

// ---------- Dal materiale al testo ----------

let ocr = null;
async function leggiImmagine(sorgente) {
  if (!ocr) {
    const t = await import(TESSERACT);
    ocr = (t.default || t).createWorker("ita");
  }
  const { data } = await (await ocr).recognize(sorgente);
  return data.text.trim();
}

async function pdfInTesto(base64) {
  const m = await import(PDFJS);
  m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await m.getDocument({ data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) }).promise;
  const pagine = [];
  for (let n = 1; n <= Math.min(doc.numPages, PAGINE_PDF_MAX); n++) {
    const pagina = await doc.getPage(n);
    let testo = (await pagina.getTextContent()).items.map((i) => i.str + (i.hasEOL ? "\n" : "")).join("").trim();
    if (testo.length < 40) {
      attesa(`Leggo la pagina ${n} del PDF…`);
      const vista = pagina.getViewport({ scale: 1600 / pagina.getViewport({ scale: 1 }).width });
      const tela = document.createElement("canvas");
      tela.width = vista.width;
      tela.height = vista.height;
      await pagina.render({ canvasContext: tela.getContext("2d"), viewport: vista, canvas: tela }).promise;
      testo = await leggiImmagine(tela);
    }
    pagine.push(`[Pagina ${n}]\n${testo}`);
  }
  return pagine.join("\n\n");
}

async function contenutoInTesto(content) {
  const parti = [];
  let foto = 0;
  for (const b of content) {
    if (b.type === "text") parti.push(b.text);
    else if (b.type === "image") {
      foto++;
      attesa(`Leggo il testo della foto ${foto}…`);
      parti.push(`[Testo letto dalla foto ${foto}]\n${await leggiImmagine(`data:${b.source.media_type};base64,${b.source.data}`)}`);
    } else if (b.type === "document") {
      attesa("Leggo il PDF…");
      parti.push(await pdfInTesto(b.source.data));
    }
  }
  let testo = parti.join("\n\n");
  if (testo.length > MAX_CARATTERI) testo = testo.slice(0, MAX_CARATTERI) + "\n[Il materiale continua: è stato tagliato perché troppo lungo per il modello sul dispositivo.]";
  return testo;
}

// Risposta del modello sul dispositivo, come testo JSON.
export async function chiediLocale(id, system, content, schema) {
  const sup = await supportoWebGPU();
  if (!sup.ok) throw new Error(sup.motivo);
  if (!(await modelloPresente(id))) throw new Error("Il modello non è ancora scaricato nel dispositivo: scaricalo in Opzioni.");
  const testo = await contenutoInTesto(content);
  attesa("Apro il modello sul dispositivo…");
  const e = await apriMotore(id, (p) => attesa(`Apro il modello sul dispositivo… ${Math.round(p * 100)}%`));
  attesa("Il modello sta scrivendo: sul dispositivo può volerci qualche minuto…");
  const flusso = await e.chat.completions.create({
    stream: true,
    max_tokens: MAX_RISPOSTA,
    messages: [
      { role: "system", content: `${system}\n\nRispondi solo con un oggetto JSON valido.` },
      { role: "user", content: testo },
    ],
    response_format: { type: "json_object", schema: JSON.stringify(schema) },
  });
  let uscita = "";
  let fine = "";
  for await (const pezzo of flusso) {
    uscita += pezzo.choices[0]?.delta?.content || "";
    fine = pezzo.choices[0]?.finish_reason || fine;
    attesa(`Il modello sta scrivendo… ${uscita.split(/\s+/).length} parole`);
  }
  if (fine === "length") throw new Error("La risposta non è stata completata: il modello sul dispositivo ha un limite di lunghezza. Prova con meno pagine.");
  return uscita;
}
