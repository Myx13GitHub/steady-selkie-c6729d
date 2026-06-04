NOSTRAKRIUDLE - Instrucciones

OPCIÓN RECOMENDADA
1. Haz doble clic en Abrir-NostraKriuDle.bat.
2. Deja la ventana negra abierta mientras juegas.
3. El juego se abrirá en el navegador.

Este .bat primero intenta usar Python. Si no lo tienes instalado, usa un servidor interno de Windows PowerShell.

OPCIÓN DE EMERGENCIA, SIN PYTHON Y SIN SERVIDOR
- Abre Abrir-SIN-Python.html con doble clic.
- Esta versión usa los datos incrustados en datos.js, por eso sirve aunque Windows no tenga Python.

PARA AÑADIR O CAMBIAR PERSONAS
- Edita amigos.csv y mantén las mismas columnas:
  Nombre;Género;Trabajo;Personalidad;Pareja;Rizz lvl;Casa;Elo;Autismo;Va de cara
- Si usas Abrir-NostraKriuDle.bat, los cambios del CSV se cargan al recargar la página.
- Si usas Abrir-SIN-Python.html, tendrías que actualizar también datos.js. Mejor usa el .bat.

CÓDIGO DE COLORES
- Verde: coincide exacto.
- Naranja: está cerca o es una categoría parecida.
- Rojo: no coincide.
- Flecha ↑: la respuesta correcta está por encima.
- Flecha ↓: la respuesta correcta está por debajo.

PERSONA DIARIA
- Cada día sale una persona distinta calculada por fecha.
- El juego evita que salga la misma persona que el día anterior.
- Los intentos se guardan en el navegador solo durante ese día.

CAMBIOS DE ESTA VERSION
- Logo personalizado añadido como logo.png.
- Pececillo añadida a la lista de personas.


Actualización: ahora la persona correcta se elige de forma aleatoria cada vez que se abre o recarga la web, evitando repetir la respuesta de la apertura anterior.


ACTUALIZACIÓN AUDIO DE ACIERTO
- La canción de victoria está desactivada.
- Durante 10 segundos aparece una pantalla de suspense y la web vibra progresivamente.
- A los 10 segundos explota el drop y aparece la celebración de victoria.


Controles de audio:
- La música de partida usa audio/jugando.mp3 y suena en bucle mientras juegas.
- Al acertar, no suena canción de victoria; solo aparece la celebración y el botón al siguiente modo.
- Durante 10 segundos la pantalla vibra progresivamente y, cuando llega el drop, aparece la celebración.
- Puedes silenciar con el botón 🔊/🔇 y ajustar el volumen con el deslizador.
- Por seguridad del navegador, la música empieza después del primer clic/tecla o al primer intento.


MODO FRASES
-----------
Ahora tienes un segundo modo en frases.html.
Al terminar el modo clásico, ya sea ganando o perdiendo, aparece un botón para pasar al modo frases.

Este modo usa la columna Frases de amigos.csv. Cada persona puede tener una o varias frases separadas por comas.
Ejemplo:
Nombre;...;Frases
Myx;...;Arrecío, que hace mucho frío, Yo conduzco

El juego elige una persona al azar y una sola frase al azar de esa persona. Solo tienes 2 intentos.


NOVEDAD - MODOS DE JUEGO
------------------------
Al abrir index.html aparece un selector inicial con tres modos:
- Clásico: clasico.html
- Frases: frases.html
- Emojis: emoji.html

El modo emojis usa las imágenes de la carpeta emojis/. Cada persona tiene 3 emojis que se revelan uno a uno en orden aleatorio.
Para añadir una nueva persona al modo emojis, añade sus imágenes/crops en emojis/ y edita emoji-data.js.


NUEVO MODO DIARIO
- Los 3 modos cambian cada día a las 22:00 hora de Madrid.
- La pantalla principal muestra las respuestas de ayer.
- El jugador introduce su nombre para activar cronómetro y scoreboard local.
- El scoreboard es local: se guarda en el navegador/dispositivo donde se juega.
- Para actualizar Netlify, sube otra vez la carpeta completa nostrakriudle.
