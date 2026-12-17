import type { VaultSnapshot } from '../core/storage/StorageAdapter';

const now = Date.now();

export const SEED_VAULT: VaultSnapshot = {
  folders: [
    '00-Arquitectura',
    '01-Novela-Meridiano',
    '01-Novela-Meridiano/Escenas',
    '01-Novela-Meridiano/Biblia',
    '01-Novela-Meridiano/Biblia/Personajes',
    '01-Novela-Meridiano/Biblia/Ubicaciones',
    '01-Novela-Meridiano/Biblia/Reglas-y-Objetos',
    '02-Notas-Tecnicas',
  ],
  storylines: [
    {
      id: 'arco-observatorio',
      name: 'Arco Principal: El Despertar del Observatorio',
      color: '#2563EB',
      description: 'Investigación de la falla magnética en el Observatorio del Meridiano y la carrera contra el colapso del domo.',
      characters: ['Lyra Vane', 'Kaelen Thorne'],
      createdAt: now - 86400000 * 5,
    },
    {
      id: 'subtrama-conclave',
      name: 'Subtrama Política: La Conspiración del Cónclave',
      color: '#D97706',
      description: 'Maniobras secretas del Cónclave de Cartógrafos para censurar los mapas antiguos de la cuenca.',
      characters: ['Cónsul Mireya Soler', 'Kaelen Thorne'],
      createdAt: now - 86400000 * 4,
    },
    {
      id: 'arco-memoria-lyra',
      name: 'Arco de Personaje: La Memoria de Lyra',
      color: '#0D9488',
      description: 'Conflicto interno de Lyra al descubrir que su reloj astrológico pertenece a una expedición borrada de los archivos.',
      characters: ['Lyra Vane'],
      createdAt: now - 86400000 * 3,
    },
  ],
  files: [
    {
      path: '00-Arquitectura/Bienvenida y Flujo de Trabajo.md',
      updatedAt: now - 600000,
      rawContent: `---
title: Bienvenida y Flujo de Trabajo
kind: technical
tags: [guia, markdown, arquitectura]
summary: Punto de partida de la bóveda con acceso rápido a notas técnicas, grafo y estudio de Storylines.
---

# Bienvenida a Pencil

Esta bóveda combina un sistema de conocimiento **offline-first** en archivos \`.md\` con un estudio narrativo integrado para ficción de largo aliento (**Storylines**).

> [!note] Aplicación de escritorio local
> Toda la lectura y escritura pasa por una interfaz abstracta \`StorageAdapter\`. En escritorio, Pencil usa **Tauri v2** y comandos Rust para operar sobre archivos \`.md\` reales; en el navegador se mantienen **IndexedDB** y *File System Access API* como alternativas de desarrollo.

## Mapa de exploración rápida

1. Revisa la [[Arquitectura local y StorageAdapter]] para conocer los comandos Rust, el vigilante de archivos y el llavero nativo.
2. Explora la [[Guía de Sintaxis Markdown]] para probar tablas, callouts, tareas y enlaces \`[[...]]\`.
3. Abre el módulo **Storylines** en la barra izquierda para navegar la novela de ejemplo *Las Cenizas del Meridiano*:
   - Escena inicial: [[01 - El Pulso en el Domo]]
   - Personaje protagonista: [[Lyra Vane]]
   - Artefacto clave: [[Astrolabio de Cuarzo Negro]]

## Tareas iniciales del proyecto

- [x] Definir tipos estrictos para Notas, Grafo, Storylines y Escenas
- [x] Implementar adaptador offline-first en IndexedDB con frontmatter YAML
- [ ] Probar autocompletado escribiendo \`[[\` en cualquier parte del editor
- [ ] Revisar huecos narrativos en la **Matriz de Tramas** del estudio Storylines
`,
    },
    {
      path: '00-Arquitectura/Arquitectura local y StorageAdapter.md',
      updatedAt: now - 500000,
      rawContent: `---
title: Arquitectura local y StorageAdapter
kind: technical
tags: [tauri, rust, arquitectura, offline-first]
summary: Cómo Pencil guarda tus notas en disco mediante Tauri v2, con vigilante de archivos y llavero del sistema.
---

# Arquitectura local de Pencil

Pencil es una aplicación de escritorio construida con **Tauri v2**: React y Vite para la interfaz, Rust para el acceso al sistema de archivos. La aplicación separa tres capas:

1. **Capa de Dominio (\`src/core/\`)**: Modelos TypeScript, parser de frontmatter sin dependencias de Node.js, indexador de backlinks (\`VaultIndexer\`), \`EventBus\` y \`PluginRegistry\`.
2. **Frontera de Persistencia (\`StorageAdapter\`)**: Contrato único asíncrono para archivos \`.md\`, carpetas y metadatos de storylines.
3. **Capa de Presentación (\`src/components/\`)**: React + Tailwind CSS desacoplado del sistema de archivos.

## Adaptadores disponibles

| Capacidad | Navegador (IndexedDB) | Carpeta local (FS API) | Escritorio (Tauri v2) |
| :--- | :--- | :--- | :--- |
| Lectura de \`.md\` | ObjectStore \`files\` | \`FileSystemDirectoryHandle\` | \`invoke('load_vault_snapshot')\` |
| Escritura atómica | Transacción IDB | \`createWritable()\` | Temporal + \`fsync\` + \`rename\` en Rust |
| File Watcher externo | Eventos internos | Recarga manual | Crate \`notify\` -> \`app.emit('vault:fs-changed')\` |
| Secretos | No disponible | No disponible | Llavero del sistema con \`keyring\` |

> [!tip] Rutas seguras
> Rust mantiene la bóveda activa y rechaza rutas absolutas, \`..\`, archivos ocultos y enlaces simbólicos que salgan de la carpeta elegida. El frontend nunca decide una ruta absoluta.

Ver también: [[Sistema de Plugins y Eventos]] y [[Guía de Sintaxis Markdown]].
`,
    },
    {
      path: '02-Notas-Tecnicas/Sistema de Plugins y Eventos.md',
      updatedAt: now - 450000,
      rawContent: `---
title: Sistema de Plugins y Eventos
kind: technical
tags: [plugins, arquitectura, eventos]
summary: Cómo funciona el registro interno de comandos y eventos inspirado en Obsidian.
---

# Sistema de Plugins y Eventos

El núcleo expone \`PluginRegistry\` y un \`EventBus\` tipado (\`src/core/events/EventBus.ts\`). Cada plugin implementa \`onLoad(ctx)\` y puede:

- Registrar comandos en la paleta (\`Ctrl/Cmd + P\` o \`Ctrl/Cmd + K\`).
- Suscribirse a eventos del ciclo de vida: \`file:created\`, \`file:updated\`, \`file:renamed\`, \`file:deleted\`, \`storyline:updated\`.
- Emitir notificaciones no intrusivas mediante \`ctx.getNotice()\`.

Relacionado con [[Arquitectura local y StorageAdapter]].
`,
    },
    {
      path: '02-Notas-Tecnicas/Guía de Sintaxis Markdown.md',
      updatedAt: now - 400000,
      rawContent: `---
title: Guía de Sintaxis Markdown
kind: technical
tags: [markdown, guia, referencia]
summary: Ejemplos vivos de bloques, callouts estilo Obsidian, tablas, tareas interactivas y enlaces bidireccionales.
---

# Guía de Sintaxis Markdown

Esta nota demuestra los elementos soportados de forma nativa por el motor de renderizado seguro (basado en AST hacia React sin \`dangerouslySetInnerHTML\`):

## Callouts estilo Obsidian

> [!note] Nota informativa
> Los callouts se integran con bordes sutiles de 1px y tipografía limpia.

> [!warning] Precaución narrativa
> Si renombras una nota desde el explorador, revisa tus enlaces \`[[...]]\` o usa el panel de **Unlinked Mentions** para reconectar referencias.

## Listas de tareas y código

- [x] Enlaces bidireccionales con autocompletado \`[[\`
- [x] Panel de Backlinks y menciones no enlazadas
- [ ] Exportar manuscrito completo desde [[Bienvenida y Flujo de Trabajo]]

\`\`\`typescript
export interface StorageAdapter {
  loadSnapshot(): Promise<VaultSnapshot>;
  saveFile(path: string, rawContent: string): Promise<void>;
}
\`\`\`
`,
    },

    // ==================== NOVELA: LAS CENIZAS DEL MERIDIANO ====================
    {
      path: '01-Novela-Meridiano/Escenas/01 - El Pulso en el Domo.md',
      updatedAt: now - 350000,
      rawContent: `---
title: 01 - El Pulso en el Domo
kind: scene
act: Acto I
sceneOrder: 1
status: final
storylines: [arco-observatorio, arco-memoria-lyra]
pov: Lyra Vane
location: Observatorio del Meridiano
summary: Lyra detecta una anomalía armónica bajo la cúpula de latón y nota que su astrolabio responde a la frecuencia.
tags: [escena, acto-1, observatorio]
---

# 01 - El Pulso en el Domo

A las cuatro de la madrugada, la lluvia de ceniza volvió a golpear los cristales del [[Observatorio del Meridiano]]. [[Lyra Vane]] ajustó la lente del teodolito principal y contuvo el aliento: la aguja del péndulo de Foucault no marcaba el desvío esperado hacia el oeste. Vibraba en círculos cerrados, como si algo bajo la cimentación respirara.

De su bolsillo interior sacó el [[Astrolabio de Cuarzo Negro]]. Por primera vez en doce años, los anillos concéntricos giraron sin que sus dedos los tocaran, alineándose con el mismo zumbido grave que subía desde las galerías selladas.

> [!scene] Objetivo dramático
> Establecer la anomalía física del observatorio y el vínculo inexplicable entre el artefacto personal de Lyra y la estructura subterránea.

—¿Otra lectura fantasma, Vane? —preguntó [[Kaelen Thorne]] desde el umbral de hierro, sosteniendo dos tazas de café amargo y un informe doblado del [[Cónclave de Cartógrafos]].

Lyra cerró el puño sobre el astrolabio antes de que Kaelen pudiera verlo brillar. Recordaba la advertencia de la [[Ley de Silencio Cartográfico]]: cualquier instrumento no homologado encontrado en el distrito alto sería confiscado esa misma mañana.

- [x] Presentar anomalía del péndulo
- [x] Introducir el astrolabio sin revelar su origen completo
`,
    },
    {
      path: '01-Novela-Meridiano/Escenas/02 - Cartas Selladas en el Archivo.md',
      updatedAt: now - 300000,
      rawContent: `---
title: 02 - Cartas Selladas en el Archivo
kind: scene
act: Acto I
sceneOrder: 2
status: revision
storylines: [subtrama-conclave]
pov: Kaelen Thorne
location: Archivo Subterráneo del Cónclave
summary: Kaelen intercepta una orden de purga firmada por Mireya Soler para borrar las coordenadas del sector sur.
tags: [escena, acto-1, politica]
---

# 02 - Cartas Selladas en el Archivo

Mientras [[Lyra Vane]] calibraba los espejos superiores, [[Kaelen Thorne]] descendió tres niveles hasta el [[Archivo Subterráneo del Cónclave]]. El olor a ozono y papel húmedo lo envolvió apenas cruzó la reja de bronce.

Sobre la mesa de clasificación esperaba una caja lacrada con el sello personal de la [[Cónsul Mireya Soler]]. Dentro no había mapas de rutas comerciales, sino treinta placas de cobre grabadas con las profundidades exactas de la [[Falla de Basalto]] —las mismas que el boletín oficial declaraba inexistentes bajo la [[Ley de Silencio Cartográfico]].

> [!note] Tensión de subtrama
> Kaelen descubre que el Cónclave no oculta un error técnico, sino una evacuación selectiva programada para el cambio de estación.

El timbre de cambio de guardia resonó en el pasillo. Kaelen fotografió los grabados con su cámara de placas y devolvió el lacre a su lugar antes de que los pasos doblaran la esquina.
`,
    },
    {
      path: '01-Novela-Meridiano/Escenas/03 - La Grieta bajo los Espejos.md',
      updatedAt: now - 250000,
      rawContent: `---
title: 03 - La Grieta bajo los Espejos
kind: scene
act: Acto II
sceneOrder: 3
status: draft
storylines: [arco-observatorio]
pov: Lyra Vane
location: Observatorio del Meridiano
summary: Lyra y Kaelen bajan a la cámara de contrapesos y encuentran un mapa antiguo tallado en basalto.
tags: [escena, acto-2, exploracion]
---

# 03 - La Grieta bajo los Espejos

La trampilla de mantenimiento bajo el [[Observatorio del Meridiano]] llevaba décadas soldada, pero el calor que emanaba de la [[Falla de Basalto]] había cedido el metal lo justo para abrir palanca.

[[Lyra Vane]] encabezó el descenso con la lámpara de carburo. A veinte metros bajo el nivel de la calle, la mampostería victoriana daba paso a arcos lisos de piedra negra. En el centro de la cámara, un cilindro de bronce idéntico en escala al [[Astrolabio de Cuarzo Negro]] descansaba sobre un pedestal partido.

[[Kaelen Thorne]] proyectó las fotografías tomadas en el [[Archivo Subterráneo del Cónclave]]. Las líneas del grabado en piedra coincidían milímetro a milímetro con las placas censuradas.

- [ ] Añadir diálogo sobre la traición de los antiguos ingenieros
- [ ] Describir la reacción acústica cuando el astrolabio toca el pedestal
`,
    },
    {
      path: '01-Novela-Meridiano/Escenas/04 - Audiencia en la Sala Gris.md',
      updatedAt: now - 200000,
      rawContent: `---
title: 04 - Audiencia en la Sala Gris
kind: scene
act: Acto II
sceneOrder: 4
status: revision
storylines: [subtrama-conclave, arco-observatorio]
pov: Cónsul Mireya Soler
location: Archivo Subterráneo del Cónclave
summary: Mireya confronta a Kaelen por el acceso nocturno y ofrece un pacto peligroso si entrega a Lyra.
tags: [escena, acto-2, dialogo]
---

# 04 - Audiencia en la Sala Gris

La [[Cónsul Mireya Soler]] nunca levantaba la voz; dejaba que el silencio de la sala hiciera el trabajo de intimidación. Frente a ella, [[Kaelen Thorne]] mantenía las manos quietas sobre las rodillas.

—El [[Observatorio del Meridiano]] tiene una vida útil restante de dieciocho días —dijo Mireya sin apartar la vista del informe—. Lo sabemos desde octubre. La diferencia entre usted y yo es que usted quiere anunciarlo en la plaza pública, y yo necesito que los trenes de evacuación salgan sin estampidas.

Mencionó a [[Lyra Vane]] casi al descuido, deslizando sobre la mesa una ficha de archivo fechada veinte años atrás. El apellido Vane figuraba en la lista de la expedición perdida en la [[Falla de Basalto]].
`,
    },
    {
      path: '01-Novela-Meridiano/Escenas/05 - El Nombre en la Placa de Bronce.md',
      updatedAt: now - 150000,
      rawContent: `---
title: 05 - El Nombre en la Placa de Bronce
kind: scene
act: Acto II
sceneOrder: 5
status: draft
storylines: [arco-memoria-lyra]
pov: Lyra Vane
location: Observatorio del Meridiano
summary: Lyra abre la carcasa interna del astrolabio y descubre las iniciales de su madre junto a las coordenadas del núcleo.
tags: [escena, acto-2, revelacion]
---

# 05 - El Nombre en la Placa de Bronce

Sola en su taller, [[Lyra Vane]] utilizó las pinzas de relojero para retirar el aro exterior del [[Astrolabio de Cuarzo Negro]]. No era un instrumento de navegación estelar: la escala interior medía presiones tectónicas de la [[Falla de Basalto]].

En el reverso de la placa base había una inscripción grabada a mano: *"Para cuando el domo vuelva a cantar — E. Vane"*.

Todo lo que el [[Cónclave de Cartógrafos]] le había contado sobre el accidente de su familia era una versión editada bajo la [[Ley de Silencio Cartográfico]]. Su madre no había muerto cartografiando la costa; había diseñado la válvula que contenía la grieta bajo el observatorio.
`,
    },
    {
      path: '01-Novela-Meridiano/Escenas/06 - Sincronía del Meridiano.md',
      updatedAt: now - 100000,
      rawContent: `---
title: 06 - Sincronía del Meridiano
kind: scene
act: Acto III
sceneOrder: 6
status: draft
storylines: [arco-observatorio, arco-memoria-lyra, subtrama-conclave]
pov: Lyra Vane
location: Observatorio del Meridiano
summary: Convergencia de las tres tramas: Lyra acopla el astrolabio mientras Kaelen bloquea las compuertas ante la llegada de Mireya.
tags: [escena, acto-3, climax]
---

# 06 - Sincronía del Meridiano

Las sirenas de la ciudad baja comenzaron a sonar diez minutos antes del cálculo previsto. En la pasarela superior del [[Observatorio del Meridiano]], [[Kaelen Thorne]] selló los engranajes de acceso para ganar unos minutos mientras la escolta de la [[Cónsul Mireya Soler]] forzaba la puerta norte.

Abajo, junto a la [[Falla de Basalto]], [[Lyra Vane]] encajó el [[Astrolabio de Cuarzo Negro]] en el cilindro de bronce. El cuarzo absorbió la vibración de la roca y el péndulo superior recuperó lentamente su órbita estable, no para apagar el pulso de la tierra, sino para desviar su presión hacia los canales antiguos.

> [!warning] Nota de revisión para Acto III
> Evaluar si Mireya decide colaborar en el último instante al ver que los trenes aún no han salido de la estación central.
`,
    },

    // ==================== BIBLIA DE HISTORIA ====================
    {
      path: '01-Novela-Meridiano/Biblia/Personajes/Lyra Vane.md',
      updatedAt: now - 550000,
      rawContent: `---
title: Lyra Vane
kind: character
role: Astrónoma y relojera de precisión (Protagonista)
summary: Especialista en péndulos de calibración del Observatorio; guarda un astrolabio heredado de su madre desaparecida.
tags: [personaje, protagonista, pov]
storylines: [arco-observatorio, arco-memoria-lyra]
---

# Lyra Vane

- **Rol**: Astrónoma de guardia en el [[Observatorio del Meridiano]].
- **Motivación**: Comprender por qué las mediciones sísmicas no coinciden con los mapas oficiales del [[Cónclave de Cartógrafos]].
- **Objeto clave**: [[Astrolabio de Cuarzo Negro]].
- **Conflicto interno**: Desconfía de las instituciones desde la desaparición de su madre, pero su sentido del deber le impide abandonar el domo antes del colapso.
`,
    },
    {
      path: '01-Novela-Meridiano/Biblia/Personajes/Kaelen Thorne.md',
      updatedAt: now - 540000,
      rawContent: `---
title: Kaelen Thorne
kind: character
role: Archivista disidente del Cónclave
summary: Antiguo cartógrafo junior con acceso a los depósitos clasificados del Archivo Subterráneo.
tags: [personaje, aliado, pov]
storylines: [arco-observatorio, subtrama-conclave]
---

# Kaelen Thorne

- **Rol**: Enlace entre el mundo académico del [[Observatorio del Meridiano]] y la burocracia cerrada del [[Cónclave de Cartógrafos]].
- **Relación**: Trabaja junto a [[Lyra Vane]] mientras intenta evitar que la [[Cónsul Mireya Soler]] destruya las pruebas de la [[Falla de Basalto]].
`,
    },
    {
      path: '01-Novela-Meridiano/Biblia/Personajes/Cónsul Mireya Soler.md',
      updatedAt: now - 530000,
      rawContent: `---
title: Cónsul Mireya Soler
kind: character
role: Directora ejecutiva del Cónclave de Cartógrafos
summary: Estratega pragmática dispuesta a ocultar información geológica vital para evitar el pánico civil.
tags: [personaje, antagonista, politica]
storylines: [subtrama-conclave]
---

# Cónsul Mireya Soler

Lidera el [[Cónclave de Cartógrafos]] desde hace una década. Cree firmemente en la aplicación estricta de la [[Ley de Silencio Cartográfico]] como único mecanismo para sostener el orden urbano durante la crisis de la [[Falla de Basalto]].
`,
    },
    {
      path: '01-Novela-Meridiano/Biblia/Ubicaciones/Observatorio del Meridiano.md',
      updatedAt: now - 520000,
      rawContent: `---
title: Observatorio del Meridiano
kind: location
region: Distrito Alto — Cota 420
summary: Cúpula astronómica construida directamente sobre la cámara de resonancia de la Falla de Basalto.
tags: [ubicacion, escenario-principal]
storylines: [arco-observatorio, arco-memoria-lyra]
---

# Observatorio del Meridiano

Estructura de hierro forjado, latón y vidrio templado erigida hace ochenta años. Su sótano oculta el acceso directo a la [[Falla de Basalto]] y alberga el pedestal receptor del [[Astrolabio de Cuarzo Negro]].
`,
    },
    {
      path: '01-Novela-Meridiano/Biblia/Ubicaciones/Archivo Subterráneo del Cónclave.md',
      updatedAt: now - 510000,
      rawContent: `---
title: Archivo Subterráneo del Cónclave
kind: location
region: Ciudad Media — Bóveda 3
summary: Depósito climatizado donde el Cónclave custodia planchas de cobre y mapas retirados de circulación.
tags: [ubicacion, conclave]
storylines: [subtrama-conclave]
---

# Archivo Subterráneo del Cónclave

Sede operativa de la [[Cónsul Mireya Soler]] y lugar de trabajo habitual de [[Kaelen Thorne]]. Aquí se aplican las resoluciones de la [[Ley de Silencio Cartográfico]].
`,
    },
    {
      path: '01-Novela-Meridiano/Biblia/Ubicaciones/Falla de Basalto.md',
      updatedAt: now - 505000,
      rawContent: `---
title: Falla de Basalto
kind: location
region: Subsuelo de la Cuenca
summary: Fractura geológica resonante cuyo pulso magnético altera los instrumentos de navegación del distrito.
tags: [ubicacion, geologia]
storylines: [arco-observatorio]
---

# Falla de Basalto

Anomalía tectónica activa bajo el [[Observatorio del Meridiano]]. Sus emisiones armónicas solo pueden canalizarse mediante resonadores tallados en cuarzo negro.
`,
    },
    {
      path: '01-Novela-Meridiano/Biblia/Reglas-y-Objetos/Ley de Silencio Cartográfico.md',
      updatedAt: now - 490000,
      rawContent: `---
title: Ley de Silencio Cartográfico
kind: rule
role: Regla del mundo / Decreto civil
summary: Prohibición absoluta de publicar o distribuir mapas del subsuelo no aprobados por el Cónclave de Cartógrafos.
tags: [lore, regla-mundo, politica]
storylines: [subtrama-conclave]
---

# Ley de Silencio Cartográfico

Promulgada tras el colapso de la expedición Vane. Establece penas de confinamiento para quien trace planos de profundidad bajo el [[Observatorio del Meridiano]] o la [[Falla de Basalto]].
`,
    },
    {
      path: '01-Novela-Meridiano/Biblia/Reglas-y-Objetos/Cónclave de Cartógrafos.md',
      updatedAt: now - 485000,
      rawContent: `---
title: Cónclave de Cartógrafos
kind: rule
role: Institución gobernante
summary: Gremio técnico-político que controla los mapas oficiales, las rutas ferroviarias y los permisos de excavación.
tags: [lore, faccion]
storylines: [subtrama-conclave]
---

# Cónclave de Cartógrafos

Dirigido por la [[Cónsul Mireya Soler]], regula toda medición oficial desde el [[Archivo Subterráneo del Cónclave]].
`,
    },
    {
      path: '01-Novela-Meridiano/Biblia/Reglas-y-Objetos/Astrolabio de Cuarzo Negro.md',
      updatedAt: now - 480000,
      rawContent: `---
title: Astrolabio de Cuarzo Negro
kind: artifact
role: Llave resonante / Reliquia familiar
summary: Instrumento de bronce y cuarzo capaz de sincronizarse con la frecuencia de la Falla de Basalto.
tags: [objeto, artefacto]
storylines: [arco-observatorio, arco-memoria-lyra]
---

# Astrolabio de Cuarzo Negro

Portado por [[Lyra Vane]]. Aunque aparenta ser un astrolabio astronómico común, actúa como módulo de calibración para el pedestal situado bajo el [[Observatorio del Meridiano]].
`,
    },
  ],
};
