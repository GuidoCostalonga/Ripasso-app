// Anteprima in fogli A4 con esportazione in PDF, condivisione e stampa.
// I contenuti arrivano come blocchi HTML: l'anteprima li dispone nei fogli
// senza spezzarli, poi ogni foglio diventa una pagina del PDF.

const JSPDF = "https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm";
const H2C = "https://cdn.jsdelivr.net/npm/html2canvas-pro@2.6.3/+esm";

// Fogli A4 a 96 punti per pollice.
const MISURE = { verticale: [794, 1123], orizzontale: [1123, 794] };

function esc(t) {
  return String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function nomeFile(titolo) {
  return (titolo || "ripasso").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 60) + ".pdf";
}

function nuovoFoglio(contenitore, orientamento, intestazione) {
  const f = document.createElement("section");
  f.className = `foglio ${orientamento}`;
  f.innerHTML = `
    <header class="foglio-testa">${intestazione}</header>
    <div class="foglio-corpo"></div>
    <footer class="foglio-piede"></footer>`;
  contenitore.append(f);
  return f;
}

/**
 * sezioni: [{ orientamento: "verticale" | "orizzontale", blocchi: [html], adatta?: (corpo) => Promise }]
 * Con "adatta" la sezione occupa un solo foglio e la funzione ridimensiona il contenuto.
 */
export async function apriAnteprima({ titolo, sottotitolo = "", sezioni }) {
  document.getElementById("anteprima-stampa")?.remove();
  const data = new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
  const intestazione = `<strong>${esc(titolo)}</strong><span>${esc(sottotitolo)}${sottotitolo ? " · " : ""}${data}</span>`;
  const ov = document.createElement("div");
  ov.id = "anteprima-stampa";
  ov.setAttribute("role", "dialog");
  ov.setAttribute("aria-label", "Anteprima di stampa");
  ov.innerHTML = `
    <div class="anteprima-barra">
      <button type="button" class="primario" data-a="pdf">📄 Scarica PDF</button>
      ${navigator.canShare ? '<button type="button" class="pulsante" data-a="condividi">📤 Condividi</button>' : ""}
      <button type="button" class="pulsante" data-a="stampa">🖨 Stampa</button>
      <button type="button" class="pulsante" data-a="chiudi">✕ Chiudi</button>
      <span class="anteprima-stato" aria-live="polite">Preparo i fogli…</span>
    </div>
    <div class="anteprima-fogli"></div>`;
  document.body.append(ov);
  document.body.classList.add("con-anteprima");
  const fogliBox = ov.querySelector(".anteprima-fogli");
  const stato = ov.querySelector(".anteprima-stato");

  // Disposizione dei blocchi nei fogli.
  for (const s of sezioni) {
    let foglio = nuovoFoglio(fogliBox, s.orientamento, intestazione);
    let corpo = foglio.querySelector(".foglio-corpo");
    if (s.adatta) {
      corpo.innerHTML = s.blocchi.join("");
      await s.adatta(corpo);
      continue;
    }
    for (const html of s.blocchi) {
      const tmp = document.createElement("div");
      tmp.innerHTML = html;
      const blocco = tmp.firstElementChild || tmp;
      corpo.append(blocco);
      await attendiImmagini(blocco);
      if (corpo.scrollHeight > corpo.clientHeight + 1 && corpo.children.length > 1) {
        blocco.remove();
        foglio = nuovoFoglio(fogliBox, s.orientamento, intestazione);
        corpo = foglio.querySelector(".foglio-corpo");
        corpo.append(blocco);
      }
    }
  }
  const fogli = [...fogliBox.querySelectorAll(".foglio")];
  fogli.forEach((f, i) => (f.querySelector(".foglio-piede").textContent = `Ripasso · pagina ${i + 1} di ${fogli.length}`));

  // Sul telefono i fogli si vedono rimpiccioliti.
  const adattaVista = () => {
    for (const f of fogli) {
      const [w] = MISURE[f.classList.contains("orizzontale") ? "orizzontale" : "verticale"];
      f.style.zoom = Math.min(1, (fogliBox.clientWidth - 16) / w);
    }
  };
  adattaVista();
  addEventListener("resize", adattaVista);
  stato.textContent = `${fogli.length} ${fogli.length === 1 ? "foglio" : "fogli"} A4`;

  const creaPdf = async () => {
    stato.textContent = "Creo il PDF…";
    ov.querySelectorAll(".anteprima-barra button").forEach((b) => (b.disabled = true));
    try {
      const [{ jsPDF }, h2c] = await Promise.all([import(JSPDF), import(H2C)]);
      const html2canvas = h2c.default || h2c;
      let pdf = null;
      for (const [i, f] of fogli.entries()) {
        stato.textContent = `Creo il PDF: pagina ${i + 1} di ${fogli.length}…`;
        const orient = f.classList.contains("orizzontale") ? "landscape" : "portrait";
        const zoom = f.style.zoom;
        f.style.zoom = 1;
        const tela = await html2canvas(f, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
        f.style.zoom = zoom;
        const img = tela.toDataURL("image/jpeg", 0.9);
        if (!pdf) pdf = new jsPDF({ orientation: orient, unit: "mm", format: "a4", compress: true });
        else pdf.addPage("a4", orient);
        const [w, h] = orient === "landscape" ? [297, 210] : [210, 297];
        pdf.addImage(img, "JPEG", 0, 0, w, h);
      }
      pdf.setProperties({ title: titolo, creator: "Ripasso" });
      stato.textContent = "PDF pronto.";
      return pdf;
    } catch (errore) {
      stato.textContent = "Non riesco a creare il PDF: controlla la connessione e riprova, oppure usa Stampa e scegli «Salva come PDF».";
      throw errore;
    } finally {
      ov.querySelectorAll(".anteprima-barra button").forEach((b) => (b.disabled = false));
    }
  };

  const chiudi = () => {
    removeEventListener("resize", adattaVista);
    removeEventListener("hashchange", chiudi);
    document.getElementById("stile-pagina-stampa")?.remove();
    document.body.classList.remove("con-anteprima");
    ov.remove();
  };

  // Tornare indietro o cambiare pagina chiude l'anteprima.
  addEventListener("hashchange", chiudi);
  ov.querySelector(".anteprima-barra").addEventListener("click", async (e) => {
    const a = e.target.closest("button")?.dataset.a;
    if (a === "chiudi") chiudi();
    if (a === "stampa") {
      fogli.forEach((f) => (f.dataset.zoom = f.style.zoom, f.style.zoom = 1));
      window.print();
      fogli.forEach((f) => (f.style.zoom = f.dataset.zoom));
    }
    if (a === "pdf") {
      const pdf = await creaPdf().catch(() => null);
      pdf?.save(nomeFile(titolo));
    }
    if (a === "condividi") {
      const pdf = await creaPdf().catch(() => null);
      if (!pdf) return;
      const file = new File([pdf.output("blob")], nomeFile(titolo), { type: "application/pdf" });
      if (navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: titolo }).catch(() => {});
      else pdf.save(nomeFile(titolo));
    }
  });
  addEventListener("keydown", function esci(e) {
    if (!document.body.contains(ov)) return removeEventListener("keydown", esci);
    if (e.key === "Escape") chiudi();
  });
  ov.querySelector("[data-a=pdf]").focus();
  return { chiudi, creaPdf, fogli };
}

function attendiImmagini(el) {
  return Promise.all([...el.querySelectorAll("img")].map((img) => (img.complete ? null : new Promise((ok) => { img.onload = img.onerror = ok; }))));
}

// Ridimensiona un contenuto largo (una mappa) per farlo stare nel foglio.
export function adattaAlFoglio(corpo, contenuto, riservato = 0) {
  const w = contenuto.scrollWidth, h = contenuto.scrollHeight;
  const scala = Math.min(1, corpo.clientWidth / w, (corpo.clientHeight - riservato) / h);
  const involucro = document.createElement("div");
  involucro.className = "adattato";
  involucro.style.cssText = `width:${w * scala}px;height:${h * scala}px;overflow:hidden;margin:0 auto;`;
  contenuto.replaceWith(involucro);
  involucro.append(contenuto);
  contenuto.style.cssText += `width:${w}px;transform:scale(${scala});transform-origin:top left;`;
  return scala;
}
