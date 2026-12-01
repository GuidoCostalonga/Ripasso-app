// Il modello sul dispositivo lavora qui, fuori dalla pagina, così l'app resta fluida.
import { WebWorkerMLCEngineHandler } from "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.87/+esm";

const gestore = new WebWorkerMLCEngineHandler();
self.onmessage = (messaggio) => gestore.onmessage(messaggio);
