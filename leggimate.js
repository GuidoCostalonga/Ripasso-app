// Lettura in italiano di formule scritte in LaTeX e voce condivisa.

const SIMBOLI = {
  "+": " più ", "-": " meno ", "−": " meno ", "=": " uguale ", "<": " minore di ", ">": " maggiore di ",
  ":": " diviso ", "/": " diviso ", "%": " per cento ", "(": " aperta tonda ", ")": " chiusa tonda ",
  "[": " aperta quadra ", "]": " chiusa quadra ", "|": " valore assoluto ", "!": " fattoriale ", "'": " primo ",
};

const COMANDI = {
  times: " per ", cdot: " per ", div: " diviso ", pm: " più o meno ", le: " minore o uguale a ", leq: " minore o uguale a ",
  ge: " maggiore o uguale a ", geq: " maggiore o uguale a ", ne: " diverso da ", neq: " diverso da ", approx: " circa uguale a ",
  pi: " pi greco ", alpha: " alfa ", beta: " beta ", gamma: " gamma ", delta: " delta ", Delta: " delta maiuscola ",
  theta: " teta ", lambda: " lambda ", mu: " mi ", sigma: " sigma ", omega: " omega ", infty: " infinito ",
  degree: " gradi ", circ: " gradi ", perp: " perpendicolare a ", parallel: " parallelo a ", angle: " angolo ",
  in: " appartiene a ", notin: " non appartiene a ", subset: " è contenuto in ", cup: " unione ", cap: " intersezione ",
  emptyset: " insieme vuoto ", varnothing: " insieme vuoto ", to: " tende a ", rightarrow: " implica ", Rightarrow: " implica ",
  lbrace: " aperta graffa ", rbrace: " chiusa graffa ", lbrack: " aperta quadra ", rbrack: " chiusa quadra ", "{": " aperta graffa ", "}": " chiusa graffa ",
  ",": " ", ";": " ", quad: " ", qquad: " ", ldots: " eccetera ", dots: " eccetera ", cdots: " eccetera ",
  overline: "", left: "", right: "", mathrm: "", text: "", textrm: "", mathbf: "", displaystyle: "",
};

const POTENZE = { 2: " al quadrato", 3: " al cubo" };
const RADICI = { 2: "radice quadrata di ", 3: "radice cubica di " };

// Legge un gruppo tra graffe a partire da i (che punta a "{"); restituisce [contenuto, nuovo indice].
function gruppo(s, i) {
  while (s[i] === " ") i++;
  if (s[i] !== "{") {
    if (s[i] === "\\") { const m = s.slice(i).match(/^\\[a-zA-Z]+/); return [m[0], i + m[0].length]; }
    return [s[i] ?? "", i + 1];
  }
  let livello = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === "\\") { j++; continue; }
    if (s[j] === "{") livello++;
    if (s[j] === "}" && --livello === 0) return [s.slice(i + 1, j), j + 1];
  }
  return [s.slice(i + 1), s.length];
}

const semplice = (t) => /^\s*[\w,]+\s*$/.test(t);

export function latexInItaliano(s) {
  let out = "";
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c === "\\") {
      const m = s.slice(i).match(/^\\([a-zA-Z]+|.)/);
      const nome = m[1];
      i += m[0].length;
      if (nome === "frac" || nome === "dfrac" || nome === "tfrac") {
        const [a, i1] = gruppo(s, i);
        const [b, i2] = gruppo(s, i1);
        i = i2;
        const A = latexInItaliano(a), B = latexInItaliano(b);
        out += semplice(a) && semplice(b) ? ` ${A} fratto ${B} ` : ` frazione: sopra ${A}, sotto ${B}, fine frazione `;
      } else if (nome === "sqrt") {
        let indice = "2";
        if (s[i] === "[") { const f = s.indexOf("]", i); indice = s.slice(i + 1, f); i = f + 1; }
        const [a, i1] = gruppo(s, i);
        i = i1;
        out += ` ${RADICI[indice] || `radice di indice ${latexInItaliano(indice)} di `}${latexInItaliano(a)}${semplice(a) ? "" : ", fine radice"} `;
      } else if (["cancel", "bcancel", "xcancel", "sout"].includes(nome)) {
        const [a, i1] = gruppo(s, i);
        i = i1;
        out += ` barrato ${latexInItaliano(a)}, fine barrato `;
      } else if (nome === "boxed") {
        const [a, i1] = gruppo(s, i);
        i = i1;
        out += ` ${latexInItaliano(a)} `;
      } else if (nome === "textcolor" || nome === "colorbox") {
        const [, i1] = gruppo(s, i);
        const [a, i2] = gruppo(s, i1);
        i = i2;
        out += ` ${latexInItaliano(a)} `;
      } else if (nome === "color") {
        i = gruppo(s, i)[1];
      } else if (nome === "text" || nome === "textrm" || nome === "mathrm") {
        const [a, i1] = gruppo(s, i);
        i = i1;
        out += ` ${a} `;
      } else if (nome in COMANDI) {
        out += COMANDI[nome];
      } else if (nome === "{" || nome === "}") {
        out += COMANDI[nome];
      } else {
        out += ` ${nome} `;
      }
    } else if (c === "^") {
      const [a, i1] = gruppo(s, i + 1);
      i = i1;
      out += POTENZE[a.trim()] || ` elevato alla ${latexInItaliano(a)}${semplice(a) ? "" : ", fine esponente"} `;
    } else if (c === "_") {
      const [a, i1] = gruppo(s, i + 1);
      i = i1;
      out += ` con indice ${latexInItaliano(a)} `;
    } else if (c === "{" || c === "}") {
      // "{,}" è la virgola decimale di MathLive
      if (s.startsWith("{,}", i)) { out += ","; i += 3; } else i++;
    } else if (c in SIMBOLI) {
      out += SIMBOLI[c];
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out.replace(/\s+/g, " ").replace(/\s+,/g, ",").trim();
}

function voceItaliana() {
  const voci = window.speechSynthesis?.getVoices() || [];
  return voci.find((v) => v.lang === "it-IT" && v.localService) || voci.find((v) => v.lang?.startsWith("it")) || null;
}

export function parla(testo, { velocita = 0.85, interrompi = true } = {}) {
  const s = window.speechSynthesis;
  if (!s || !testo) return;
  if (interrompi) s.cancel();
  const u = new SpeechSynthesisUtterance(testo);
  u.lang = "it-IT";
  u.rate = velocita;
  const v = voceItaliana();
  if (v) u.voice = v;
  s.speak(u);
}
