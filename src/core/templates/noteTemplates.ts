import type { NoteKind } from '../types/vault';

export type NoteTemplateId =
  | 'scene'
  | 'character'
  | 'location'
  | 'rule'
  | 'technical'
  | 'meeting';

export interface NoteTemplateDefinition {
  id: NoteTemplateId;
  label: string;
  description: string;
  name: string;
  folder: string;
  kind: NoteKind;
  body: string;
}

export const NOTE_TEMPLATES: NoteTemplateDefinition[] = [
  {
    id: 'scene',
    label: 'Escena narrativa',
    description: 'Estructura de escena con objetivo, conflicto, beats y cierre.',
    name: 'Escena desde Plantilla',
    folder: '01-Novela-Meridiano/Escenas',
    kind: 'scene',
    body: `# Escena nueva

## Objetivo de la escena
¿Qué quiere conseguir el personaje principal?

## Conflicto y giro
Qué se interpone y cómo cambia la situación.

## Beats
- [ ] Apertura: imagen o acción inicial
- [ ] Desarrollo: presión creciente
- [ ] Punto de giro
- [ ] Cierre con gancho

## Notas
Continúa aquí la prosa de la escena.
`,
  },
  {
    id: 'character',
    label: 'Personaje',
    description: 'Ficha con rol, motivación, vínculos y arco.',
    name: 'Personaje desde Plantilla',
    folder: '01-Novela-Meridiano/Biblia/Personajes',
    kind: 'character',
    body: `# Personaje

## Rasgos
- Aspecto:
- Voz y manera de hablar:

## Motivación
Qué busca y por qué.

## Vínculos
- [[ ]]

## Arco
Cómo empieza y cómo cambia.
`,
  },
  {
    id: 'location',
    label: 'Ubicación',
    description: 'Lugar con atmósfera, reglas y detalles sensoriales.',
    name: 'Ubicación desde Plantilla',
    folder: '01-Novela-Meridiano/Biblia/Lugares',
    kind: 'location',
    body: `# Ubicación

## Atmósfera
Qué se ve, se oye y se huele al entrar.

## Reglas del lugar
Qué está permitido o prohibido.

## Personajes y escenas relacionadas
- [[ ]]
`,
  },
  {
    id: 'rule',
    label: 'Regla del mundo',
    description: 'Sistema, ley o tecnología con coste y límites.',
    name: 'Regla desde Plantilla',
    folder: '01-Novela-Meridiano/Biblia/Reglas',
    kind: 'rule',
    body: `# Regla del mundo

## Principio
Cómo funciona en una frase.

## Límites
Qué no puede hacer o qué coste tiene.

## Implicaciones narrativas
Cómo afecta a la trama y a los personajes.
`,
  },
  {
    id: 'technical',
    label: 'Nota técnica',
    description: 'Documentación con contexto, pasos y verificación.',
    name: 'Nota Técnica desde Plantilla',
    folder: '02-Notas-Tecnicas',
    kind: 'technical',
    body: `# Nota técnica

## Contexto
Qué problema resuelve o qué decisión documenta.

## Pasos o detalles
1. 

## Verificación
Cómo comprobar que funciona.

## Referencias
- [[ ]]
`,
  },
  {
    id: 'meeting',
    label: 'Acta de reunión',
    description: 'Resumen con asistentes, decisiones y tareas.',
    name: 'Reunión',
    folder: '00-Inbox',
    kind: 'note',
    body: `# Acta de reunión

**Fecha:** 

## Asistentes
- 

## Decisiones
- 

## Tareas
- [ ] 
`,
  },
];

export function getNoteTemplate(id: NoteTemplateId): NoteTemplateDefinition | undefined {
  return NOTE_TEMPLATES.find((template) => template.id === id);
}
