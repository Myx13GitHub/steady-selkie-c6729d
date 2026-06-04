const CSV_FILE = "amigos.csv";
const MAX_INTENTOS = 5;
const FALLOS_PARA_PISTA = 3;
const DURACION_SUSPENSE_ACIERTO = 10000;


const CATEGORIAS = [
  { key: "Género", label: "Género" },
  { key: "Trabajo", label: "Trabajo" },
  { key: "Personalidad", label: "Personalidad" },
  { key: "Pareja", label: "Pareja" },
  { key: "Rizz lvl", label: "Rizz lvl" },
  { key: "Casa", label: "Casa" },
  { key: "Elo", label: "Elo" },
  { key: "Autismo", label: "Autismo" },
  { key: "Va de cara", label: "Va de cara" }
];

// Cuanto menor sea el número, más estricta será la cercanía naranja.
const ORDENADAS = {
  "Pareja": {
    orden: ["Sin", "Fluyendo", "Con"],
    margenNaranja: 1
  },
  "Rizz lvl": {
    orden: ["Inframundo", "Sin más", "Normal", "Pabli"],
    margenNaranja: 1
  },
  "Casa": {
    orden: ["Sin", "Secuestrado", "Con"],
    margenNaranja: 1
  },
  "Elo": {
    orden: ["Sin", "Hierro", "Bronce", "Plata", "Oro", "Platino", "Esmeralda", "Diamante", "Master"],
    margenNaranja: 2
  },
  "Autismo": {
    orden: ["Cuerdo", "Bajo", "Moderado", "Severo"],
    margenNaranja: 1
  },
  "Va de cara": {
    orden: ["No", "Depende", "Sí"],
    margenNaranja: 1
  }
};

// Categorías no numéricas pero parecidas. Puedes cambiarlas a tu gusto.
const GRUPOS_PARCIALES = {
  "Personalidad": [
    ["Pasivo-Agresivo", "Agresivo"],
    ["Tranquilo", "Domado"],
    ["TDAH", "Se transforma"]
  ]
};

const STORAGE_KEYS = {
  targetDate: "amigodle_target_date",
  targetName: "amigodle_target_name",
  attemptsDate: "amigodle_attempts_date",
  attempts: "amigodle_attempts",
  solvedDate: "amigodle_solved_date",
  audioVolume: "nostrakriudle_audio_volume",
  audioMuted: "nostrakriudle_audio_muted"
};

let personas = [];
let objetivo = null;
let intentos = [];
let fallos = 0;
let pistaMostrada = false;
let juegoTerminado = false;
let seleccionadoSugerencia = -1;
let audioDesbloqueado = false;
let audioSilenciado = localStorage.getItem(STORAGE_KEYS.audioMuted) === "true";
let volumenAudio = Number(localStorage.getItem(STORAGE_KEYS.audioVolume));
if (!Number.isFinite(volumenAudio)) volumenAudio = 0.35;
volumenAudio = Math.min(1, Math.max(0, volumenAudio));
let secuenciaAciertoActiva = false;

const input = document.getElementById("inputNombre");
const boton = document.getElementById("botonProbar");
const sugerencias = document.getElementById("sugerencias");
const tbody = document.querySelector("#tablaIntentos tbody");
const textoEstado = document.getElementById("textoEstado");
const contadorIntentos = document.getElementById("contadorIntentos");
const contadorPersonas = document.getElementById("contadorPersonas");
const corazones = document.getElementById("corazones");
const pistaBox = document.getElementById("pistaBox");
const modalAyuda = document.getElementById("modalAyuda");
const audioJugando = document.getElementById("audioJugando");
const audioAcierto = document.getElementById("audioAcierto");
const botonSilenciar = document.getElementById("botonSilenciar");
const controlVolumen = document.getElementById("controlVolumen");
const botonOpciones = document.getElementById("botonOpciones");
const menuOpciones = document.getElementById("menuOpciones");

iniciar();

async function iniciar() {
  try {
    let texto = "";

    // Si se abre como archivo local sin servidor, usa los datos incrustados de datos.js.
    // Si se abre con el .bat/servidor, lee amigos.csv para que puedas editarlo fácilmente.
    if (window.location.protocol === "file:" && window.AMIGOS_CSV) {
      texto = window.AMIGOS_CSV;
    } else {
      const respuesta = await fetch(CSV_FILE + "?v=20260603_frases_fix_v2-" + Date.now(), { cache: "no-store" });
      if (!respuesta.ok) throw new Error("No se pudo cargar amigos.csv");
      texto = await respuesta.text();
    }

    personas = parseCSV(texto);
  } catch (error) {
    console.error(error);

    if (window.AMIGOS_CSV) {
      personas = parseCSV(window.AMIGOS_CSV);
    } else {
      textoEstado.textContent = "No he podido cargar amigos.csv. Abre el juego con Abrir-Amigodle.bat o usa Abrir-SIN-Python.html.";
      input.disabled = true;
      boton.disabled = true;
      return;
    }
  }

  personas = limpiarPersonas(personas);
  contadorPersonas.textContent = personas.length;

  if (personas.length === 0) {
    textoEstado.textContent = "El CSV está vacío.";
    input.disabled = true;
    boton.disabled = true;
    return;
  }

  // Reto diario: cambia todos los días a las 22:00 hora española.
  objetivo = window.NKD ? window.NKD.getDailyClassic(personas) : elegirObjetivoAleatorio(personas);
  restaurarIntentosDelDia();
  pintarIntentosGuardados();
  actualizarEstadoInicial();
  configurarAudio();
  activarEventos();
}

function limpiarPersonas(lista) {
  return lista
    .filter(p => p.Nombre && p.Nombre.trim() !== "")
    .map(p => {
      const copia = { ...p };
      Object.keys(copia).forEach(k => {
        copia[k] = normalizarValorVisible(copia[k]);
      });
      return copia;
    });
}

function activarEventos() {
  boton.addEventListener("click", probarNombre);

  document.addEventListener("pointerdown", desbloquearAudioPorInteraccion, { once: true });
  document.addEventListener("keydown", desbloquearAudioPorInteraccion, { once: true });

  if (botonSilenciar) {
    botonSilenciar.addEventListener("click", alternarSilencio);
  }

  if (controlVolumen) {
    controlVolumen.addEventListener("input", cambiarVolumen);
  }

  if (botonOpciones && menuOpciones) {
    botonOpciones.addEventListener("click", alternarMenuOpciones);
  }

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
      textoEstado.innerHTML = `Modo prueba: la persona de hoy es <b>${escaparHTML(nombreRevelado(objetivo))}</b>.`;
      cerrarMenuOpciones();
    });
  }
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

function mostrarSugerencias(texto) {
  const q = normalizar(texto);
  sugerencias.innerHTML = "";

  if (!q) {
    ocultarSugerencias();
    return;
  }

  const yaUsados = new Set(intentos.map(nombre => normalizar(nombre)));

  const resultados = personas
    .filter(p => !yaUsados.has(normalizar(p.Nombre)))
    .filter(p => normalizar(p.Nombre).includes(q))
    .slice(0, 8);

  if (!resultados.length) {
    ocultarSugerencias();
    return;
  }

  resultados.forEach(persona => {
    const div = document.createElement("div");
    div.className = "suggestion";
    div.textContent = persona.Nombre;
    div.addEventListener("mousedown", (event) => {
      event.preventDefault();
      input.value = persona.Nombre;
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
  if (items[seleccionadoSugerencia]) {
    items[seleccionadoSugerencia].scrollIntoView({ block: "nearest" });
  }
}

function probarNombre() {
  desbloquearAudioPorInteraccion();
  if (window.NKD && !window.NKD.ensureSession()) return;
  if (juegoTerminado) return;

  const nombre = input.value.trim();
  if (!nombre || !objetivo) return;

  if (intentos.length >= MAX_INTENTOS) {
    finalizarDerrota();
    return;
  }

  const persona = personas.find(p => normalizar(p.Nombre) === normalizar(nombre));

  if (!persona) {
    textoEstado.textContent = "Esa persona no está en la lista.";
    return;
  }

  if (intentos.some(n => normalizar(n) === normalizar(persona.Nombre))) {
    textoEstado.textContent = "Ya has probado con esa persona.";
    input.value = "";
    ocultarSugerencias();
    return;
  }

  intentos.push(persona.Nombre);
  guardarIntentosDelDia();
  pintarIntento(persona, true);

  const acertado = normalizar(persona.Nombre) === normalizar(objetivo.Nombre);

  if (acertado) {
    juegoTerminado = true;
    actualizarMarcadores();
    if (window.NKD) window.NKD.finishMode("clasico", true, {
      target: nombreRevelado(objetivo),
      attempts: intentos.length
    });
    localStorage.setItem(STORAGE_KEYS.solvedDate, fechaLocalISO(new Date()));
    input.disabled = true;
    boton.disabled = true;
    ocultarSugerencias();
    iniciarSecuenciaAcierto(persona);
  } else {
    fallos += 1;
    actualizarMarcadores(true);

    if (fallos === FALLOS_PARA_PISTA && !pistaMostrada) {
      mostrarPistaDesbloqueada();
    }

    if (intentos.length >= MAX_INTENTOS) {
      finalizarDerrota();
    } else {
      const restantes = MAX_INTENTOS - intentos.length;
      textoEstado.textContent = `Fallo ${fallos}. Te quedan ${restantes} intento(s).`;
    }
  }

  input.value = "";
  ocultarSugerencias();
}

function pintarIntentosGuardados() {
  tbody.innerHTML = "";
  fallos = 0;

  intentos.forEach(nombre => {
    const persona = personas.find(p => normalizar(p.Nombre) === normalizar(nombre));
    if (persona) {
      pintarIntento(persona, false);
      if (normalizar(persona.Nombre) !== normalizar(objetivo.Nombre)) fallos += 1;
    }
  });

  actualizarMarcadores();
}

function pintarIntento(persona, animado = true) {
  const tr = document.createElement("tr");

  const tdNombre = document.createElement("td");
  tdNombre.className = normalizar(persona.Nombre) === normalizar(objetivo.Nombre) ? "nombre exact" : "nombre";
  tdNombre.innerHTML = `<span class="cell-main">${escaparHTML(persona.Nombre)}</span>`;
  tr.appendChild(tdNombre);

  CATEGORIAS.forEach(cat => {
    const resultado = compararCategoria(cat.key, persona[cat.key], objetivo[cat.key]);
    const td = document.createElement("td");
    td.className = resultado.clase;
    td.title = resultado.titulo;
    td.innerHTML = crearContenidoCelda(resultado.valor, resultado.flecha, resultado.simboloParcial);
    tr.appendChild(td);
  });

  if (!animado) {
    [...tr.children].forEach(td => td.style.animation = "none");
  }

  tbody.prepend(tr);
}

function crearContenidoCelda(valor, flecha, simboloParcial) {
  const principal = `<span class="cell-main">${escaparHTML(valor || "-")}${simboloParcial ? ` ${simboloParcial}` : ""}</span>`;
  const arrow = flecha ? `<span class="cell-arrow">${flecha}</span>` : "";
  return principal + arrow;
}

function compararCategoria(categoria, valorRaw, objetivoRaw) {
  const valor = normalizarValorVisible(valorRaw || "");
  const objetivoValor = normalizarValorVisible(objetivoRaw || "");

  if (normalizar(valor) === normalizar(objetivoValor)) {
    return {
      clase: "exact",
      valor,
      flecha: "",
      simboloParcial: "",
      titulo: "Coincide exacto"
    };
  }

  if (ORDENADAS[categoria]) {
    const { orden, margenNaranja } = ORDENADAS[categoria];
    const ordenNormalizado = orden.map(normalizar);
    const iValor = ordenNormalizado.indexOf(normalizar(valor));
    const iObjetivo = ordenNormalizado.indexOf(normalizar(objetivoValor));

    if (iValor !== -1 && iObjetivo !== -1) {
      const distancia = Math.abs(iValor - iObjetivo);
      const flecha = iValor < iObjetivo ? "↑" : "↓";
      const cerca = distancia <= margenNaranja;

      return {
        clase: cerca ? "near" : "wrong",
        valor,
        flecha,
        simboloParcial: "",
        titulo: cerca
          ? "Está cerca. La flecha indica hacia dónde está la respuesta correcta."
          : "No está cerca. La flecha indica hacia dónde está la respuesta correcta."
      };
    }
  }

  if (estanEnMismoGrupoParcial(categoria, valor, objetivoValor)) {
    return {
      clase: "near",
      valor,
      flecha: "",
      simboloParcial: "≈",
      titulo: "No es exacto, pero está en una categoría parecida"
    };
  }

  return {
    clase: "wrong",
    valor,
    flecha: "",
    simboloParcial: "",
    titulo: "No coincide"
  };
}

function estanEnMismoGrupoParcial(categoria, valor, objetivoValor) {
  const grupos = GRUPOS_PARCIALES[categoria];
  if (!grupos) return false;

  return grupos.some(grupo => {
    const normalizados = grupo.map(normalizar);
    return normalizados.includes(normalizar(valor)) && normalizados.includes(normalizar(objetivoValor));
  });
}

function elegirObjetivoAleatorio(lista) {
  if (!lista.length) return null;

  const nombrePrevio = localStorage.getItem(STORAGE_KEYS.targetName);
  let candidatos = lista;

  // Si hay más de una persona, quita de la bolsa la que salió en la apertura anterior.
  if (lista.length > 1 && nombrePrevio) {
    const filtrados = lista.filter(p => normalizar(p.Nombre) !== normalizar(nombrePrevio));
    if (filtrados.length > 0) candidatos = filtrados;
  }

  const elegido = candidatos[Math.floor(Math.random() * candidatos.length)];

  // Guardamos solo la última respuesta para no repetirla en la siguiente apertura.
  localStorage.setItem(STORAGE_KEYS.targetDate, new Date().toISOString());
  localStorage.setItem(STORAGE_KEYS.targetName, elegido.Nombre);

  return elegido;
}

function indiceDiarioAleatorio(fechaKey, total) {
  const seed = hashString(`amigodle-${fechaKey}`);
  const random = mulberry32(seed);
  return Math.floor(random() * total);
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

function restaurarIntentosDelDia() {
  intentos = window.NKD ? window.NKD.getModeAttempts("clasico") : [];
  fallos = 0;
  pistaMostrada = false;
  juegoTerminado = false;

  const progreso = window.NKD ? window.NKD.getModeProgress("clasico") : null;
  if (progreso && progreso.completed) {
    juegoTerminado = true;
  }
}

function guardarIntentosDelDia() {
  if (window.NKD) {
    window.NKD.saveModeAttempts("clasico", intentos);
    return;
  }
  localStorage.setItem(STORAGE_KEYS.attemptsDate, fechaLocalISO(new Date()));
  localStorage.setItem(STORAGE_KEYS.attempts, JSON.stringify(intentos));
}

function actualizarEstadoInicial() {
  textoEstado.textContent = "Tienes 5 intentos. Al tercer fallo se desbloquea una pista.";
  input.disabled = false;
  boton.disabled = false;
  if (pistaBox) {
    pistaBox.hidden = true;
    pistaBox.innerHTML = "";
  }

  const progreso = window.NKD ? window.NKD.getModeProgress("clasico") : null;
  if (progreso && progreso.completed) {
    juegoTerminado = true;
    input.disabled = true;
    boton.disabled = true;
    textoEstado.innerHTML = progreso.won
      ? `✅ Ya completaste el clásico de hoy. Era <b>${escaparHTML(nombreRevelado(objetivo))}</b>.`
      : `💔 Ya fallaste el clásico de hoy. Era <b>${escaparHTML(nombreRevelado(objetivo))}</b>.`;
  }

  actualizarMarcadores();
}

function actualizarMarcadores(animarPerdido = false) {
  contadorIntentos.textContent = `${intentos.length}/${MAX_INTENTOS}`;
  renderizarCorazones(animarPerdido);
}

function renderizarCorazones(animarPerdido = false) {
  if (!corazones) return;

  const restantes = Math.max(0, MAX_INTENTOS - fallos);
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

  for (let i = 0; i < MAX_INTENTOS; i++) {
    const vivo = i < restantes;
    const corazon = document.createElement("div");
    corazon.className = `pixel-heart ${vivo ? "alive" : "lost"}`;
    corazon.setAttribute("aria-label", vivo ? "intento disponible" : "intento perdido");

    if (!vivo && animarPerdido && i === restantes) {
      corazon.classList.add("breaking");
    }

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

function mostrarPistaDesbloqueada() {
  if (!pistaBox || !objetivo) return;

  const descubiertas = obtenerCategoriasDescubiertas();
  let candidatas = CATEGORIAS.filter(cat => !descubiertas.has(cat.key) && objetivo[cat.key]);

  // Si por casualidad ya se había acertado alguna característica de todas las categorías,
  // usamos cualquier categoría disponible para no dejar la pista vacía.
  if (!candidatas.length) {
    candidatas = CATEGORIAS.filter(cat => objetivo[cat.key]);
  }

  const elegida = candidatas[Math.floor(Math.random() * candidatas.length)];
  if (!elegida) return;

  pistaMostrada = true;
  pistaBox.hidden = false;
  pistaBox.innerHTML = `💡 <b>Pista desbloqueada:</b> ${escaparHTML(elegida.label)} = <b>${escaparHTML(objetivo[elegida.key])}</b>`;
}

function obtenerCategoriasDescubiertas() {
  const descubiertas = new Set();

  intentos.forEach(nombre => {
    const persona = personas.find(p => normalizar(p.Nombre) === normalizar(nombre));
    if (!persona || normalizar(persona.Nombre) === normalizar(objetivo.Nombre)) return;

    CATEGORIAS.forEach(cat => {
      if (normalizar(persona[cat.key]) === normalizar(objetivo[cat.key])) {
        descubiertas.add(cat.key);
      }
    });
  });

  return descubiertas;
}


function configurarAudio() {
  aplicarEstadoAudio();
  if (controlVolumen) {
    controlVolumen.value = String(Math.round(volumenAudio * 100));
  }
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
  localStorage.setItem(STORAGE_KEYS.audioMuted, String(audioSilenciado));
  aplicarEstadoAudio();
  actualizarBotonSilencio();

  if (!audioSilenciado && !juegoTerminado && !secuenciaAciertoActiva) {
    audioDesbloqueado = true;
    iniciarMusicaJugando();
  }
}

function cambiarVolumen() {
  if (!controlVolumen) return;
  volumenAudio = Math.min(1, Math.max(0, Number(controlVolumen.value) / 100));
  localStorage.setItem(STORAGE_KEYS.audioVolume, String(volumenAudio));

  if (volumenAudio > 0 && audioSilenciado) {
    audioSilenciado = false;
    localStorage.setItem(STORAGE_KEYS.audioMuted, "false");
  }

  aplicarEstadoAudio();
  actualizarBotonSilencio();

  if (!juegoTerminado && !secuenciaAciertoActiva) {
    audioDesbloqueado = true;
    iniciarMusicaJugando();
  }
}

function iniciarMusicaJugando() {
  if (!audioJugando || !audioDesbloqueado || juegoTerminado || secuenciaAciertoActiva) return;
  aplicarEstadoAudio();
  const promesa = audioJugando.play();
  if (promesa && typeof promesa.catch === "function") {
    promesa.catch(() => {
      // El navegador puede bloquear el audio hasta que haya una interacción clara.
    });
  }
}

function pausarMusicaJugando() {
  if (!audioJugando) return;
  try {
    audioJugando.pause();
  } catch (error) {
    console.warn("No se pudo pausar la música de juego", error);
  }
}

function finalizarDerrota() {
  if (juegoTerminado) return;

  if (window.NKD) window.NKD.finishMode("clasico", false, {
    target: nombreRevelado(objetivo),
    attempts: intentos.length
  });
  juegoTerminado = true;
  actualizarMarcadores();
  textoEstado.innerHTML = `💔 Se acabaron los corazones. Era <b>${escaparHTML(nombreRevelado(objetivo))}</b>.`;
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
      <div class="victory-crown">💔</div>
      <div class="gameover-title">SIN CORAZONES</div>
      <div class="gameover-subtitle">La persona secreta era</div>
      <div class="gameover-name">${escaparHTML(nombreRevelado(objetivo))}</div>
      <div class="gameover-phrase">Has caído, pero la Nostra Kriu concede revancha.</div>
      <div class="gameover-actions dual-actions">
        <button class="gameover-button" type="button">Nueva partida</button>
        <button class="gameover-button phrase-mode-link" type="button">Modo frases 💬</button>
        <button class="gameover-button emoji-mode-link" type="button">Modo emojis 🧩</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  const botonNueva = overlay.querySelector(".gameover-button");
  const botonFrases = overlay.querySelector(".phrase-mode-link");
  const botonEmoji = overlay.querySelector(".emoji-mode-link");
  if (botonNueva) botonNueva.addEventListener("click", () => window.location.reload());
  if (botonFrases) botonFrases.addEventListener("click", () => window.location.href = "frases.html");
  if (botonEmoji) botonEmoji.addEventListener("click", () => window.location.href = "emoji.html");
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) overlay.remove();
  });
}


function iniciarSecuenciaAcierto(persona) {
  // Victoria directa: sin delay de 10 segundos, sin audio de acierto y sin vibración.
  secuenciaAciertoActiva = false;
  document.body.classList.remove("suspense-mode");
  document.documentElement.style.removeProperty("--shake-intensity");
  document.documentElement.style.removeProperty("--suspense-brightness");
  pausarMusicaJugando();
  textoEstado.innerHTML = `👑 Correcto. Era <b>${escaparHTML(nombreRevelado(persona))}</b>. Lo has sacado en ${intentos.length} intento(s).`;
  lanzarCelebracion(persona);
}

function reproducirAudioAcierto() {
  // Canción de victoria desactivada.
}

function explotarAcierto(persona, overlaySuspense) {
  secuenciaAciertoActiva = false;
  document.body.classList.remove("suspense-mode");
  document.documentElement.style.removeProperty("--shake-intensity");
  document.documentElement.style.removeProperty("--suspense-brightness");

  if (overlaySuspense) {
    overlaySuspense.classList.add("suspense-exit");
    setTimeout(() => overlaySuspense.remove(), 520);
  }

  crearExplosionDrop();
  textoEstado.innerHTML = `👑 Correcto. Era <b>${escaparHTML(nombreRevelado(persona))}</b>. Lo has sacado en ${intentos.length} intento(s).`;

  setTimeout(() => {
    lanzarCelebracion(persona);
  }, 480);
}

function crearExplosionDrop() {
  const explosion = document.createElement("div");
  explosion.className = "drop-explosion";
  explosion.innerHTML = `
    <div class="drop-ring ring-one"></div>
    <div class="drop-ring ring-two"></div>
    <div class="drop-boom">BOOM</div>
  `;
  document.body.appendChild(explosion);
  setTimeout(() => explosion.remove(), 1250);
}

function lanzarCelebracion(persona) {
  document.body.classList.add("victory-mode");
  resaltarUltimaFila();
  crearConfeti(4200);
  crearDestellosVictoria();
  mostrarModalVictoria(persona);
}

function resaltarUltimaFila() {
  const primeraFila = tbody.querySelector("tr");
  if (!primeraFila) return;
  primeraFila.classList.add("winner-row");
}

function crearDestellosVictoria() {
  const capa = document.createElement("div");
  capa.className = "victory-sparks";

  const emojis = ["👑", "🔥", "✨", "💎", "🏆", "🦈", "⚡", "🥶"];
  for (let i = 0; i < 34; i++) {
    const spark = document.createElement("span");
    spark.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    spark.style.left = `${Math.random() * 100}%`;
    spark.style.animationDelay = `${Math.random() * 1.2}s`;
    spark.style.animationDuration = `${2.6 + Math.random() * 2.2}s`;
    spark.style.fontSize = `${20 + Math.random() * 28}px`;
    capa.appendChild(spark);
  }

  document.body.appendChild(capa);
  setTimeout(() => capa.remove(), 5200);
}

function mostrarModalVictoria(persona) {
  const intentosTexto = intentos.length === 1 ? "1 intento" : `${intentos.length} intentos`;
  const frases = [
    "Lectura de mente nivel challenger.",
    "La Nostra Kriu te reconoce como oráculo oficial.",
    "Demasiado fácil para semejante leyenda.",
    "Respuesta desbloqueada con aura de final boss.",
    "Predicción quirúrgica. Ni Faker en prime."
  ];

  const frase = frases[Math.floor(Math.random() * frases.length)];

  const overlay = document.createElement("div");
  overlay.className = "victory-overlay";
  overlay.innerHTML = `
    <div class="victory-card" role="dialog" aria-modal="true" aria-label="Victoria">
      <button class="victory-close" type="button" aria-label="Cerrar celebración">×</button>
      <div class="victory-crown">👑</div>
      <div class="victory-title">¡HAS ACERTADO!</div>
      <div class="victory-subtitle">La persona secreta era</div>
      <div class="victory-name">${escaparHTML(nombreRevelado(persona))}</div>
      <div class="victory-attempts">Resuelto en <b>${escaparHTML(intentosTexto)}</b></div>
      <div class="victory-phrase">${escaparHTML(frase)}</div>
      <div class="victory-actions">
        <button class="victory-button primary next-mode-link" type="button">Siguiente juego: Frases 💬</button>
        <button class="victory-button emoji-mode-link" type="button">Modo emojis 🧩</button>
        <button class="victory-button home-mode-link" type="button">Elegir modo 🏠</button>
        <button class="victory-button secondary" type="button">Cerrar</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const cerrar = () => overlay.remove();
  overlay.querySelector(".victory-close").addEventListener("click", cerrar);
  overlay.querySelector(".secondary").addEventListener("click", cerrar);
  const botonSiguiente = overlay.querySelector(".next-mode-link");
  const botonEmojiVictoria = overlay.querySelector(".emoji-mode-link");
  const botonHomeVictoria = overlay.querySelector(".home-mode-link");
  if (botonSiguiente) botonSiguiente.addEventListener("click", () => window.location.href = "frases.html");
  if (botonEmojiVictoria) botonEmojiVictoria.addEventListener("click", () => window.location.href = "emoji.html");
  if (botonHomeVictoria) botonHomeVictoria.addEventListener("click", () => window.location.href = "index.html");
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) cerrar();
  });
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
  const total = Math.min(260, Math.floor(width / 4));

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

    if (transcurrido < duracion) {
      requestAnimationFrame(animar);
    } else {
      window.removeEventListener("resize", resize);
      canvas.remove();
      setTimeout(() => document.body.classList.remove("victory-mode"), 800);
    }
  }

  requestAnimationFrame(animar);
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

function fechaLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function sumarDias(date, dias) {
  const copia = new Date(date);
  copia.setDate(copia.getDate() + dias);
  return copia;
}

function nombreRevelado(persona) {
  if (!persona) return "";
  return normalizar(persona.Nombre) === "andres" ? "W ANDRÉS" : persona.Nombre;
}

function normalizar(texto) {
  return String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizarValorVisible(texto) {
  const valor = String(texto || "").replace(/\s+/g, " ").trim();

  // Unifica variantes comunes para que el juego no falle por tildes/mayúsculas.
  const mapa = {
    "si": "Sí",
    "sí": "Sí",
    "sin mas": "Sin más",
    "sin más": "Sin más",
    "pabli": "Pabli",
    "normal": "Normal",
    "pasivo-agresivo": "Pasivo-Agresivo",
    "pasivo agresivo": "Pasivo-Agresivo",
    "tdah": "TDAH"
  };

  return mapa[normalizar(valor)] || valor;
}

function escaparHTML(texto) {
  return String(texto || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
