import type { NoteFile } from '../types/vault';

export interface TaskItem {
  /** Relative path of the note that owns the task. */
  path: string;
  noteName: string;
  folder: string;
  /** 1-based line number inside the note body. */
  line: number;
  text: string;
  done: boolean;
}

const TASK_PATTERN = /^(\s*)[-*]\s+\[([ xX])\]\s+(.*)$/;
const FENCE_PATTERN = /^\s*```/;

/**
 * Collect every Markdown task (`- [ ]` / `- [x]`) of a note. Fenced code
 * blocks are skipped so documentation examples never show up as real tasks.
 */
export function extractTasks(note: NoteFile): TaskItem[] {
  const lines = note.body.split(/\r?\n/);
  const tasks: TaskItem[] = [];
  let insideFence = false;

  lines.forEach((line, index) => {
    if (FENCE_PATTERN.test(line)) {
      insideFence = !insideFence;
      return;
    }
    if (insideFence) return;

    const match = line.match(TASK_PATTERN);
    if (!match) return;

    tasks.push({
      path: note.path,
      noteName: note.name,
      folder: note.folder,
      line: index + 1,
      text: match[3].trim(),
      done: match[2].toLowerCase() === 'x',
    });
  });

  return tasks;
}

/** Flip the checkbox of a single task line, preserving indentation. */
export function toggleTaskInBody(body: string, lineNumber: number): string | null {
  const lines = body.split(/\r?\n/);
  const index = lineNumber - 1;
  if (index < 0 || index >= lines.length) return null;
  if (!TASK_PATTERN.test(lines[index])) return null;

  lines[index] = lines[index].replace(
    /^(\s*[-*]\s+\[)([ xX])(\])/,
    (_match, prefix: string, state: string, suffix: string) =>
      `${prefix}${state === ' ' ? 'x' : ' '}${suffix}`
  );
  return lines.join('\n');
}
