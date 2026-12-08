import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getDatabase, ref, set, get, update, onValue, onDisconnect, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";
import { ranks } from "./ranks.js";
import { brawlers } from "./brawlers.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const $ = id => document.getElementById(id);

let uid = null, roomId = null, roomData = null, unsubscribe = null, tick = null, isHost = false;
let processingGameId = null;
let profile = null;
let busy = false;
let lastBoardKey = "";
let finaleShownFor = null;
let registering = false;     // true mentre si crea un account
let authMode = "both";        // "both" = crea + accedi, "login" = solo accedi

/* ---------- COLORI DEI RANK ---------- */
const RANK_COLORS = {
  Bronzo: "#cd7f32", Argento: "#c8d0e0", Oro: "#ffd43b", Diamante: "#42d9ff",
  Mitico: "#ff4d83", Leggendario: "#ff9f1a", Maestri: "#b57bff", Pro: "#61e294"
};

function rankLabel(n) {
  const r = ranks[n - 1];
  return r.name + (r.division ? " " + r.division : "");
}

/* ---------- HELPER GIOCATORI ---------- */
// Un giocatore è "uscito" se non è più nella lista dei giocatori della stanza.
function nameOf(id) {
  return roomData?.players?.[id]?.name || roomData?.game?.names?.[id] || "Giocatore";
}

// Classifica: prima chi è ancora in stanza (per punti), poi chi è uscito (sempre ultimo).
function buildStandings(g) {
  const rows = (g.order || []).map(id => ({
    id,
    name: nameOf(id),
    score: Number(g.scores?.[id]) || 0,
    absent: !roomData?.players?.[id]
  }));
  const byScore = (a, b) => b.score - a.score;
  return [
    ...rows.filter(r => !r.absent).sort(byScore),
    ...rows.filter(r => r.absent).sort(byScore)
  ];
}

// Prossimo giocatore ancora presente dopo `from`.
function nextPresent(order, from, present) {
  const i = order.indexOf(from);
  for (let k = 1; k <= order.length; k++) {
    const id = order[(i + k) % order.length];
    if (present.includes(id)) return id;
  }
  return null;
}

function launchConfetti(el, colors, n = 40, base = 1.1) {
  el.innerHTML = Array.from({ length: n }, () =>
    `<i style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};` +
    `--d:${(base + Math.random() * 1.2).toFixed(2)}s;--t:${(1.8 + Math.random() * 1.5).toFixed(2)}s;` +
    `--x:${Math.round(Math.random() * 160 - 80)}px"></i>`
  ).join("");
}

/* ---------- ORA DEL SERVER ----------
   Firebase fornisce la differenza tra l'orologio locale e quello del server.
   Usando now() al posto di Date.now() tutti i dispositivi sono sincronizzati. */
let serverOffset = 0;
onValue(ref(db, ".info/serverTimeOffset"), snap => {
  serverOffset = snap.val() || 0;
});
function now() { return Date.now() + serverOffset; }

/* ---------- UTILITY ---------- */
function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.remove("hidden");
  setTimeout(() => $("toast").classList.add("hidden"), 2600);
}

function show(section) {
  ["auth", "home", "room", "game"].forEach(id => {
    $(id).classList.toggle("hidden", id !== section);
  });
  if (section !== "game") hideFinale();
}

// Il rank salvato va da 1 (Bronzo) a 7 (Maestri): arrivare al Pro vuol dire finire la gara.
function myRank() {
  return Math.min(Math.max(1, Number(profile?.rank) || 1), ranks.length - 1);
}

function applyAuthMode() {
  const loginOnly = authMode === "login";
  $("registerBtn").classList.toggle("hidden", loginOnly);
  $("authNote").classList.toggle("hidden", !loginOnly);
  $("loginBtn").classList.toggle("primary", loginOnly);
  $("loginBtn").classList.toggle("secondary", !loginOnly);
}

function code() { return Math.random().toString(36).slice(2, 8).toUpperCase(); }

function randInt(max) {
  const limit = Math.floor(2 ** 32 / max) * max;
  const buf = new Uint32Array(1);
  do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
  return buf[0] % max;
}

function shuffle(a) {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

const RECENT_KEY = "brawlMemoryRecent";

function pickBrawlers(available, pairs) {
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch {}

  const fresh = available.filter(b => !recent.includes(b.id));
  const old   = available.filter(b =>  recent.includes(b.id));

  // prima i "freschi", poi i recenti solo se servono per arrivare a `pairs`
  const chosen = [...shuffle(fresh), ...shuffle(old)].slice(0, pairs);

  try { localStorage.setItem(RECENT_KEY, JSON.stringify(chosen.map(b => b.id))); } catch {}
  return chosen;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- ACCOUNT E PROFILI ---------- */

function normalizeNickname(value) {
  return value.trim().toLowerCase();
}

function nicknameEmail(nickname) {
  return normalizeNickname(nickname) + "@brawlmemory.game";
}

function profileRef() {
  return ref(db, `profiles/${uid}`);
}

function getAccountData() {
  const nickname = $("accountName").value.trim();
  const password = $("accountPassword").value;

  if (!/^[a-zA-Z0-9_-]{3,16}$/.test(nickname)) {
    toast("Nickname: 3-16 caratteri, solo lettere, numeri, - e _.");
    return null;
  }

  if (password.length < 6) {
    toast("La password deve contenere almeno 6 caratteri.");
    return null;
  }

  return { nickname, password };
}

async function registerAccount() {
  const data = getAccountData();
  if (!data) return;

  try {
    registering = true;   // evita che onAuthStateChanged lo scambi per un profilo mancante
    const email = nicknameEmail(data.nickname);

    const credential = await createUserWithEmailAndPassword(
      auth,
      email,
      data.password
    );

    uid = credential.user.uid;

    profile = {
      nickname: data.nickname,
      rank: 1,
      wins: 0,
      losses: 0,
      createdAt: serverTimestamp()
    };

    await set(profileRef(), profile);

    // Dopo la registrazione si passa dall'accesso: esco e mostro solo "ACCEDI".
    authMode = "login";
    applyAuthMode();
    await signOut(auth);

    uid = null;
    profile = null;
    registering = false;

    $("accountPassword").value = "";
    show("auth");
    toast("Account creato! Ora accedi con la tua password.");

  } catch (e) {
    console.error(e);
    registering = false;
    try { await signOut(auth); } catch (_) {}

    if (e.code === "auth/email-already-in-use") {
      toast("Questo nickname è già registrato.");
    } else if (e.code === "auth/weak-password") {
      toast("La password deve contenere almeno 6 caratteri.");
    } else {
      toast("Errore durante la registrazione.");
    }
  }
}

async function loginAccount() {
  const data = getAccountData();
  if (!data) return;

  try {
    const email = nicknameEmail(data.nickname);

    const credential = await signInWithEmailAndPassword(
      auth,
      email,
      data.password
    );

    uid = credential.user.uid;

    const snap = await get(profileRef());

    if (!snap.exists()) {
      profile = {
        nickname: data.nickname,
        rank: 1,
        wins: 0,
        losses: 0,
        createdAt: serverTimestamp()
      };

      await set(profileRef(), profile);
    } else {
      profile = snap.val();
    }

    $("accountPassword").value = "";
    toast("Accesso effettuato!");

  } catch (e) {
    console.error(e);

    if (
      e.code === "auth/invalid-credential" ||
      e.code === "auth/user-not-found" ||
      e.code === "auth/wrong-password"
    ) {
      toast("Nickname o password non corretti.");
    } else {
      toast("Errore durante l'accesso.");
    }
  }
}

async function backToLobby() {
  if (!isHost || !roomData?.game) return;

  const raceOver = !!roomData.race?.over;
  const updates = { game: null, race: null };

  Object.entries(roomData.players || {}).forEach(([id, p]) => {
    updates[`players/${id}/ready`] = id === roomData.hostId;   // host pronto, gli altri no
    updates[`players/${id}/place`] = null;
    updates[`players/${id}/lastGameDone`] = null;
    // gara finita (o chi era al Pro): si riparte da Bronzo
    if (raceOver || (Number(p.rank) || 1) >= ranks.length) updates[`players/${id}/rank`] = 1;
  });

  lastBoardKey = "";
  await update(roomRef(), updates);
}

async function logoutAccount() {
  try {
    if (roomId) await leave();

    await signOut(auth);

    uid = null;
    profile = null;

    show("auth");
    toast("Hai effettuato la disconnessione.");

  } catch (e) {
    console.error(e);
    toast("Errore durante la disconnessione.");
  }
}

/* Firebase controlla automaticamente se esiste già una sessione. */
onAuthStateChanged(auth, async user => {
  if (!user) {
    uid = null;
    profile = null;
    applyAuthMode();
    show("auth");
    return;
  }

  if (registering) return;   // registrazione in corso: il profilo non è ancora stato salvato
  authMode = "both";

  try {
    uid = user.uid;

    const snap = await get(profileRef());

    if (!snap.exists()) {
      await signOut(auth);
      toast("Profilo non trovato. Effettua nuovamente la registrazione.");
      return;
    }

    profile = snap.val();

    $("profileName").textContent = profile.nickname;
    show("home");

  } catch (e) {
    console.error(e);
    toast("Impossibile caricare il tuo profilo.");
  }
});

function roomRef() { return ref(db, `rooms/${roomId}`); }

/* ---------- STANZA ---------- */
async function createRoom() {
  try {
    roomId = code();
    isHost = true;
    const player = { name: profile.nickname, rank: myRank(), ready: true, joinedAt: Date.now() };
    await set(roomRef(), { hostId: uid, createdAt: serverTimestamp(), players: { [uid]: player }, game: null });
    // Se l'host chiude la pagina o perde la connessione, la stanza si chiude subito.
    await onDisconnect(roomRef()).remove();
    enterRoom();
  } catch (e) {
    console.error(e);
    toast("Non riesco a creare la stanza. Controlla Firebase e la connessione.");
  }
}

async function joinRoom() {
  try {
    roomId = $("roomCodeInput").value.trim().toUpperCase();
    isHost = false;
    if (!/^[A-Z0-9]{6}$/.test(roomId)) { toast("Inserisci un codice valido di 6 caratteri."); return; }
    const snap = await get(roomRef());
    if (!snap.exists()) { toast("Stanza non trovata."); return; }
    const data = snap.val(), players = Object.keys(data.players || {});
    if (players.length >= 3 && !data.players[uid]) { toast("La stanza è già piena."); return; }
    if (data.game && data.game.phase !== "lobby") { toast("La partita è già iniziata."); return; }
    await set(ref(db, `rooms/${roomId}/players/${uid}`), { name: profile.nickname, rank: myRank(), ready: false, joinedAt: Date.now()});
    // Se il giocatore perde la connessione, esce dalla stanza (la partita continua).
    await onDisconnect(ref(db, `rooms/${roomId}/players/${uid}`)).remove();
    enterRoom();
  } catch (e) {
    console.error(e);
    toast("Errore durante l'accesso alla stanza.");
  }
}

function enterRoom() {
  show("room");
  $("roomCode").textContent = roomId;
  if (unsubscribe) unsubscribe();
  unsubscribe = onValue(roomRef(), snap => {
    if (!snap.exists()) { toast("L'host è uscito: la stanza è stata chiusa."); leave(false); return; }
    roomData = snap.val();
    isHost = roomData.hostId === uid;
    if (!roomData.players?.[uid]) { toast("Connessione persa: sei uscito dalla stanza."); leave(false); return; }
    renderRoom();
    if (roomData.game && roomData.game.phase !== "lobby") {
      show("game");
      renderGame();
      runLocalClock();
    } else {
      show("room");
    }
  }, err => {
    console.error(err);
    toast("Connessione alla stanza interrotta.");
  });
}

function renderRoom() {
  const entries = Object.entries(roomData.players || {});
  $("players").innerHTML = entries.map(([id, p]) =>
    `<div class="player"><strong>${escapeHtml(p.name)} ${id === roomData.hostId ? "★" : ""}</strong><span>${p.ready ? "● PRONTO" : "○ IN ATTESA"}</span></div>`
  ).join("");
  $("roomStatus").textContent = `${entries.length}/3 giocatori · ${entries.every(([, p]) => p.ready) ? "Tutti pronti!" : "In attesa dei giocatori..."}`;
  $("readyBtn").classList.toggle("hidden", isHost);
  $("startBtn").classList.toggle("hidden", !isHost);
  $("startBtn").disabled = entries.length < 1 || !entries.every(([, p]) => p.ready);

  const me = roomData.players?.[uid];
  $("readyBtn").disabled = !!me?.ready;
  $("readyBtn").textContent = me?.ready ? "SEI PRONTO ✓" : "SONO PRONTO";
}

async function setReady() {
  await update(ref(db, `rooms/${roomId}/players/${uid}`), { ready: true });
  $("readyBtn").textContent = "SEI PRONTO ✓";
  $("readyBtn").disabled = true;
}

/* ---------- LOGICA DI GIOCO ---------- */

async function startGame() {
  if (!isHost || !roomData) return;

  const everyone = Object.entries(roomData.players || {});

  // Chi è già arrivato al Pro (ha un piazzamento) non gioca più: guarda e basta.
  const players = everyone.filter(([, p]) => !p.place);
  const maxPlace = Math.max(0, ...everyone.map(([, p]) => Number(p.place) || 0));

  if (!players.length) return;

  if (!players.every(([, p]) => p.ready)) {
    toast("Aspetta che tutti siano pronti.");
    return;
  }

  // È rimasto un solo giocatore in gara: prende l'ultimo posto e la gara finisce.
  if (maxPlace > 0 && players.length === 1 && roomData.game?.phase === "complete") {
    await update(roomRef(), {
      [`players/${players[0][0]}/place`]: maxPlace + 1,
      race: { over: true, gameId: roomData.game.gameId }
    });
    return;
  }

  // Il livello lo decide il rank più alto tra chi è ancora in gara.
  const highestRank = Math.max(
    ...players.map(([, p]) => Number(p.rank) || 1)
  );

  const level = Math.min(
    ranks.length - 1,
    Math.max(0, highestRank - 1)
  );

  const config = ranks[level];

  // Brawler disponibili per questa lega.
  const available = brawlers.filter(
    brawler => brawler.unlockStep <= config.maxUnlockStep
  );

  if (available.length < config.pairs) {
    toast("Non ci sono abbastanza Brawler disponibili.");
    return;
  }

  const chosen = pickBrawlers(available, config.pairs);

  // Le due copie di ogni coppia restano vicine nella fase di memorizzazione.
  const deck = chosen.flatMap((brawler, pair) => [
    { id: `${pair}a`, pair, name: brawler.name, img: brawler.image, rarity: brawler.rarity },
    { id: `${pair}b`, pair, name: brawler.name, img: brawler.image, rarity: brawler.rarity }
  ]);

  const game = {
    phase: "memorize",
    gameId: `${now()}_${uid}`,
    level,
    memorizeUntil: now() + config.seconds * 1000,
    cards: deck,
    names: Object.fromEntries(players.map(([id, p]) => [id, p.name])),
    selected: [],
    matched: [],
    scores: Object.fromEntries(
      players.map(([id]) => [id, 0])
    ),
    order: players.map(([id]) => id),
    turn: players[0][0],
    resolveAt: null
  };

  lastBoardKey = "";

  await update(roomRef(), { game });
}

async function startPlayAfterMemory() {
  if (!isHost || !roomData?.game || roomData.game.phase !== "memorize") return;
  const g = roomData.game;
  if (now() < g.memorizeUntil) return;
  await runTransaction(ref(db, `rooms/${roomId}/game`), current => {
    if (!current || current.phase !== "memorize" || now() < current.memorizeUntil) return;
    current.cards = shuffle(current.cards);
    current.phase = "play";
    current.selected = [];
    return current;
  });
}

async function flipCard(cardId) {
  if (busy || !roomData?.game) return;

  busy = true;

  try {
    const result = await runTransaction(
      ref(db, `rooms/${roomId}/game`),
      g => {
        if (!g || g.phase !== "play") return;

        // Normalizza gli array restituiti da Firebase.
        g.selected = Array.isArray(g.selected) ? g.selected : [];
        g.matched = Array.isArray(g.matched) ? g.matched : [];

        if (g.turn !== uid || g.selected.length >= 2) return;
        if (g.matched.includes(cardId) || g.selected.includes(cardId)) return;

        const card = g.cards.find(c => c.id === cardId);
        if (!card) return;

        g.selected = [...g.selected, cardId];

        if (g.selected.length === 2) {
          const a = g.cards.find(c => c.id === g.selected[0]);
          const b = g.cards.find(c => c.id === g.selected[1]);

          if (a.pair === b.pair) {
            g.matched = [...g.matched, a.id, b.id];
            g.selected = [];
            g.scores[uid] = (g.scores[uid] || 0) + 1;

            if (g.matched.length === g.cards.length) {
              g.phase = "complete";
            }
          } else {
            g.phase = "resolving";
            g.resolveAt = now() + 1000;   // ora del server
          }
        }

        return g;
      },
      { applyLocally: false }
    );

    if (!result.committed) {
      toast("Non è il tuo turno o questa carta non è disponibile.");
    }
  } catch (e) {
    console.error(e);
    toast("Mossa non riuscita.");
  } finally {
    busy = false;
  }
}

async function resolveMismatch() {
  if (!isHost || !roomData?.game || roomData.game.phase !== "resolving") return;
  const g = roomData.game;
  if (now() < g.resolveAt) return;
  const present = Object.keys(roomData.players || {});
  await runTransaction(ref(db, `rooms/${roomId}/game`), current => {
    if (!current || current.phase !== "resolving" || now() < current.resolveAt) return;
    const next = nextPresent(current.order, current.turn, present);
    if (next) current.turn = next;
    current.selected = [];
    current.resolveAt = null;
    current.phase = "play";
    return current;
  });
}

// Se tocca a un giocatore uscito, il turno passa al prossimo (solo l'host lo fa).
async function skipAbsentTurn() {
  const present = Object.keys(roomData?.players || {});
  await runTransaction(ref(db, `rooms/${roomId}/game`), current => {
    if (!current || current.phase !== "play" || present.includes(current.turn)) return;
    const next = nextPresent(current.order, current.turn, present);
    if (!next) return;
    current.turn = next;
    current.selected = [];
    return current;
  });
}

async function processCompletedGame() {
  const g = roomData?.game;

  if (!g || g.phase !== "complete" || !g.gameId || !uid) return;
  if (!(g.order || []).includes(uid)) return;     // chi guarda (già al Pro) non ha nulla da salvare
  if (processingGameId === g.gameId) return;

  processingGameId = g.gameId;

  try {
    // Chi è uscito non può vincere: contano solo i giocatori rimasti.
    const standings = buildStandings(g).filter(p => !p.absent);

    if (!standings.length) return;

    const bestScore = Math.max(...standings.map(p => p.score));
    const winners = standings.filter(p => p.score === bestScore);
    const draw = winners.length > 1;
    const winnerId = draw ? null : winners[0].id;

    const profileSnapshot = await get(profileRef());

    if (!profileSnapshot.exists()) {
      throw new Error("Profilo non trovato.");
    }

    const initialProfile = profileSnapshot.val();
    const rankBefore = Math.min(Number(initialProfile.rank) || 1, ranks.length - 1);

    let reachedPro = false;
    let rankAfter = rankBefore;

    const result = await runTransaction(
      profileRef(),
      current => {
        if (!current) {
          current = { ...initialProfile };
        }

        // Evita di registrare due volte la stessa partita.
        if (current.lastProcessedGameId === g.gameId) {
          return;
        }

        const oldRank = Math.min(Number(current.rank) || 1, ranks.length - 1);
        reachedPro = false;
        rankAfter = oldRank;

        if (draw) {
          current.draws = (Number(current.draws) || 0) + 1;
        } else if (winnerId === uid) {
          current.wins = (Number(current.wins) || 0) + 1;

          if (oldRank + 1 >= ranks.length) {
            // Arrivato al Pro: gara finita per lui. Il rank riparte da Bronzo.
            reachedPro = true;
            rankAfter = ranks.length;
            current.rank = 1;
            current.proCount = (Number(current.proCount) || 0) + 1;
          } else {
            current.rank = oldRank + 1;
            rankAfter = oldRank + 1;
          }
        } else {
          current.losses = (Number(current.losses) || 0) + 1;
        }

        current.lastProcessedGameId = g.gameId;

        return current;
      },
      { applyLocally: false }
    );

    if (result.snapshot.exists()) {
      profile = result.snapshot.val();
    }

    // Se la transazione non è stata eseguita, controlliamo il motivo.
    if (!result.committed) {
      const latest = await get(profileRef());

      if (latest.exists()) {
        profile = latest.val();
      }

      if (profile?.lastProcessedGameId === g.gameId) {
        $("gameMessage").textContent = "RISULTATO GIÀ REGISTRATO!";
        await update(ref(db, `rooms/${roomId}/players/${uid}`), { lastGameDone: g.gameId });
        return;
      }

      processingGameId = null;
      $("gameMessage").textContent = "ERRORE NEL SALVATAGGIO!";
      toast("Il risultato non è stato salvato. Riprova.");
      return;
    }

    // Aggiorna la stanza.
    if (roomId) {
      if (reachedPro) {
        const present = Object.entries(roomData?.players || {});
        const base = Math.max(0, ...present.map(([, p]) => Number(p.place) || 0));
        const stillRacing = present.filter(([id, p]) => id !== uid && !p.place);

        const updates = {
          [`players/${uid}/rank`]: ranks.length,
          [`players/${uid}/place`]: base + 1,
          [`players/${uid}/lastGameDone`]: g.gameId
        };

        // Se resta un solo giocatore in gara, prende l'ultimo posto e la gara finisce.
        if (stillRacing.length <= 1) {
          stillRacing.forEach(([id]) => { updates[`players/${id}/place`] = base + 2; });
          updates.race = { over: true, gameId: g.gameId };
        }

        await update(roomRef(), updates);
      } else {
        await update(
          ref(db, `rooms/${roomId}/players/${uid}`),
          { rank: myRank(), lastGameDone: g.gameId }
        );
      }
    }

    if (draw) {
      $("gameMessage").textContent = "PAREGGIO! NESSUNO AVANZA.";
      toast("Pareggio! Il tuo Rank rimane invariato.");

    } else if (winnerId === uid) {
      if (reachedPro) {
        $("gameMessage").textContent = "SEI ARRIVATO AL PRO!";
        setTimeout(() => showRankUp(rankBefore, ranks.length), 900);
      } else {
        $("gameMessage").textContent = "HAI VINTO! PROMOSSO!";
        if (rankAfter > rankBefore) {
          setTimeout(() => showRankUp(rankBefore, rankAfter), 900);
        }
      }

    } else {
      $("gameMessage").textContent = "PARTITA CONCLUSA. RANK INVARIATO.";
      toast("Partita conclusa. Mantieni il tuo Rank.");
    }

  } catch (e) {
    console.error("Errore nel salvataggio del risultato:", e);

    processingGameId = null;
    toast("Errore nel salvataggio del risultato.");
  }
}

function runLocalClock() {
  clearInterval(tick);
  tick = setInterval(async () => {
    if (!roomData?.game) return;
    const g = roomData.game;

    if (g.phase === "memorize") {
      updateTimer();                      // aggiorna solo timer e barra
      if (isHost) await startPlayAfterMemory();
    }
    if (g.phase === "resolving" && isHost) await resolveMismatch();
    if (g.phase === "play" && isHost && !roomData.players?.[g.turn]) await skipAbsentTurn();
    if (g.phase === "complete") {
      clearInterval(tick);
      await processCompletedGame();
    }
  }, 250);
}

/* ---------- ANIMAZIONE PROMOZIONE ---------- */

function showRankUp(oldRank, newRank) {
  const overlay = $("rankUp");
  const oldR = ranks[oldRank - 1], newR = ranks[newRank - 1];

  $("rankOld").textContent = rankLabel(oldRank);
  $("rankNew").textContent = rankLabel(newRank);
  $("rankOld").style.setProperty("--c", RANK_COLORS[oldR.name]);
  $("rankNew").style.setProperty("--c", RANK_COLORS[newR.name]);
  $("rankUpText").textContent = oldR.name !== newR.name
    ? `Nuova lega: ${newR.name}!`
    : "Sei salito di divisione!";

  // coriandoli nei colori del nuovo rank
  const colors = [RANK_COLORS[newR.name], "#ffd43b", "#42d9ff", "#ff4d83", "#61e294"];
  $("rankUpConfetti").innerHTML = Array.from({ length: 40 }, () =>
    `<i style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};` +
    `--d:${(1.1 + Math.random() * 1.2).toFixed(2)}s;--t:${(1.8 + Math.random() * 1.5).toFixed(2)}s;` +
    `--x:${Math.round(Math.random() * 160 - 80)}px"></i>`
  ).join("");

  overlay.classList.remove("hidden", "play");
  void overlay.offsetWidth;          // riavvia le animazioni
  overlay.classList.add("play");
}

$("rankUpClose").addEventListener("click", () => {
  $("rankUp").classList.add("hidden");
  $("rankUp").classList.remove("play");
});

/* ---------- RENDER ---------- */

// Aggiorna solo timer e barra: viene chiamata ogni 250 ms senza toccare la griglia.
function updateTimer() {
  const g = roomData?.game;
  if (!g) return;
  const cfg = ranks[g.level];
  if (!cfg) return;

  const remaining = g.phase === "memorize"
    ? Math.max(0, Math.ceil((g.memorizeUntil - now()) / 1000))
    : 0;

  $("timer").textContent =
    g.phase === "memorize" ? remaining + "s" :
    g.phase === "resolving" ? "…" : "—";

  $("timerBar").style.width =
    g.phase === "memorize"
      ? `${Math.max(0, Math.min(100, (g.memorizeUntil - now()) / (cfg.seconds * 1000) * 100))}%`
      : "0%";
}

function isRaceOver(g) {
  return !!roomData?.race?.over && roomData.race.gameId === g.gameId;
}

// A fine gara il rank di tutti riparte da Bronzo; chi è 1° segna una gara vinta.
async function resetForNewRace(gameId, place) {
  try {
    const result = await runTransaction(profileRef(), cur => {
      cur = cur || { ...profile };
      if (cur.lastRaceId === gameId) return;
      cur.rank = 1;
      if (place === 1) cur.raceWins = (Number(cur.raceWins) || 0) + 1;
      cur.lastRaceId = gameId;
      return cur;
    }, { applyLocally: false });

    if (result.snapshot.exists()) profile = result.snapshot.val();
  } catch (e) {
    console.error(e);
  }
}

function renderResults(g) {
  const complete = g.phase === "complete";
  const raceOver = complete && isRaceOver(g);
  $("results").classList.toggle("hidden", !complete);
  $("rematchBtn").classList.toggle("hidden", !(isHost && complete && !raceOver));

  if (!complete) return;

  const medals = ["🥇", "🥈", "🥉"];
  const rows = buildStandings(g);

  let pos = 0;
  $("resultsList").innerHTML = rows.map((p, i) => {
    let icon;
    if (p.absent) {
      icon = "🚪";                                                // uscito: sempre ultimo
    } else {
      if (i === 0 || p.score !== rows[i - 1].score) pos = i;      // pari merito = stessa posizione
      icon = medals[pos] || pos + 1;
    }
    const pts = p.absent ? "uscito" : `${p.score} ${p.score === 1 ? "coppia" : "coppie"}`;
    return `<div class="result-row ${p.id === uid ? "me" : ""} ${p.absent ? "gone" : ""}">
      <span class="result-pos">${icon}</span>
      <span class="result-name">${escapeHtml(p.name)}</span>
      <span class="result-pts">${pts}</span>
    </div>`;
  }).join("");

  // l'host può continuare solo quando tutti i presenti hanno salvato il loro rank
  const allSaved = rows.filter(p => !p.absent)
    .every(p => roomData.players[p.id].lastGameDone === g.gameId);
  $("continueBtn").classList.toggle("hidden", !isHost || raceOver);
  $("continueBtn").disabled = !allSaved;
  $("waitHost").classList.toggle("hidden", isHost || raceOver);
}

/* ---------- PODIO FINALE ---------- */

function hideFinale() {
  const el = $("finale");
  if (!el) return;
  el.classList.add("hidden");
  el.classList.remove("play");
}

function showFinale(g) {
  const placed = Object.entries(roomData.players || {})
    .filter(([, p]) => p.place)
    .map(([id, p]) => ({
      id,
      name: p.name,
      place: Number(p.place),
      rank: Math.min(Number(p.rank) || 1, ranks.length)
    }))
    .sort((a, b) => a.place - b.place);

  if (!placed.length) return;

  const absent = (g.order || []).filter(id => !roomData.players?.[id]).map(nameOf);
  const medals = ["🥇", "🥈", "🥉"];

  // il primo al centro, il secondo a sinistra, il terzo a destra
  const display = placed.length >= 3 ? [1, 0, 2] : placed.length === 2 ? [1, 0] : [0];

  $("podium").innerHTML = display.map(i => {
    const p = placed[i];
    const label = p.rank >= ranks.length ? "Arrivato al Pro" : "Fermo a " + rankLabel(p.rank);
    return `<div class="pod pod-${Math.min(p.place, 3)} ${p.id === uid ? "me" : ""}">
      <div class="crown">${p.place === 1 ? "👑" : ""}</div>
      <div class="pod-name">${escapeHtml(p.name)}</div>
      <div class="pod-score">${label}</div>
      <div class="pod-block"><span>${medals[p.place - 1] || p.place}</span></div>
    </div>`;
  }).join("");

  $("finaleText").innerHTML = absent.length ? "Usciti: " + absent.map(escapeHtml).join(", ") : "";

  launchConfetti($("finaleConfetti"), ["#ffd43b", "#42d9ff", "#ff4d83", "#61e294", "#b57bff"], 70, 0.3);

  const el = $("finale");
  el.classList.remove("hidden", "play");
  void el.offsetWidth;               // riavvia le animazioni
  el.classList.add("play");
}

function renderGame() {
  const g = roomData?.game;
  if (!g) return;

  const cfg = ranks[g.level];
  if (!cfg) return;

  // Firebase può restituire gli array vuoti come null.
  const matched = Array.isArray(g.matched) ? g.matched : [];
  const selected = Array.isArray(g.selected) ? g.selected : [];

  // Il badge mostra il rank del giocatore, nel suo colore.
  const myRankNum = Math.min(ranks.length, Math.max(1, Number(roomData.players?.[uid]?.rank) || g.level + 1));
  const myRank = ranks[myRankNum - 1];
  $("rankBadge").textContent = rankLabel(myRankNum).toUpperCase();
  $("rankBadge").style.background = RANK_COLORS[myRank.name];

  $("levelInfo").textContent = `${cfg.pairs} Brawler · ${cfg.seconds} secondi per memorizzare`;
  $("pairs").textContent = `${matched.length / 2}/${cfg.pairs}`;

  updateTimer();
  renderResults(g);

  // Gara finita: reset del rank e, dopo un attimo, il podio (aspetta la fine dell'animazione di promozione).
  if (g.phase === "complete" && isRaceOver(g) && finaleShownFor !== g.gameId) {
    finaleShownFor = g.gameId;
    const id = g.gameId;
    resetForNewRace(id, Number(roomData.players?.[uid]?.place) || null);

    const tryShow = () => {
      if (roomData?.game?.gameId !== id) return;
      if (!$("rankUp").classList.contains("hidden")) { setTimeout(tryShow, 600); return; }
      showFinale(roomData.game);
    };
    setTimeout(tryShow, 1500);
  }

  const active = (g.order || []).find(id => id === g.turn);
  $("turnName").textContent = nameOf(active);

  $("scoreboard").innerHTML = (g.order || []).map(id =>
    `<span class="score-chip ${id === g.turn ? "active" : ""} ${roomData.players?.[id] ? "" : "gone"}">
      ${escapeHtml(nameOf(id))}: ${g.scores?.[id] || 0}
    </span>`
  ).join("");

  const myPlace = Number(roomData.players?.[uid]?.place) || 0;
  $("gameMessage").textContent =
    g.phase === "complete" ? (isRaceOver(g) ? "GARA FINITA!" : "LIVELLO COMPLETATO!") :
    myPlace ? `SEI ARRIVATO ${myPlace}°! GUARDI GLI ALTRI.` :
    g.phase === "memorize" ? "MEMORIZZA LE SKIN!" :
    g.phase === "resolving" ? "Nessuna coppia: cambio turno..." :
    g.turn === uid ? "TOCCA A TE: TROVA UNA COPPIA" :
    "Turno dell'avversario: attendi...";

  // Ricostruisce la griglia SOLO se è cambiato qualcosa di rilevante,
  // così le immagini e l'animazione di flip non vengono interrotte.
  const boardKey = JSON.stringify([
    g.phase, g.turn, uid,
    g.cards.map(c => c.id),
    selected, matched
  ]);
  if (boardKey === lastBoardKey) return;
  lastBoardKey = boardKey;

  const board = $("board");
  board.innerHTML = "";

  g.cards.forEach(card => {
    const visible =
      g.phase === "memorize" ||
      selected.includes(card.id) ||
      matched.includes(card.id);

    const done = matched.includes(card.id);

    const button = document.createElement("button");
    button.className = `card ${visible ? "up" : ""} ${done ? "done" : ""}`;
    button.dataset.rarity = card.rarity || "starter";
    button.disabled = !(g.phase === "play" && g.turn === uid && !visible);

    button.innerHTML = `
      <div class="inner">
        <div class="face back"></div>
        <div class="face front">
          <img src="${card.img}"
               alt="${escapeHtml(card.name)}"
               onerror="this.style.display='none'">
          <b>${escapeHtml(card.name)}</b>
        </div>
      </div>`;

    button.addEventListener("click", () => flipCard(card.id));
    board.append(button);
  });
}

// Chi esce mentre la partita è in corso conta come sconfitta.
async function recordLeaveLoss(gameId) {
  try {
    await runTransaction(profileRef(), cur => {
      cur = cur || { ...profile };
      if (cur.lastProcessedGameId === gameId) return;
      cur.losses = (Number(cur.losses) || 0) + 1;
      cur.lastProcessedGameId = gameId;
      return cur;
    }, { applyLocally: false });
  } catch (e) {
    console.error(e);
  }
}

async function leave(removePlayer = true) {
  clearInterval(tick);

  const g = roomData?.game;
  const inProgress = !!g && ["memorize", "play", "resolving"].includes(g.phase);

  if (unsubscribe) { unsubscribe(); unsubscribe = null; }

  // L'uscita è volontaria: annulla la rimozione automatica.
  if (roomId && uid) {
    try {
      await onDisconnect(isHost ? roomRef() : ref(db, `rooms/${roomId}/players/${uid}`)).cancel();
    } catch (e) {}
  }

  if (removePlayer && roomId && uid) {
    try {
      if (isHost) {
        await set(roomRef(), null);     // l'host esce: la partita finisce per tutti
      } else {
        if (inProgress) await recordLeaveLoss(g.gameId);
        await set(ref(db, `rooms/${roomId}/players/${uid}`), null);
      }
    } catch (e) {}
  }

  roomId = null;
  roomData = null;
  lastBoardKey = "";
  show("home");
}

/* ---------- EVENTI ---------- */
$("registerBtn").addEventListener("click", registerAccount);
$("loginBtn").addEventListener("click", loginAccount);
$("logoutBtn").addEventListener("click", logoutAccount);
$("createBtn").addEventListener("click", createRoom);
$("joinBtn").addEventListener("click", joinRoom);
$("readyBtn").addEventListener("click", setReady);
$("startBtn").addEventListener("click", startGame);
$("continueBtn").addEventListener("click", startGame);
$("rematchBtn").addEventListener("click", backToLobby);
$("finaleAgain").addEventListener("click", () => leave());       // torna alla home: CREA STANZA
$("finaleExit").addEventListener("click", logoutAccount);        // esce dall'account: schermata di accesso
$("copyCode").addEventListener("click", async () => {
  await navigator.clipboard.writeText(roomId);
  toast("Codice copiato!");
});
$("leaveBtn").addEventListener("click", () => leave());
$("backHomeBtn").addEventListener("click", () => leave());