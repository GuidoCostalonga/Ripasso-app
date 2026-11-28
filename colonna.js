// Operazioni in colonna guidate: addizione, sottrazione, moltiplicazione e
// divisione. Ogni operazione diventa una griglia di caselle e una sequenza di
// passi; per ogni passo c'è la cifra attesa e la spiegazione da leggere.

const NOMI = ["u", "da", "h", "k", "dak", "hk", "M"];

// "12,5" -> { intero: 125n come numero, decimali: 1 }
function leggiNumero(testo) {
  const t = String(testo).trim().replace(/\./g, "").replace(/\s/g, "");
  if (!/^\d+(,\d+)?$/.test(t)) throw new Error(`«${testo}» non è un numero valido. Usa solo cifre e, se serve, la virgola.`);
  const [i, d = ""] = t.split(",");
  return { cifre: (i.replace(/^0+(?=\d)/, "") + d), decimali: d.length };
}

function allinea(numeri) {
  const dec = Math.max(...numeri.map((n) => n.decimali));
  return { dec, valori: numeri.map((n) => n.cifre + "0".repeat(dec - n.decimali)) };
}

// Etichette delle colonne (u, da, h... e d, c, m dopo la virgola).
function etichette(larghezza, dec) {
  const decimali = ["d", "c", "m", "dm", "cm", "mm"];
  return Array.from({ length: larghezza }, (_, i) => {
    const pos = larghezza - 1 - i - dec;
    return pos >= 0 ? NOMI[pos] || "" : decimali[-pos - 1] || "";
  });
}

function scriviNumero(cifre, dec) {
  const s = cifre.replace(/^0+(?=\d)/, "");
  if (!dec) return s;
  const p = s.padStart(dec + 1, "0");
  return p.slice(0, -dec) + "," + p.slice(-dec);
}

function cifreSu(valore, larghezza) {
  return valore.padStart(larghezza, " ").split("").map((c) => (c === " " ? "" : c));
}

export function addizione(testi) {
  if (testi.length < 2 || testi.length > 4) throw new Error("Scrivi da 2 a 4 numeri da sommare.");
  const { dec, valori } = allinea(testi.map(leggiNumero));
  const somma = valori.reduce((a, v) => a + BigInt(v), 0n).toString();
  const L = Math.max(somma.length, ...valori.map((v) => v.length));
  const nomi = etichette(L, dec);
  const passi = [];
  let riporto = 0;
  for (let c = L - 1; c >= 0; c--) {
    const presenti = valori.map((v) => v.padStart(L, " ")[c]).filter((x) => x !== " ").map(Number);
    const s = presenti.reduce((a, b) => a + b, 0) + riporto;
    let spiega;
    if (!presenti.length) spiega = `Non ci sono altre cifre: scrivi il riporto ${s}.`;
    else {
      spiega = `Colonna ${nomi[c]}: ${presenti.join(" più ")}${riporto ? ` più ${riporto} di riporto` : ""} fa ${s}.`;
      spiega += s >= 10 ? ` Scrivi ${s % 10} e riporta ${Math.floor(s / 10)} nella colonna a sinistra.` : ` Scrivi ${s}.`;
    }
    passi.push({ riga: "risultato", colonna: c, attesa: String(s % 10), spiega, riporto: s >= 10 ? { colonna: c - 1, valore: String(Math.floor(s / 10)) } : null });
    riporto = Math.floor(s / 10);
    if (c === 0 && riporto) throw new Error("Errore interno nel calcolo dei riporti.");
  }
  return {
    tipo: "addizione", simbolo: "+", L, dec, etichette: nomi,
    righe: valori.map((v, i) => ({ tipo: "dato", segno: i === valori.length - 1 ? "+" : "", celle: cifreSu(v, L) })),
    passi, esito: scriviNumero(somma, dec),
  };
}

export function sottrazione(testi) {
  if (testi.length !== 2) throw new Error("Per la sottrazione scrivi due numeri.");
  const { dec, valori } = allinea(testi.map(leggiNumero));
  const [a, b] = valori.map(BigInt);
  if (a < b) throw new Error("Il primo numero è più piccolo del secondo: in colonna si toglie il più piccolo dal più grande.");
  const L = Math.max(...valori.map((v) => v.length));
  const sopra = valori[0].padStart(L, "0").split("").map(Number);
  const sotto = valori[1].padStart(L, "0").split("").map(Number);
  const diff = (a - b).toString().padStart(L, "0");
  const passi = [];
  const prestiti = Array(L).fill("");
  for (let c = L - 1; c >= 0; c--) {
    const nome = etichette(L, dec)[c];
    let t = sopra[c];
    let spiega;
    if (t < sotto[c]) {
      // prende in prestito dalla prima colonna a sinistra che non è zero
      let k = c - 1;
      while (sopra[k] === 0) k--;
      sopra[k] -= 1;
      prestiti[k] = String(sopra[k]);
      for (let j = k + 1; j < c; j++) { sopra[j] = 9; prestiti[j] = "9"; }
      t += 10;
      prestiti[c] = String(t);
      spiega = `Colonna ${nome}: ${t - 10} meno ${sotto[c]} non si può. Prendi in prestito 1 dalla colonna a sinistra: diventa ${t}. ${t} meno ${sotto[c]} fa ${t - sotto[c]}.`;
    } else {
      spiega = `Colonna ${nome}: ${t} meno ${sotto[c]} fa ${t - sotto[c]}.`;
    }
    const prestitiOra = [...prestiti];
    passi.push({ riga: "risultato", colonna: c, attesa: String(t - sotto[c]), spiega, prestiti: prestitiOra });
  }
  // gli zeri iniziali del risultato non si scrivono, tranne l'ultimo prima della virgola
  const primaUtile = Math.min(diff.search(/[1-9]/) === -1 ? L - 1 - dec : diff.search(/[1-9]/), L - 1 - dec);
  const passiUtili = passi.filter((p) => p.colonna >= primaUtile);
  return {
    tipo: "sottrazione", simbolo: "−", L, dec, etichette: etichette(L, dec),
    righe: [{ tipo: "dato", segno: "", celle: cifreSu(valori[0], L) }, { tipo: "dato", segno: "−", celle: cifreSu(valori[1], L) }],
    passi: passiUtili, esito: scriviNumero(diff, dec),
  };
}

export function moltiplicazione(testi) {
  if (testi.length !== 2) throw new Error("Per la moltiplicazione scrivi due numeri.");
  const nums = testi.map(leggiNumero);
  const decTot = nums[0].decimali + nums[1].decimali;
  const [x, y] = nums.map((n) => n.cifre.replace(/^0+(?=\d)/, ""));
  if (y.length > 3) throw new Error("Il secondo fattore può avere al massimo 3 cifre.");
  const prodotto = (BigInt(x) * BigInt(y)).toString();
  const parziali = y.split("").reverse().map((d, j) => (BigInt(x) * BigInt(d)).toString() + "0".repeat(j));
  const L = Math.max(prodotto.length, x.length, y.length, ...parziali.map((p) => p.length));
  const nomi = etichette(L, 0);
  const righe = [
    { tipo: "dato", segno: "", celle: cifreSu(x, L) },
    { tipo: "dato", segno: "×", celle: cifreSu(y, L) },
  ];
  const passi = [];
  const xs = x.split("").reverse();
  y.split("").reverse().forEach((d, j) => {
    const riga = `parziale${j}`;
    righe.push({ tipo: "parziale", id: riga, spostamento: j });
    let riporto = 0;
    xs.forEach((cx, i) => {
      const p = +cx * +d + riporto;
      const colonna = L - 1 - j - i;
      const inizio = i === 0 && j > 0 ? `Riga ${j + 1}: moltiplichi per ${d}, che vale ${j === 1 ? "decine" : "centinaia"}, quindi parti spostato di ${j} ${j === 1 ? "posto" : "posti"} a sinistra (al posto vuoto c'è il trattino). ` : i === 0 ? `Moltiplichi per ${d}. ` : "";
      const conto = `${inizio}${cx} per ${d}${riporto ? ` più ${riporto} di riporto` : ""} fa ${p}.`;
      if (i < xs.length - 1) {
        passi.push({ riga, colonna, attesa: String(p % 10), spiega: conto + (p >= 10 ? ` Scrivi ${p % 10} e tieni a mente il riporto ${Math.floor(p / 10)}.` : ` Scrivi ${p}.`) });
      } else if (p >= 10) {
        passi.push({ riga, colonna, attesa: String(p % 10), spiega: conto + ` È l'ultima cifra: scrivi ${p}, cominciando dal ${p % 10}.` });
        passi.push({ riga, colonna: colonna - 1, attesa: String(Math.floor(p / 10)), spiega: `Ora scrivi ${Math.floor(p / 10)} davanti.` });
      } else {
        passi.push({ riga, colonna, attesa: String(p), spiega: conto + ` Scrivi ${p}.` });
      }
      riporto = Math.floor(p / 10);
    });
  });
  if (y.length > 1) {
    let riporto = 0;
    for (let c = L - 1; c >= L - prodotto.length; c--) {
      // gli zeri aggiunti al posto dei trattini non si contano
      const colonna = parziali.map((p, j) => (c > L - 1 - j ? " " : p.padStart(L, " ")[c])).filter((v) => v !== " ").map(Number);
      const s = colonna.reduce((a, b) => a + b, 0) + riporto;
      const testoColonna = colonna.length > 1 || (colonna.length && riporto) ? `${colonna.join(" più ")}${riporto ? ` più ${riporto} di riporto` : ""} fa ${s}` : colonna.length ? `c'è solo ${s}` : `c'è solo il riporto ${s}`;
      passi.push({ riga: "risultato", colonna: c, attesa: String(s % 10), spiega: `${c === L - 1 ? "Ora somma le righe. " : ""}Colonna ${nomi[c]}: ${testoColonna}. Scrivi ${s % 10}${s >= 10 ? ` e riporta ${Math.floor(s / 10)}` : ""}.`, riporto: s >= 10 ? { colonna: c - 1, valore: String(Math.floor(s / 10)) } : null });
      riporto = Math.floor(s / 10);
    }
  }
  return {
    tipo: "moltiplicazione", simbolo: "×", L, dec: 0, etichette: nomi, righe, passi, unaRiga: y.length === 1,
    esito: scriviNumero(prodotto, decTot),
    nota: decTot ? `I fattori hanno ${decTot} ${decTot === 1 ? "cifra decimale" : "cifre decimali"} in tutto: nel risultato la virgola va ${decTot === 1 ? "prima dell'ultima cifra" : `prima delle ultime ${decTot} cifre`}. Risultato: ${scriviNumero(prodotto, decTot)}.` : "",
  };
}

// Divisione con divisore fino a 2 cifre, numeri interi: si scrivono le cifre
// del quoziente; i resti parziali li mostra l'app con la spiegazione.
export function divisione(testi) {
  if (testi.length !== 2) throw new Error("Per la divisione scrivi due numeri.");
  const [a, b] = testi.map(leggiNumero);
  if (a.decimali || b.decimali) throw new Error("Per ora la divisione in colonna funziona con i numeri interi.");
  const dividendo = a.cifre.replace(/^0+(?=\d)/, "");
  const divisore = Number(b.cifre);
  if (!divisore) throw new Error("Non si può dividere per zero.");
  if (b.cifre.replace(/^0+/, "").length > 2) throw new Error("Il divisore può avere al massimo 2 cifre.");
  const passi = [];
  const resti = [];
  let parte = 0;
  let i = 0;
  // primo gruppo di cifre che contiene il divisore
  while (i < dividendo.length && parte * 10 + +dividendo[i] < divisore && i < dividendo.length - 1) { parte = parte * 10 + +dividendo[i]; i++; }
  parte = parte * 10 + +dividendo[i];
  let quoziente = "";
  const primo = i;
  for (; i < dividendo.length; i++) {
    if (i > primo) parte = parte * 10 + +dividendo[i];
    const q = Math.floor(parte / divisore);
    const r = parte - q * divisore;
    const intro = i === primo
      ? `Prendi ${parte} (${i + 1 === 1 ? "la prima cifra" : `le prime ${i + 1} cifre`}). `
      : `Abbassa la cifra ${dividendo[i]}: ottieni ${parte}. `;
    passi.push({ riga: "quoziente", colonna: quoziente.length, attesa: String(q), spiega: `${intro}Quante volte sta ${divisore} in ${parte}? ${q} ${q === 1 ? "volta" : "volte"}, perché ${q} per ${divisore} fa ${q * divisore}${q * divisore !== parte ? `, e ${q + 1} per ${divisore} fa ${(q + 1) * divisore}, che è troppo` : ""}. Scrivi ${q}.`, resto: { indice: i, valore: r, parte } });
    quoziente += q;
    resti.push({ indice: i, valore: r });
    parte = r;
  }
  return { tipo: "divisione", dividendo, divisore: String(divisore), passi, quoziente, resto: parte, esito: `${quoziente}${parte ? ` con resto ${parte}` : ""}` };
}

export function prepara(tipo, testo) {
  const separatori = { addizione: /\+/, sottrazione: /[-−]/, moltiplicazione: /[x×*·]/i, divisione: /[:÷/]/ };
  const pezzi = testo.split(separatori[tipo]).map((s) => s.trim()).filter(Boolean);
  return { addizione, sottrazione, moltiplicazione, divisione }[tipo](pezzi);
}
