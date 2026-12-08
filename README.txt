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

È una **gara al Pro**: il primo ad arrivarci è 1°, il secondo è 2°, l'ultimo rimasto è 3°. A fine gara compare il podio.

## Regole

- Ogni vittoria fa salire di una lega. Pareggio e sconfitta non cambiano il rank.
- Il livello della partita dipende dal **rank più alto** tra i giocatori ancora in gara.
- **Gara al Pro**: chi arriva al Pro prende il primo posto libero sul podio e smette di giocare, ma resta in stanza a guardare. Gli altri continuano. Quando ne resta uno solo, prende l'ultimo posto in automatico (con 2 giocatori, il secondo posto è automatico).
- A fine gara compare il podio e il rank di tutti riparte da **Bronzo**. Nel profilo restano il numero di Pro raggiunti (`proCount`) e le gare vinte (`raceWins`).
- I brawler in partita sono scelti a caso tra quelli disponibili. Il gioco evita di riproporre quelli dell'ultima partita, quando ci sono abbastanza alternative.
- Le carte hanno un colore diverso in base alla rarità del brawler.
- Chi esce a partita in corso conta come sconfitta, è ultimo in classifica e non può vincere. La partita continua per gli altri.
- Se esce l'host o perde la connessione, la stanza si chiude per tutti e nessuno cambia rank.

## Le 8 leghe

| Lega | Coppie | Secondi per memorizzare | Brawler disponibili |
|---|---|---|---|
| Bronzo | 4 | 10 | 9 |
| Argento | 6 | 12 | 19 |
| Oro | 8 | 14 | 34 |
| Diamante | 10 | 16 | 49 |
| Mitico | 12 | 18 | 71 |
| Leggendario | 15 | 21 | 94 |
| Maestri | 18 | 25 | 111 |
| Pro | traguardo | - | - |

Il Pro non si gioca: raggiungerlo vuol dire finire la gara. Servono 7 vittorie per arrivarci partendo da Bronzo.

## Struttura del progetto

```
/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── script.js          # logica del gioco, account, stanze
│   ├── ranks.js           # le 8 leghe (coppie, secondi, brawler disponibili)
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

- **Difficoltà**: modifica `pairs`, `seconds` e `maxUnlockStep` di ogni lega in `js/ranks.js`.
- **Brawler**: in `js/brawlers.js` ogni brawler ha `unlockStep`, il livello da cui compare. Aggiungerne uno significa inserire una riga con id, nome e livello di sblocco, più l'immagine in `img/`.
- **Colori delle leghe**: nella mappa `RANK_COLORS` in `js/script.js`.
- **Colori delle rarità**: nelle regole `.card[data-rarity="..."]` in `css/style.css`.

## Provare i livelli alti

Per arrivare subito vicino al Pro, apri la console Firebase, vai in **Realtime Database → profiles → (il tuo utente)**, cambia `rank` in `7` (Maestri) e ricarica il gioco: con una vittoria arrivi al Pro. Per vedere il podio servono 2 account nella stessa stanza, e ne basta uno che vinca una partita al rank 7.

## Limiti noti

- Le regole del database permettono a qualunque utente loggato di scrivere in qualsiasi stanza e nel proprio profilo, quindi un utente esperto può modificare il proprio rank. Per un gioco tra amici va bene. Per uno pubblico servono regole più restrittive o Cloud Functions.
- Una stanza ospita al massimo 3 giocatori.
- Se l'host perde la connessione, anche solo per un attimo, la stanza si chiude.

## Crediti

Brawl Memory Online, di Alex. Brawl Stars e i suoi personaggi appartengono a Supercell. Questo è un progetto amatoriale, non affiliato né approvato da Supercell.