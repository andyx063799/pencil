# Pencil 1.0.0

Bóveda Markdown local y estudio narrativo de **Storylines** para escritorio. Hecha con **Tauri v2 (Rust)**, React 19, Vite y Tailwind CSS 4.

Pencil trabaja sobre archivos `.md` reales en una carpeta elegida por ti. Todo es local: sin nube, telemetría, IA ni actualizaciones automáticas.

## Funciones principales

- Notas Markdown con frontmatter YAML, WikiLinks, backlinks y menciones sin enlazar.
- Editor en vivo, vista dividida, vista de lectura y grafo de conocimiento interactivo.
- Búsqueda global, etiquetas, tareas, marcadores y paleta de comandos.
- Estudios **Storylines**: escenas, actos, arcos, Biblia de Historia y detección de huecos narrativos.
- Imágenes adjuntas en `adjuntos/` (pegar o arrastrar) y render en vista previa e impresión.
- Exportar la nota a Markdown e imprimir o guardar como PDF.
- Plantillas para escenas, personajes, lugares, reglas, notas técnicas y reuniones.
- Historial de versiones, papelera nativa, respaldos JSON y llavero del sistema operativo.
- Vigilante de archivos incremental y política de GPU para Linux (dedicada o render por software).

## Requisitos

- Node.js 20 o superior.
- Rust estable 1.92 o superior.
- Linux: WebKitGTK 4.1 y dependencias de compilación.

En Ubuntu/Debian:

```bash
sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev patchelf
```

## Desarrollo

```bash
npm install
npm run tauri:dev
```

Solo la interfaz web, con almacenamiento IndexedDB:

```bash
npm run dev
```

## Compilar

```bash
npm run build        # TypeScript + bundle web
npm run tauri:build  # instalador nativo
```

Los instaladores se generan en `src-tauri/target/release/bundle/`.

## Estructura

```text
src/                 Interfaz React, estado, editor, grafo, Storylines y almacenamiento
src-tauri/src/       Backend Rust: bóveda, adjuntos, historial, papelera, watcher y GPU
src-tauri/capabilities/  Permisos mínimos de Tauri
public/              Recursos de la interfaz
```

## Privacidad y compatibilidad

- La bóveda por defecto es `~/Documents/Pencil`; puedes elegir otra carpeta.
- La papelera vive en `.pencil-trash/` y los metadatos de Storylines en `.loomvault-storylines.json`.
- Se conservan identificadores históricos (`com.loomvault.desktop` y `loomvault.json`) para no romper instalaciones existentes.
