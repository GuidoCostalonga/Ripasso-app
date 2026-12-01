// Interfaccia: pagine, navigazione e interazioni.
import * as db from "./store.js";
import { creaLezione, correggiRisposta, MODELLI, modelliDisponibili, provaServizio } from "./ai.js";
import { mostraLettore, nascondiLettore } from "./lettore.js";
import { vistaMappa, idsImmagini, sezioneMappa } from "./mappa.js";
import { apriAnteprima } from "./esporta.js";
import { paginaMatematica } from "./matematica.js";
import { paginaLibri } from "./libri.js";
import { MODELLI_LOCALI } from "./locale.js";
import { eliminaImmagini, esportaImmagini, importaImmagini } from "./immagini.js";

const CLASSI = [
  "prima elementare", "seconda elementare", "terza elementare", "quarta elementare", "quinta elementare",
  "prima media", "seconda media", "terza media",
  "prima superiore", "seconda superiore", "terza superiore", "quarta superiore", "quinta superiore",
];

const radice = document.getElementById("pagina");

const AVVISO_IA = "Le schede e le correzioni sono preparate da un'intelligenza artificiale: possono contenere errori. Controllale sempre con il libro.";

function esc(testo) {
  return String(testo ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function dataEstesa(iso) {
  return new Date(iso + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
}

function avviso(testo, tipo = "errore") {
  return `<div class="avviso ${tipo}" role="status">${esc(testo)}</div>`;
}

function vai(percorso) {
  location.hash = percorso;
}

// ---------- Pagine ----------

function paginaBenvenuto() {
  radice.innerHTML = `
    <section class="carta">
      <h1>Benvenuti in Ripasso</h1>
      <p>Fotografate la lezione del giorno: l'app prepara la scheda riassuntiva, le domande di verifica e le schede da ripetere nei giorni successivi.</p>
      <h2>Chi studia?</h2>
      ${moduloProfilo()}
    </section>`;
  collegaModuloProfilo();
}

function moduloProfilo() {
  return `
    <form id="nuovo-profilo" class="modulo">
      <label>Nome <input name="nome" required maxlength="30" autocomplete="off"></label>
      <label>Classe
        <select name="classe">${CLASSI.map((c) => `<option>${c}</option>`).join("")}</select>
      </label>
      <button class="primario">Aggiungi</button>
    </form>`;
}

function collegaModuloProfilo() {
  document.getElementById("nuovo-profilo").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const p = db.aggiungiProfilo(f.get("nome").trim(), f.get("classe"));
    db.scegliProfilo(p.id);
    mostra();
  });
}

function paginaHome(profilo) {
  const profili = db.tutti().profili;
  const lezioni = db.lezioniDi(profilo.id);
  const daRipassare = db.schedeDaRipassare(profilo.id).length;
  radice.innerHTML = `
    <div class="profili" role="tablist">
      ${profili.map((p) => `<button class="pillola ${p.id === profilo.id ? "attiva" : ""}" data-profilo="${p.id}">${esc(p.nome)}</button>`).join("")}
    </div>
    <section class="carta evidenza">
      <h1>Ciao ${esc(profilo.nome)}!</h1>
      ${daRipassare
        ? `<p>Oggi hai <strong>${daRipassare}</strong> ${daRipassare === 1 ? "scheda" : "schede"} da ripassare.</p>
           <a class="pulsante primario" href="#/ripasso">Inizia il ripasso</a>`
        : `<p>Per oggi il ripasso è finito. Ottimo lavoro!</p>`}
    </section>
    <div class="azioni due">
      <a class="pulsante grande" href="#/nuova">📷 Nuova lezione</a>
      <a class="pulsante grande secondario" href="#/libri">📖 Libri in PDF</a>
    </div>
    <h2>Le tue lezioni</h2>
    ${lezioni.length ? `<ul class="elenco">${lezioni.map((l) => `
      <li><a href="#/lezione/${l.id}">
        <span class="materia">${esc(l.materia)}</span>
        <strong>${esc(l.titolo)}</strong>
        <small>${dataEstesa(l.data)}</small>
      </a></li>`).join("")}</ul>`
      : `<p class="vuoto">Ancora nessuna lezione. Fotografa la prima!</p>`}`;
  radice.querySelectorAll("[data-profilo]").forEach((b) =>
    b.addEventListener("click", () => { db.scegliProfilo(b.dataset.profilo); mostra(); })
  );
}

function paginaNuova(profilo) {
  if (!db.chiaveApi()) {
    radice.innerHTML = `<section class="carta">${avviso("Prima di iniziare va scelto il servizio di intelligenza artificiale: Claude con la sua chiave, oppure un altro servizio.", "info")}
      <a class="pulsante primario" href="#/impostazioni">Vai alle opzioni</a></section>`;
    return;
  }
  radice.innerHTML = `
    <section class="carta">
      <h1>Nuova lezione</h1>
      <p>Per <strong>${esc(profilo.nome)}</strong>, ${esc(profilo.classe)}.</p>
      <form id="nuova" class="modulo">
        <div class="carica">
          <p>Aggiungi fino a 6 foto o schermate, oppure un PDF della lezione (massimo 20 MB).</p>
          <div class="azioni tre">
            <label class="pulsante">📷 Scatta una foto
              <input type="file" name="scatta" accept="image/*" capture="environment" hidden></label>
            <label class="pulsante">📎 Scegli foto o PDF
              <input type="file" name="scegli" accept="image/*,application/pdf,.pdf" multiple hidden></label>
            <button type="button" class="pulsante" id="incolla">📋 Incolla</button>
          </div>
        </div>
        <div id="anteprime" class="anteprime"></div>
        <div id="avviso-allegati"></div>
        <label>Materia (facoltativa) <input name="materia" maxlength="40" placeholder="per esempio Storia"></label>
        <button class="primario">Prepara il ripasso</button>
      </form>
      <p class="nota">🤖 ${AVVISO_IA}</p>
      <div id="esito"></div>
    </section>`;
  const modulo = document.getElementById("nuova");
  let allegati = [];
  const disegnaAllegati = () => {
    document.getElementById("anteprime").innerHTML = allegati.map((a, i) => `
      <figure class="allegato">
        ${a.tipo === "pdf" ? `<span class="pdf">📄<br>${esc(a.nome)}</span>` : `<img alt="Pagina ${i + 1}" src="data:image/jpeg;base64,${a.dati}">`}
        <button type="button" class="togli" data-togli="${i}" aria-label="Togli">✕</button>
      </figure>`).join("");
    document.querySelectorAll("[data-togli]").forEach((b) =>
      b.addEventListener("click", () => { allegati.splice(+b.dataset.togli, 1); disegnaAllegati(); })
    );
  };
  const aggiungi = async (elenco) => {
    const nota = document.getElementById("avviso-allegati");
    nota.innerHTML = "";
    for (const file of elenco) {
      const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (pdf) {
        if (file.size > LIMITE_PDF) { nota.innerHTML = avviso(`«${file.name}» supera i 20 MB: dividilo o scegli solo le pagine della lezione.`); continue; }
        if (allegati.some((a) => a.tipo === "pdf")) { nota.innerHTML = avviso("Si può allegare un solo PDF per lezione."); continue; }
        allegati.push({ tipo: "pdf", nome: file.name, dati: await base64(file) });
      } else if (file.type.startsWith("image/")) {
        if (allegati.filter((a) => a.tipo === "immagine").length >= 6) { nota.innerHTML = avviso("Al massimo 6 foto per lezione."); break; }
        allegati.push({ tipo: "immagine", nome: file.name, dati: await riduci(file) });
      } else {
        nota.innerHTML = avviso(`«${file.name}» non è una foto né un PDF.`);
      }
    }
    disegnaAllegati();
  };
  for (const input of [modulo.scatta, modulo.scegli]) {
    input.addEventListener("change", async () => {
      await aggiungi([...input.files]);
      input.value = "";
    });
  }
  // Incolla con la scorciatoia della tastiera o con il menu del telefono.
  incollaAttivo = (e) => {
    const file = [...(e.clipboardData?.files || [])];
    if (!file.length) return;
    e.preventDefault();
    aggiungi(file.map((f, i) => (f.name ? f : new File([f], `schermata-${i + 1}.png`, { type: f.type }))));
  };
  // Incolla con il pulsante: legge gli appunti, se il browser lo consente.
  document.getElementById("incolla").addEventListener("click", async () => {
    const nota = document.getElementById("avviso-allegati");
    if (!navigator.clipboard?.read) {
      nota.innerHTML = avviso("Questo browser non permette di leggere gli appunti dal pulsante. Tocca a lungo il campo Materia e scegli Incolla, oppure salva la schermata e usa Scegli foto o PDF.", "info");
      return;
    }
    try {
      const file = [];
      for (const voce of await navigator.clipboard.read()) {
        const tipo = voce.types.find((t) => t.startsWith("image/") || t === "application/pdf");
        if (tipo) file.push(new File([await voce.getType(tipo)], tipo === "application/pdf" ? "documento.pdf" : `schermata-${file.length + 1}.png`, { type: tipo }));
      }
      if (file.length) await aggiungi(file);
      else nota.innerHTML = avviso("Negli appunti non c'è un'immagine. Fai prima la schermata e copiala, poi tocca Incolla.", "info");
    } catch {
      nota.innerHTML = avviso("Il browser non ha dato il permesso di leggere gli appunti. Riprova e consenti l'accesso, oppure usa Scegli foto o PDF.", "info");
    }
  });
  modulo.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!allegati.length) {
      document.getElementById("avviso-allegati").innerHTML = avviso("Aggiungi almeno una foto o un PDF.", "info");
      return;
    }
    const esito = document.getElementById("esito");
    const pulsante = modulo.querySelector("button");
    pulsante.disabled = true;
    esito.innerHTML = `<div class="attesa"><span class="rotella"></span> Sto leggendo la lezione e preparo il ripasso. Ci vuole circa un minuto.</div>`;
    try {
      const contenuto = await creaLezione(db.chiaveApi(), db.modello(), allegati, profilo.classe, modulo.materia.value.trim());
      if (!contenuto.leggibile) {
        esito.innerHTML = avviso(contenuto.avviso || "Il materiale non si legge bene. Con le foto riprova con più luce e la pagina dritta.");
        pulsante.disabled = false;
        return;
      }
      const l = db.aggiungiLezione(profilo.id, contenuto);
      vai(`#/lezione/${l.id}`);
    } catch (errore) {
      esito.innerHTML = avviso(errore.message);
      pulsante.disabled = false;
    }
  });
}

const LIMITE_PDF = 20 * 1024 * 1024;

function base64(file) {
  return new Promise((ok, ko) => {
    const lettore = new FileReader();
    lettore.onload = () => ok(lettore.result.split(",")[1]);
    lettore.onerror = ko;
    lettore.readAsDataURL(file);
  });
}

// Riduce la foto a 1568 pixel sul lato lungo: basta per leggere e costa meno.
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

function paginaLezione(profilo, lid, scheda = "scheda") {
  const l = db.lezione(lid);
  if (!l) return vai("#/");
  const schede = { scheda: "Scheda", mappa: "Mappa", verifica: "Verifica", aperte: "Domande aperte", ripeti: "Da ripetere" };
  radice.innerHTML = `
    <a class="indietro" href="#/">← Lezioni</a>
    <header class="intestazione">
      <span class="materia">${esc(l.materia)}</span>
      <h1>${esc(l.titolo)}</h1>
      <small>${dataEstesa(l.data)}</small>
      ${l.libroId && db.libro(l.libroId) ? `<a class="dal-libro" href="#/libri/${l.libroId}">📖 ${esc(db.libro(l.libroId).titolo)}, pagine ${esc(l.pagineLibro)}</a>` : ""}
      <button type="button" class="pulsante piccolo" id="stampa-lezione">📄 PDF e stampa</button>
    </header>
    ${l.avviso ? avviso(l.avviso, "info") : ""}
    <p class="nota">🤖 ${AVVISO_IA}</p>
    <nav class="schede-nav">${Object.entries(schede).map(([k, v]) =>
      `<a class="${k === scheda ? "attiva" : ""}" href="#/lezione/${l.id}/${k}">${v}</a>`).join("")}</nav>
    <div id="contenuto"></div>
    <button class="testo pericolo" id="elimina">Elimina questa lezione</button>`;
  const contenuto = document.getElementById("contenuto");
  const viste = { scheda: vistaScheda, mappa: vistaMappa, verifica: vistaVerifica, aperte: vistaAperte, ripeti: vistaRipeti };
  (viste[scheda] || vistaScheda)(contenuto, l, profilo);
  mostraLettore(radice);
  document.getElementById("stampa-lezione").addEventListener("click", () => sceltaStampaLezione(l, profilo));
  document.getElementById("elimina").addEventListener("click", () => {
    if (confirm("Eliminare la lezione e tutti i suoi risultati?")) {
      eliminaImmagini(idsImmagini(l.mappa));
      db.eliminaLezione(l.id);
      vai("#/");
    }
  });
}

// ---------- PDF e stampa della lezione ----------

function sceltaStampaLezione(l, profilo) {
  const voci = [
    ["scheda", "Scheda: riassunto e parole chiave", true],
    ["mappa", l.mappa ? "Mappa concettuale" : "Mappa concettuale (non ancora creata)", !!l.mappa],
    ["verifica", "Verifica da svolgere sul foglio", false],
    ["soluzioni", "Soluzioni della verifica", false],
    ["aperte", "Domande aperte con le righe per rispondere", false],
    ["schede", "Schede da ripetere", false],
    ["risultati", "Risultati delle verifiche fatte", false],
  ];
  const d = document.createElement("dialog");
  d.className = "dialogo-mate";
  d.innerHTML = `
    <form method="dialog" class="modulo">
      <h2>Che cosa metto nel PDF?</h2>
      ${voci.map(([k, t, si]) => `<label class="opzione"><input type="checkbox" name="${k}" ${si ? "checked" : ""} ${k === "mappa" && !l.mappa ? "disabled" : ""}> <span>${t}</span></label>`).join("")}
      <div class="azioni">
        <button value="ok" class="primario">Prepara i fogli</button>
        <button value="annulla" class="pulsante">Annulla</button>
      </div>
    </form>`;
  document.body.append(d);
  d.addEventListener("close", () => {
    const f = d.querySelector("form");
    const scelte = Object.fromEntries(voci.map(([k]) => [k, f[k].checked]));
    d.remove();
    if (d.returnValue !== "ok" || !Object.values(scelte).some(Boolean)) return;
    apriAnteprima({ titolo: l.titolo, sottotitolo: `${profilo.nome}, ${profilo.classe}`, sezioni: sezioniLezione(l, profilo, scelte) });
  });
  d.showModal();
}

function sezioniLezione(l, profilo, s) {
  const sezioni = [];
  const testa = `<div class="blocco-stampa"><span class="materia">${esc(l.materia)}</span><h1>${esc(l.titolo)}</h1></div>`;
  const verticale = (blocchi) => sezioni.push({ orientamento: "verticale", blocchi: [testa, ...blocchi] });
  if (s.scheda) {
    verticale([
      `<div class="blocco-stampa"><h2>In breve</h2></div>`,
      ...l.riassunto.map((p) => `<div class="blocco-stampa"><p>${esc(p)}</p></div>`),
      `<div class="blocco-stampa"><h2>Parole chiave</h2></div>`,
      ...l.concetti.map((c) => `<div class="blocco-stampa"><p><strong>${esc(c.termine)}</strong>: ${esc(c.spiegazione)}</p></div>`),
    ]);
  }
  if (s.mappa && l.mappa) sezioni.push(sezioneMappa(l, profilo));
  if (s.verifica && l.verifica.length) {
    verticale([`<div class="blocco-stampa"><h2>Verifica</h2><p>Nome: ______________________ Data: ____________</p></div>`,
      ...l.verifica.map((q, i) => `<div class="blocco-stampa domanda-stampa"><p><strong>${i + 1}. ${esc(q.domanda)}</strong></p>${q.opzioni.map((o) => `<p class="scelta">☐ ${esc(o)}</p>`).join("")}</div>`)]);
  }
  if (s.soluzioni && l.verifica.length) {
    verticale([`<div class="blocco-stampa"><h2>Soluzioni della verifica</h2></div>`,
      ...l.verifica.map((q, i) => `<div class="blocco-stampa"><p><strong>${i + 1}. ${esc(q.domanda)}</strong><br>Risposta giusta: ${esc(q.opzioni[q.corretta])}<br><em class="spiega-stampa">${esc(q.spiegazione)}</em></p></div>`)]);
  }
  if (s.aperte && l.aperte.length) {
    verticale([`<div class="blocco-stampa"><h2>Domande aperte</h2></div>`,
      ...l.aperte.map((q, i) => `<div class="blocco-stampa domanda-stampa"><p><strong>${i + 1}. ${esc(q.domanda)}</strong></p><div class="righe-scrittura"></div></div>`)]);
  }
  if (s.schede && l.schede.length) {
    verticale([`<div class="blocco-stampa"><h2>Schede da ripetere</h2><p>Ritaglia lungo le righe e piega a metà: domanda davanti, risposta dietro.</p></div>`,
      ...l.schede.map((c) => `<div class="blocco-stampa scheda-stampa"><span>${esc(c.fronte)}</span><span>${esc(c.retro)}</span></div>`)]);
  }
  if (s.risultati) {
    verticale([`<div class="blocco-stampa"><h2>Risultati delle verifiche</h2>${l.esiti.length
      ? `<ul>${l.esiti.map((e) => `<li>${dataEstesa(e.data)}: ${e.punti} su ${e.totale}</li>`).join("")}</ul>`
      : "<p>Nessuna verifica svolta nell'app.</p>"}</div>`]);
  }
  return sezioni;
}

function vistaScheda(el, l) {
  el.innerHTML = `
    <section class="carta">
      <h2>In breve</h2>
      ${l.riassunto.map((p) => `<p>${esc(p)}</p>`).join("")}
    </section>
    <section class="carta">
      <h2>Parole chiave</h2>
      <dl class="concetti">${l.concetti.map((c) => `<dt>${esc(c.termine)}</dt><dd>${esc(c.spiegazione)}</dd>`).join("")}</dl>
    </section>`;
}

const area = () => document.getElementById("lettore");

function vistaVerifica(el, l) {
  if (area()) mostraLettore(radice);
  const risposte = new Array(l.verifica.length).fill(null);
  el.innerHTML = `
    <form id="verifica" class="carta">
      ${l.verifica.map((d, i) => `
        <fieldset class="domanda" data-i="${i}">
          <legend>${i + 1}. ${esc(d.domanda)}</legend>
          ${d.opzioni.map((o, j) => `<label class="opzione"><input type="radio" name="d${i}" value="${j}"> ${esc(o)}</label>`).join("")}
          <p class="spiegazione" hidden></p>
        </fieldset>`).join("")}
      <button class="primario">Correggi</button>
      <div id="punteggio"></div>
    </form>`;
  const modulo = document.getElementById("verifica");
  modulo.addEventListener("change", (e) => { risposte[+e.target.name.slice(1)] = +e.target.value; });
  modulo.addEventListener("submit", (e) => {
    e.preventDefault();
    if (risposte.includes(null)) {
      document.getElementById("punteggio").innerHTML = avviso("Rispondi a tutte le domande prima di correggere.", "info");
      return;
    }
    const sbagliate = [];
    l.verifica.forEach((d, i) => {
      const box = modulo.querySelector(`[data-i="${i}"]`);
      const giusta = risposte[i] === d.corretta;
      if (!giusta) sbagliate.push(i);
      box.classList.add(giusta ? "giusta" : "sbagliata");
      box.querySelectorAll(".opzione")[d.corretta].classList.add("corretta");
      const sp = box.querySelector(".spiegazione");
      sp.textContent = (giusta ? "✓ Giusto! " : "✗ La risposta giusta è evidenziata. ") + d.spiegazione;
      sp.hidden = false;
      box.querySelectorAll("input").forEach((x) => (x.disabled = true));
    });
    const punti = l.verifica.length - sbagliate.length;
    db.registraVerifica(l.id, punti, l.verifica.length, sbagliate);
    const frase = punti === l.verifica.length ? "Perfetto, tutto giusto!" : punti / l.verifica.length >= 0.6 ? "Bene! Rileggi le spiegazioni delle risposte sbagliate." : "Ripassa la scheda e riprova: ce la fai.";
    modulo.querySelector("button").remove();
    document.getElementById("punteggio").innerHTML = `
      <p class="risultato"><strong>${punti} su ${l.verifica.length}</strong>. ${frase}</p>
      <button type="button" class="pulsante" id="rifai">Rifai la verifica</button>`;
    document.getElementById("rifai").addEventListener("click", () => vistaVerifica(el, l));
    modulo.scrollIntoView({ behavior: "smooth" });
  });
}

function vistaAperte(el, l, profilo) {
  el.innerHTML = l.aperte.map((d, i) => `
    <form class="carta aperta" data-i="${i}">
      <h3>${i + 1}. ${esc(d.domanda)}</h3>
      <textarea name="risposta" rows="4" placeholder="Scrivi la risposta con parole tue" required></textarea>
      <div class="azioni">
        <button class="primario">Correggi</button>
        <button type="button" class="testo" data-mostra>Mostra la traccia</button>
      </div>
      <div class="esito"></div>
    </form>`).join("");
  el.querySelectorAll("form").forEach((f) => {
    const d = l.aperte[+f.dataset.i];
    const esito = f.querySelector(".esito");
    f.querySelector("[data-mostra]").addEventListener("click", () => {
      esito.innerHTML = `<p class="traccia"><strong>Traccia:</strong> ${esc(d.traccia)}</p>`;
    });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!db.chiaveApi()) { esito.innerHTML = avviso("Serve la chiave di accesso: vai in Opzioni."); return; }
      const b = f.querySelector(".primario");
      b.disabled = true;
      esito.innerHTML = `<div class="attesa"><span class="rotella"></span> Leggo la tua risposta…</div>`;
      try {
        const c = await correggiRisposta(db.chiaveApi(), db.modello(), profilo.classe, l, d, f.risposta.value.trim());
        const etichetta = { giusta: "✓ Giusta", parziale: "◐ Quasi", da_rivedere: "✗ Da rivedere" }[c.esito];
        esito.innerHTML = `<div class="correzione ${c.esito}"><strong>${etichetta}</strong><p>${esc(c.commento)}</p>
          <p class="traccia"><strong>Una risposta completa:</strong> ${esc(c.risposta_completa)}</p></div>`;
      } catch (errore) {
        esito.innerHTML = avviso(errore.message);
      }
      b.disabled = false;
    });
  });
}

function vistaRipeti(el, l) {
  const elenco = l.schede.map((_, i) => ({ lezione: l, indice: i }));
  giraSchede(el, elenco, false);
}

// Tutte le mappe del profilo, con le lezioni che non ne hanno ancora una.
function paginaMappe(profilo) {
  const lezioni = db.lezioniDi(profilo.id);
  const conMappa = lezioni.filter((l) => l.mappa);
  const senza = lezioni.filter((l) => !l.mappa);
  const conta = (m) => 1 + m.figli.reduce((t, f) => t + conta(f), 0);
  radice.innerHTML = `
    <h1>Mappe concettuali</h1>
    ${conMappa.length ? `<ul class="elenco">${conMappa.map((l) => `
      <li><a href="#/lezione/${l.id}/mappa">
        <span class="materia">${esc(l.materia)}</span>
        <strong>${esc(l.mappa.emoji || "🗺️")} ${esc(l.mappa.etichetta || l.titolo)}</strong>
        <small>${esc(l.titolo)} · ${conta(l.mappa)} concetti</small>
      </a></li>`).join("")}</ul>`
      : `<p class="vuoto">Non hai ancora creato mappe. Scegli una lezione qui sotto: Claude prepara la mappa, oppure la crei da zero.</p>`}
    ${senza.length ? `<h2>Crea la mappa di una lezione</h2>
      <ul class="elenco">${senza.map((l) => `
        <li><a href="#/lezione/${l.id}/mappa">
          <span class="materia">${esc(l.materia)}</span>
          <strong>＋ ${esc(l.titolo)}</strong>
          <small>${dataEstesa(l.data)}</small>
        </a></li>`).join("")}</ul>`
      : lezioni.length ? "" : `<p class="vuoto">Per creare una mappa serve prima una lezione: toccala in <a href="#/nuova">Nuova lezione</a>.</p>`}`;
}

function paginaRipasso(profilo) {
  const elenco = db.schedeDaRipassare(profilo.id);
  radice.innerHTML = `<a class="indietro" href="#/">← Lezioni</a><h1>Ripasso di oggi</h1><div id="contenuto"></div>`;
  giraSchede(document.getElementById("contenuto"), elenco, true);
  mostraLettore(radice);
}

// Mostra le schede una alla volta. Con "registra" aggiorna il calendario del ripasso.
function giraSchede(el, elenco, registra) {
  let pos = 0;
  let ricordate = 0;
  const disegna = () => {
    if (area()) mostraLettore(radice);
    if (pos >= elenco.length) {
      el.innerHTML = `<section class="carta evidenza"><h2>Finito!</h2>
        <p>Hai ricordato <strong>${ricordate} su ${elenco.length}</strong>. ${registra ? "Le schede sbagliate tornano domani, le altre più avanti." : ""}</p>
        <a class="pulsante primario" href="#/">Torna alle lezioni</a></section>`;
      return;
    }
    const { lezione, indice } = elenco[pos];
    const s = lezione.schede[indice];
    el.innerHTML = `
      <p class="contatore">${pos + 1} di ${elenco.length} · ${esc(lezione.materia)}</p>
      <button class="carta-girevole" aria-live="polite">
        <span class="fronte">${esc(s.fronte)}</span>
        <span class="retro" hidden>${esc(s.retro)}</span>
        <small>Tocca per girare</small>
      </button>
      <div class="azioni due" hidden>
        <button class="pulsante no">Non me la ricordavo</button>
        <button class="pulsante si">Me la ricordavo</button>
      </div>`;
    const carta = el.querySelector(".carta-girevole");
    carta.addEventListener("click", () => {
      carta.querySelector(".retro").hidden = false;
      carta.querySelector("small").hidden = true;
      el.querySelector(".azioni").hidden = false;
    });
    const rispondi = (ok) => {
      if (ok) ricordate++;
      if (registra) db.registraScheda(lezione.id, indice, ok);
      pos++;
      disegna();
    };
    el.querySelector(".si").addEventListener("click", () => rispondi(true));
    el.querySelector(".no").addEventListener("click", () => rispondi(false));
  };
  if (!elenco.length) {
    el.innerHTML = `<p class="vuoto">Nessuna scheda da ripassare oggi.</p>`;
    return;
  }
  disegna();
}

function paginaGenitori() {
  const { profili } = db.tutti();
  radice.innerHTML = `<h1>Spazio genitori</h1>${profili.map((p) => {
    const lezioni = db.lezioniDi(p.id);
    const esiti = lezioni.flatMap((l) => l.esiti);
    const media = esiti.length ? Math.round((esiti.reduce((a, e) => a + e.punti / e.totale, 0) / esiti.length) * 100) : null;
    const daRipassare = db.schedeDaRipassare(p.id).length;
    const ultimaSettimana = esiti.filter((e) => e.data >= db.aggiungiGiorni(-7)).length;
    const deboli = lezioni.map((l) => {
      const ultimo = l.esiti[l.esiti.length - 1];
      return ultimo && ultimo.punti / ultimo.totale < 0.6 ? l : null;
    }).filter(Boolean);
    const materie = [...new Set(lezioni.map((l) => l.materia))];
    return `<section class="carta">
      <h2>${esc(p.nome)} <small>${esc(p.classe)}</small></h2>
      <div class="numeri">
        <div><strong>${lezioni.length}</strong><span>lezioni</span></div>
        <div><strong>${media === null ? "nessuna" : media + "%"}</strong><span>media verifiche</span></div>
        <div><strong>${ultimaSettimana}</strong><span>verifiche in 7 giorni</span></div>
        <div><strong>${daRipassare}</strong><span>schede da ripassare</span></div>
      </div>
      ${materie.length ? `<p><strong>Materie:</strong> ${materie.map(esc).join(", ")}</p>` : ""}
      ${deboli.length ? `<p><strong>Da riprendere:</strong></p><ul>${deboli.map((l) => `<li><a href="#/lezione/${l.id}">${esc(l.titolo)}</a></li>`).join("")}</ul>` : ""}
      <button class="testo pericolo" data-elimina="${p.id}">Elimina il profilo</button>
    </section>`;
  }).join("")}
  <section class="carta"><h2>Aggiungi un figlio</h2>${moduloProfilo()}</section>`;
  collegaModuloProfilo();
  radice.querySelectorAll("[data-elimina]").forEach((b) => b.addEventListener("click", () => {
    if (confirm("Eliminare il profilo con tutte le sue lezioni?")) { db.eliminaProfilo(b.dataset.elimina); mostra(); }
  }));
}

// Indirizzi dei servizi compatibili con il formato di OpenAI.
const SERVIZI = {
  openai: { nome: "OpenAI", base: "https://api.openai.com/v1" },
  mistral: { nome: "Mistral", base: "https://api.mistral.ai/v1" },
  gemini: { nome: "Google Gemini", base: "https://generativelanguage.googleapis.com/v1beta/openai" },
  openrouter: { nome: "OpenRouter", base: "https://openrouter.ai/api/v1" },
  ollama: { nome: "Ollama sul computer di casa", base: "http://localhost:11434/v1" },
  lmstudio: { nome: "LM Studio sul computer di casa", base: "http://localhost:1234/v1" },
  altro: { nome: "Altro indirizzo", base: "" },
};

function paginaImpostazioni() {
  const chiave = db.chiaveClaude();
  const srv = db.servizio();
  radice.innerHTML = `
    <h1>Opzioni</h1>
    <section class="carta">
      <h2>Servizio di intelligenza artificiale</h2>
      <form id="scelta-servizio" class="modulo">
        <label class="opzione"><input type="radio" name="tipo" value="claude" ${srv.tipo !== "altro" ? "checked" : ""}>
          <span><strong>Claude di Anthropic</strong> (consigliato)<br><small>Il servizio per cui l'app è pensata e provata, con le tutele per i minori previste da Anthropic.</small></span></label>
        <label class="opzione"><input type="radio" name="tipo" value="locale" ${srv.tipo === "locale" ? "checked" : ""}>
          <span><strong>Un modello sul dispositivo, senza internet</strong><br><small>Si scarica una volta (da 1,6 a 3,7 GB), poi lavora offline. Gratis e privato, ma più lento e meno preciso.</small></span></label>
        <label class="opzione"><input type="radio" name="tipo" value="altro" ${srv.tipo === "altro" ? "checked" : ""}>
          <span><strong>Un altro servizio</strong><br><small>OpenAI, Mistral, Google Gemini, OpenRouter oppure un modello sul computer di casa (Ollama, LM Studio).</small></span></label>
      </form>
      <div id="blocco-claude" ${srv.tipo === "altro" ? "hidden" : ""}>
        <p>La chiave la crea un adulto su <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">platform.claude.com</a>. Resta salvata solo su questo dispositivo. Consigliamo di impostare un tetto di spesa mensile nella stessa pagina.</p>
        <form id="chiave" class="modulo">
          <label>Chiave <input name="chiave" type="password" autocomplete="off" value="${esc(chiave)}" placeholder="sk-ant-…"></label>
          <button class="primario">Salva</button>
        </form>
        <div id="esito-chiave"></div>
      </div>
      <div id="blocco-locale" ${srv.tipo === "locale" ? "" : "hidden"}>
        <div class="avviso info">Il modello lavora tutto nel dispositivo: foto, PDF e risposte non escono dal telefono. Serve un dispositivo recente con WebGPU (Chrome o Edge aggiornati, Safari recente) e spazio libero. I modelli piccoli sono meno accurati di Claude: riassunti, mappe e correzioni vanno controllati con più attenzione, e ogni lezione può richiedere alcuni minuti. Le foto vengono lette con un riconoscimento del testo, anch'esso sul dispositivo: funziona bene con le pagine stampate, poco con la scrittura a mano.</div>
        <div id="supporto-locale" class="suggerimento">Controllo il dispositivo…</div>
        <form id="locale" class="modulo">
          ${MODELLI_LOCALI.map((m) => `<label class="opzione"><input type="radio" name="modelloLocale" value="${m.id}" ${(srv.modelloLocale || MODELLI_LOCALI[0].id) === m.id ? "checked" : ""}>
            <span><strong>${m.nome}</strong> · ${m.peso}<br><small>${m.nota}. Licenza ${m.licenza}.</small> <small class="stato-modello" data-modello="${m.id}"></small></span></label>`).join("")}
          <progress id="avanzamento-locale" max="1" value="0" hidden></progress>
          <div class="azioni">
            <button type="button" class="primario" id="scarica-locale">⬇ Scarica e usa questo modello</button>
            <button type="button" class="pulsante" id="elimina-locale">Elimina dal dispositivo</button>
          </div>
        </form>
        <div id="esito-locale"></div>
      </div>
      <div id="blocco-altro" ${srv.tipo === "altro" ? "" : "hidden"}>
        <div class="avviso info">Prima di usarlo con i ragazzi controllate le condizioni del servizio scelto: alcuni vietano le app usate da minori o usano i dati inviati per addestrare i modelli (per esempio la versione gratuita di Google Gemini). Avviso e istruzioni di sicurezza dell'app restano attivi, ma la qualità di riassunti, mappe e correzioni dipende dal modello e può essere più bassa.</div>
        <form id="altro" class="modulo">
          <label>Servizio
            <select name="preset">
              ${Object.entries(SERVIZI).map(([k, v]) => `<option value="${k}" ${srv.preset === k ? "selected" : ""}>${v.nome}</option>`).join("")}
            </select>
          </label>
          <label>Indirizzo <input name="base" inputmode="url" autocomplete="off" required value="${esc(srv.base || SERVIZI.openai.base)}"></label>
          <label>Chiave <input name="chiave" type="password" autocomplete="off" value="${esc(srv.chiave || "")}" placeholder="non serve per i modelli sul computer"></label>
          <div class="azioni"><button type="button" class="pulsante" id="carica-modelli">Carica i modelli</button></div>
          <label>Modello <input name="modello" list="elenco-modelli" autocomplete="off" required value="${esc(srv.modello || "")}" placeholder="scegli dall'elenco o scrivi il nome"></label>
          <datalist id="elenco-modelli"></datalist>
          <p class="suggerimento">Per leggere foto e PDF serve un modello che accetta le immagini.</p>
          <div class="azioni">
            <button class="primario">Salva</button>
            <button type="button" class="pulsante" id="prova-servizio">Prova il collegamento</button>
          </div>
        </form>
        <div id="esito-altro"></div>
      </div>
    </section>
<section class="carta">
      <h2>Carattere</h2>
      <p>Leggio e Leggio Scuola sono caratteri ad alta leggibilità pensati per chi ha difficoltà di lettura: le lettere b d p q hanno forme diverse e il testo è più arioso.</p>
      <form id="carattere" class="modulo">
        ${[
          ["automatico", "Automatico", "Leggio Scuola per le elementari, Leggio dalle medie in poi", ""],
          ["leggio", "Leggio", "per medie, superiori e adulti", "leggio"],
          ["scuola", "Leggio Scuola", "a e g come si scrivono a mano, per i primi lettori", "scuola"],
          ["telefono", "Carattere del telefono", "quello standard del dispositivo", "telefono"],
        ].map(([k, nome, d, prova]) => `
          <label class="opzione"><input type="radio" name="carattere" value="${k}" ${db.carattere() === k ? "checked" : ""}>
            <span><strong>${nome}</strong><br><small>${d}</small>${prova ? `<br><span class="prova-carattere" data-prova="${prova}">bdpq Il1 0O agè</span>` : ""}</span></label>`).join("")}
      </form>
    </section>
    <section class="carta">
      <h2>Qualità delle risposte di Claude</h2>
      <form id="modello" class="modulo">
        ${Object.entries({ economico: "costa pochissimo, adatto all'uso quotidiano", qualita: "legge meglio le foto difficili, costa circa 40 volte di più" }).map(([k, d]) => `
          <label class="opzione"><input type="radio" name="modello" value="${k}" ${db.modello() === k ? "checked" : ""}>
            <span><strong>${MODELLI[k].nome}</strong><br><small>${d}</small></span></label>`).join("")}
      </form>
    </section>
    <section class="carta">
      <h2>Privacy</h2>
      <p>Lezioni, risultati e chiave restano solo in questo browser: l'app non ha un proprio server.</p>
      <p>Le foto, i PDF e le risposte aperte vengono inviati al servizio di intelligenza artificiale scelto qui sopra, solo per preparare il ripasso. Con Claude e la chiave a pagamento Anthropic non li usa per addestrare i suoi modelli; con un altro servizio valgono le sue condizioni.</p>
      <p>${AVVISO_IA}</p>
    </section>
    <section class="carta">
      <h2>Copia di sicurezza</h2>
      <p>Lezioni, mappe e risultati stanno solo in questo browser. I PDF dei libri non entrano nella copia: sul nuovo telefono vanno caricati di nuovo. Salvate ogni tanto una copia, anche per passarla su un altro telefono.</p>
      <div class="azioni">
        <button class="pulsante" id="esporta">Scarica la copia</button>
        <label class="pulsante">Ripristina una copia<input type="file" id="importa" accept="application/json" hidden></label>
      </div>
      <div id="esito-copia"></div>
    </section>`;
  const fAltro = document.getElementById("altro");
  const esitoAltro = document.getElementById("esito-altro");
  const leggiAltro = () => ({ tipo: "altro", preset: fAltro.preset.value, base: fAltro.base.value.trim(), chiave: fAltro.chiave.value.trim(), modello: fAltro.modello.value.trim() });
  document.getElementById("scelta-servizio").addEventListener("change", (e) => {
    const tipo = e.target.value;
    document.getElementById("blocco-claude").hidden = tipo !== "claude";
    document.getElementById("blocco-altro").hidden = tipo !== "altro";
    document.getElementById("blocco-locale").hidden = tipo !== "locale";
    if (tipo === "claude") db.salvaServizio({ ...db.servizio(), tipo: "claude" });
    else if (tipo === "altro" && db.servizio().base) db.salvaServizio({ ...db.servizio(), tipo: "altro" });
    else if (tipo === "locale" && db.servizio().modelloLocale) db.salvaServizio({ ...db.servizio(), tipo: "locale" });
    if (tipo === "locale") controllaLocale();
  });
  // ---- modello sul dispositivo
  const fLocale = document.getElementById("locale");
  const esitoLocale = document.getElementById("esito-locale");
  const barra = document.getElementById("avanzamento-locale");
  const scelto = () => fLocale.modelloLocale.value;
  const controllaLocale = async () => {
    const loc = await import("./locale.js");
    const sup = await loc.supportoWebGPU();
    const spazio = await loc.spazioLibero();
    document.getElementById("supporto-locale").textContent = sup.ok
      ? `Questo dispositivo supporta i modelli locali.${spazio ? ` Spazio disponibile per l'app: circa ${(spazio / 1e9).toLocaleString("it-IT", { maximumFractionDigits: 1 })} GB.` : ""}`
      : sup.motivo;
    for (const el of fLocale.querySelectorAll(".stato-modello")) el.textContent = (await loc.modelloPresente(el.dataset.modello)) ? "✓ già scaricato" : "";
  };
  if (srv.tipo === "locale") controllaLocale();
  document.getElementById("scarica-locale").addEventListener("click", async (e) => {
    const loc = await import("./locale.js");
    e.target.disabled = true;
    barra.hidden = false;
    esitoLocale.innerHTML = `<div class="attesa"><span class="rotella"></span> Preparo il modello… la prima volta scarica qualche gigabyte: meglio con il Wi-Fi.</div>`;
    try {
      await loc.scaricaModello(scelto(), (p, testo) => {
        barra.value = p;
        const t = esitoLocale.querySelector(".attesa");
        if (t) t.lastChild.textContent = ` ${Math.round(p * 100)}%: ${testo.slice(0, 80)}`;
      });
      db.salvaServizio({ ...db.servizio(), tipo: "locale", modelloLocale: scelto() });
      esitoLocale.innerHTML = avviso("Modello pronto: da ora l'app lavora sul dispositivo, anche senza internet.", "ok");
      controllaLocale();
    } catch (errore) {
      esitoLocale.innerHTML = avviso(errore.message);
    }
    barra.hidden = true;
    e.target.disabled = false;
  });
  document.getElementById("elimina-locale").addEventListener("click", async () => {
    if (!confirm("Eliminare il modello dal dispositivo? Per usarlo di nuovo andrà riscaricato.")) return;
    const loc = await import("./locale.js");
    await loc.eliminaModello(scelto()).catch(() => {});
    if (db.servizio().modelloLocale === scelto()) db.salvaServizio({ ...db.servizio(), tipo: "claude", modelloLocale: "" });
    esitoLocale.innerHTML = avviso("Modello eliminato. Il servizio torna a Claude.", "ok");
    controllaLocale();
  });
  fAltro.preset.addEventListener("change", () => {
    const p = SERVIZI[fAltro.preset.value];
    if (p.base) fAltro.base.value = p.base;
    fAltro.modello.value = "";
    document.getElementById("elenco-modelli").innerHTML = "";
  });
  document.getElementById("carica-modelli").addEventListener("click", async () => {
    esitoAltro.innerHTML = `<div class="attesa"><span class="rotella"></span> Chiedo l'elenco dei modelli…</div>`;
    try {
      const modelli = await modelliDisponibili(fAltro.base.value.trim(), fAltro.chiave.value.trim());
      document.getElementById("elenco-modelli").innerHTML = modelli.map((m) => `<option value="${esc(m)}">`).join("");
      esitoAltro.innerHTML = avviso(`${modelli.length} modelli disponibili: tocca il campo Modello per sceglierne uno.`, "ok");
    } catch (errore) {
      esitoAltro.innerHTML = avviso(errore.message);
    }
  });
  fAltro.addEventListener("submit", (e) => {
    e.preventDefault();
    const ok = db.salvaServizio(leggiAltro());
    esitoAltro.innerHTML = ok ? avviso("Servizio salvato: da ora l'app usa questo modello.", "ok") : avviso("Impossibile salvare: il browser blocca l'archivio locale.");
  });
  document.getElementById("prova-servizio").addEventListener("click", async () => {
    if (!fAltro.reportValidity()) return;
    esitoAltro.innerHTML = `<div class="attesa"><span class="rotella"></span> Provo il collegamento…</div>`;
    try {
      await provaServizio(leggiAltro());
      esitoAltro.innerHTML = avviso("Il servizio risponde correttamente. Ricordate di salvare.", "ok");
    } catch (errore) {
      esitoAltro.innerHTML = avviso(errore.message);
    }
  });
  document.getElementById("chiave").addEventListener("submit", (e) => {
    e.preventDefault();
    const ok = db.salvaChiaveApi(e.target.chiave.value.trim());
    document.getElementById("esito-chiave").innerHTML = ok ? avviso("Chiave salvata.", "ok") : avviso("Impossibile salvare: il browser blocca l'archivio locale.");
  });
  document.getElementById("modello").addEventListener("change", (e) => db.salvaModello(e.target.value));
  document.getElementById("carattere").addEventListener("change", (e) => {
    db.salvaCarattere(e.target.value);
    applicaCarattere(db.profiloAttivo());
  });
  document.getElementById("esporta").addEventListener("click", async () => {
    const copia = JSON.parse(db.esporta());
    copia.immagini = await esportaImmagini(copia.lezioni.flatMap((l) => idsImmagini(l.mappa)));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(copia)], { type: "application/json" }));
    a.download = `ripasso-copia-${db.oggi()}.json`;
    a.click();
  });
  document.getElementById("importa").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file || !confirm("Il ripristino sostituisce tutti i dati attuali. Continuare?")) return;
    try {
      const copia = JSON.parse(await file.text());
      const immagini = copia.immagini;
      delete copia.immagini;
      db.importa(JSON.stringify(copia));
      await importaImmagini(immagini);
      document.getElementById("esito-copia").innerHTML = avviso("Copia ripristinata.", "ok");
    } catch {
      document.getElementById("esito-copia").innerHTML = avviso("Il file scelto non è una copia valida.");
    }
  });
}

// ---------- Navigazione ----------

// Gestore dell'incolla attivo solo nella pagina della nuova lezione.
let incollaAttivo = null;
addEventListener("paste", (e) => incollaAttivo?.(e));

// Leggio Scuola per le elementari, Leggio dalle medie, salvo scelta diversa in Opzioni.
function applicaCarattere(profilo) {
  const scelta = db.carattere();
  const automatico = profilo && /elementare/.test(profilo.classe) ? "scuola" : "leggio";
  document.documentElement.dataset.carattere = scelta === "automatico" ? automatico : scelta;
}

function mostra() {
  incollaAttivo = null;
  nascondiLettore();
  const [, pagina, a, b] = location.hash.split("/");
  document.querySelectorAll(".barra a").forEach((x) => x.classList.toggle("attiva", x.getAttribute("href") === `#/${pagina || ""}`));
  const profilo = db.profiloAttivo();
  applicaCarattere(profilo);
  if (pagina === "impostazioni") paginaImpostazioni();
  else if (!profilo) paginaBenvenuto();
  else if (pagina === "nuova") paginaNuova(profilo);
  else if (pagina === "lezione") paginaLezione(profilo, a, b);
  else if (pagina === "ripasso") paginaRipasso(profilo);
  else if (pagina === "matematica") paginaMatematica(radice, profilo, a, b);
  else if (pagina === "mappe") paginaMappe(profilo);
  else if (pagina === "libri") paginaLibri(radice, profilo, a, b);
  else if (pagina === "genitori") paginaGenitori();
  else paginaHome(profilo);
  window.scrollTo(0, 0);
}

addEventListener("hashchange", mostra);
mostra();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
