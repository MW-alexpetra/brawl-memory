# Brawl Memory Online

Gioco di memoria online a tema Brawl Stars, per 1-3 giocatori. Si crea un account, si entra in una stanza privata con un codice e si sale di rank partita dopo partita, da **Bronzo I** fino a **Pro**.

Realizzato con HTML, CSS e JavaScript puro, con Firebase (Authentication e Realtime Database) come backend.

## Come si gioca

1. Crea un account con nickname e password, poi accedi.
2. Un giocatore crea la stanza e passa agli altri il **codice di 6 caratteri**.
3. Gli ospiti premono **Sono pronto**, poi l'host avvia la partita.
4. Per qualche secondo tutte le carte sono scoperte: memorizza i brawler.
5. Le carte si coprono e si rimescolano. A turno si girano due carte: se sono uguali, la coppia è tua e giochi ancora, altrimenti tocca al prossimo.
6. Vince chi trova più coppie e sale di un rank. Chi perde o pareggia resta dov'è.
7. Dalla classifica l'host preme **Continua** per iniziare subito la partita successiva.

Quando tutti i giocatori della stanza (almeno 2) sono al **Pro**, la partita successiva è la **finale**, con il podio.

## Regole

- Il livello della partita dipende dal **rank più alto** tra i giocatori presenti.
- Ogni livello ha un numero di coppie, un tempo di memorizzazione e un insieme di brawler disponibili che cresce con il rank (da 4 a 111).
- I brawler in partita sono scelti a caso tra quelli disponibili. Il gioco evita di riproporre quelli dell'ultima partita, quando ci sono abbastanza alternative.
- Le carte hanno un colore diverso in base alla rarità del brawler.
- Chi esce a partita in corso conta come sconfitta, è ultimo in classifica e non può vincere. La partita continua per gli altri.
- Se esce l'host o perde la connessione, la stanza si chiude per tutti e nessuno cambia rank.

## I 22 livelli

| Lega | Divisioni | Livelli |
|---|---|---|
| Bronzo | I, II, III | 1-3 |
| Argento | I, II, III | 4-6 |
| Oro | I, II, III | 7-9 |
| Diamante | I, II, III | 10-12 |
| Mitico | I, II, III | 13-15 |
| Leggendario | I, II, III | 16-18 |
| Maestri | I, II, III | 19-21 |
| Pro | - | 22 |

Si parte con 4 coppie e 10 secondi, e al Pro si arriva a 18 coppie (36 carte) e 25 secondi.

## Struttura del progetto

```
/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── script.js          # logica del gioco, account, stanze
│   ├── ranks.js           # i 22 livelli (coppie, secondi, brawler disponibili)
│   ├── brawlers.js        # elenco brawler, rarità e livello di sblocco
│   └── firebase-config.js # configurazione del tuo progetto Firebase
└── img/
    └── <id>.png           # un'immagine per brawler (es. shelly.png, 8_bit.png)
```

Ogni brawler in `brawlers.js` cerca la sua immagine in `img/<id>.png`. Se un file manca o ha un nome diverso (maiuscole comprese), la carta mostra solo il nome.

## Configurazione di Firebase

1. Crea un progetto su [console.firebase.google.com](https://console.firebase.google.com).
2. Aggiungi un'app **Web** e copia la configurazione in `js/firebase-config.js`:
   ```javascript
   export const firebaseConfig = {
     apiKey: "...",
     authDomain: "...",
     databaseURL: "...",
     projectId: "...",
     appId: "..."
   };
   ```
3. In **Authentication → Metodo di accesso** attiva **Email/Password**. Il nickname viene trasformato internamente in un'email del tipo `nickname@brawlmemory.game`.
4. In **Realtime Database** crea il database e imposta queste regole:
   ```json
   {
     "rules": {
       "rooms": {
         "$roomId": {
           ".read": "auth != null",
           ".write": "auth != null"
         }
       },
       "profiles": {
         "$uid": {
           ".read": "auth != null && auth.uid === $uid",
           ".write": "auth != null && auth.uid === $uid"
         }
       }
     }
   }
   ```

> La `apiKey` di Firebase nel codice web non è un segreto. La protezione dei dati sta nelle regole del database.

## Provarlo in locale

Il progetto usa i moduli JavaScript (`type="module"`), quindi non funziona aprendo `index.html` con doppio clic. Serve un piccolo server locale. Dalla cartella del progetto:

```
npx serve .
```

oppure, con Python:

```
python3 -m http.server 8000
```

Poi apri l'indirizzo che compare nel terminale (per esempio `http://localhost:8000`).

## Pubblicarlo

### Firebase Hosting

```
npm install -g firebase-tools
firebase login
firebase init hosting
firebase deploy
```

Nell'inizializzazione scegli il tuo progetto, imposta `.` come cartella pubblica, rispondi **No** a "single-page app" e **No** alla sovrascrittura di `index.html`. Per aggiornare il gioco basta rilanciare `firebase deploy`.

### GitHub Pages

Carica i file in un repository pubblico e attiva **Settings → Pages**. Poi aggiungi il dominio (es. `tuonome.github.io`) in **Firebase → Authentication → Impostazioni → Domini autorizzati**, altrimenti il login non funziona.

## Personalizzare

- **Difficoltà**: modifica `pairs` e `seconds` di ogni livello in `js/ranks.js`.
- **Brawler**: in `js/brawlers.js` ogni brawler ha `unlockStep`, il livello da cui compare. Aggiungerne uno significa inserire una riga con id, nome e livello di sblocco, più l'immagine in `img/`.
- **Colori delle leghe**: nella mappa `RANK_COLORS` in `js/script.js`.
- **Colori delle rarità**: nelle regole `.card[data-rarity="..."]` in `css/style.css`.

## Provare i livelli alti

Per arrivare subito al Pro senza giocare 22 partite, apri la console Firebase, vai in **Realtime Database → profiles → (il tuo utente)**, cambia `rank` in `22` e ricarica il gioco. Per vedere la finale servono almeno 2 account con `rank: 22` nella stessa stanza.

## Limiti noti

- Le regole del database permettono a qualunque utente loggato di scrivere in qualsiasi stanza e nel proprio profilo, quindi un utente esperto può modificare il proprio rank. Per un gioco tra amici va bene. Per uno pubblico servono regole più restrittive o Cloud Functions.
- Una stanza ospita al massimo 3 giocatori.
- Se l'host perde la connessione, anche solo per un attimo, la stanza si chiude.

## Crediti

Brawl Memory Online, di Alex. Brawl Stars e i suoi personaggi appartengono a Supercell. Questo è un progetto amatoriale, non affiliato né approvato da Supercell.