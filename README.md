# Ripasso

App per il ripasso a casa, pensata per la famiglia. Si apre dal browser del telefono e si può aggiungere alla schermata iniziale come un'app normale.

## Che cosa fa

| Funzione | Come funziona |
|---|---|
| Foto, schermate o PDF della lezione | Si scattano, si scelgono o si incollano fino a 6 foto o schermate di libro, quaderno o appunti, oppure si allega un PDF fino a 20 MB |
| Libri in PDF | Si carica un libro in PDF, di studio o da leggere (romanzi, racconti): resta nel telefono. Si sceglie un capitolo dall'indice o un intervallo di pagine, da leggere e ascoltare con il righello oppure da trasformare in ripasso (fino a 40 pagine, 20 se fotografate). Per la narrativa il ripasso riguarda trama, personaggi, luoghi e parole difficili. L'app ricorda dove si è arrivati |
| Scheda di ripasso | Riassunto breve e parole chiave, scritti per la classe del ragazzo |
| Mappa concettuale | Claude prepara la mappa della lezione (titolo, rami colorati, concetti con verbi sulle frecce) con un'emoji per ogni concetto, secondo le indicazioni per i DSA; oppure la si crea da zero. Ogni riquadro si modifica e riceve un'immagine: foto, immagine scelta o incollata, oppure trovata nelle voci di Wikipedia in italiano con licenza libera (fonti elencate sotto la mappa). Zoom e stampa in A4 orizzontale |
| Matematica | Quaderno con frazioni, potenze, radici e parentesi scritte come sul quaderno (anche dal telefono), un passaggio per riga: Barra e Riquadra sulla parte selezionata, colori, Ricopia per il passaggio successivo, lettura in italiano di ogni riga, esercizio ricopiato da una foto e controllo del passaggio con un suggerimento che non dà la soluzione. Operazioni in colonna guidate (addizione e sottrazione anche con la virgola, moltiplicazione, divisione), con colonne colorate u da h, riporti e aiuto a voce. Calcolatrice parlante e formulario |
| Verifica | Domande a scelta multipla con correzione immediata e spiegazione |
| Domande aperte | Il ragazzo risponde con parole sue e riceve una correzione gentile |
| Schede da ripetere | Ripasso a intervalli: una scheda ricordata torna dopo 1, 2, 4, 7, 15 e 30 giorni; una dimenticata torna il giorno dopo |
| Ascolto con righello | Il pulsante Ascolta legge ad alta voce la pagina frase per frase, con una fascia colorata che segue la frase letta e oscura il resto; toccando una frase si riparte da lì; la velocità si regola; il Righello si può usare anche in silenzio, seguendo il dito. Usa la voce del telefono: gratis e senza rete |
| Carattere ad alta leggibilità | Leggio (medie, superiori, adulti) e Leggio Scuola (primi lettori): b d p q con forme diverse, testo più arioso. In automatico Leggio Scuola per le elementari e Leggio dalle medie; si cambia in Opzioni |
| PDF e stampa | Pulsante «📄 PDF e stampa» su lezione (scheda, mappa, verifica da svolgere, soluzioni, domande aperte con le righe, schede da ritagliare, risultati), mappa (foglio orizzontale con le fonti delle immagini), quaderno di matematica e operazioni in colonna. Anteprima in fogli A4, poi Scarica PDF, Condividi (per esempio su WhatsApp) o Stampa |
| Più figli | Un profilo per ciascuno, con nome e classe |
| Spazio genitori | Lezioni caricate, media delle verifiche, schede in attesa, lezioni da riprendere |
| Copia di sicurezza | Si scarica un file con tutti i dati e lo si ripristina su un altro telefono |

Il riassunto, le domande e le correzioni li prepara Claude, il modello di intelligenza artificiale di Anthropic, leggendo direttamente le foto o il PDF. L'app chiede di usare solo il contenuto della lezione, senza aggiungere nulla.

## Privacy

- Lezioni, risultati e chiave di accesso restano **solo nel browser del telefono** che si usa. Non c'è nessun server dell'app.
- Le foto e i PDF vengono inviati al servizio di intelligenza artificiale scelto in Opzioni solo per preparare il ripasso e non vengono salvati dall'app. Con Claude e la chiave a pagamento Anthropic non li usa per addestrare i modelli; con un altro servizio valgono le sue condizioni.
- Le immagini delle mappe restano nel telefono; la ricerca su Wikipedia invia solo la parola cercata.
- Il repository è pubblico, ma contiene solo il programma: nessun dato della famiglia.

## Messa in linea con GitHub Pages (una volta sola)

1. Nel repository aprire **Settings**, poi **Pages**.
2. In **Source** scegliere **Deploy from a branch**, ramo `main`, cartella `/ (root)`, e salvare.
3. Dopo un paio di minuti l'app è raggiungibile all'indirizzo `https://guidocostalonga.github.io/Ripasso-app/`.

## Prima configurazione sul telefono

1. Un adulto crea una chiave di accesso su [platform.claude.com](https://platform.claude.com/settings/keys) e, nella stessa area, imposta un tetto di spesa mensile.
2. Aprire l'indirizzo dell'app e incollare la chiave in **Opzioni**.
3. Aggiungere i profili dei figli.
4. Aggiungere l'app alla schermata iniziale: su iPhone con Safari, pulsante Condividi e poi "Aggiungi a Home"; su Android con Chrome, menu e poi "Aggiungi a schermata Home".

## Servizio di intelligenza artificiale

In **Opzioni** si sceglie il servizio:

| Scelta | Come si configura |
|---|---|
| Claude di Anthropic (consigliato) | Chiave creata su platform.claude.com |
| Un modello sul dispositivo, senza internet | Si sceglie Qwen2.5 1,5B (circa 1,6 GB, Apache 2.0), Llama 3.2 3B (circa 2,3 GB, Llama 3.2 Community License) o Phi-3.5 mini (circa 3,7 GB, MIT) e si scarica una volta; poi lavora offline con WebLLM. Le foto si leggono con il riconoscimento del testo di Tesseract, anch'esso sul dispositivo |
| Un altro servizio | Si sceglie OpenAI, Mistral, Google Gemini, OpenRouter, Ollama o LM Studio sul computer di casa, oppure un altro indirizzo compatibile con il formato di OpenAI; si inserisce la chiave, si carica l'elenco dei modelli e si prova il collegamento |

Con un altro servizio le foto e le pagine dei PDF vengono inviate come immagini (fino a 20 pagine): serve un modello che accetta le immagini. Le istruzioni di sicurezza per i minori restano le stesse, ma le condizioni d'uso e il trattamento dei dati sono quelli del servizio scelto: vanno controllati prima di usarlo con i ragazzi. Ollama e LM Studio funzionano solo aprendo l'app nel browser dello stesso computer.

Il modello sul dispositivo richiede WebGPU (Chrome o Edge aggiornati, Safari recente), memoria e spazio libero; è gratuito e i dati non escono dal dispositivo, ma è più lento e meno preciso di Claude e gestisce circa 9.000 caratteri di materiale per volta.

## Costi e qualità

L'app è gratuita; si paga solo l'uso di Claude, a consumo, con la chiave della famiglia. In **Opzioni** si sceglie il modello:

| Scelta | Modello | Prezzo ufficiale per milione di parti di testo (entrata / uscita) |
|---|---|---|
| Economico (predefinito) | Claude Haiku 5.5 | 0,10 / 0,50 dollari |
| Massima qualità | Claude Opus 5.5 | 4 / 20 dollari |

Il costo reale di ogni lezione dipende dal numero di pagine: conviene controllarlo su platform.claude.com dopo le prime lezioni.

## Uso da parte di minori

L'app segue le [linee guida di Anthropic per i servizi usati da minori](https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors):

- dichiara in modo visibile che schede e correzioni sono preparate da un'intelligenza artificiale e vanno controllate con il libro;
- chiede a Claude di restare sugli argomenti scolastici, di non riportare dati personali né contenuti non adatti e, se un ragazzo esprime disagio, di invitarlo a parlarne con un adulto o con il Telefono Azzurro (19696);
- tiene i dati solo sul telefono e spiega nella pagina Opzioni dove vanno foto e risposte.

I servizi gratuiti di altri fornitori sono stati esclusi perché le loro condizioni vietano le app usate da minori o prevedono l'uso dei dati inviati per addestrare i modelli.

## Struttura dei file

| File | Contenuto |
|---|---|
| `index.html` | Pagina principale e menu in basso |
| `app.js` | Pagine e interazioni |
| `ai.js` | Richieste a Claude: preparazione della lezione e correzione delle risposte aperte |
| `store.js` | Archivio locale e calendario del ripasso |
| `lettore.js` | Lettura ad alta voce e righello |
| `mappa.js` | Mappe concettuali: disegno, modifica, immagini e ricerca su Wikipedia |
| `matematica.js` | Sezione Matematica: quaderno, calcolatrice parlante, formulario, pagine delle operazioni in colonna |
| `colonna.js` | Passaggi e spiegazioni delle operazioni in colonna |
| `leggimate.js` | Lettura delle formule in italiano |
| `esporta.js` | Anteprima in fogli A4, creazione del PDF, condivisione e stampa |
| `libri.js` | Libri in PDF: caricamento, indice, lettura con ascolto, ripasso per capitoli |
| `immagini.js` | Archivio delle immagini delle mappe nel browser |
| `caratteri/` | Caratteri Leggio e Leggio Scuola con le loro licenze OFL |
| `stile.css` | Grafica, con tema chiaro e scuro automatico |
| `sw.js` | Permette di aprire l'app anche senza rete |
| `manifest.webmanifest`, `icona*` | Nome e icona per la schermata iniziale |

Non serve nessuna compilazione: sono file statici. Per provarla sul computer basta avviare `python3 -m http.server` nella cartella e aprire `http://localhost:8000`.

## Librerie esterne

Il quaderno di matematica usa MathLive 0.111.4 (licenza MIT), caricato da cdn.jsdelivr.net alla prima apertura e poi conservato per l'uso senza rete. Il modello sul dispositivo usa WebLLM 0.2.87 (Apache 2.0) e il riconoscimento del testo Tesseract.js 7.0.0 (Apache 2.0). I libri in PDF si leggono con PDF.js 6.4.299 (licenza Apache 2.0) e le pagine fotografate si ritagliano con pdf-lib 1.17.1 (MIT). Il PDF si crea con jsPDF 4.2.1 e html2canvas-pro 2.6.3 (licenza MIT), caricati dallo stesso indirizzo quando si preme Scarica PDF.

## Licenze dei caratteri

Leggio e Leggio Scuola sono distribuiti con la SIL Open Font License 1.1 (testi completi in `caratteri/licenze`). Leggio deriva da Atkinson Hyperlegible Next (Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors); Leggio Scuola deriva da Andika (Copyright 2004-2022 SIL International).
