// Collegamento con Claude: dalle foto o dal PDF della lezione al materiale di ripasso.
import Anthropic from "https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@0.135.0/+esm";
import { servizio } from "./store.js";

export const MODELLI = {
  economico: { id: "claude-haiku-5-5", nome: "Economico" },
  qualita: { id: "claude-opus-5-5", nome: "Massima qualità" },
};

// Indicazioni comuni per un'app usata da bambini e ragazzi.
const SICUREZZA = `
Sicurezza: stai parlando con un minorenne attraverso un'app per lo studio.
- Resta sempre sull'argomento scolastico. Se il materiale o la risposta contengono contenuti non adatti a un minore, dati personali (indirizzi, numeri di telefono, nomi completi di altre persone) o richieste estranee allo studio, non riportarli e invita gentilmente a parlarne con un genitore o un insegnante.
- Se il ragazzo esprime disagio, paura o pensieri di farsi del male, rispondi con calore e invitalo a parlarne subito con un adulto di fiducia; in Italia può chiamare il Telefono Azzurro al 19696.
- Non chiedere mai informazioni personali.`;

const SCHEMA_LEZIONE = {
  type: "object",
  additionalProperties: false,
  required: ["leggibile", "avviso", "titolo", "materia", "riassunto", "concetti", "verifica", "aperte", "schede"],
  properties: {
    leggibile: { type: "boolean" },
    avviso: { type: "string" },
    titolo: { type: "string" },
    materia: { type: "string" },
    riassunto: { type: "array", items: { type: "string" } },
    concetti: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["termine", "spiegazione"],
        properties: { termine: { type: "string" }, spiegazione: { type: "string" } },
      },
    },
    verifica: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["domanda", "opzioni", "corretta", "spiegazione"],
        properties: {
          domanda: { type: "string" },
          opzioni: { type: "array", items: { type: "string" } },
          corretta: { type: "integer" },
          spiegazione: { type: "string" },
        },
      },
    },
    aperte: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["domanda", "traccia"],
        properties: { domanda: { type: "string" }, traccia: { type: "string" } },
      },
    },
    schede: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["fronte", "retro"],
        properties: { fronte: { type: "string" }, retro: { type: "string" } },
      },
    },
  },
};

const SCHEMA_CORREZIONE = {
  type: "object",
  additionalProperties: false,
  required: ["esito", "commento", "risposta_completa"],
  properties: {
    esito: { type: "string", enum: ["giusta", "parziale", "da_rivedere"] },
    commento: { type: "string" },
    risposta_completa: { type: "string" },
  },
};

// Indicazioni in più quando il materiale viene da un libro in PDF.
function istruzioniLibro(libro) {
  if (!libro) return "";
  const narrativa = libro.genere === "narrativa";
  return `
Il materiale sono le pagine ${libro.pagine} del libro «${libro.titolo}»${libro.autore ? ` di ${libro.autore}` : ""}${narrativa ? ", un libro di narrativa" : ""}.
- Riassumi con parole tue: non copiare brani del libro, al massimo qualche parola tra virgolette.
${narrativa ? `- "titolo": il capitolo o la parte letta, per esempio «Capitolo 3: la fuga».
- "riassunto": che cosa succede, nell'ordine dei fatti, da 3 a 6 paragrafi brevi.
- "concetti": personaggi (chi sono, come sono), luoghi, tempo della storia e parole difficili con il loro significato.
- "verifica" e "aperte": domande di comprensione su fatti, personaggi, motivi delle azioni e sentimenti, senza inventare nulla.
- "materia": "Lettura".` : `- "titolo": l'argomento delle pagine lette.`}`;
}

function istruzioniLezione(classe, materia, libro) {
  return `Sei un insegnante paziente che aiuta un ragazzo di ${classe} a ripassare.
Ricevi le foto o il PDF di una lezione (pagine di libro, quaderno, appunti o schede)${materia ? ` di ${materia}` : ""}.

Regole:
- Usa solo quello che c'è nel materiale ricevuto. Non aggiungere argomenti, date o dati che non compaiono.
- Se il materiale non si legge o non contiene una lezione, metti "leggibile" a false, spiega il motivo in "avviso" e lascia vuoti gli elenchi.
- Se il PDF è lungo, concentrati sull'argomento principale e dillo in "avviso".
- Se una parte è poco leggibile, segnalalo in "avviso"; altrimenti lascia "avviso" vuoto.
- Scrivi in italiano semplice, adatto a ${classe}: frasi brevi, parole chiare, tono incoraggiante.
- Niente trattini come segno di pausa: usa virgole o due punti.
- "riassunto": da 3 a 6 paragrafi brevi che spiegano la lezione nell'ordine giusto.
- "concetti": da 4 a 10 parole chiave con una spiegazione di una o due frasi.
- "verifica": da 6 a 10 domande a scelta multipla con 4 opzioni ciascuna; "corretta" è la posizione della risposta giusta, contando da 0; varia la posizione; "spiegazione" dice perché è giusta.
- "aperte": da 3 a 5 domande a cui rispondere con parole proprie; "traccia" è la risposta attesa in breve.
- "schede": da 6 a 15 schede da ripetere, con una domanda o un termine sul fronte e la risposta breve sul retro.
- "materia": la materia scolastica della lezione, con l'iniziale maiuscola.
${istruzioniLibro(libro)}
${SICUREZZA}`;
}

function istruzioniCorrezione(classe) {
  return `Sei un insegnante gentile che corregge la risposta di un ragazzo di ${classe}.
Valuta il contenuto, non l'ortografia. "esito": "giusta" se i punti essenziali ci sono, "parziale" se ne manca qualcuno, "da_rivedere" se la risposta è sbagliata o vuota.
"commento": due o tre frasi incoraggianti che dicono cosa va bene e cosa aggiungere, rivolte direttamente al ragazzo.
"risposta_completa": una risposta modello breve.
Basati solo sulla lezione fornita. Niente trattini come segno di pausa.
${SICUREZZA}`;
}

async function chiedi(chiave, modello, system, content, schema) {
  if (servizio().tipo === "altro") return chiediAltro(servizio(), system, content, schema);
  if (servizio().tipo === "locale") {
    const { chiediLocale } = await import("./locale.js");
    const testo = await chiediLocale(servizio().modelloLocale, system, content, schema);
    try {
      return normalizza(leggiJson(testo), schema);
    } catch {
      throw new Error("Il modello sul dispositivo non ha risposto nel formato richiesto. Riprova, oppure scegli un modello più capace in Opzioni.");
    }
  }
  const client = new Anthropic({ apiKey: chiave, dangerouslyAllowBrowser: true });
  const richiesta = {
    model: (MODELLI[modello] || MODELLI.economico).id,
    max_tokens: 16000,
    output_config: { effort: "medium", format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content }],
  };
  // Il modello di massima qualità può passare a un altro modello se rifiuta la richiesta.
  if (modello === "qualita") Object.assign(richiesta, { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
  let risposta;
  try {
    risposta = await client.beta.messages.create(richiesta);
  } catch (errore) {
    if (errore instanceof Anthropic.AuthenticationError) throw new Error("La chiave di accesso non è valida. Controllala in Opzioni.");
    if (errore instanceof Anthropic.RateLimitError) throw new Error("Troppe richieste in poco tempo. Riprova tra un minuto.");
    if (errore instanceof Anthropic.BadRequestError) throw new Error("Richiesta non accettata: " + errore.message);
    if (errore instanceof Anthropic.APIConnectionError) throw new Error("Connessione assente. Controlla la rete e riprova.");
    if (errore instanceof Anthropic.APIError) throw new Error(`Errore del servizio (${errore.status}). Riprova più tardi.`);
    throw errore;
  }
  if (risposta.stop_reason === "refusal") throw new Error("Il contenuto non può essere elaborato. Prova con altro materiale.");
  if (risposta.stop_reason === "max_tokens") throw new Error("La lezione è troppo lunga: prova con meno pagine alla volta, o con un PDF più breve.");
  const testo = risposta.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(testo);
}

export async function creaLezione(chiave, modello, allegati, classe, materia, libro = null) {
  const content = allegati.map((a) =>
    a.tipo === "pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: a.dati } }
      : a.tipo === "testo"
        ? { type: "text", text: a.dati }
        : { type: "image", source: { type: "base64", media_type: "image/jpeg", data: a.dati } }
  );
  content.push({ type: "text", text: "Prepara il materiale di ripasso per questa lezione." });
  const lezione = await chiedi(chiave, modello, istruzioniLezione(classe, materia, libro), content, SCHEMA_LEZIONE);
  lezione.verifica = lezione.verifica.filter(
    (d) => d.opzioni.length >= 2 && d.corretta >= 0 && d.corretta < d.opzioni.length
  );
  return lezione;
}

export async function correggiRisposta(chiave, modello, classe, lezione, domanda, risposta) {
  const contesto = [
    `Lezione: ${lezione.titolo}`,
    lezione.riassunto.join("\n"),
    `Domanda: ${domanda.domanda}`,
    `Risposta attesa: ${domanda.traccia}`,
    `Risposta del ragazzo: ${risposta}`,
  ].join("\n\n");
  return chiedi(chiave, modello, istruzioniCorrezione(classe), [{ type: "text", text: contesto }], SCHEMA_CORREZIONE);
}

const NODO = {
  type: "object",
  additionalProperties: false,
  required: ["etichetta", "nota", "verbo", "emoji", "ricerca"],
  properties: {
    etichetta: { type: "string" },
    nota: { type: "string" },
    verbo: { type: "string" },
    emoji: { type: "string" },
    ricerca: { type: "string" },
  },
};

const SCHEMA_MAPPA = {
  type: "object",
  additionalProperties: false,
  required: ["titolo", "emoji", "rami"],
  properties: {
    titolo: { type: "string" },
    emoji: { type: "string" },
    rami: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [...NODO.required, "figli"],
        properties: { ...NODO.properties, figli: { type: "array", items: NODO } },
      },
    },
  },
};

function istruzioniMappa(classe) {
  const primaria = /elementare/.test(classe);
  return `Prepari una mappa concettuale per un ragazzo di ${classe} con difficoltà di lettura (DSA).
Usa solo i contenuti della lezione fornita: nessun concetto, data o nome che non ci sia.

Struttura:
- "titolo": il concetto centrale, da 1 a 4 parole.
- "rami": ${primaria ? "3 o 4" : "da 4 a 6"} rami principali (cause, fatti, conseguenze, protagonisti, luoghi, date e simili).
- Per ogni ramo da 2 a ${primaria ? "3" : "5"} "figli". Non andare oltre questi livelli.
- "etichetta": da 1 a 3 parole, con il termine esatto della lezione. Date e numeri in cifre.
- "nota": al massimo 3 parole, oppure vuota se l'etichetta basta${primaria ? "; per le elementari lasciala vuota" : ""}.
- "verbo": il verbo breve sulla freccia che arriva al nodo ("causa", "comprende", "si trova in", "porta a").
- "emoji": una sola emoji chiara che rappresenti il concetto; la stessa emoji non si ripete per concetti diversi.
- "ricerca": per i concetti concreti (luoghi, persone, animali, oggetti, fenomeni) il nome della voce di Wikipedia in italiano più adatta a trovare un'immagine, per esempio "Vesuvio" o "Giulio Cesare"; per i concetti astratti lascialo vuoto.
- L'emoji del titolo va in "emoji" della radice.
Ortografia italiana corretta, niente trattini come segno di pausa.
${SICUREZZA}`;
}

export async function creaMappa(chiave, modello, classe, lezione) {
  const testo = [
    `Titolo: ${lezione.titolo}`,
    `Materia: ${lezione.materia}`,
    "Riassunto:",
    ...lezione.riassunto,
    "Parole chiave:",
    ...lezione.concetti.map((c) => `${c.termine}: ${c.spiegazione}`),
  ].join("\n");
  return chiedi(chiave, modello, istruzioniMappa(classe), [{ type: "text", text: testo }], SCHEMA_MAPPA);
}

// ---------- Matematica ----------

const REGOLE_LATEX = `Scrivi le formule in LaTeX semplice: \\frac{a}{b} per le frazioni, ^{n} per le potenze, \\sqrt{} per le radici, \\times per la moltiplicazione, : per la divisione, \\left( \\right) per le parentesi, {,} come virgola decimale (per esempio 3{,}5).`;

const SCHEMA_ESERCIZIO = {
  type: "object",
  additionalProperties: false,
  required: ["leggibile", "avviso", "esercizi"],
  properties: {
    leggibile: { type: "boolean" },
    avviso: { type: "string" },
    esercizi: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["consegna", "formula"],
        properties: { consegna: { type: "string" }, formula: { type: "string" } },
      },
    },
  },
};

export async function trascriviEsercizio(chiave, modello, allegati, classe) {
  const content = allegati.map((a) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: a } }));
  content.push({ type: "text", text: "Trascrivi gli esercizi di matematica di queste foto." });
  return chiedi(chiave, modello, `Trascrivi esercizi di matematica dalle foto per un ragazzo di ${classe}.
- Copia esattamente consegna e testo di ogni esercizio, senza risolverli e senza aggiungere passaggi.
- "consegna": il testo in parole (per esempio "Calcola il valore dell'espressione"), anche vuoto.
- "formula": l'espressione, l'equazione o i numeri da cui partire. ${REGOLE_LATEX}
- Se le foto non si leggono o non contengono esercizi di matematica, metti "leggibile" a false e spiega in "avviso".
- Se una parte è incerta, segnalalo in "avviso".
${SICUREZZA}`, content, SCHEMA_ESERCIZIO);
}

const SCHEMA_CONTROLLO = {
  type: "object",
  additionalProperties: false,
  required: ["esito", "spiegazione", "suggerimento"],
  properties: {
    esito: { type: "string", enum: ["corretto", "errore", "incompleto"] },
    spiegazione: { type: "string" },
    suggerimento: { type: "string" },
  },
};

export async function controllaPassaggio(chiave, modello, classe, consegna, precedente, attuale) {
  const testo = [
    consegna ? `Consegna: ${consegna}` : "",
    `Riga precedente: ${precedente || "(nessuna)"}`,
    `Riga scritta dal ragazzo: ${attuale}`,
  ].filter(Boolean).join("\n");
  return chiedi(chiave, modello, `Sei un insegnante di matematica paziente. Un ragazzo di ${classe} risolve un esercizio un passaggio alla volta.
Controlla se la riga scritta deriva correttamente dalla riga precedente.
- "esito": "corretto" se il passaggio è giusto, "errore" se c'è uno sbaglio, "incompleto" se la riga non è finita o non si capisce.
- "spiegazione": una o due frasi semplici, rivolte al ragazzo. Se c'è un errore, di' dove si trova (quale parte, quale operazione) senza scrivere il risultato giusto.
- "suggerimento": un consiglio per il prossimo passaggio (per esempio quale operazione fare prima e perché), senza mai scrivere il risultato finale né il passaggio completo.
- Le formule sono in LaTeX: nelle risposte scrivile in parole o con simboli semplici, non in LaTeX.
- Tono incoraggiante. Niente trattini come segno di pausa.
${SICUREZZA}`, [{ type: "text", text: testo }], SCHEMA_CONTROLLO);
}

// ---------- Altro servizio compatibile con il formato di OpenAI ----------

const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/build/pdf.min.mjs";
const PDFJS_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/build/pdf.worker.min.mjs";
const PAGINE_PDF_MAX = 20;

// Non tutti i servizi leggono i PDF: le pagine diventano immagini.
async function pdfInImmagini(base64) {
  const m = await import(PDFJS);
  m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const dati = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const doc = await m.getDocument({ data: dati }).promise;
  const immagini = [];
  for (let n = 1; n <= Math.min(doc.numPages, PAGINE_PDF_MAX); n++) {
    const pagina = await doc.getPage(n);
    const vista = pagina.getViewport({ scale: 1200 / pagina.getViewport({ scale: 1 }).width });
    const tela = document.createElement("canvas");
    tela.width = vista.width;
    tela.height = vista.height;
    await pagina.render({ canvasContext: tela.getContext("2d"), viewport: vista, canvas: tela }).promise;
    immagini.push(tela.toDataURL("image/jpeg", 0.85));
  }
  return immagini;
}

async function contenutoOpenAI(content) {
  const fuori = [];
  for (const b of content) {
    if (b.type === "text") fuori.push({ type: "text", text: b.text });
    else if (b.type === "image") fuori.push({ type: "image_url", image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } });
    else if (b.type === "document") for (const url of await pdfInImmagini(b.source.data)) fuori.push({ type: "image_url", image_url: { url } });
  }
  return fuori;
}

// Completa i campi mancanti: alcuni modelli non rispettano lo schema alla lettera.
function normalizza(valore, schema) {
  if (schema.type === "object") {
    const o = valore && typeof valore === "object" && !Array.isArray(valore) ? valore : {};
    return Object.fromEntries(Object.entries(schema.properties).map(([k, s]) => [k, normalizza(o[k], s)]));
  }
  if (schema.type === "array") return Array.isArray(valore) ? valore.map((v) => normalizza(v, schema.items)) : [];
  if (schema.type === "boolean") return typeof valore === "boolean" ? valore : valore !== "false" && Boolean(valore ?? true);
  if (schema.type === "integer") return Number.isFinite(+valore) ? Math.round(+valore) : 0;
  if (schema.enum) return schema.enum.includes(valore) ? valore : schema.enum[schema.enum.length - 1];
  return valore == null ? "" : String(valore);
}

function leggiJson(testo) {
  const pulito = testo.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  const inizio = pulito.indexOf("{"), fine = pulito.lastIndexOf("}");
  return JSON.parse(pulito.slice(inizio, fine + 1));
}

async function postaChat(s, corpo) {
  let r;
  try {
    r = await fetch(`${s.base.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(s.chiave ? { Authorization: `Bearer ${s.chiave}` } : {}) },
      body: JSON.stringify(corpo),
    });
  } catch {
    throw new Error("Il servizio non risponde: controlla la connessione e l'indirizzo in Opzioni. Alcuni servizi non accettano richieste da una pagina web.");
  }
  const testo = await r.text();
  if (r.ok) return JSON.parse(testo);
  if (/api[ _-]?key|unauthori[sz]ed|invalid.{0,20}(key|token)/i.test(testo)) throw new Error("La chiave di accesso del servizio non è valida. Controllala in Opzioni.");
  if (r.status === 401 || r.status === 403) throw new Error("La chiave di accesso del servizio non è valida. Controllala in Opzioni.");
  if (r.status === 404) throw new Error("Il servizio non trova il modello o l'indirizzo indicati in Opzioni.");
  if (r.status === 429) throw new Error("Il servizio ha raggiunto un limite di richieste o di credito. Riprova più tardi.");
  const errore = new Error(`Errore del servizio (${r.status}). Riprova più tardi.`);
  errore.stato = r.status;
  errore.dettaglio = testo.slice(0, 500);
  throw errore;
}

async function chiediAltro(s, system, content, schema) {
  const messaggi = [
    { role: "system", content: system },
    { role: "user", content: await contenutoOpenAI(content) },
  ];
  let risposta;
  try {
    risposta = await postaChat(s, { model: s.modello, messages: messaggi, response_format: { type: "json_schema", json_schema: { name: "risposta", schema, strict: true } } });
  } catch (errore) {
    if (errore.stato !== 400) throw errore;
    // Servizio senza schemi: si chiede JSON e si descrive lo schema nelle istruzioni.
    messaggi[0] = { role: "system", content: `${system}\n\nRispondi solo con un oggetto JSON valido che rispetta questo schema, senza altro testo:\n${JSON.stringify(schema)}` };
    try {
      risposta = await postaChat(s, { model: s.modello, messages: messaggi, response_format: { type: "json_object" } });
    } catch (e2) {
      if (e2.stato !== 400) throw e2;
      risposta = await postaChat(s, { model: s.modello, messages: messaggi });
    }
  }
  const scelta = risposta.choices?.[0];
  if (scelta?.finish_reason === "length") throw new Error("La risposta è troppo lunga per il modello scelto: prova con meno pagine.");
  try {
    return normalizza(leggiJson(scelta?.message?.content || ""), schema);
  } catch {
    throw new Error("Il modello scelto non ha risposto nel formato richiesto. Prova di nuovo oppure scegli un modello più capace.");
  }
}

// Elenco dei modelli offerti dal servizio, per le Opzioni.
export async function modelliDisponibili(base, chiave) {
  let r;
  try {
    r = await fetch(`${base.replace(/\/+$/, "")}/models`, { headers: chiave ? { Authorization: `Bearer ${chiave}` } : {} });
  } catch {
    throw new Error("Il servizio non risponde a questo indirizzo dal browser.");
  }
  if (r.status === 401 || r.status === 403) throw new Error("La chiave non è valida per questo servizio.");
  if (!r.ok && /api[ _-]?key/i.test(await r.clone().text())) throw new Error("La chiave non è valida per questo servizio.");
  if (!r.ok) throw new Error(`Il servizio ha risposto con un errore (${r.status}).`);
  const d = await r.json();
  return (d.data || d.models || []).map((m) => m.id || m.name).filter(Boolean).sort();
}

// Prova di collegamento con una richiesta minima.
export async function provaServizio(s) {
  return chiediAltro(s, "Rispondi in italiano.", [{ type: "text", text: "Scrivi solo la parola: pronto" }], {
    type: "object", additionalProperties: false, required: ["parola"], properties: { parola: { type: "string" } },
  });
}
