// Sezione Matematica: quaderno con formule, calcolatrice parlante,
// operazioni in colonna guidate e formulario.
import * as db from "./store.js";
import { trascriviEsercizio, controllaPassaggio } from "./ai.js";
import { prepara } from "./colonna.js";
import { latexInItaliano, parla } from "./leggimate.js";
import { apriAnteprima } from "./esporta.js";

const MATHLIVE = "https://cdn.jsdelivr.net/npm/mathlive@0.111.4/mathlive.min.mjs";
const COLORI = [["#222222", "Nero"], ["#D55E00", "Rosso"], ["#0072B2", "Blu"], ["#009E73", "Verde"]];

function esc(t) {
  return String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
const avviso = (t, tipo = "errore") => `<div class="avviso ${tipo}" role="status">${esc(t)}</div>`;

let mathlive = null;
async function caricaMathLive() {
  if (!mathlive) {
    mathlive = import(MATHLIVE).then((m) => {
      const M = m.MathfieldElement;
      M.fontsDirectory = "https://cdn.jsdelivr.net/npm/mathlive@0.111.4/fonts";
      M.decimalSeparator = ",";
      M.soundsDirectory = null;
      M.keypressSound = null;
      M.plonkSound = null;
      try { M.locale = "it"; } catch {}
      // stile delle formule statiche, usate nella stampa
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "https://cdn.jsdelivr.net/npm/mathlive@0.111.4/mathlive-static.css";
      document.head.append(css);
      return m;
    });
  }
  return mathlive;
}

// ---------- Formulario ----------

export const FORMULARIO = [
  { gruppo: "Figure piane", voci: [
    ["Quadrato: perimetro", "P=4\\times l"], ["Quadrato: area", "A=l^{2}"], ["Quadrato: diagonale", "d=l\\times\\sqrt{2}"],
    ["Rettangolo: perimetro", "P=2\\times\\left(b+h\\right)"], ["Rettangolo: area", "A=b\\times h"],
    ["Triangolo: area", "A=\\left(b\\times h\\right):2"], ["Parallelogramma: area", "A=b\\times h"],
    ["Rombo: area", "A=\\left(D\\times d\\right):2"], ["Trapezio: area", "A=\\left(B+b\\right)\\times h:2"],
    ["Cerchio: circonferenza", "C=2\\times\\pi\\times r"], ["Cerchio: area", "A=\\pi\\times r^{2}"],
    ["Teorema di Pitagora", "i^{2}=c_{1}^{2}+c_{2}^{2}"],
  ] },
  { gruppo: "Solidi", voci: [
    ["Cubo: volume", "V=l^{3}"], ["Parallelepipedo: volume", "V=a\\times b\\times c"],
    ["Cilindro: volume", "V=\\pi\\times r^{2}\\times h"], ["Cono: volume", "V=\\pi\\times r^{2}\\times h:3"],
    ["Sfera: volume", "V=\\frac{4}{3}\\times\\pi\\times r^{3}"], ["Sfera: superficie", "S=4\\times\\pi\\times r^{2}"],
  ] },
  { gruppo: "Potenze", voci: [
    ["Prodotto di potenze con la stessa base", "a^{m}\\times a^{n}=a^{m+n}"],
    ["Quoziente di potenze con la stessa base", "a^{m}:a^{n}=a^{m-n}"],
    ["Potenza di potenza", "\\left(a^{m}\\right)^{n}=a^{m\\times n}"],
    ["Esponente zero (base diversa da zero)", "a^{0}=1"], ["Esponente uno", "a^{1}=a"],
  ] },
  { gruppo: "Frazioni, proporzioni e percentuali", voci: [
    ["Somma di frazioni", "\\frac{a}{b}+\\frac{c}{d}=\\frac{a\\times d+b\\times c}{b\\times d}"],
    ["Prodotto di frazioni", "\\frac{a}{b}\\times\\frac{c}{d}=\\frac{a\\times c}{b\\times d}"],
    ["Divisione di frazioni", "\\frac{a}{b}:\\frac{c}{d}=\\frac{a}{b}\\times\\frac{d}{c}"],
    ["Proporzione: prodotto dei medi e degli estremi", "a:b=c:d\\Rightarrow a\\times d=b\\times c"],
    ["Percentuale di un numero", "p\\%\\text{ di }n=n\\times p:100"],
  ] },
];

async function htmlFormulario(conPulsanti) {
  await caricaMathLive();
  return FORMULARIO.map((g) => `
    <section class="carta">
      <h2>${esc(g.gruppo)}</h2>
      <ul class="formule">${g.voci.map(([nome, f]) => `
        <li>
          <span class="nome-formula">${esc(nome)}</span>
          <math-field read-only class="formula-statica">${esc(f)}</math-field>
          <span class="azioni-formula">
            <button type="button" class="pulsante piccolo" data-leggi="${esc(f)}" data-nome="${esc(nome)}" aria-label="Leggi ${esc(nome)}">🔊</button>
            ${conPulsanti ? `<button type="button" class="pulsante piccolo" data-inserisci="${esc(f)}">＋ Inserisci</button>` : ""}
          </span>
        </li>`).join("")}</ul>
    </section>`).join("");
}

function collegaLettura(el) {
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-leggi]");
    if (b) parla(`${b.dataset.nome ? b.dataset.nome + ". " : ""}${latexInItaliano(b.dataset.leggi)}`);
  });
}

// ---------- Pagine ----------

export async function paginaMatematica(radice, profilo, sotto, id) {
  if (sotto === "quaderno" && id) return paginaQuaderno(radice, profilo, id);
  if (sotto === "calcolatrice") return paginaCalcolatrice(radice);
  if (sotto === "colonna") return paginaColonna(radice);
  if (sotto === "formulario") {
    radice.innerHTML = `<a class="indietro" href="#/matematica">← Matematica</a><h1>Formulario</h1><div id="f"></div>`;
    radice.querySelector("#f").innerHTML = await htmlFormulario(false);
    collegaLettura(radice);
    return;
  }
  const quaderni = db.quaderniDi(profilo.id);
  radice.innerHTML = `
    <h1>Matematica</h1>
    <div class="griglia-mate">
      <a class="riquadro-mate" href="#/matematica/colonna"><span>✏️</span>Operazioni in colonna</a>
      <a class="riquadro-mate" href="#/matematica/calcolatrice"><span>🧮</span>Calcolatrice parlante</a>
      <a class="riquadro-mate" href="#/matematica/formulario"><span>📐</span>Formulario</a>
      <button type="button" class="riquadro-mate" id="nuovo-quaderno"><span>📓</span>Nuovo quaderno</button>
    </div>
    <h2>I tuoi quaderni</h2>
    ${quaderni.length ? `<ul class="elenco">${quaderni.map((q) => `
      <li><a href="#/matematica/quaderno/${q.id}">
        <span class="materia">Matematica</span><strong>${esc(q.titolo)}</strong>
        <small>${new Date(q.data + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" })} · ${q.righe.length} ${q.righe.length === 1 ? "riga" : "righe"}</small>
      </a></li>`).join("")}</ul>` : `<p class="vuoto">Nel quaderno scrivi espressioni, frazioni ed equazioni un passaggio per riga, anche partendo dalla foto dell'esercizio.</p>`}`;
  radice.querySelector("#nuovo-quaderno").addEventListener("click", () => {
    const data = new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long" });
    const q = db.aggiungiQuaderno(profilo.id, `Compiti del ${data}`, [{ tipo: "formula", valore: "" }]);
    location.hash = `#/matematica/quaderno/${q.id}`;
  });
}

// ---------- Quaderno ----------

async function paginaQuaderno(radice, profilo, qid) {
  const q = db.quaderno(qid);
  if (!q) { location.hash = "#/matematica"; return; }
  radice.innerHTML = `<a class="indietro" href="#/matematica">← Matematica</a><div class="attesa"><span class="rotella"></span> Preparo il quaderno…</div>`;
  try {
    await caricaMathLive();
  } catch {
    radice.innerHTML = `<a class="indietro" href="#/matematica">← Matematica</a>${avviso("Per aprire il quaderno la prima volta serve la connessione a internet. Riprova quando sei collegato.")}`;
    return;
  }
  let attiva = null;
  let timer = null;
  const salva = () => { clearTimeout(timer); timer = setTimeout(() => db.salva(), 300); };

  radice.innerHTML = `
    <a class="indietro" href="#/matematica">← Matematica</a>
    <input class="titolo-quaderno" value="${esc(q.titolo)}" aria-label="Titolo del quaderno" maxlength="60">
    <div class="barra-mate" role="toolbar" aria-label="Strumenti di scrittura">
      <button type="button" data-ins="\\frac{#@}{#?}" title="Frazione">a/b</button>
      <button type="button" data-ins="#@^{#?}" title="Potenza">x²</button>
      <button type="button" data-ins="\\sqrt{#@}" title="Radice">√</button>
      <button type="button" data-ins="\\left(#@\\right)" title="Parentesi tonde">( )</button>
      <button type="button" data-ins="\\left\\lbrack#@\\right\\rbrack" title="Parentesi quadre">[ ]</button>
      <button type="button" data-ins="\\left\\lbrace#@\\right\\rbrace" title="Parentesi graffe">{ }</button>
      <button type="button" data-ins="\\times" title="Per">×</button>
      <button type="button" data-ins=":" title="Diviso">:</button>
      <span class="separa"></span>
      <button type="button" data-azione="ricopia" title="Ricopia la riga sotto">⤵ Ricopia</button>
      <button type="button" data-azione="barra" title="Barra la parte selezionata">Barra</button>
      <button type="button" data-azione="riquadra" title="Riquadra la parte selezionata">Riquadra</button>
      ${COLORI.map(([c, n]) => `<button type="button" class="colore" data-colore="${c}" style="--c:${c}" title="Colore ${n}" aria-label="Colore ${n}"></button>`).join("")}
    </div>
    <p class="suggerimento">Scrivi un passaggio per riga. Seleziona una parte già calcolata e tocca Barra, poi Ricopia per riscriverla sotto più semplice.</p>
    <ol class="righe-quaderno"></ol>
    <div class="azioni">
      <button type="button" class="pulsante" data-azione="nuova-formula">＋ Riga di calcolo</button>
      <button type="button" class="pulsante" data-azione="nuovo-testo">＋ Riga di testo</button>
    </div>
    <div class="azioni">
      <button type="button" class="pulsante" data-azione="foto">📷 Esercizio da foto</button>
      <button type="button" class="pulsante" data-azione="formule">📐 Formule</button>
      <button type="button" class="pulsante" data-azione="leggi-tutto">🔊 Leggi tutto</button>
      <button type="button" class="pulsante" data-azione="stampa">📄 PDF e stampa</button>
    </div>
    <div id="esito-quaderno"></div>
    <button type="button" class="testo pericolo" data-azione="elimina-quaderno">Elimina questo quaderno</button>`;

  const lista = radice.querySelector(".righe-quaderno");
  const esitoQ = radice.querySelector("#esito-quaderno");
  radice.querySelector(".titolo-quaderno").addEventListener("input", (e) => { q.titolo = e.target.value; salva(); });

  const disegnaRighe = (fuoco = null) => {
    lista.innerHTML = "";
    q.righe.forEach((r, i) => {
      const li = document.createElement("li");
      li.className = `riga-q riga-${r.tipo}`;
      li.dataset.i = i;
      let campo;
      if (r.tipo === "testo") {
        campo = document.createElement("textarea");
        campo.rows = 2;
        campo.placeholder = "Consegna o appunti";
        campo.value = r.valore;
        campo.addEventListener("input", () => { r.valore = campo.value; salva(); });
      } else {
        campo = document.createElement("math-field");
        campo.setAttribute("math-virtual-keyboard-policy", "auto");
        campo.setAttribute("aria-label", `Riga ${i + 1}`);
        campo.value = r.valore;
        campo.addEventListener("input", () => { r.valore = campo.value; salva(); });
        campo.addEventListener("focus", () => { attiva = { campo, i }; });
      }
      campo.classList.add("campo-riga");
      const azioni = document.createElement("span");
      azioni.className = "azioni-riga";
      azioni.innerHTML = `
        <button type="button" data-riga="leggi" aria-label="Leggi la riga ${i + 1}">🔊</button>
        ${r.tipo === "formula" ? `<button type="button" data-riga="controlla" aria-label="Controlla il passaggio ${i + 1}">✔</button>` : ""}
        <button type="button" data-riga="elimina" aria-label="Elimina la riga ${i + 1}">✕</button>`;
      const esito = document.createElement("div");
      esito.className = "esito-riga";
      li.append(campo, azioni, esito);
      lista.append(li);
    });
    if (fuoco !== null) setTimeout(() => lista.children[fuoco]?.querySelector(".campo-riga")?.focus(), 50);
  };

  const testoRiga = (r) => (r.tipo === "testo" ? r.valore : latexInItaliano(r.valore));

  lista.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-riga]");
    if (!b) return;
    const i = +b.closest("li").dataset.i;
    const r = q.righe[i];
    if (b.dataset.riga === "leggi") parla(testoRiga(r) || "Riga vuota");
    if (b.dataset.riga === "elimina") {
      if (r.valore && !confirm("Eliminare questa riga?")) return;
      q.righe.splice(i, 1);
      db.salva();
      disegnaRighe();
    }
    if (b.dataset.riga === "controlla") {
      const esito = b.closest("li").querySelector(".esito-riga");
      if (!db.chiaveApi()) { esito.innerHTML = avviso("Per il controllo serve la chiave di accesso in Opzioni.", "info"); return; }
      if (!r.valore.trim()) { esito.innerHTML = avviso("Scrivi prima il passaggio.", "info"); return; }
      const prima = q.righe.slice(0, i).reverse();
      const precedente = prima.find((x) => x.tipo === "formula" && x.valore.trim());
      const consegna = prima.find((x) => x.tipo === "testo" && x.valore.trim());
      esito.innerHTML = `<div class="attesa"><span class="rotella"></span> Controllo il passaggio…</div>`;
      try {
        const c = await controllaPassaggio(db.chiaveApi(), db.modello(), profilo.classe, consegna?.valore || "", precedente?.valore || "", r.valore);
        const etichetta = { corretto: "✓ Passaggio corretto", errore: "✗ C'è un errore", incompleto: "◐ Da completare" }[c.esito];
        esito.innerHTML = `<div class="correzione ${c.esito === "corretto" ? "giusta" : c.esito === "errore" ? "da_rivedere" : ""}">
          <strong>${etichetta}</strong><p>${esc(c.spiegazione)}</p>${c.suggerimento ? `<p class="traccia"><strong>Suggerimento:</strong> ${esc(c.suggerimento)}</p>` : ""}
          <button type="button" class="testo" data-leggi-esito>🔊 Ascolta</button></div>`;
        esito.querySelector("[data-leggi-esito]").addEventListener("click", () => parla(`${etichetta.slice(2)}. ${c.spiegazione} ${c.suggerimento}`));
      } catch (errore) {
        esito.innerHTML = avviso(errore.message);
      }
    }
  });

  const campoAttivo = () => (attiva && document.body.contains(attiva.campo) ? attiva : null);

  radice.querySelector(".barra-mate").addEventListener("pointerdown", (e) => e.preventDefault()); // non toglie il fuoco alla riga
  radice.querySelector(".barra-mate").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const a = campoAttivo();
    if (!a) { esitoQ.innerHTML = avviso("Tocca prima una riga di calcolo.", "info"); return; }
    esitoQ.innerHTML = "";
    const mf = a.campo;
    if (b.dataset.ins) { mf.focus(); mf.insert(b.dataset.ins, { selectionMode: "placeholder" }); }
    if (b.dataset.colore) { mf.focus(); mf.applyStyle({ color: b.dataset.colore }); q.righe[a.i].valore = mf.value; salva(); }
    const azione = b.dataset.azione;
    if (azione === "barra" || azione === "riquadra") {
      const parte = mf.getValue(mf.selection, "latex");
      if (!parte) { esitoQ.innerHTML = avviso("Seleziona prima la parte da " + (azione === "barra" ? "barrare" : "riquadrare") + ": tieni premuto e trascina sulla formula.", "info"); return; }
      mf.focus();
      mf.insert(azione === "barra" ? `\\cancel{${parte}}` : `\\boxed{${parte}}`, { selectionMode: "after" });
      q.righe[a.i].valore = mf.value;
      salva();
    }
    if (azione === "ricopia") {
      // la copia toglie le parti barrate e i colori: si riparte pulito
      const pulita = mf.value.replace(/\\cancel\{([^{}]*)\}/g, "$1").replace(/\\textcolor\{[^{}]*\}\{([^{}]*)\}/g, "$1").replace(/\\boxed\{([^{}]*)\}/g, "$1");
      q.righe.splice(a.i + 1, 0, { tipo: "formula", valore: pulita });
      db.salva();
      disegnaRighe(a.i + 1);
    }
  });

  radice.addEventListener("click", async (e) => {
    const azione = e.target.closest("[data-azione]")?.dataset.azione;
    if (!azione || e.target.closest(".barra-mate")) return;
    if (azione === "nuova-formula" || azione === "nuovo-testo") {
      q.righe.push({ tipo: azione === "nuova-formula" ? "formula" : "testo", valore: "" });
      db.salva();
      disegnaRighe(q.righe.length - 1);
    }
    if (azione === "leggi-tutto") parla(q.righe.map((r, i) => `Riga ${i + 1}. ${testoRiga(r) || "vuota"}.`).join(" "));
    if (azione === "stampa") {
      const ml = await caricaMathLive();
      const righe = q.righe.map((r, i) => r.tipo === "testo"
        ? `<div class="riga-stampa testo"><span class="num">${i + 1}</span><p>${esc(r.valore).replace(/\n/g, "<br>")}</p></div>`
        : `<div class="riga-stampa"><span class="num">${i + 1}</span><span class="formula">${r.valore ? ml.convertLatexToMarkup(r.valore) : "&nbsp;"}</span></div>`);
      apriAnteprima({ titolo: q.titolo, sottotitolo: `${profilo.nome}, ${profilo.classe}`, sezioni: [{ orientamento: "verticale", blocchi: righe }] });
    }
    if (azione === "formule") apriFormule();
    if (azione === "foto") apriFoto();
    if (azione === "elimina-quaderno" && confirm("Eliminare il quaderno?")) { db.eliminaQuaderno(q.id); location.hash = "#/matematica"; }
  });

  async function apriFormule() {
    const d = document.createElement("dialog");
    d.className = "dialogo-mate";
    d.innerHTML = `<form method="dialog"><h2>Formule</h2><div class="contenuto-formule"></div><button class="primario">Chiudi</button></form>`;
    document.body.append(d);
    d.querySelector(".contenuto-formule").innerHTML = await htmlFormulario(true);
    collegaLettura(d);
    d.addEventListener("click", (e) => {
      const b = e.target.closest("[data-inserisci]");
      if (!b) return;
      q.righe.push({ tipo: "formula", valore: b.dataset.inserisci });
      db.salva();
      d.close();
    });
    d.addEventListener("close", () => { d.remove(); disegnaRighe(q.righe.length - 1); });
    d.showModal();
  }

  function apriFoto() {
    const d = document.createElement("dialog");
    d.className = "dialogo-mate";
    d.innerHTML = `
      <form method="dialog" class="modulo">
        <h2>Esercizio da foto</h2>
        <p>Fotografa l'esercizio: Claude lo ricopia nel quaderno, senza risolverlo.</p>
        <div class="azioni due">
          <label class="pulsante">📷 Scatta<input type="file" name="scatta" accept="image/*" capture="environment" hidden></label>
          <label class="pulsante">📎 Scegli<input type="file" name="scegli" accept="image/*" multiple hidden></label>
        </div>
        <div class="anteprime"></div>
        <div class="esito-foto"></div>
        <div class="azioni">
          <button type="button" class="primario" data-trascrivi>Ricopia nel quaderno</button>
          <button value="annulla" class="pulsante">Annulla</button>
        </div>
      </form>`;
    document.body.append(d);
    const immagini = [];
    const f = d.querySelector("form");
    for (const nome of ["scatta", "scegli"]) {
      f[nome].addEventListener("change", async () => {
        for (const file of [...f[nome].files].slice(0, 4 - immagini.length)) immagini.push(await riduci(file));
        f[nome].value = "";
        d.querySelector(".anteprime").innerHTML = immagini.map((x) => `<img alt="" src="data:image/jpeg;base64,${x}">`).join("");
      });
    }
    d.querySelector("[data-trascrivi]").addEventListener("click", async (e) => {
      const esito = d.querySelector(".esito-foto");
      if (!db.chiaveApi()) { esito.innerHTML = avviso("Serve la chiave di accesso in Opzioni.", "info"); return; }
      if (!immagini.length) { esito.innerHTML = avviso("Aggiungi almeno una foto.", "info"); return; }
      e.target.disabled = true;
      esito.innerHTML = `<div class="attesa"><span class="rotella"></span> Leggo l'esercizio…</div>`;
      try {
        const r = await trascriviEsercizio(db.chiaveApi(), db.modello(), immagini, profilo.classe);
        if (!r.leggibile || !r.esercizi.length) { esito.innerHTML = avviso(r.avviso || "Non riesco a leggere l'esercizio. Riprova con più luce."); e.target.disabled = false; return; }
        if (q.righe.length === 1 && !q.righe[0].valore) q.righe = [];
        for (const x of r.esercizi) {
          if (x.consegna) q.righe.push({ tipo: "testo", valore: x.consegna });
          q.righe.push({ tipo: "formula", valore: x.formula });
        }
        db.salva();
        d.close();
        if (r.avviso) esitoQ.innerHTML = avviso(r.avviso, "info");
      } catch (errore) {
        esito.innerHTML = avviso(errore.message);
        e.target.disabled = false;
      }
    });
    d.addEventListener("close", () => { d.remove(); disegnaRighe(); });
    d.showModal();
  }

  disegnaRighe();
}

function riduci(file) {
  return new Promise((ok, ko) => {
    const img = new Image();
    img.onload = () => {
      const scala = Math.min(1, 1568 / Math.max(img.width, img.height));
      const tela = document.createElement("canvas");
      tela.width = Math.round(img.width * scala);
      tela.height = Math.round(img.height * scala);
      tela.getContext("2d").drawImage(img, 0, 0, tela.width, tela.height);
      URL.revokeObjectURL(img.src);
      ok(tela.toDataURL("image/jpeg", 0.85).split(",")[1]);
    };
    img.onerror = ko;
    img.src = URL.createObjectURL(file);
  });
}

// ---------- Calcolatrice parlante ----------

const PAROLE_TASTI = { "+": "più", "−": "meno", "×": "per", ":": "diviso", ",": "virgola", "(": "aperta tonda", ")": "chiusa tonda" };

// Calcolo sicuro dell'espressione, senza eval: precedenze e parentesi.
export function calcola(espressione) {
  const t = espressione.replace(/\s/g, "").replace(/,/g, ".").replace(/−/g, "-").replace(/×/g, "*").replace(/:/g, "/");
  let i = 0;
  const numero = () => {
    const m = t.slice(i).match(/^\d+(\.\d+)?|^\.\d+/);
    if (!m) throw new Error("Espressione incompleta");
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const fattore = () => {
    if (t[i] === "-") { i++; return -fattore(); }
    if (t[i] === "(") {
      i++;
      const v = somma();
      if (t[i] !== ")") throw new Error("Manca una parentesi chiusa");
      i++;
      return v;
    }
    return numero();
  };
  const prodotto = () => {
    let v = fattore();
    while (t[i] === "*" || t[i] === "/") {
      const op = t[i++];
      const w = fattore();
      if (op === "/" && w === 0) throw new Error("Non si può dividere per zero");
      v = op === "*" ? v * w : v / w;
    }
    return v;
  };
  const somma = () => {
    let v = prodotto();
    while (t[i] === "+" || t[i] === "-") v = t[i++] === "+" ? v + prodotto() : v - prodotto();
    return v;
  };
  const v = somma();
  if (i < t.length) throw new Error("Espressione non valida");
  return v;
}

export function formatta(n) {
  const arrotondato = Number.isInteger(n) ? n : parseFloat(n.toPrecision(12));
  return arrotondato.toLocaleString("it-IT", { maximumFractionDigits: 10, useGrouping: false });
}

function paginaCalcolatrice(radice) {
  let espr = "";
  let ultimo = "";
  let ricomincia = false;
  const storia = [];
  const TASTI = ["C", "(", ")", ":", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ",", "⌫", "="];
  radice.innerHTML = `
    <a class="indietro" href="#/matematica">← Matematica</a>
    <h1>Calcolatrice parlante</h1>
    <div class="calcolatrice">
      <div class="display" aria-live="polite"><span class="espr"></span><span class="ris"></span></div>
      <label class="voce-calc"><input type="checkbox" checked> Leggi i tasti ad alta voce</label>
      <div class="tasti">${TASTI.map((k) => `<button type="button" data-k="${k}" class="${"+−×:=".includes(k) ? "op" : k === "C" || k === "⌫" ? "canc" : ""}">${k}</button>`).join("")}</div>
    </div>
    <h2>Calcoli fatti</h2>
    <ul class="storia"></ul>`;
  const eEspr = radice.querySelector(".espr");
  const eRis = radice.querySelector(".ris");
  const voce = radice.querySelector(".voce-calc input");
  const aggiorna = (ris = "") => { eEspr.textContent = espr || "0"; eRis.textContent = ris; };
  const dici = (t) => voce.checked && parla(t);
  const disegnaStoria = () => {
    radice.querySelector(".storia").innerHTML = storia.map((s, i) => `<li><span>${esc(s.espr)} = <strong>${esc(s.ris)}</strong></span><button type="button" class="pulsante piccolo" data-s="${i}" aria-label="Leggi">🔊</button></li>`).join("");
  };
  radice.querySelector(".storia").addEventListener("click", (e) => {
    const b = e.target.closest("[data-s]");
    if (b) { const s = storia[+b.dataset.s]; parla(`${parolaEspressione(s.espr)} uguale ${s.ris}`); }
  });
  const premi = (k) => {
    if (k === "C") { espr = ""; ultimo = ""; ricomincia = false; aggiorna(); dici("cancella tutto"); return; }
    if (k === "⌫") { espr = espr.slice(0, -1); aggiorna(); dici("cancella"); return; }
    if (k === "=") {
      if (!espr) return;
      try {
        const r = formatta(calcola(espr));
        storia.unshift({ espr, ris: r });
        disegnaStoria();
        aggiorna(`= ${r}`);
        dici(`uguale ${r}`);
        espr = "";
        ultimo = r;
      } catch (errore) {
        aggiorna(errore.message);
        dici(errore.message);
        ricomincia = true;
      }
      return;
    }
    if (ricomincia) { espr = ""; ricomincia = false; }
    // dopo l'uguale, un'operazione continua dal risultato
    if (!espr && ultimo && "+−×:".includes(k)) espr = ultimo;
    espr += k;
    aggiorna();
    dici(PAROLE_TASTI[k] || k);
  };
  radice.querySelector(".tasti").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) premi(b.dataset.k); });
  // anche dalla tastiera del computer
  const tastiera = (e) => {
    if (!document.body.contains(eEspr)) { removeEventListener("keydown", tastiera); return; }
    const mappa = { "*": "×", x: "×", "/": ":", "-": "−", ".": ",", Enter: "=", Backspace: "⌫", Escape: "C" };
    const k = mappa[e.key] || e.key;
    if (TASTI.includes(k)) { e.preventDefault(); premi(k); }
  };
  addEventListener("keydown", tastiera);
  aggiorna();
}

const parolaEspressione = (s) => s.split("").map((c) => (PAROLE_TASTI[c] ? ` ${PAROLE_TASTI[c]} ` : c)).join("").replace(/\s+/g, " ");

// ---------- Operazioni in colonna ----------

function paginaColonna(radice) {
  const TIPI = [["addizione", "+", "Addizione", "345 + 278"], ["sottrazione", "−", "Sottrazione", "502 − 178"], ["moltiplicazione", "×", "Moltiplicazione", "56 × 34"], ["divisione", ":", "Divisione", "846 : 2"]];
  let tipo = "addizione";
  radice.innerHTML = `
    <a class="indietro" href="#/matematica">← Matematica</a>
    <h1>Operazioni in colonna</h1>
    <div class="tipi-op" role="tablist">${TIPI.map(([k, s, n]) => `<button type="button" data-tipo="${k}" class="${k === tipo ? "attiva" : ""}"><span>${s}</span>${n}</button>`).join("")}</div>
    <form class="modulo" id="op-form">
      <label>Scrivi l'operazione <input name="op" inputmode="text" autocomplete="off" placeholder="${TIPI[0][3]}"></label>
      <button class="primario">Incolonna</button>
    </form>
    <div id="op-esito"></div>
    <div id="op-area"></div>`;
  const form = radice.querySelector("#op-form");
  radice.querySelector(".tipi-op").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tipo]");
    if (!b) return;
    tipo = b.dataset.tipo;
    radice.querySelectorAll(".tipi-op button").forEach((x) => x.classList.toggle("attiva", x === b));
    form.op.placeholder = TIPI.find((t) => t[0] === tipo)[3];
    radice.querySelector("#op-area").innerHTML = "";
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const esito = radice.querySelector("#op-esito");
    try {
      const op = prepara(tipo, form.op.value || form.op.placeholder);
      op.testo = (form.op.value || form.op.placeholder).trim();
      esito.innerHTML = "";
      avviaOperazione(radice.querySelector("#op-area"), op);
    } catch (errore) {
      esito.innerHTML = avviso(errore.message);
    }
  });
}

function avviaOperazione(area, op) {
  let k = 0;
  let sbagli = 0;
  const valori = {}; // "riga:colonna" -> cifra scritta
  const riporti = {}; // colonna -> riporto
  const prestiti = {}; // colonna -> valore dopo il prestito

  const cella = (riga, colonna, contenuto, classi = "") => {
    const p = op.passi[k];
    const attiva = p && p.riga === riga && p.colonna === colonna ? " attiva" : "";
    return `<span class="cella ${classi}${attiva}" data-pos="${riga}:${colonna}">${esc(contenuto)}</span>`;
  };

  const disegna = () => {
    const p = op.passi[k];
    let griglia;
    if (op.tipo === "divisione") {
      const n = op.dividendo.length;
      const righeResti = op.passi.slice(0, k).map((s, j) => {
        const abbassata = s.resto.indice + 1 < n ? op.dividendo[s.resto.indice + 1] : "";
        const testo = String(s.resto.valore);
        const celle = Array(n + 1).fill("");
        testo.split("").forEach((c, x) => (celle[s.resto.indice - testo.length + 1 + x] = c));
        if (abbassata) celle[s.resto.indice + 1] = abbassata;
        return `<div class="riga-op">${celle.slice(0, n).map((c, x) => `<span class="cella resto${x === s.resto.indice + 1 && abbassata ? " abbassata" : ""}">${esc(c)}</span>`).join("")}</div>`;
      }).join("");
      griglia = `
        <div class="divisione">
          <div class="lato-dividendo">
            <div class="riga-op">${op.dividendo.split("").map((c) => `<span class="cella dato">${c}</span>`).join("")}</div>
            ${righeResti}
          </div>
          <div class="lato-divisore">
            <div class="riga-op divisore">${op.divisore.split("").map((c) => `<span class="cella dato">${c}</span>`).join("")}</div>
            <div class="riga-op quoziente">${op.passi.map((s, j) => cella("quoziente", j, valori[`quoziente:${j}`] ?? "", "da-scrivere")).join("")}</div>
          </div>
        </div>`;
    } else {
      const L = op.L;
      const intestazione = `<div class="riga-op intestazione"><span class="segno"></span>${op.etichette.map((e, c) => `<span class="cella etichetta-col col-${(e || "x").replace(/[^a-z]/g, "")}">${esc(e)}</span>`).join("")}</div>`;
      const virgola = (c) => (op.dec && c === L - op.dec ? " dopo-virgola" : "");
      const rigaRiporti = `<div class="riga-op riporti"><span class="segno"></span>${Array.from({ length: L }, (_, c) => `<span class="cella riporto">${esc(riporti[c] ?? prestiti[c] ?? "")}</span>`).join("")}</div>`;
      const righe = op.righe.map((r) => {
        if (r.tipo === "dato") {
          return `<div class="riga-op"><span class="segno">${esc(r.segno)}</span>${r.celle.map((c, x) => `<span class="cella dato${virgola(x)}${prestiti[x] !== undefined && r === op.righe[0] && op.tipo === "sottrazione" ? " prestata" : ""}">${esc(c)}</span>`).join("")}</div>`;
        }
        if (r.tipo === "parziale") {
          const celle = Array.from({ length: L }, (_, c) => {
            if (c > L - 1 - r.spostamento) return `<span class="cella trattino">−</span>`;
            const scritto = valori[`${r.id}:${c}`];
            const prevista = op.passi.some((s) => s.riga === r.id && s.colonna === c);
            return prevista ? cella(r.id, c, scritto ?? "", "da-scrivere") : `<span class="cella"></span>`;
          }).join("");
          const linea = r.spostamento === 0 ? "linea-sopra" : "";
          return `<div class="riga-op ${linea}"><span class="segno"></span>${celle}</div>`;
        }
        return "";
      }).join("");
      const haRisultato = op.passi.some((s) => s.riga === "risultato");
      const risultato = haRisultato
        ? `<div class="riga-op linea-sopra"><span class="segno">${op.tipo === "moltiplicazione" ? "+" : "="}</span>${Array.from({ length: L }, (_, c) => op.passi.some((s) => s.riga === "risultato" && s.colonna === c) ? cella("risultato", c, valori[`risultato:${c}`] ?? "", "da-scrivere" + virgola(c)) : `<span class="cella${virgola(c)}"></span>`).join("")}</div>`
        : "";
      griglia = `<div class="colonne">${intestazione}${rigaRiporti}${righe}${risultato}</div>`;
    }
    area.innerHTML = `
      <section class="carta operazione">
        ${griglia}
        <div class="spiegazione-op" aria-live="polite"></div>
        ${p ? `
          <div class="tastierino">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => `<button type="button" data-cifra="${n}">${n}</button>`).join("")}
            <button type="button" data-op="aiuto" class="aiuto">💡 Aiuto</button></div>`
          : `<div class="avviso ok">Finito! Il risultato è ${esc(op.esito)}.${op.nota ? " " + esc(op.nota) : ""}</div>`}
        <div class="azioni">
          <button type="button" class="testo" data-op="ricomincia">↺ Ricomincia</button>
          ${p ? "" : '<button type="button" class="pulsante" data-op="stampa">📄 PDF e stampa</button>'}
        </div>
      </section>`;
    if (!p) parla(`Bravo! Il risultato è ${op.esito}. ${op.nota || ""}`);
  };

  area.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const p = op.passi[k];
    const spieg = () => area.querySelector(".spiegazione-op");
    if (b.dataset.op === "ricomincia") { k = 0; sbagli = 0; for (const o of [valori, riporti, prestiti]) for (const c in o) delete o[c]; disegna(); return; }
    if (b.dataset.op === "stampa") {
      const griglia = area.querySelector(".colonne, .divisione").outerHTML;
      const nomi = { addizione: "Addizione", sottrazione: "Sottrazione", moltiplicazione: "Moltiplicazione", divisione: "Divisione" };
      apriAnteprima({ titolo: `${nomi[op.tipo]} in colonna`, sezioni: [{ orientamento: "verticale", blocchi: [
        `<div class="op-stampa"><h2>${esc(op.testo || "")}</h2>${griglia}<p class="risultato-stampa">Risultato: <strong>${esc(op.esito)}</strong>${op.nota ? `<br>${esc(op.nota)}` : ""}</p></div>`] }] });
      return;
    }
    if (b.dataset.op === "aiuto" && p) { spieg().textContent = p.spiega; parla(p.spiega); return; }
    if (b.dataset.cifra === undefined || !p) return;
    if (b.dataset.cifra === p.attesa) {
      valori[`${p.riga}:${p.colonna}`] = p.attesa;
      if (p.riporto) riporti[p.riporto.colonna] = p.riporto.valore;
      if (p.prestiti) p.prestiti.forEach((v, c) => { if (v !== "") prestiti[c] = v; });
      k++;
      sbagli = 0;
      parla(p.attesa);
      disegna();
    } else {
      sbagli++;
      const c = area.querySelector(".cella.attiva");
      c?.classList.add("sbagliata");
      setTimeout(() => c?.classList.remove("sbagliata"), 600);
      if (sbagli >= 2) { spieg().textContent = p.spiega; parla(`Non è ${b.dataset.cifra}. ${p.spiega}`); } else { spieg().textContent = "Non è giusto, riprova."; parla("Riprova"); }
    }
  };
  disegna();
}
