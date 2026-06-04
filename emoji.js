const CSV_FILE = "amigos.csv";
const MAX_INTENTOS_EMOJI = 3;

const STORAGE_KEYS_EMOJI = {
  targetName: "nostrakriudle_emoji_target_name",
  audioVolume: "nostrakriudle_audio_volume",
  audioMuted: "nostrakriudle_audio_muted"
};

let personas = [];
let retosEmoji = [];
let objetivo = null;
let reto = null;
let emojisOrdenados = [];
let emojisRevelados = 1;
let intentos = [];
let fallos = 0;
let juegoTerminado = false;
let seleccionadoSugerencia = -1;
let audioDesbloqueado = false;
let audioSilenciado = localStorage.getItem(STORAGE_KEYS_EMOJI.audioMuted) === "true";
let volumenAudio = Number(localStorage.getItem(STORAGE_KEYS_EMOJI.audioVolume));
if (!Number.isFinite(volumenAudio)) volumenAudio = 0.35;
volumenAudio = Math.min(1, Math.max(0, volumenAudio));

const input = document.getElementById("inputNombre");
const boton = document.getElementById("botonProbar");
const sugerencias = document.getElementById("sugerencias");
const tbody = document.querySelector("#tablaEmoji tbody");
const textoEstado = document.getElementById("textoEstado");
const emojiPistas = document.getElementById("emojiPistas");
const contadorIntentos = document.getElementById("contadorIntentos");
const contadorPersonas = document.getElementById("contadorPersonas");
const corazones = document.getElementById("corazones");
const modalAyuda = document.getElementById("modalAyuda");
const audioJugando = document.getElementById("audioJugando");
const audioAcierto = document.getElementById("audioAcierto");
const botonSilenciar = document.getElementById("botonSilenciar");
const controlVolumen = document.getElementById("controlVolumen");
const botonOpciones = document.getElementById("botonOpciones");
const menuOpciones = document.getElementById("menuOpciones");

iniciarModoEmoji();

async function iniciarModoEmoji() {
  try {
    let texto = "";
    if (window.location.protocol === "file:" && window.AMIGOS_CSV) {
      texto = window.AMIGOS_CSV;
    } else {
      const respuesta = await fetch(CSV_FILE + "?v=20260603_frases_fix_v2-" + Date.now(), { cache: "no-store" });
      if (!respuesta.ok) throw new Error("No se pudo cargar amigos.csv");
      texto = await respuesta.text();
    }
    personas = limpiarPersonas(parseCSV(texto));
  } catch (error) {
    console.error(error);
    if (window.AMIGOS_CSV) personas = limpiarPersonas(parseCSV(window.AMIGOS_CSV));
    else {
      textoEstado.textContent = "No he podido cargar amigos.csv.";
      input.disabled = true;
      boton.disabled = true;
      return;
    }
  }

  retosEmoji = prepararRetosEmoji();
  contadorPersonas.textContent = retosEmoji.length;

  if (!retosEmoji.length) {
    textoEstado.textContent = "No hay imágenes de emojis añadidas.";
    input.disabled = true;
    boton.disabled = true;
    return;
  }

  elegirRetoEmoji();
  restaurarIntentosDiarios();
  pintarIntentosGuardados();
  pintarEmojis();
  actualizarMarcadores();
  actualizarEstadoCompletado();
  configurarAudio();
  activarEventos();
}

function limpiarPersonas(lista) {
  return lista
    .filter(p => p.Nombre && p.Nombre.trim() !== "")
    .map(p => {
      const copia = { ...p };
      Object.keys(copia).forEach(k => copia[k] = String(copia[k] || "").replace(/\s+/g, " ").trim());
      return copia;
    });
}

function prepararRetosEmoji() {
  const datos = Array.isArray(window.EMOJI_PERSONAS) ? window.EMOJI_PERSONAS : [];
  return datos.map(item => {
    let persona = personas.find(p => normalizar(p.Nombre) === normalizar(item.nombre));
    if (!persona && Array.isArray(item.aliases)) {
      persona = personas.find(p => item.aliases.some(alias => normalizar(p.Nombre) === normalizar(alias)));
    }
    if (!persona) {
      // Permite jugar aunque el CSV no tenga el nombre exacto.
      persona = { Nombre: item.nombre };
    }
    return {
      persona,
      nombre: persona.Nombre || item.nombre,
      aliases: item.aliases || [],
      emojis: item.emojis || []
    };
  }).filter(item => item.emojis.length > 0);
}

function elegirRetoEmoji() {
  const diario = window.NKD ? window.NKD.getDailyEmoji(retosEmoji) : null;
  if (diario) {
    reto = diario.reto;
    objetivo = reto.persona;
    emojisOrdenados = diario.emojis;
    emojisRevelados = 1;
    return;
  }

  reto = retosEmoji[Math.floor(Math.random() * retosEmoji.length)];
  objetivo = reto.persona;
  emojisOrdenados = mezclar([...reto.emojis]);
  emojisRevelados = 1;
}

function mezclar(lista) {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
}


function restaurarIntentosDiarios() {
  intentos = window.NKD ? window.NKD.getModeAttempts("emoji") : [];
  fallos = 0;
  juegoTerminado = false;
  const progreso = window.NKD ? window.NKD.getModeProgress("emoji") : null;
  if (progreso && progreso.completed) juegoTerminado = true;
}

function guardarIntentosDiarios() {
  if (window.NKD) window.NKD.saveModeAttempts("emoji", intentos);
}

function pintarIntentosGuardados() {
  tbody.innerHTML = "";
  fallos = 0;
  intentos.forEach((nombre, index) => {
    const acertado = normalizar(nombre) === normalizar(objetivo.Nombre) || (reto.aliases || []).some(alias => normalizar(alias) === normalizar(nombre));
    if (!acertado) fallos += 1;
    const tr = document.createElement("tr");
    tr.className = acertado ? "phrase-row correct" : "phrase-row wrong";
    tr.innerHTML = `
      <td>${index + 1}</td>
      <td>${escaparHTML(nombre)}</td>
      <td>${acertado ? "✅ Correcto" : "❌ No era"}</td>
    `;
    tbody.prepend(tr);
  });

  const progreso = window.NKD ? window.NKD.getModeProgress("emoji") : null;
  if (progreso && progreso.completed) emojisRevelados = emojisOrdenados.length;
  else emojisRevelados = Math.min(emojisOrdenados.length, 1 + fallos);
}

function actualizarEstadoCompletado() {
  const progreso = window.NKD ? window.NKD.getModeProgress("emoji") : null;
  if (!progreso || !progreso.completed) return;
  juegoTerminado = true;
  input.disabled = true;
  boton.disabled = true;
  textoEstado.innerHTML = progreso.won
    ? `✅ Ya completaste emojis hoy. Era <b>${escaparHTML(nombreRevelado(objetivo))}</b>.`
    : `💔 Ya fallaste emojis hoy. Era <b>${escaparHTML(nombreRevelado(objetivo))}</b>.`;
}

function pintarEmojis() {
  emojiPistas.innerHTML = "";
  emojisOrdenados.forEach((src, i) => {
    const box = document.createElement("div");
    box.className = "emoji-clue-box";
    if (i < emojisRevelados) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = `Emoji ${i + 1}`;
      box.appendChild(img);
    } else {
      box.classList.add("locked");
      box.textContent = "?";
    }
    emojiPistas.appendChild(box);
  });
}

function activarEventos() {
  boton.addEventListener("click", probarNombre);
  document.addEventListener("pointerdown", desbloquearAudioPorInteraccion, { once: true });
  document.addEventListener("keydown", desbloquearAudioPorInteraccion, { once: true });

  if (botonSilenciar) botonSilenciar.addEventListener("click", alternarSilencio);
  if (controlVolumen) controlVolumen.addEventListener("input", cambiarVolumen);
  if (botonOpciones && menuOpciones) botonOpciones.addEventListener("click", alternarMenuOpciones);

  input.addEventListener("input", () => {
    seleccionadoSugerencia = -1;
    mostrarSugerencias(input.value);
  });

  input.addEventListener("keydown", (event) => {
    const items = [...document.querySelectorAll(".suggestion")];
    if (event.key === "ArrowDown" && items.length) {
      event.preventDefault();
      seleccionadoSugerencia = (seleccionadoSugerencia + 1) % items.length;
      marcarSugerencia(items);
    } else if (event.key === "ArrowUp" && items.length) {
      event.preventDefault();
      seleccionadoSugerencia = (seleccionadoSugerencia - 1 + items.length) % items.length;
      marcarSugerencia(items);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (seleccionadoSugerencia >= 0 && items[seleccionadoSugerencia]) {
        input.value = items[seleccionadoSugerencia].textContent;
        ocultarSugerencias();
      }
      probarNombre();
    } else if (event.key === "Escape") {
      ocultarSugerencias();
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".input-wrapper")) ocultarSugerencias();
    if (menuOpciones && !event.target.closest(".top-controls")) cerrarMenuOpciones();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") cerrarMenuOpciones();
  });

  document.getElementById("abrirAyuda").addEventListener("click", () => modalAyuda.showModal());
  document.getElementById("cerrarAyuda").addEventListener("click", () => modalAyuda.close());

  const botonDebug = document.getElementById("botonDebug");
  if (botonDebug) {
    botonDebug.addEventListener("click", () => {
      textoEstado.innerHTML = `Modo prueba: la respuesta es <b>${escaparHTML(nombreRevelado(objetivo))}</b>.`;
      cerrarMenuOpciones();
    });
  }
}

function probarNombre() {
  desbloquearAudioPorInteraccion();
  if (window.NKD && !window.NKD.ensureSession()) return;
  if (juegoTerminado) return;

  const nombre = input.value.trim();
  if (!nombre || !objetivo) return;

  const persona = personas.find(p => normalizar(p.Nombre) === normalizar(nombre));
  const aciertaAlias = reto.aliases.some(alias => normalizar(alias) === normalizar(nombre));
  const acertado = aciertaAlias || (persona && normalizar(persona.Nombre) === normalizar(objetivo.Nombre));

  if (!persona && !aciertaAlias) {
    textoEstado.textContent = "Esa persona no está en la lista.";
    return;
  }

  const nombreIntento = persona ? persona.Nombre : nombre;
  if (intentos.some(n => normalizar(n) === normalizar(nombreIntento))) {
    textoEstado.textContent = "Ya has probado con esa persona.";
    input.value = "";
    ocultarSugerencias();
    return;
  }

  intentos.push(nombreIntento);
  guardarIntentosDiarios();
  pintarIntento(nombreIntento, acertado);

  if (acertado) {
    juegoTerminado = true;
    actualizarMarcadores();
    input.disabled = true;
    boton.disabled = true;
    ocultarSugerencias();
    if (window.NKD) window.NKD.finishMode("emoji", true, {
      target: nombreRevelado(objetivo),
      attempts: intentos.length
    });
    pausarMusicaJugando();
    emojisRevelados = emojisOrdenados.length;
    pintarEmojis();
    textoEstado.innerHTML = `👑 Correcto. Era <b>${escaparHTML(nombreRevelado(objetivo))}</b>.`;
    lanzarCelebracion();
  } else {
    fallos += 1;
    emojisRevelados = Math.min(emojisOrdenados.length, emojisRevelados + 1);
    pintarEmojis();
    actualizarMarcadores(true);
    if (fallos >= MAX_INTENTOS_EMOJI) {
      finalizarDerrota();
    } else {
      const restantes = MAX_INTENTOS_EMOJI - fallos;
      textoEstado.textContent = `Fallo. Se desbloquea otro emoji. Te quedan ${restantes} intento(s).`;
    }
  }

  input.value = "";
  ocultarSugerencias();
}

function pintarIntento(nombre, acertado) {
  const tr = document.createElement("tr");
  tr.className = acertado ? "phrase-row correct" : "phrase-row wrong";
  tr.innerHTML = `
    <td>${intentos.length}</td>
    <td>${escaparHTML(nombre)}</td>
    <td>${acertado ? "✅ Correcto" : "❌ No era"}</td>
  `;
  tbody.prepend(tr);
}

function actualizarMarcadores(animarPerdido = false) {
  contadorIntentos.textContent = `${intentos.length}/${MAX_INTENTOS_EMOJI}`;
  renderizarCorazones(animarPerdido);
}

function renderizarCorazones(animarPerdido = false) {
  if (!corazones) return;
  const restantes = Math.max(0, MAX_INTENTOS_EMOJI - fallos);
  const patron = [
    "01100110",
    "11111111",
    "11111111",
    "11111111",
    "01111110",
    "00111100",
    "00011000"
  ];

  corazones.innerHTML = "";
  for (let i = 0; i < MAX_INTENTOS_EMOJI; i++) {
    const vivo = i < restantes;
    const corazon = document.createElement("div");
    corazon.className = `pixel-heart ${vivo ? "alive" : "lost"}`;
    if (!vivo && animarPerdido && i === restantes) corazon.classList.add("breaking");
    patron.forEach(fila => {
      [...fila].forEach(pixel => {
        const span = document.createElement("span");
        span.className = `heart-pixel ${pixel === "1" ? "filled" : "empty"}`;
        corazon.appendChild(span);
      });
    });
    corazones.appendChild(corazon);
  }
}

function finalizarDerrota() {
  if (juegoTerminado) return;
  if (window.NKD) window.NKD.finishMode("emoji", false, {
    target: nombreRevelado(objetivo),
    attempts: intentos.length
  });
  juegoTerminado = true;
  actualizarMarcadores();
  emojisRevelados = emojisOrdenados.length;
  pintarEmojis();
  textoEstado.innerHTML = `💔 Has fallado. Era <b>${escaparHTML(nombreRevelado(objetivo))}</b>.`;
  input.disabled = true;
  boton.disabled = true;
  ocultarSugerencias();
  mostrarModalDerrota();
}

function mostrarModalDerrota() {
  const overlay = document.createElement("div");
  overlay.className = "gameover-overlay";
  overlay.innerHTML = `
    <div class="gameover-card" role="dialog" aria-modal="true" aria-label="Fin de partida">
      <div class="victory-crown">🧩</div>
      <div class="gameover-title">EMOJIS FALLADOS</div>
      <div class="gameover-subtitle">La persona era</div>
      <div class="gameover-name">${escaparHTML(nombreRevelado(objetivo))}</div>
      <div class="gameover-phrase">Has visto los emojis y aun así la Kriu te ha troleado.</div>
      <div class="gameover-actions dual-actions">
        <button class="gameover-button new-emoji" type="button">Nueva ronda</button>
        <button class="gameover-button classic-mode" type="button">Volver al clásico</button>
        <button class="gameover-button home-mode" type="button">Inicio</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector(".new-emoji").addEventListener("click", () => window.location.reload());
  overlay.querySelector(".classic-mode").addEventListener("click", () => window.location.href = "clasico.html");
  overlay.querySelector(".home-mode").addEventListener("click", () => window.location.href = "index.html");
}

function lanzarCelebracion() {
  document.body.classList.add("victory-mode");
  crearConfeti(3600);
  crearDestellosVictoria();
  mostrarModalVictoria();
}

function mostrarModalVictoria() {
  const overlay = document.createElement("div");
  overlay.className = "victory-overlay";
  overlay.innerHTML = `
    <div class="victory-card" role="dialog" aria-modal="true" aria-label="Victoria modo emojis">
      <button class="victory-close" type="button" aria-label="Cerrar celebración">×</button>
      <div class="victory-crown">🧩</div>
      <div class="victory-title">¡EMOJIS DESCIFRADOS!</div>
      <div class="victory-subtitle">La persona era</div>
      <div class="victory-name">${escaparHTML(nombreRevelado(objetivo))}</div>
      <div class="victory-phrase">La lectura pictográfica ha sido impecable.</div>
      <div class="victory-actions">
        <button class="victory-button primary" type="button">Nueva ronda</button>
        <button class="victory-button classic-mode" type="button">Volver al clásico</button>
        <button class="victory-button secondary" type="button">Cerrar</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const cerrar = () => overlay.remove();
  overlay.querySelector(".victory-close").addEventListener("click", cerrar);
  overlay.querySelector(".secondary").addEventListener("click", cerrar);
  overlay.querySelector(".primary").addEventListener("click", () => window.location.reload());
  overlay.querySelector(".classic-mode").addEventListener("click", () => window.location.href = "clasico.html");
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) cerrar();
  });
}

function crearDestellosVictoria() {
  const capa = document.createElement("div");
  capa.className = "victory-sparks";
  const emojis = ["👑", "🔥", "✨", "🧩", "🏆", "🦈", "⚡", "🥶"];
  for (let i = 0; i < 28; i++) {
    const spark = document.createElement("span");
    spark.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    spark.style.left = `${Math.random() * 100}%`;
    spark.style.animationDelay = `${Math.random() * 1.2}s`;
    spark.style.animationDuration = `${2.6 + Math.random() * 2.2}s`;
    spark.style.fontSize = `${20 + Math.random() * 28}px`;
    capa.appendChild(spark);
  }
  document.body.appendChild(capa);
  setTimeout(() => capa.remove(), 5000);
}

function crearConfeti(duracion = 3500) {
  const canvas = document.createElement("canvas");
  canvas.className = "confetti-canvas";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  let width = canvas.width = window.innerWidth;
  let height = canvas.height = window.innerHeight;
  const colores = ["#f6c547", "#02d5df", "#ffffff", "#16a34a", "#d97706", "#ff4fd8", "#7c3aed"];
  const piezas = [];
  const total = Math.min(240, Math.floor(width / 4));
  for (let i = 0; i < total; i++) {
    piezas.push({
      x: Math.random() * width,
      y: -20 - Math.random() * height * 0.65,
      w: 6 + Math.random() * 8,
      h: 8 + Math.random() * 16,
      color: colores[Math.floor(Math.random() * colores.length)],
      speed: 2.2 + Math.random() * 5.6,
      drift: -1.8 + Math.random() * 3.6,
      rotation: Math.random() * Math.PI,
      rotationSpeed: -0.18 + Math.random() * 0.36,
      opacity: 0.78 + Math.random() * 0.22
    });
  }
  function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resize);
  const inicio = performance.now();
  function animar(tiempo) {
    const transcurrido = tiempo - inicio;
    ctx.clearRect(0, 0, width, height);
    piezas.forEach(p => {
      p.y += p.speed;
      p.x += p.drift + Math.sin((p.y + p.rotation) * 0.018);
      p.rotation += p.rotationSpeed;
      if (p.y > height + 30) {
        p.y = -30;
        p.x = Math.random() * width;
      }
      ctx.save();
      ctx.globalAlpha = p.opacity;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    if (transcurrido < duracion) requestAnimationFrame(animar);
    else {
      window.removeEventListener("resize", resize);
      canvas.remove();
      setTimeout(() => document.body.classList.remove("victory-mode"), 800);
    }
  }
  requestAnimationFrame(animar);
}

function mostrarSugerencias(texto) {
  const q = normalizar(texto);
  sugerencias.innerHTML = "";
  if (!q) {
    ocultarSugerencias();
    return;
  }
  const yaUsados = new Set(intentos.map(nombre => normalizar(nombre)));
  const nombresExtra = [];
  retosEmoji.forEach(r => (r.aliases || []).forEach(alias => nombresExtra.push(alias)));
  const baseSugerencias = [...personas.map(p => p.Nombre), ...nombresExtra]
    .filter(Boolean)
    .filter((nombre, index, arr) => arr.findIndex(n => normalizar(n) === normalizar(nombre)) === index);

  const resultados = baseSugerencias
    .filter(nombre => !yaUsados.has(normalizar(nombre)))
    .filter(nombre => normalizar(nombre).includes(q))
    .slice(0, 8);

  if (!resultados.length) {
    ocultarSugerencias();
    return;
  }

  resultados.forEach(nombre => {
    const div = document.createElement("div");
    div.className = "suggestion";
    div.textContent = nombre;
    div.addEventListener("mousedown", (event) => {
      event.preventDefault();
      input.value = nombre;
      ocultarSugerencias();
      probarNombre();
    });
    sugerencias.appendChild(div);
  });
  sugerencias.hidden = false;
}

function ocultarSugerencias() {
  sugerencias.hidden = true;
  sugerencias.innerHTML = "";
  seleccionadoSugerencia = -1;
}

function marcarSugerencia(items) {
  items.forEach((item, i) => item.classList.toggle("active", i === seleccionadoSugerencia));
  if (items[seleccionadoSugerencia]) items[seleccionadoSugerencia].scrollIntoView({ block: "nearest" });
}

function alternarMenuOpciones(event) {
  if (event) event.stopPropagation();
  if (!menuOpciones || !botonOpciones) return;
  const abierto = !menuOpciones.hidden;
  menuOpciones.hidden = abierto;
  botonOpciones.setAttribute("aria-expanded", String(!abierto));
}

function cerrarMenuOpciones() {
  if (!menuOpciones || !botonOpciones) return;
  menuOpciones.hidden = true;
  botonOpciones.setAttribute("aria-expanded", "false");
}

function configurarAudio() {
  aplicarEstadoAudio();
  if (controlVolumen) controlVolumen.value = String(Math.round(volumenAudio * 100));
  actualizarBotonSilencio();
}

function desbloquearAudioPorInteraccion() {
  audioDesbloqueado = true;
  iniciarMusicaJugando();
}

function aplicarEstadoAudio() {
  [audioJugando, audioAcierto].forEach(audio => {
    if (!audio) return;
    audio.volume = volumenAudio;
    audio.muted = audioSilenciado || volumenAudio <= 0;
  });
  document.body.classList.toggle("silenced", audioSilenciado || volumenAudio <= 0);
}

function actualizarBotonSilencio() {
  if (!botonSilenciar) return;
  const silenciadoReal = audioSilenciado || volumenAudio <= 0;
  botonSilenciar.textContent = silenciadoReal ? "🔇" : "🔊";
  botonSilenciar.title = silenciadoReal ? "Activar sonido" : "Silenciar";
  botonSilenciar.setAttribute("aria-label", botonSilenciar.title);
}

function alternarSilencio() {
  audioSilenciado = !audioSilenciado;
  localStorage.setItem(STORAGE_KEYS_EMOJI.audioMuted, String(audioSilenciado));
  aplicarEstadoAudio();
  actualizarBotonSilencio();
  if (!audioSilenciado && !juegoTerminado) {
    audioDesbloqueado = true;
    iniciarMusicaJugando();
  }
}

function cambiarVolumen() {
  if (!controlVolumen) return;
  volumenAudio = Math.min(1, Math.max(0, Number(controlVolumen.value) / 100));
  localStorage.setItem(STORAGE_KEYS_EMOJI.audioVolume, String(volumenAudio));
  if (volumenAudio > 0 && audioSilenciado) {
    audioSilenciado = false;
    localStorage.setItem(STORAGE_KEYS_EMOJI.audioMuted, "false");
  }
  aplicarEstadoAudio();
  actualizarBotonSilencio();
  if (!juegoTerminado) {
    audioDesbloqueado = true;
    iniciarMusicaJugando();
  }
}

function iniciarMusicaJugando() {
  if (!audioJugando || !audioDesbloqueado || juegoTerminado) return;
  aplicarEstadoAudio();
  const promesa = audioJugando.play();
  if (promesa && typeof promesa.catch === "function") promesa.catch(() => {});
}

function pausarMusicaJugando() {
  if (!audioJugando) return;
  try { audioJugando.pause(); } catch (error) { console.warn(error); }
}

function reproducirAudioAcierto() {
  // Canción de victoria desactivada.
}

function parseCSV(texto) {
  texto = texto.replace(/^\uFEFF/, "").trim();
  if (!texto) return [];
  const primeraLinea = texto.split(/\r?\n/)[0];
  const separador = primeraLinea.includes(";") ? ";" : ",";
  const filas = [];
  let fila = [];
  let celda = "";
  let dentroComillas = false;

  for (let i = 0; i < texto.length; i++) {
    const char = texto[i];
    const siguiente = texto[i + 1];
    if (char === '"' && dentroComillas && siguiente === '"') {
      celda += '"';
      i++;
    } else if (char === '"') {
      dentroComillas = !dentroComillas;
    } else if (char === separador && !dentroComillas) {
      fila.push(celda.trim());
      celda = "";
    } else if ((char === "\n" || char === "\r") && !dentroComillas) {
      if (char === "\r" && siguiente === "\n") i++;
      fila.push(celda.trim());
      if (fila.some(x => x !== "")) filas.push(fila);
      fila = [];
      celda = "";
    } else {
      celda += char;
    }
  }

  fila.push(celda.trim());
  if (fila.some(x => x !== "")) filas.push(fila);
  const headers = filas.shift().map(h => h.trim());
  return filas.map(f => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = f[i] || "");
    return obj;
  });
}

function normalizar(texto) {
  return String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function nombreRevelado(persona) {
  if (!persona) return "";
  return normalizar(persona.Nombre) === "andres" ? "W ANDRÉS" : persona.Nombre;
}

function escaparHTML(texto) {
  return String(texto || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
