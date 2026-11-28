// Libri in PDF: scolastici o di lettura. Il file resta nel telefono; si sceglie
// un capitolo o un gruppo di pagine da leggere e ascoltare, oppure da
// trasformare in ripasso come una lezione.
import * as db from "./store.js";
import { creaLezione } from "./ai.js";
import { salvaImmagine, eliminaImmagini, leggiBlob } from "./immagini.js";
import { mostraLettore } from "./lettore.js";

const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/build/pdf.min.mjs";
const WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/build/pdf.worker.min.mjs";
const PDFLIB = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";
const MAX_MB = 150;
const MAX_PAGINE_TESTO = 40;
const MAX_PAGINE_IMMAGINE = 20;

function esc(t) {
  return String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
const avviso = (t, tipo = "errore") => `<div class="avviso ${tipo}" role="status">${esc(t)}</div>`;
const attesa = (t) => `<div class="attesa"><span class="rotella"></span> ${esc(t)}</div>`;

let pdfjsPromessa = null;
function pdfjs() {
  pdfjsPromessa ||= import(PDFJS).then((m) => { m.GlobalWorkerOptions.workerSrc = WORKER; return m; });
  return pdfjsPromessa;
}

// I documenti aperti restano in memoria finché si resta nell'app.
const aperti = new Map();
async function apriPdf(b) {
  if (aperti.has(b.id)) return aperti.get(b.id);
  const blob = await leggiBlob(b.pdfId);
  if (!blob) throw new Error("Il file del libro non è più nel telefono: eliminalo e caricalo di nuovo.");
  const m = await pdfjs();
  const doc = await m.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  aperti.set(b.id, doc);
  return doc;
}

async function capitoli(doc) {
  const indice = await doc.getOutline().catch(() => null);
  if (!indice) return [];
  const fuori = [];
  for (const voce of indice.slice(0, 80)) {
    try {
      const dest = typeof voce.dest === "string" ? await doc.getDestination(voce.dest) : voce.dest;
      if (!dest) continue;
      const pagina = (await doc.getPageIndex(dest[0])) + 1;
      fuori.push({ titolo: voce.title.trim().slice(0, 120), pagina });
    } catch {}
  }
  return fuori.sort((a, b) => a.pagina - b.pagina);
}

// Testo di una pagina, ricomposto in paragrafi.
async function testoPagina(doc, n) {
  const pagina = await doc.getPage(n);
  const { items } = await pagina.getTextContent();
  const righe = [""];
  for (const it of items) {
    righe[righe.length - 1] += it.str;
    if (it.hasEOL) righe.push("");
  }
  const pulite = righe.map((r) => r.replace(/\s+/g, " ").trim()).filter(Boolean);
  const lunga = Math.max(...pulite.map((r) => r.length), 1);
  const paragrafi = [];
  let corrente = "";
  pulite.forEach((r, i) => {
    if (corrente.endsWith("-") && /^[a-zàèéìòù]/.test(r)) corrente = corrente.slice(0, -1) + r;
    else corrente = corrente ? `${corrente} ${r}` : r;
    const fineFrase = /[.!?:»"”…]$/.test(r);
    const prossima = pulite[i + 1] || "";
    // una riga corta senza punto seguita da una maiuscola è un titolo
    const titolo = !fineFrase && r.length < lunga * 0.6 && /^[A-ZÀÈÉÌÒÙ«"“]/.test(prossima);
    if ((fineFrase && r.length < lunga * 0.8) || titolo || i === pulite.length - 1) { paragrafi.push(corrente); corrente = ""; }
  });
  return paragrafi;
}

async function immaginePagina(doc, n, larghezza = 900) {
  const pagina = await doc.getPage(n);
  const base = pagina.getViewport({ scale: 1 });
  const vista = pagina.getViewport({ scale: larghezza / base.width });
  const tela = document.createElement("canvas");
  tela.width = vista.width;
  tela.height = vista.height;
  await pagina.render({ canvasContext: tela.getContext("2d"), viewport: vista, canvas: tela }).promise;
  return tela;
}

function intervallo(b, da, a) {
  da = Math.max(1, Math.min(b.pagine, Number(da) || 1));
  a = Math.max(da, Math.min(b.pagine, Number(a) || da));
  return [da, a];
}

// ---------- Pagine ----------

export function paginaLibri(radice, profilo, id, parte) {
  if (id) {
    const b = db.libro(id);
    if (!b) { location.hash = "#/libri"; return; }
    if (parte && /^\d+-\d+$/.test(parte)) return paginaLettura(radice, b, ...parte.split("-").map(Number));
    return paginaLibro(radice, profilo, b);
  }
  const libri = db.libriDi(profilo.id);
  radice.innerHTML = `
    <a class="indietro" href="#/">← Lezioni</a>
    <h1>Libri in PDF</h1>
    <p>Carica un libro in PDF, di scuola o da leggere. Scegli un capitolo o alcune pagine: le puoi ascoltare con il righello oppure trasformare in ripasso, con riassunto, mappa e verifica.</p>
    <section class="carta">
      <h2>Aggiungi un libro</h2>
      <form id="nuovo-libro" class="modulo">
        <label class="pulsante">📎 Scegli il PDF<input type="file" name="file" accept="application/pdf,.pdf" hidden></label>
        <div id="info-libro"></div>
      </form>
    </section>
    <h2>I tuoi libri</h2>
    ${libri.length ? `<ul class="elenco">${libri.map((b) => `
      <li><a href="#/libri/${b.id}">
        <span class="materia">${b.genere === "narrativa" ? "Lettura" : "Studio"}</span>
        <strong>📖 ${esc(b.titolo)}</strong>
        <small>${b.autore ? esc(b.autore) + " · " : ""}${b.pagine} pagine · ${b.letture.length ? `${b.letture.length} ${b.letture.length === 1 ? "parte studiata" : "parti studiate"}` : "da cominciare"}</small>
      </a></li>`).join("")}</ul>` : `<p class="vuoto">Nessun libro caricato.</p>`}`;
  const form = radice.querySelector("#nuovo-libro");
  const info = radice.querySelector("#info-libro");
  form.file.addEventListener("change", async () => {
    const file = form.file.files[0];
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) { info.innerHTML = avviso(`Il file supera i ${MAX_MB} MB.`); return; }
    info.innerHTML = attesa("Apro il libro…");
    try {
      const m = await pdfjs();
      const doc = await m.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      const meta = await doc.getMetadata().catch(() => ({}));
      const titolo = (meta.info?.Title || file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ")).trim();
      const capi = await capitoli(doc);
      info.innerHTML = `
        <p><strong>${doc.numPages} pagine</strong>${capi.length ? `, ${capi.length} capitoli trovati nell'indice` : ""}.</p>
        <label>Titolo <input name="titolo" required maxlength="120" value="${esc(titolo)}"></label>
        <label>Autore (facoltativo) <input name="autore" maxlength="80" value="${esc(meta.info?.Author || "")}"></label>
        <label>Che libro è?
          <select name="genere">
            <option value="studio">Libro di studio (scuola, manuale, saggio)</option>
            <option value="narrativa">Libro da leggere (romanzo, racconti, fiabe)</option>
          </select>
        </label>
        <button class="primario">Aggiungi il libro</button>`;
      form.onsubmit = async (e) => {
        e.preventDefault();
        info.querySelector("button").disabled = true;
        const pdfId = await salvaImmagine(file);
        const b = db.aggiungiLibro(profilo.id, { titolo: form.titolo.value.trim(), autore: form.autore.value.trim(), genere: form.genere.value, pagine: doc.numPages, pdfId, capitoli: capi });
        aperti.set(b.id, doc);
        location.hash = `#/libri/${b.id}`;
      };
    } catch {
      info.innerHTML = avviso("Non riesco ad aprire questo PDF. Se è protetto da password, va sbloccato prima.");
    }
  });
}

function paginaLibro(radice, profilo, b) {
  const lezioni = b.letture.map((x) => ({ ...x, l: db.lezione(x.lezioneId) })).filter((x) => x.l);
  const daIniziale = Math.min(b.segno, b.pagine);
  radice.innerHTML = `
    <a class="indietro" href="#/libri">← Libri</a>
    <header class="intestazione">
      <span class="materia">${b.genere === "narrativa" ? "Lettura" : "Studio"}</span>
      <h1>📖 ${esc(b.titolo)}</h1>
      <small>${b.autore ? esc(b.autore) + " · " : ""}${b.pagine} pagine</small>
    </header>
    <section class="carta">
      <h2>Che cosa leggi oggi?</h2>
      ${b.capitoli?.length ? `<label>Capitolo
        <select id="capitolo"><option value="">Scegli dall'indice…</option>${b.capitoli.map((c, i) => `<option value="${i}">${esc(c.titolo)} (pag. ${c.pagina})</option>`).join("")}</select></label>` : ""}
      <div class="intervallo">
        <label>Da pagina <input id="da" type="number" inputmode="numeric" min="1" max="${b.pagine}" value="${daIniziale}"></label>
        <label>A pagina <input id="a" type="number" inputmode="numeric" min="1" max="${b.pagine}" value="${Math.min(b.pagine, daIniziale + 9)}"></label>
      </div>
      <div class="azioni">
        <button type="button" class="pulsante" id="leggi">📖 Leggi e ascolta</button>
        <button type="button" class="primario" id="ripasso">🧠 Prepara il ripasso</button>
      </div>
      <p class="suggerimento">Per il ripasso al massimo ${MAX_PAGINE_TESTO} pagine alla volta (${MAX_PAGINE_IMMAGINE} se il PDF è fatto di pagine fotografate).</p>
      <div id="esito-libro"></div>
    </section>
    ${lezioni.length ? `<h2>Parti già studiate</h2><ul class="elenco">${lezioni.map((x) => `
      <li><a href="#/lezione/${x.l.id}"><span class="materia">pagine ${x.da}–${x.a}</span><strong>${esc(x.l.titolo)}</strong><small>${new Date(x.data + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" })}</small></a></li>`).join("")}</ul>` : ""}
    <button type="button" class="testo pericolo" id="elimina-libro">Elimina il libro dal telefono</button>`;
  const da = radice.querySelector("#da"), a = radice.querySelector("#a");
  const esito = radice.querySelector("#esito-libro");
  radice.querySelector("#capitolo")?.addEventListener("change", (e) => {
    const i = e.target.value;
    if (i === "") return;
    const c = b.capitoli[+i];
    const dopo = b.capitoli.find((x) => x.pagina > c.pagina);
    da.value = c.pagina;
    a.value = dopo ? Math.max(c.pagina, dopo.pagina - 1) : b.pagine;
  });
  radice.querySelector("#leggi").addEventListener("click", () => {
    const [x, y] = intervallo(b, da.value, a.value);
    location.hash = `#/libri/${b.id}/${x}-${y}`;
  });
  radice.querySelector("#elimina-libro").addEventListener("click", async () => {
    if (!confirm("Eliminare il libro dal telefono? Le lezioni già preparate restano.")) return;
    await eliminaImmagini([b.pdfId]);
    aperti.delete(b.id);
    db.eliminaLibro(b.id);
    location.hash = "#/libri";
  });
  radice.querySelector("#ripasso").addEventListener("click", async (e) => {
    if (!db.chiaveApi()) { esito.innerHTML = avviso("Per il ripasso serve la chiave di accesso in Opzioni.", "info"); return; }
    const [x, y] = intervallo(b, da.value, a.value);
    const pulsante = e.target;
    pulsante.disabled = true;
    try {
      esito.innerHTML = attesa("Leggo le pagine…");
      const doc = await apriPdf(b);
      const pagine = [];
      for (let n = x; n <= Math.min(y, x + MAX_PAGINE_TESTO - 1); n++) pagine.push({ n, testo: (await testoPagina(doc, n)).join("\n") });
      const caratteri = pagine.reduce((t, p) => t + p.testo.length, 0);
      let allegati;
      // Poco testo vuol dire pagine fotografate: si manda il PDF di quelle pagine.
      if (caratteri < pagine.length * 150) {
        if (y - x + 1 > MAX_PAGINE_IMMAGINE) throw new Error(`Questo libro è fatto di pagine fotografate: scegli al massimo ${MAX_PAGINE_IMMAGINE} pagine.`);
        esito.innerHTML = attesa("Preparo le pagine fotografate…");
        const { PDFDocument } = await import(PDFLIB);
        const origine = await PDFDocument.load(await (await leggiBlob(b.pdfId)).arrayBuffer(), { ignoreEncryption: true });
        const nuovo = await PDFDocument.create();
        const copiate = await nuovo.copyPages(origine, Array.from({ length: y - x + 1 }, (_, i) => x - 1 + i));
        copiate.forEach((p) => nuovo.addPage(p));
        const dati = await nuovo.saveAsBase64();
        if (dati.length > 20 * 1024 * 1024 * 1.37) throw new Error("Queste pagine pesano troppo: scegline meno.");
        allegati = [{ tipo: "pdf", dati }];
      } else {
        if (y - x + 1 > MAX_PAGINE_TESTO) throw new Error(`Scegli al massimo ${MAX_PAGINE_TESTO} pagine alla volta.`);
        allegati = [{ tipo: "testo", dati: pagine.map((p) => `[Pagina ${p.n}]\n${p.testo}`).join("\n\n") }];
      }
      esito.innerHTML = attesa("Preparo il ripasso. Ci vuole circa un minuto.");
      const contenuto = await creaLezione(db.chiaveApi(), db.modello(), allegati, profilo.classe, b.genere === "narrativa" ? "Lettura" : "",
        { titolo: b.titolo, autore: b.autore, genere: b.genere, pagine: `${x}–${y}` });
      if (!contenuto.leggibile) throw new Error(contenuto.avviso || "Non riesco a leggere queste pagine.");
      const l = db.aggiungiLezione(profilo.id, { ...contenuto, libroId: b.id, pagineLibro: `${x}–${y}` });
      b.letture.unshift({ da: x, a: y, lezioneId: l.id, data: db.oggi() });
      b.segno = Math.min(b.pagine, y + 1);
      db.salva();
      location.hash = `#/lezione/${l.id}`;
    } catch (errore) {
      esito.innerHTML = avviso(errore.message || "Non sono riuscito a preparare il ripasso.");
      pulsante.disabled = false;
    }
  });
}

async function paginaLettura(radice, b, da, a) {
  [da, a] = intervallo(b, da, a);
  const n = a - da + 1;
  radice.innerHTML = `
    <a class="indietro" href="#/libri/${b.id}">← ${esc(b.titolo)}</a>
    <h1>Pagine ${da}–${a}</h1>
    <article class="lettura-libro">${attesa("Apro le pagine…")}</article>
    <div class="azioni navigazione-libro">
      ${da > 1 ? `<a class="pulsante" href="#/libri/${b.id}/${Math.max(1, da - n)}-${da - 1}">← Pagine prima</a>` : ""}
      ${a < b.pagine ? `<a class="pulsante" href="#/libri/${b.id}/${a + 1}-${Math.min(b.pagine, a + n)}">Pagine dopo →</a>` : ""}
    </div>`;
  const art = radice.querySelector(".lettura-libro");
  try {
    const doc = await apriPdf(b);
    art.innerHTML = "";
    for (let p = da; p <= Math.min(a, da + 29); p++) {
      const sez = document.createElement("section");
      sez.className = "pagina-libro";
      sez.innerHTML = `<h2 class="numero-pagina">Pagina ${p}</h2>`;
      const paragrafi = await testoPagina(doc, p);
      if (paragrafi.join("").length > 40) {
        sez.insertAdjacentHTML("beforeend", paragrafi.map((t) => `<p>${esc(t)}</p>`).join(""));
      } else {
        const tela = await immaginePagina(doc, p, Math.min(900, art.clientWidth * 2 || 900));
        tela.className = "pagina-immagine";
        tela.setAttribute("role", "img");
        tela.setAttribute("aria-label", `Pagina ${p}`);
        sez.insertAdjacentHTML("beforeend", `<p class="suggerimento">Questa pagina è un'immagine: si può guardare ma non ascoltare.</p>`);
        sez.append(tela);
      }
      art.append(sez);
    }
    if (a - da > 29) art.insertAdjacentHTML("beforeend", `<p class="suggerimento">Si leggono al massimo 30 pagine alla volta.</p>`);
    b.segno = Math.min(b.pagine, a + 1);
    db.salva();
    mostraLettore(radice);
  } catch (errore) {
    art.innerHTML = avviso(errore.message || "Non riesco ad aprire il libro.");
  }
}
