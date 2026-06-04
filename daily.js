
(function(){
  "use strict";

  const TIMEZONE = "Europe/Madrid";
  const SHIFT_HOURS = 2; // el reto cambia a las 22:00 en Madrid
  const MODES = ["clasico", "frases", "emoji"];
  const CHALLENGE_VERSION = "20260603_reset_pruebas_1780519427"; // cambia esto para resetear los retos de prueba
  const MODE_LABELS = { clasico: "Clásico", frases: "Frases", emoji: "Emojis" };
  const LS = {
    player: "nkd_active_player",
    score: "nkd_scoreboard_v1"
  };

  const state = {
    timerInterval: null,
    panel: null,
    parsedPeople: null,
    lastTickKey: null
  };

  function isHomePage() {
    return document.body.classList.contains("home-page") || !!document.querySelector(".home-app");
  }

  function currentModeSlug() {
    const path = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (path.includes("clasico")) return "clasico";
    if (path.includes("frases")) return "frases";
    if (path.includes("emoji")) return "emoji";
    return "home";
  }

  function insertQuickModeSwitcher() {
    if (document.querySelector(".quick-mode-switcher")) return;
    const current = currentModeSlug();
    const nav = document.createElement("nav");
    nav.className = "quick-mode-switcher";
    nav.setAttribute("aria-label", "Cambiar modo de juego");
    const items = [
      ["home", "index.html", "🏠", "Inicio"],
      ["clasico", "clasico.html", "?", "Clásico"],
      ["frases", "frases.html", "💬", "Frases"],
      ["emoji", "emoji.html", "🧩", "Emojis"]
    ];
    nav.innerHTML = items.map(([slug, href, icon, label]) => `
      <a class="quick-mode-link ${current === slug ? "active" : ""}" href="${href}" title="${label}" aria-label="${label}">
        <span>${icon}</span><small>${label}</small>
      </a>`).join("");
    document.body.appendChild(nav);
  }

  function getMadridParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(date);
    const obj = {};
    parts.forEach(p => { if (p.type !== "literal") obj[p.type] = p.value; });
    return {
      year: Number(obj.year),
      month: Number(obj.month),
      day: Number(obj.day),
      hour: Number(obj.hour),
      minute: Number(obj.minute),
      second: Number(obj.second)
    };
  }

  function madridKey(date = new Date()) {
    // Sumar 2 horas hace que a las 22:00 el día del reto pase al día siguiente.
    const shifted = new Date(date.getTime() + SHIFT_HOURS * 60 * 60 * 1000);
    const p = getMadridParts(shifted);
    return `${p.year}-${String(p.month).padStart(2,"0")}-${String(p.day).padStart(2,"0")}`;
  }

  function shiftDateKey(key, days) {
    const [y,m,d] = key.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth()+1).padStart(2,"0")}-${String(dt.getUTCDate()).padStart(2,"0")}`;
  }

  function madridLocalToDate(y, m, d, h = 0, min = 0, sec = 0) {
    const guess = new Date(Date.UTC(y, m - 1, d, h, min, sec));
    const got = getMadridParts(guess);
    const wantedUTC = Date.UTC(y, m - 1, d, h, min, sec);
    const gotUTC = Date.UTC(got.year, got.month - 1, got.day, got.hour, got.minute, got.second);
    return new Date(guess.getTime() + (wantedUTC - gotUTC));
  }

  function nextResetDate(now = new Date()) {
    const p = getMadridParts(now);
    let y = p.year, m = p.month, d = p.day;
    if (p.hour >= 22) {
      const tomorrowKey = shiftDateKey(`${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`, 1);
      [y, m, d] = tomorrowKey.split("-").map(Number);
    }
    return madridLocalToDate(y, m, d, 22, 0, 0);
  }

  function countdownToReset() {
    const diff = Math.max(0, nextResetDate().getTime() - Date.now());
    const totalSec = Math.floor(diff / 1000);
    const h = Math.floor(totalSec / 3600);
    const mi = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2,"0")}:${String(mi).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
  }

  function normalizar(texto) {
    return String(texto || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escaparHTML(texto) {
    return String(texto || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function nombreRevelado(personaOrName) {
    const nombre = typeof personaOrName === "string" ? personaOrName : (personaOrName && personaOrName.Nombre) || "";
    return normalizar(nombre) === "andres" ? "W ANDRÉS" : nombre;
  }

  function slugName(name) {
    return normalizar(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "anon";
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    return function() {
      let t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const DAILY_EPOCH_KEY = "2026-01-01";

  function rawIndex(mode, key, total) {
    if (!total) return 0;
    const rnd = mulberry32(hashString(`nostrakriudle-${CHALLENGE_VERSION}-${mode}-${key}`));
    return Math.floor(rnd() * total);
  }

  function keyToOrdinal(key) {
    const [y, m, d] = String(key || "").split("-").map(Number);
    if (!y || !m || !d) return NaN;
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  }

  function keyFromOrdinal(ord) {
    const dt = new Date(ord * 86400000);
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
  }

  function dailyIndexNoRepeat(list, mode, key, nameGetter) {
    const total = list.length;
    if (!total) return 0;
    if (total === 1) return 0;

    const targetOrd = keyToOrdinal(key);
    const epochOrd = keyToOrdinal(DAILY_EPOCH_KEY);

    // Para fechas raras anteriores al inicio del proyecto, usa una protección simple.
    if (!Number.isFinite(targetOrd) || targetOrd < epochOrd) {
      let idx = rawIndex(mode, key, total);
      const prevKey = shiftDateKey(key, -1);
      const prevIdx = rawIndex(mode, prevKey, total);
      const todayName = normalizar(nameGetter(list[idx]));
      const prevName = normalizar(nameGetter(list[prevIdx]));
      if (todayName && todayName === prevName) idx = (idx + 1) % total;
      return idx;
    }

    // Calcula la secuencia real desde el inicio para evitar repetir la persona
    // que salió realmente el día anterior, incluso si ayer ya hubo corrección.
    let prevIdx = null;

    for (let ord = epochOrd; ord <= targetOrd; ord++) {
      const dayKey = keyFromOrdinal(ord);
      let idx = rawIndex(mode, dayKey, total);

      if (prevIdx !== null) {
        const prevName = normalizar(nameGetter(list[prevIdx]));
        let todayName = normalizar(nameGetter(list[idx]));

        if (todayName && prevName && todayName === prevName) {
          idx = (idx + 1) % total;

          // Por seguridad, si hubiera nombres duplicados, sigue avanzando.
          for (let guard = 0; guard < total; guard++) {
            todayName = normalizar(nameGetter(list[idx]));
            if (todayName !== prevName) break;
            idx = (idx + 1) % total;
          }
        }
      }

      prevIdx = idx;
    }

    return prevIdx ?? 0;
  }

  function dailyPick(list, mode, key, nameGetter = x => x.Nombre || x.nombre || "") {
    if (!list.length) return null;
    const idx = dailyIndexNoRepeat(list, mode, key, nameGetter);
    return list[idx];
  }

  function seededShuffle(list, seedLabel) {
    const rnd = mulberry32(hashString(seedLabel));
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function parseCSV(texto) {
    texto = String(texto || "").replace(/^\uFEFF/, "").trim();
    if (!texto) return [];
    const primeraLinea = texto.split(/\r?\n/)[0];
    const separador = primeraLinea.includes(";") ? ";" : ",";
    const filas = [];
    let fila = [], celda = "", dentroComillas = false;
    for (let i = 0; i < texto.length; i++) {
      const char = texto[i];
      const siguiente = texto[i + 1];
      if (char === '"' && dentroComillas && siguiente === '"') { celda += '"'; i++; }
      else if (char === '"') dentroComillas = !dentroComillas;
      else if (char === separador && !dentroComillas) { fila.push(celda.trim()); celda = ""; }
      else if ((char === "\n" || char === "\r") && !dentroComillas) {
        if (char === "\r" && siguiente === "\n") i++;
        fila.push(celda.trim());
        if (fila.some(x => x !== "")) filas.push(fila);
        fila = []; celda = "";
      } else celda += char;
    }
    fila.push(celda.trim());
    if (fila.some(x => x !== "")) filas.push(fila);
    const headers = (filas.shift() || []).map(h => h.trim());
    return filas.map(f => {
      const obj = {};
      headers.forEach((h, i) => obj[h] = String(f[i] || "").replace(/\s+/g, " ").trim());
      return obj;
    }).filter(p => p.Nombre);
  }

  function getPeopleFromEmbedded() {
    if (state.parsedPeople) return state.parsedPeople;
    if (window.AMIGOS_CSV) state.parsedPeople = parseCSV(window.AMIGOS_CSV);
    else state.parsedPeople = [];
    return state.parsedPeople;
  }

  function extraerFrases(persona) {
    return String(persona && persona.Frases || "")
      .split(",")
      .map(f => f.replace(/\s+/g, " ").trim())
      .filter(Boolean);
  }

  function getDailyClassic(personas, key = madridKey()) {
    return dailyPick(personas, "clasico", key, p => p.Nombre);
  }

  function getDailyPhrase(personas, key = madridKey()) {
    const candidatos = personas.filter(p => extraerFrases(p).length > 0);
    const persona = dailyPick(candidatos, "frases-persona", key, p => p.Nombre);
    if (!persona) return null;
    const frases = extraerFrases(persona);
    const idx = rawIndex(`frases-frase-${normalizar(persona.Nombre)}`, key, frases.length);
    return { persona, frase: frases[idx] || frases[0] || "" };
  }

  function prepararRetosEmoji(personas) {
    const datos = Array.isArray(window.EMOJI_PERSONAS) ? window.EMOJI_PERSONAS : [];
    return datos.map(item => {
      let persona = personas.find(p => normalizar(p.Nombre) === normalizar(item.nombre));
      if (!persona && Array.isArray(item.aliases)) {
        persona = personas.find(p => item.aliases.some(alias => normalizar(p.Nombre) === normalizar(alias)));
      }
      if (!persona) persona = { Nombre: item.nombre };
      return {
        persona,
        nombre: persona.Nombre || item.nombre,
        aliases: item.aliases || [],
        emojis: item.emojis || []
      };
    }).filter(item => item.emojis.length > 0);
  }

  function getDailyEmoji(retosEmoji, key = madridKey()) {
    const reto = dailyPick(retosEmoji, "emoji", key, r => r.nombre);
    if (!reto) return null;
    return { reto, emojis: seededShuffle(reto.emojis, `emoji-order-${CHALLENGE_VERSION}-${key}-${normalizar(reto.nombre)}`) };
  }

  function getYesterdayAnswers() {
    const people = getPeopleFromEmbedded();
    const yKey = shiftDateKey(madridKey(), -1);
    const classic = getDailyClassic(people, yKey);
    const phrase = getDailyPhrase(people, yKey);
    const emoji = getDailyEmoji(prepararRetosEmoji(people), yKey);
    return {
      key: yKey,
      classic: classic ? nombreRevelado(classic) : "-",
      phrase: phrase ? `${nombreRevelado(phrase.persona)} — “${phrase.frase}”` : "-",
      emoji: emoji ? nombreRevelado(emoji.reto.persona || emoji.reto.nombre) : "-"
    };
  }

  function activePlayer() {
    return localStorage.getItem(LS.player) || "";
  }

  function setActivePlayer(name) {
    const clean = String(name || "").replace(/\s+/g, " ").trim().slice(0, 32);
    if (clean) localStorage.setItem(LS.player, clean);
    return clean;
  }

  function progressKey(dateKey = madridKey(), player = activePlayer()) {
    return `nkd_progress_${CHALLENGE_VERSION}_${dateKey}_${slugName(player)}`;
  }

  function getProgress() {
    const player = activePlayer();
    if (!player) return null;
    const key = progressKey(madridKey(), player);
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "null");
      if (parsed && parsed.dateKey === madridKey()) return parsed;
    } catch {}
    return {
      dateKey: madridKey(),
      player,
      startTime: null,
      endTime: null,
      modes: {}
    };
  }

  function saveProgress(progress) {
    if (!progress || !progress.player) return;
    localStorage.setItem(progressKey(progress.dateKey, progress.player), JSON.stringify(progress));
  }

  function ensureSession() {
    let player = activePlayer();
    if (!player) {
      showNameOverlay();
      return false;
    }
    let progress = getProgress();
    if (!progress.startTime) {
      progress.startTime = Date.now();
      saveProgress(progress);
    }
    renderPanel();
    return true;
  }

  function modeAttemptKey(mode) {
    const player = activePlayer() || "anon";
    return `nkd_attempts_${CHALLENGE_VERSION}_${mode}_${madridKey()}_${slugName(player)}`;
  }

  function getModeAttempts(mode) {
    try {
      const value = JSON.parse(localStorage.getItem(modeAttemptKey(mode)) || "[]");
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  }

  function saveModeAttempts(mode, attempts) {
    localStorage.setItem(modeAttemptKey(mode), JSON.stringify(attempts || []));
  }

  function getModeProgress(mode) {
    const progress = getProgress();
    return progress && progress.modes ? progress.modes[mode] : null;
  }

  function finishMode(mode, won, details = {}) {
    if (!ensureSession()) return null;
    const progress = getProgress();
    if (!progress.modes) progress.modes = {};
    progress.modes[mode] = {
      completed: true,
      won: !!won,
      finishedAt: Date.now(),
      attempts: details.attempts || null,
      target: details.target || "",
      extra: details.extra || ""
    };
    if (MODES.every(m => progress.modes[m] && progress.modes[m].completed) && !progress.endTime) {
      progress.endTime = Date.now();
      addScore(progress);
    }
    saveProgress(progress);
    renderPanel();
    return progress;
  }

  function addScore(progress) {
    const entry = {
      id: `${progress.dateKey}_${slugName(progress.player)}_${progress.startTime}`,
      dateKey: progress.dateKey,
      player: progress.player,
      startTime: progress.startTime,
      endTime: progress.endTime,
      totalMs: Math.max(0, progress.endTime - progress.startTime),
      wonAll: MODES.every(m => progress.modes[m] && progress.modes[m].won),
      modes: progress.modes
    };
    let scores = getScores();
    scores = scores.filter(s => s.id !== entry.id);
    scores.push(entry);
    scores = scores.slice(-200);
    localStorage.setItem(LS.score, JSON.stringify(scores));
  }

  function getScores() {
    try {
      const list = JSON.parse(localStorage.getItem(LS.score) || "[]");
      return Array.isArray(list) ? list : [];
    } catch { return []; }
  }

  function clearTodayForActivePlayer() {
    const player = activePlayer();
    if (!player) return;
    MODES.forEach(mode => localStorage.removeItem(modeAttemptKey(mode)));
    localStorage.removeItem(progressKey(madridKey(), player));
    renderPanel();
  }

  function formatMs(ms) {
    if (!Number.isFinite(ms) || ms < 0) ms = 0;
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}` : `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
  }

  function currentElapsed() {
    const p = getProgress();
    if (!p || !p.startTime) return 0;
    return (p.endTime || Date.now()) - p.startTime;
  }

  function progressHtml(progress) {
    return MODES.map(mode => {
      const m = progress && progress.modes ? progress.modes[mode] : null;
      let cls = "pending", icon = "○";
      if (m && m.completed && m.won) { cls = "done"; icon = "✓"; }
      else if (m && m.completed && !m.won) { cls = "lost"; icon = "×"; }
      return `<span class="daily-progress-pill ${cls}">${icon} ${MODE_LABELS[mode]}</span>`;
    }).join("");
  }

  function renderScoreboard() {
    const boxes = Array.from(document.querySelectorAll("#dailyScoreboardBody, #dailyScoreboardModalBody"));
    if (!boxes.length) return;
    const key = madridKey();
    const scores = getScores()
      .filter(s => s.dateKey === key)
      .sort((a,b) => Number(b.wonAll) - Number(a.wonAll) || a.totalMs - b.totalMs)
      .slice(0, 20);

    let html = "";
    if (!scores.length) {
      html = `<div class="score-empty">Aún no hay tiempos guardados en este navegador.</div>`;
    } else {
      html = scores.map((s, i) => {
        const status = s.wonAll ? "3/3" : `${MODES.filter(m => s.modes && s.modes[m] && s.modes[m].won).length}/3`;
        return `<div class="score-row"><span class="score-rank">#${i+1}</span><span class="score-name">${escaparHTML(s.player)}</span><span class="score-status">${status}</span><span class="score-time">${formatMs(s.totalMs)}</span></div>`;
      }).join("");
    }
    boxes.forEach(box => box.innerHTML = html);
  }


  function ensureScoreboardModal() {
    let overlay = document.querySelector("#dailyScoreboardOverlay");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "dailyScoreboardOverlay";
    overlay.className = "scoreboard-overlay";
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="scoreboard-modal" role="dialog" aria-modal="true" aria-labelledby="scoreboardModalTitle">
        <button id="dailyScoreboardClose" class="scoreboard-close" type="button" aria-label="Cerrar scoreboard">×</button>
        <h2 id="scoreboardModalTitle">🏆 Scoreboard local de hoy</h2>
        <p class="scoreboard-note">Ranking guardado en este navegador. Se registra cuando alguien completa los 3 modos del reto diario.</p>
        <div class="scoreboard-meta">
          <span>📅 ${escaparHTML(madridKey())}</span>
          <span>🔄 Cambia a las 22:00</span>
        </div>
        <div id="dailyScoreboardModalBody"></div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", event => {
      if (event.target === overlay) hideScoreboardModal();
    });
    overlay.querySelector("#dailyScoreboardClose").addEventListener("click", hideScoreboardModal);
    return overlay;
  }

  function showScoreboardModal() {
    const overlay = ensureScoreboardModal();
    renderScoreboard();
    overlay.hidden = false;
    document.body.classList.add("scoreboard-open");
  }

  function hideScoreboardModal() {
    const overlay = document.querySelector("#dailyScoreboardOverlay");
    if (overlay) overlay.hidden = true;
    document.body.classList.remove("scoreboard-open");
  }

  function insertScoreboardButton() {
    if (document.querySelector("#dailyScoreboardButton")) return;
    let container = document.querySelector(".top-controls");
    const btn = document.createElement("button");
    btn.id = "dailyScoreboardButton";
    btn.className = container ? "icon-button scoreboard-button" : "scoreboard-floating-button";
    btn.type = "button";
    btn.title = "Ver scoreboard";
    btn.setAttribute("aria-label", "Ver scoreboard");
    btn.textContent = "🏆";
    btn.addEventListener("click", showScoreboardModal);

    if (container) {
      const mute = container.querySelector("#botonSilenciar");
      if (mute) mute.insertAdjacentElement("afterend", btn);
      else container.appendChild(btn);
    } else {
      document.body.appendChild(btn);
    }
    ensureScoreboardModal();
  }

  function showNameOverlay(forceChange = false) {
    if (document.querySelector(".daily-name-overlay")) return;
    const overlay = document.createElement("div");
    overlay.className = "daily-name-overlay";
    overlay.innerHTML = `
      <div class="daily-name-card" role="dialog" aria-modal="true">
        <div class="daily-name-title">¿Quién está jugando?</div>
        <p>Introduce tu nombre una sola vez para iniciar la partida diaria y activar el cronómetro global.</p>
        <input id="dailyNameInputModal" class="daily-name-input" maxlength="32" placeholder="Tu nombre" value="${escaparHTML(activePlayer())}" />
        <button id="dailyNameStartModal" class="daily-start-button" type="button">${forceChange ? "Guardar jugador" : "Empezar reto diario"}</button>
      </div>`;
    document.body.appendChild(overlay);
    const input = overlay.querySelector("#dailyNameInputModal");
    const start = () => {
      const previous = activePlayer();
      const name = setActivePlayer(input.value);
      if (!name) { input.focus(); return; }
      if (forceChange && previous && normalizar(previous) !== normalizar(name)) {
        // Al cambiar jugador, se usa su propio progreso/cronómetro del día.
      }
      ensureSession();
      overlay.remove();
      renderPanel();
    };
    overlay.querySelector("#dailyNameStartModal").addEventListener("click", start);
    input.addEventListener("keydown", e => { if (e.key === "Enter") start(); });
    setTimeout(() => input.focus(), 50);
  }

  function renderPanel() {
    const panel = state.panel || document.querySelector("#dailyPanel");
    if (!panel) return;
    const player = activePlayer();
    const progress = getProgress();
    const yesterday = getYesterdayAnswers();
    const total = progress && progress.startTime ? formatMs(currentElapsed()) : "00:00";
    const finished = progress && progress.endTime;
    const home = isHomePage();

    const playerRow = player ? `
      <div class="daily-player-row compact-player-row">
        <div class="daily-player-badge">👤 Jugador: <b>${escaparHTML(player)}</b></div>
        <button id="dailyChangePlayerButton" class="daily-start-button compact" type="button">Cambiar jugador</button>
        <button id="dailyResetButton" class="daily-reset-button" type="button">Reiniciar mi reto de hoy</button>
      </div>` : `
      <div class="daily-player-row">
        <input id="dailyNameInput" class="daily-name-input" maxlength="32" placeholder="Nombre para empezar" value="" />
        <button id="dailyStartButton" class="daily-start-button" type="button">Empezar reto diario</button>
      </div>`;

    panel.innerHTML = `
      <div class="daily-panel-top">
        <div class="daily-pill">📅 Reto ${escaparHTML(madridKey())}</div>
        <div class="daily-pill">🔄 Cambia a las <b>22:00</b> · <span id="dailyCountdown">${countdownToReset()}</span></div>
        <div class="daily-pill timer-pill">⏱️ <span id="dailyTimer">${total}</span>${finished ? " · completado" : ""}</div>
      </div>
      ${playerRow}
      <div class="daily-progress-row">${progressHtml(progress)}</div>
      <details class="yesterday-box" ${home ? "open" : ""}>
        <summary>👀 Respuestas de ayer</summary>
        <div class="yesterday-grid">
          <div><b>Clásico:</b> ${escaparHTML(yesterday.classic)}</div>
          <div><b>Frases:</b> ${escaparHTML(yesterday.phrase)}</div>
          <div><b>Emojis:</b> ${escaparHTML(yesterday.emoji)}</div>
        </div>
      </details>
    `;

    const input = panel.querySelector("#dailyNameInput");
    const startButton = panel.querySelector("#dailyStartButton");
    const changeButton = panel.querySelector("#dailyChangePlayerButton");
    const resetButton = panel.querySelector("#dailyResetButton");

    const start = () => {
      const name = setActivePlayer(input ? input.value : "");
      if (!name) { if (input) input.focus(); return; }
      ensureSession();
      renderPanel();
    };

    if (startButton && input) {
      startButton.addEventListener("click", start);
      input.addEventListener("keydown", e => { if (e.key === "Enter") start(); });
    }

    if (changeButton) {
      changeButton.addEventListener("click", () => {
        showNameOverlay(true);
      });
    }

    if (resetButton) {
      resetButton.addEventListener("click", () => {
        if (confirm("¿Reiniciar tus intentos de hoy para este jugador?")) {
          clearTodayForActivePlayer();
          window.location.reload();
        }
      });
    }
    renderScoreboard();
  }

  function insertPanel() {
    if (document.querySelector("#dailyPanel")) return;
    const app = document.querySelector(".app") || document.body;
    const hero = document.querySelector(".hero");
    const panel = document.createElement("section");
    panel.id = "dailyPanel";
    panel.className = "daily-panel";
    if (hero && hero.parentNode) hero.insertAdjacentElement("afterend", panel);
    else app.insertBefore(panel, app.firstChild);
    state.panel = panel;
    renderPanel();

    if (document.body.classList.contains("home-page") || document.querySelector(".home-app")) {
      const score = document.createElement("section");
      score.className = "scoreboard-card";
      score.innerHTML = `<h2>🏆 Scoreboard local de hoy</h2><p>Guarda los tiempos de este navegador cuando alguien completa los 3 modos.</p><div id="dailyScoreboardBody"></div>`;
      const grid = document.querySelector(".mode-select-grid");
      if (grid) grid.insertAdjacentElement("afterend", score);
      else app.appendChild(score);
      renderScoreboard();
    }

    insertQuickModeSwitcher();
    insertScoreboardButton();

    if (!activePlayer()) {
      showNameOverlay();
    }
  }

  function tick() {
    const key = madridKey();
    if (state.lastTickKey && state.lastTickKey !== key) window.location.reload();
    state.lastTickKey = key;
    const countdown = document.querySelector("#dailyCountdown");
    if (countdown) countdown.textContent = countdownToReset();
    const timer = document.querySelector("#dailyTimer");
    if (timer) timer.textContent = formatMs(currentElapsed());
  }

  document.addEventListener("DOMContentLoaded", () => {
    state.lastTickKey = madridKey();
    insertPanel();
    if (state.timerInterval) clearInterval(state.timerInterval);
    state.timerInterval = setInterval(tick, 1000);
    tick();
  });

  window.NKD = {
    modeKey: madridKey,
    previousKey: () => shiftDateKey(madridKey(), -1),
    getDailyClassic,
    getDailyPhrase,
    prepararRetosEmoji,
    getDailyEmoji,
    seededShuffle,
    ensureSession,
    finishMode,
    getModeProgress,
    getModeAttempts,
    saveModeAttempts,
    nombreRevelado,
    renderPanel,
    formatMs,
    activePlayer,
    getProgress,
    showNameOverlay,
    showScoreboardModal
  };
})();
