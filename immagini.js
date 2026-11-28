// Archivio delle immagini delle mappe nel browser (IndexedDB): le foto
// occupano troppo spazio per l'archivio normale, che tiene solo i testi.

const NOME = "ripasso-immagini";
const TABELLA = "immagini";
const indirizzi = new Map();

function apri() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(NOME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(TABELLA);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

async function operazione(modo, fai) {
  const db = await apri();
  return new Promise((ok, ko) => {
    const t = db.transaction(TABELLA, modo);
    const r = fai(t.objectStore(TABELLA));
    t.oncomplete = () => ok(r?.result);
    t.onerror = () => ko(t.error);
  });
}

export async function salvaImmagine(blob) {
  const id = "img-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  await operazione("readwrite", (s) => s.put(blob, id));
  return id;
}

// Indirizzo temporaneo da usare in <img src>, oppure "" se l'immagine non c'è più.
export async function indirizzo(id) {
  if (indirizzi.has(id)) return indirizzi.get(id);
  const blob = await operazione("readonly", (s) => s.get(id)).catch(() => null);
  const url = blob ? URL.createObjectURL(blob) : "";
  indirizzi.set(id, url);
  return url;
}

export async function eliminaImmagini(ids) {
  if (!ids.length) return;
  await operazione("readwrite", (s) => ids.forEach((id) => s.delete(id))).catch(() => {});
  ids.forEach((id) => indirizzi.delete(id));
}

function base64(blob) {
  return new Promise((ok) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.readAsDataURL(blob);
  });
}

// Per la copia di sicurezza: tutte le immagini come testo.
export async function esportaImmagini(ids) {
  const fuori = {};
  for (const id of ids) {
    const blob = await operazione("readonly", (s) => s.get(id)).catch(() => null);
    if (blob) fuori[id] = await base64(blob);
  }
  return fuori;
}

export async function importaImmagini(elenco) {
  for (const [id, dati] of Object.entries(elenco || {})) {
    const blob = await (await fetch(dati)).blob();
    await operazione("readwrite", (s) => s.put(blob, id));
    indirizzi.delete(id);
  }
}

// Il file originale (per esempio il PDF di un libro), oppure null.
export async function leggiBlob(id) {
  return operazione("readonly", (s) => s.get(id)).catch(() => null);
}
