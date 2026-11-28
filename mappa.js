// Mappe concettuali: creazione con Claude o da zero, modifica dei nodi,
// immagini dal telefono, incollate o cercate su Wikipedia, stampa.
import * as db from "./store.js";
import { creaMappa } from "./ai.js";
import { salvaImmagine, indirizzo, eliminaImmagini } from "./immagini.js";
import { apriAnteprima, adattaAlFoglio } from "./esporta.js";

// Tavolozza adatta ai daltonici: un colore per ramo.
const COLORI = ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9"];
const WIKI = "https://it.wikipedia.org/w/api.php";

const nuovoId = () => "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function esc(testo) {
  return String(testo ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function nodo(dati = {}) {
  return {
    id: nuovoId(),
    etichetta: dati.etichetta || "",
    nota: dati.nota || "",
    verbo: dati.verbo || "",
    emoji: dati.emoji || "",
    ricerca: dati.ricerca || "",
    immagine: null,
    figli: (dati.figli || []).map(nodo),
  };
}

function trova(radice, id, padre = null) {
  if (radice.id === id) return { n: radice, padre };
  for (const f of radice.figli) {
    const r = trova(f, id, radice);
    if (r) return r;
  }
  return null;
}

export function idsImmagini(mappa) {
  if (!mappa) return [];
  const ids = mappa.immagine ? [mappa.immagine.id] : [];
  return ids.concat(...mappa.figli.map(idsImmagini));
}

// Riduce le foto a 640 pixel sul lato lungo: bastano per un riquadro e occupano poco.
function riduci(blob) {
  return new Promise((ok, ko) => {
    const img = new Image();
    img.onload = () => {
      const scala = Math.min(1, 640 / Math.max(img.width, img.height));
      const tela = document.createElement("canvas");
      tela.width = Math.round(img.width * scala);
      tela.height = Math.round(img.height * scala);
      tela.getContext("2d").drawImage(img, 0, 0, tela.width, tela.height);
      URL.revokeObjectURL(img.src);
      tela.toBlob(ok, "image/jpeg", 0.85);
    };
    img.onerror = ko;
    img.src = URL.createObjectURL(blob);
  });
}

function testoSemplice(html) {
  const d = document.createElement("div");
  d.innerHTML = html || "";
  return d.textContent.replace(/\s+/g, " ").trim();
}

async function cercaSuWikipedia(termine) {
  const p = new URLSearchParams({
    action: "query", format: "json", origin: "*", generator: "search", gsrsearch: termine,
    gsrlimit: "12", prop: "pageimages", piprop: "thumbnail|name", pithumbsize: "320", pilicense: "free",
  });
  const r = await fetch(`${WIKI}?${p}`);
  if (!r.ok) throw new Error("Wikipedia non risponde. Riprova tra poco.");
  const pagine = Object.values((await r.json()).query?.pages || {});
  return pagine
    .filter((x) => x.thumbnail && x.pageimage)
    .sort((a, b) => a.index - b.index)
    .map((x) => ({ voce: x.title, file: x.pageimage, anteprima: x.thumbnail.source }));
}

async function licenza(file) {
  const p = new URLSearchParams({
    action: "query", format: "json", origin: "*", titles: `File:${file}`, prop: "imageinfo",
    iiprop: "extmetadata|url", iiextmetadatafilter: "LicenseShortName|Artist",
  });
  try {
    const info = Object.values((await (await fetch(`${WIKI}?${p}`)).json()).query.pages)[0].imageinfo[0];
    return {
      autore: testoSemplice(info.extmetadata?.Artist?.value),
      licenza: info.extmetadata?.LicenseShortName?.value || "",
      url: info.descriptionurl,
    };
  } catch {
    return { autore: "", licenza: "", url: `https://it.wikipedia.org/wiki/File:${encodeURIComponent(file)}` };
  }
}

// ---------- Disegno ----------

function htmlNodo(n, classe, colore, modifica) {
  const img = n.immagine
    ? `<img class="nodo-foto" alt="" data-img="${esc(n.immagine.id)}">`
    : `<span class="nodo-emoji" aria-hidden="true">${esc(n.emoji || "•")}</span>`;
  return `
    <div class="nodo ${classe}" data-id="${n.id}" style="--c:${colore}" ${modifica ? 'role="button" tabindex="0"' : ""}>
      ${img}
      <span class="nodo-testi">
        <p class="etichetta">${esc(n.etichetta) || "<em>senza nome</em>"}</p>
        ${n.nota ? `<p class="nota-nodo">${esc(n.nota)}</p>` : ""}
      </span>
      ${modifica ? '<span class="matita" aria-hidden="true">✏️</span>' : ""}
    </div>`;
}

function htmlMappa(m, modifica, maiuscolo) {
  return `
    <div class="mappa ${maiuscolo ? "maiuscolo" : ""}">
      <svg class="mappa-linee" aria-hidden="true"></svg>
      <div class="mappa-radice">${htmlNodo(m, "radice", "#333", modifica)}</div>
      <div class="rami">
        ${m.figli.map((r, i) => {
          const c = COLORI[i % COLORI.length];
          return `
          <div class="ramo" data-ramo="${r.id}" style="--c:${c}">
            ${r.verbo ? `<span class="verbo">${esc(r.verbo)}</span>` : ""}
            ${htmlNodo(r, "nodo-ramo", c, modifica)}
            <div class="figli">
              ${r.figli.map((f) => `
                <div class="figlio">
                  ${f.verbo ? `<span class="verbo">${esc(f.verbo)}</span>` : ""}
                  ${htmlNodo(f, "nodo-figlio", c, modifica)}
                </div>`).join("")}
              ${modifica ? `<button type="button" class="aggiungi" data-aggiungi="${r.id}">＋ concetto</button>` : ""}
            </div>
          </div>`;
        }).join("")}
        ${modifica ? `<button type="button" class="aggiungi aggiungi-ramo" data-aggiungi="${m.id}">＋ ramo</button>` : ""}
      </div>
    </div>`;
}

function htmlCrediti(m) {
  const fonti = [];
  (function giro(n) {
    if (n.immagine?.fonte) fonti.push(n.immagine.fonte);
    n.figli.forEach(giro);
  })(m);
  if (!fonti.length) return "";
  return `<details class="crediti"><summary>Fonti delle immagini (${fonti.length})</summary><ul>${fonti.map((f) =>
    `<li>${esc(f.voce)}: ${f.autore ? esc(f.autore) + ", " : ""}${esc(f.licenza || "licenza libera")}, <a href="${esc(f.url)}" target="_blank" rel="noopener">pagina del file</a></li>`).join("")}</ul></details>`;
}

// Posizione di un elemento dentro la mappa, senza lo zoom.
function posizione(el, mappa) {
  let x = 0, y = 0;
  for (let e = el; e && e !== mappa; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

function disegnaLinee(mappa) {
  const svg = mappa.querySelector(".mappa-linee");
  if (!svg) return;
  svg.setAttribute("width", mappa.scrollWidth);
  svg.setAttribute("height", mappa.scrollHeight);
  const radice = posizione(mappa.querySelector(".nodo.radice"), mappa);
  const linee = [];
  const xr = radice.x + radice.w / 2, yr = radice.y + radice.h;
  for (const ramo of mappa.querySelectorAll(".ramo")) {
    const c = ramo.style.getPropertyValue("--c");
    const n = posizione(ramo.querySelector(".nodo-ramo"), mappa);
    const inizio = posizione(ramo, mappa).y;
    const ym = yr + (inizio - yr) / 2;
    linee.push(`<path d="M${xr} ${yr} V${ym} H${n.x + n.w / 2} V${n.y}" stroke="${c}"/>`);
    const xs = n.x + 18;
    for (const f of ramo.querySelectorAll(".nodo-figlio")) {
      const p = posizione(f, mappa);
      linee.push(`<path d="M${xs} ${n.y + n.h} V${p.y + p.h / 2} H${p.x}" stroke="${c}"/>`);
    }
  }
  svg.innerHTML = linee.join("");
}

// Sezione per l'anteprima di stampa: un foglio orizzontale con la mappa
// ridotta per entrarci e, sotto, le fonti delle immagini.
export function sezioneMappa(lezione, profilo) {
  const m = lezione.mappa;
  const fonti = [];
  (function giro(n) { if (n.immagine?.fonte) fonti.push(n.immagine.fonte); n.figli.forEach(giro); })(m);
  const crediti = fonti.length
    ? `<div class="crediti-stampa"><strong>Fonti delle immagini:</strong> ${fonti.map((f) => `${esc(f.voce)}${f.autore ? ", " + esc(f.autore) : ""}, ${esc(f.licenza || "licenza libera")}, ${esc(f.url)}`).join("; ")}</div>`
    : "";
  return {
    orientamento: "orizzontale",
    blocchi: [`<div class="mappa-stampa">${htmlMappa(m, false, /elementare/.test(profilo.classe))}</div>`, crediti],
    adatta: async (corpo) => {
      const mappa = corpo.querySelector(".mappa");
      await Promise.all([...mappa.querySelectorAll("img[data-img]")].map(async (img) => {
        const url = await indirizzo(img.dataset.img);
        if (!url) return;
        await new Promise((ok) => { img.onload = img.onerror = ok; img.src = url; });
      }));
      await document.fonts?.ready;
      disegnaLinee(mappa);
      const riservato = corpo.querySelector(".crediti-stampa")?.offsetHeight || 0;
      adattaAlFoglio(corpo, mappa, riservato + 12);
    },
  };
}

// ---------- Vista ----------

export function vistaMappa(el, lezione, profilo, dopo) {
  let modifica = false;
  let zoom = 1;
  const maiuscolo = /elementare/.test(profilo.classe);
  const salva = () => db.salva();

  const disegna = () => {
    const m = lezione.mappa;
    if (!m) {
      el.innerHTML = `
        <section class="carta">
          <h2>Mappa concettuale</h2>
          <p>Claude prepara la mappa della lezione con un'immagine per ogni concetto. Poi la puoi cambiare: testi, frecce e immagini, anche tue o trovate su Wikipedia.</p>
          <div class="azioni">
            <button type="button" class="primario" id="mappa-claude">🧠 Crea la mappa con Claude</button>
            <button type="button" class="pulsante" id="mappa-zero">✏️ Crea da zero</button>
          </div>
          <div id="mappa-esito"></div>
        </section>`;
      el.querySelector("#mappa-claude").addEventListener("click", generaConClaude);
      el.querySelector("#mappa-zero").addEventListener("click", () => {
        lezione.mappa = nodo({ etichetta: lezione.titolo, emoji: "📘" });
        salva();
        modifica = true;
        disegna();
      });
      dopo?.();
      return;
    }
    el.innerHTML = `
      <div class="mappa-area">
        <div class="mappa-strumenti">
          <button type="button" class="pulsante ${modifica ? "attiva" : ""}" data-azione="modifica">${modifica ? "✅ Fine" : "✏️ Modifica"}</button>
          <button type="button" class="pulsante" data-azione="meno" aria-label="Rimpicciolisci">−</button>
          <button type="button" class="pulsante" data-azione="adatta">${Math.round(zoom * 100)}%</button>
          <button type="button" class="pulsante" data-azione="piu" aria-label="Ingrandisci">＋</button>
          <button type="button" class="pulsante" data-azione="stampa">📄 PDF e stampa</button>
        </div>
        ${modifica ? '<p class="suggerimento">Tocca un riquadro per cambiare testo, freccia o immagine.</p>' : ""}
        <div class="mappa-scorri">${htmlMappa(m, modifica, maiuscolo)}</div>
        ${htmlCrediti(m)}
      </div>
      <div class="azioni mappa-fondo">
        <button type="button" class="testo" data-azione="rifai">🔄 Rifai con Claude</button>
        <button type="button" class="testo pericolo" data-azione="elimina-mappa">Elimina la mappa</button>
      </div>
      <div id="mappa-esito"></div>`;
    const mappa = el.querySelector(".mappa");
    mappa.style.zoom = zoom;
    const ridisegna = () => disegnaLinee(mappa);
    for (const img of mappa.querySelectorAll("img[data-img]")) {
      img.addEventListener("load", ridisegna);
      indirizzo(img.dataset.img).then((url) => { if (url) img.src = url; else img.replaceWith(Object.assign(document.createElement("span"), { className: "nodo-emoji", textContent: "🖼️" })); });
    }
    new ResizeObserver(ridisegna).observe(mappa);
    document.fonts?.ready.then(ridisegna);
    ridisegna();

    el.querySelector(".mappa-strumenti").addEventListener("click", (e) => {
      const azione = e.target.closest("button")?.dataset.azione;
      if (azione === "modifica") { modifica = !modifica; disegna(); }
      if (azione === "meno") { zoom = Math.max(0.4, +(zoom - 0.1).toFixed(1)); disegna(); }
      if (azione === "piu") { zoom = Math.min(1.6, +(zoom + 0.1).toFixed(1)); disegna(); }
      if (azione === "adatta") {
        const scorri = el.querySelector(".mappa-scorri");
        const largo = scorri.clientWidth - 34;
        mappa.style.zoom = 1;
        zoom = Math.max(0.4, Math.min(1, Math.floor((largo / mappa.scrollWidth) * 100) / 100));
        disegna();
      }
      if (azione === "stampa") apriAnteprima({ titolo: `Mappa: ${lezione.titolo}`, sottotitolo: `${profilo.nome}, ${profilo.classe}`, sezioni: [sezioneMappa(lezione, profilo)] });
    });
    el.querySelector(".mappa-fondo").addEventListener("click", async (e) => {
      const azione = e.target.closest("button")?.dataset.azione;
      if (azione === "rifai" && confirm("Rifare la mappa con Claude? Quella attuale, con le sue immagini, viene sostituita.")) generaConClaude();
      if (azione === "elimina-mappa" && confirm("Eliminare la mappa e le sue immagini?")) {
        await eliminaImmagini(idsImmagini(lezione.mappa));
        delete lezione.mappa;
        salva();
        disegna();
      }
    });
    if (modifica) {
      mappa.addEventListener("click", (e) => {
        const agg = e.target.closest("[data-aggiungi]");
        if (agg) {
          const { n } = trova(lezione.mappa, agg.dataset.aggiungi);
          const nuovo = nodo({ etichetta: "", emoji: "💡" });
          n.figli.push(nuovo);
          salva();
          apriEditor(nuovo.id, true);
          return;
        }
        const nd = e.target.closest(".nodo");
        if (nd) apriEditor(nd.dataset.id);
      });
      mappa.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.key === " ") && e.target.closest(".nodo")) { e.preventDefault(); apriEditor(e.target.closest(".nodo").dataset.id); }
      });
    }
    dopo?.();
  };

  async function generaConClaude() {
    const esito = el.querySelector("#mappa-esito");
    if (!db.chiaveApi()) {
      esito.innerHTML = `<div class="avviso info">Per creare la mappa con Claude serve la chiave di accesso in Opzioni. Puoi sempre crearla da zero.</div>`;
      return;
    }
    el.querySelectorAll("button").forEach((b) => (b.disabled = true));
    esito.innerHTML = `<div class="attesa"><span class="rotella"></span> Preparo la mappa della lezione…</div>`;
    try {
      const d = await creaMappa(db.chiaveApi(), db.modello(), profilo.classe, lezione);
      await eliminaImmagini(idsImmagini(lezione.mappa));
      lezione.mappa = nodo({ etichetta: d.titolo, emoji: d.emoji, figli: d.rami });
      salva();
      modifica = false;
      disegna();
    } catch (errore) {
      esito.innerHTML = `<div class="avviso errore">${esc(errore.message)}</div>`;
      el.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
  }

  // ---------- Editor del riquadro ----------

  function apriEditor(id, nuovo = false) {
    const { n, padre } = trova(lezione.mappa, id);
    const radice = !padre;
    let immagine = n.immagine;
    const scarti = [];
    document.getElementById("editor-nodo")?.remove();
    const d = document.createElement("dialog");
    d.id = "editor-nodo";
    d.innerHTML = `
      <form method="dialog" class="modulo">
        <h2>${radice ? "Titolo della mappa" : nuovo ? "Nuovo concetto" : "Modifica il riquadro"}</h2>
        <label>Testo (da 1 a 3 parole) <input name="etichetta" maxlength="40" required value="${esc(n.etichetta)}"></label>
        <label>Nota breve (facoltativa) <input name="nota" maxlength="40" value="${esc(n.nota)}"></label>
        ${radice ? "" : `<label>Verbo sulla freccia (facoltativo) <input name="verbo" maxlength="30" placeholder="per esempio causa, comprende" value="${esc(n.verbo)}"></label>`}
        <fieldset class="immagine-nodo">
          <legend>Immagine</legend>
          <div class="anteprima-nodo"></div>
          <div class="azioni tre">
            <label class="pulsante">📷 Foto<input type="file" name="scatta" accept="image/*" capture="environment" hidden></label>
            <label class="pulsante">📎 Scegli<input type="file" name="scegli" accept="image/*" hidden></label>
            <button type="button" class="pulsante" data-azione="incolla">📋 Incolla</button>
          </div>
          <div class="cerca">
            <input name="ricerca" placeholder="Cerca su Wikipedia" value="${esc(n.ricerca || n.etichetta)}">
            <button type="button" class="pulsante" data-azione="cerca">🔎 Cerca</button>
          </div>
          <p class="suggerimento">Le immagini trovate vengono dalle voci di Wikipedia in italiano e hanno una licenza libera: un adulto controlli quelle scelte.</p>
          <div class="risultati"></div>
          <label>Oppure un'emoji <input name="emoji" maxlength="8" value="${esc(n.emoji)}"></label>
          <button type="button" class="testo" data-azione="togli">Togli l'immagine e usa l'emoji</button>
          <div class="esito-immagine"></div>
        </fieldset>
        <div class="azioni">
          <button value="salva" class="primario">Salva</button>
          <button value="annulla" formnovalidate class="pulsante">Annulla</button>
          ${radice ? "" : `<button type="button" class="testo pericolo" data-azione="elimina">Elimina${n.figli.length ? " con i suoi concetti" : ""}</button>`}
        </div>
      </form>`;
    document.body.append(d);
    const f = d.querySelector("form");
    const esito = d.querySelector(".esito-immagine");
    const anteprima = async () => {
      const box = d.querySelector(".anteprima-nodo");
      if (immagine) {
        const url = await indirizzo(immagine.id);
        box.innerHTML = `<img alt="Immagine scelta" src="${url}">${immagine.fonte ? `<small>${esc(immagine.fonte.voce)}, ${esc(immagine.fonte.licenza || "licenza libera")}</small>` : ""}`;
      } else {
        box.innerHTML = `<span class="nodo-emoji">${esc(f.emoji.value || "•")}</span>`;
      }
    };
    const usaBlob = async (blob, fonte = null) => {
      const id = await salvaImmagine(await riduci(blob));
      scarti.push(id);
      immagine = { id, fonte };
      esito.innerHTML = "";
      anteprima();
    };
    for (const nome of ["scatta", "scegli"]) {
      f[nome].addEventListener("change", async () => {
        if (f[nome].files[0]) await usaBlob(f[nome].files[0]).catch(() => (esito.innerHTML = `<div class="avviso errore">Questa immagine non si apre.</div>`));
        f[nome].value = "";
      });
    }
    d.addEventListener("paste", (e) => {
      const file = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/"));
      if (file) { e.preventDefault(); usaBlob(file); }
    });
    f.emoji.addEventListener("input", () => { if (!immagine) anteprima(); });
    f.ricerca.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); cerca(); } });

    async function cerca() {
      const termine = f.ricerca.value.trim();
      const box = d.querySelector(".risultati");
      if (!termine) return;
      box.innerHTML = `<div class="attesa"><span class="rotella"></span> Cerco…</div>`;
      try {
        const trovati = await cercaSuWikipedia(termine);
        box.innerHTML = trovati.length
          ? trovati.map((t, i) => `<button type="button" class="risultato" data-i="${i}"><img alt="" src="${esc(t.anteprima)}"><span>${esc(t.voce)}</span></button>`).join("")
          : `<p class="suggerimento">Nessuna immagine trovata. Prova con un'altra parola.</p>`;
        box.querySelectorAll(".risultato").forEach((b) => b.addEventListener("click", async () => {
          const t = trovati[+b.dataset.i];
          esito.innerHTML = `<div class="attesa"><span class="rotella"></span> Scarico l'immagine…</div>`;
          try {
            const blob = await (await fetch(t.anteprima)).blob();
            await usaBlob(blob, { voce: t.voce, file: t.file, ...(await licenza(t.file)) });
          } catch {
            esito.innerHTML = `<div class="avviso errore">Non riesco a scaricare questa immagine. Provane un'altra.</div>`;
          }
        }));
      } catch (errore) {
        box.innerHTML = `<div class="avviso errore">${esc(errore.message || "Ricerca non riuscita: controlla la connessione.")}</div>`;
      }
    }

    d.addEventListener("click", async (e) => {
      const azione = e.target.closest("button")?.dataset.azione;
      if (azione === "cerca") cerca();
      if (azione === "togli") { immagine = null; anteprima(); }
      if (azione === "incolla") {
        try {
          for (const voce of await navigator.clipboard.read()) {
            const tipo = voce.types.find((t) => t.startsWith("image/"));
            if (tipo) { await usaBlob(await voce.getType(tipo)); return; }
          }
          esito.innerHTML = `<div class="avviso info">Negli appunti non c'è un'immagine.</div>`;
        } catch {
          esito.innerHTML = `<div class="avviso info">Il browser non permette di leggere gli appunti: tieni premuto il campo Testo e scegli Incolla, oppure usa Scegli.</div>`;
        }
      }
      if (azione === "elimina" && confirm(`Eliminare «${n.etichetta || "questo riquadro"}»${n.figli.length ? " e i concetti collegati" : ""}?`)) {
        padre.figli = padre.figli.filter((x) => x.id !== n.id);
        await eliminaImmagini([...scarti, ...idsImmagini(n)]);
        salva();
        d.close("eliminato");
      }
    });
    d.addEventListener("close", async () => {
      if (d.returnValue === "salva") {
        n.etichetta = f.etichetta.value.trim();
        n.nota = f.nota.value.trim();
        if (!radice) n.verbo = f.verbo.value.trim();
        n.emoji = f.emoji.value.trim();
        n.ricerca = f.ricerca.value.trim();
        const vecchia = n.immagine?.id;
        n.immagine = immagine;
        await eliminaImmagini([...scarti, vecchia].filter((x) => x && x !== immagine?.id));
        salva();
      } else if (d.returnValue !== "eliminato") {
        await eliminaImmagini(scarti);
        if (nuovo) { padre.figli = padre.figli.filter((x) => x.id !== n.id); salva(); }
      }
      d.remove();
      disegna();
    });
    anteprima();
    d.showModal();
    if (nuovo) f.etichetta.focus();
  }

  disegna();
}
