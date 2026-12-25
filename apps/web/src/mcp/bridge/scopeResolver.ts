import { db } from '../../db/schema';
import { GLOBAL_SCOPE_KEY } from '@lacuna/mcp-runtime/grants';
import { agentMemoryRepository } from '../../db/agentMemoryRepository';
import type { McpScopeTarget, McpToolError } from '@lacuna/protocol/mcp/bridge';
import { MCP_GRANT_LABEL_MAX_LENGTH } from '@lacuna/protocol/mcp/limits';
import { courseChoiceMessage, findCourseMatches } from '../courseLookup';

type Resolution = { ok: true; targets: McpScopeTarget[] } | { ok: false; error: McpToolError };

function scopeTarget(courseId: string, label?: string): McpScopeTarget {
  return { courseId, label: label?.slice(0, MCP_GRANT_LABEL_MAX_LENGTH) };
}

export const CREATE_COURSE_SCOPE_KEY = '__create_course__';

export async function resolveToolScopes(input: unknown, toolName?: string): Promise<Resolution> {
  const value = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  if (toolName === 'lacuna.create_course') {
    return {
      ok: true,
      targets: [
        scopeTarget(
          CREATE_COURSE_SCOPE_KEY,
          typeof value.name === 'string' && value.name.trim() !== ''
            ? `New course: ${value.name}`
            : 'New course',
        ),
      ],
    };
  }
  if (toolName === 'lacuna.search_cards') {
    if (typeof value.course !== 'string' || value.course.trim() === '') {
      return {
        ok: false,
        error: { kind: 'validation', message: 'course must be a non-empty Course name or id.' },
      };
    }
    const matches = await findCourseMatches(value.course);
    if (matches.length !== 1) {
      return {
        ok: false,
        error: {
          kind: matches.length === 0 ? 'not_found' : 'conflict',
          message: courseChoiceMessage(value.course, matches),
        },
      };
    }
    return { ok: true, targets: [scopeTarget(matches[0].id, matches[0].name)] };
  }
  if (toolName === 'lacuna.search_memories' || toolName === 'lacuna.create_memory') {
    const scope = value.scope;
    if (!scope || typeof scope !== 'object') {
      return {
        ok: false,
        error: {
          kind: 'validation',
          message: 'Memory tools require an explicit global or Course scope.',
        },
      };
    }
    const memoryScope = scope as Record<string, unknown>;
    if (memoryScope.kind === 'global') {
      return {
        ok: true,
        targets: [{ courseId: GLOBAL_SCOPE_KEY, label: 'All Lacuna data' }],
      };
    }
    if (
      memoryScope.kind !== 'course' ||
      typeof memoryScope.courseId !== 'string' ||
      memoryScope.courseId.trim() === ''
    ) {
      return {
        ok: false,
        error: {
          kind: 'validation',
          message: 'Memory tools require an explicit global or Course scope.',
        },
      };
    }
    const course = await db.courses.get(memoryScope.courseId);
    if (!course) {
      return {
        ok: false,
        error: { kind: 'not_found', message: `Course "${memoryScope.courseId}" was not found.` },
      };
    }
    return { ok: true, targets: [scopeTarget(course.id, course.name)] };
  }
  if (toolName === 'lacuna.update_memory' || toolName === 'lacuna.delete_memory') {
    if (typeof value.memoryId !== 'string' || value.memoryId.trim() === '') {
      return {
        ok: false,
        error: { kind: 'validation', message: 'memoryId must be a non-empty string.' },
      };
    }
    const memory = await agentMemoryRepository.get(value.memoryId);
    if (!memory) {
      return {
        ok: false,
        error: { kind: 'not_found', message: `Memory "${value.memoryId}" was not found.` },
      };
    }
    if (memory.courseId === null) {
      return {
        ok: true,
        targets: [{ courseId: GLOBAL_SCOPE_KEY, label: 'All Lacuna data' }],
      };
    }
    const course = await db.courses.get(memory.courseId);
    if (!course) {
      return {
        ok: false,
        error: { kind: 'not_found', message: `Course "${memory.courseId}" was not found.` },
      };
    }
    return { ok: true, targets: [scopeTarget(course.id, course.name)] };
  }
  const courseIds = new Set<string>();
  const hasExplicitCourseId = Object.prototype.hasOwnProperty.call(value, 'courseId');
  if (
    hasExplicitCourseId &&
    (typeof value.courseId !== 'string' || value.courseId.trim().length === 0)
  ) {
    return {
      ok: false,
      error: { kind: 'validation', message: 'courseId must be a non-empty string.' },
    };
  }
  const explicitCourseId = hasExplicitCourseId ? (value.courseId as string) : undefined;

  const missing = (kind: string, id: string): Resolution => ({
    ok: false,
    error: { kind: 'not_found', message: `${kind} "${id}" was not found.` },
  });
  let explicitCourseName: string | undefined;
  if (explicitCourseId) {
    const course = await db.courses.get(explicitCourseId);
    if (!course) return missing('Course', explicitCourseId);
    explicitCourseName = course.name;
    courseIds.add(explicitCourseId);
  }
  const addOwnedCourse = (courseId: string): Resolution | undefined => {
    if (explicitCourseId && explicitCourseId !== courseId) {
      return {
        ok: false,
        error: {
          kind: 'conflict',
          message: `The supplied entity does not belong to course "${explicitCourseId}".`,
        },
      };
    }
    courseIds.add(courseId);
  };
  const addCardCourse = async (card: {
    id: string;
    schedulingUnitId?: string;
  }): Promise<Resolution | undefined> => {
    if (!card.schedulingUnitId) return missing('Card scheduling unit', card.id);
    const schedulingUnit = await db.schedulingUnits.get(card.schedulingUnitId);
    if (!schedulingUnit) return missing('Card scheduling unit', card.schedulingUnitId);
    if (!schedulingUnit.courseId) return missing('Card course', card.schedulingUnitId);
    return addOwnedCourse(schedulingUnit.courseId);
  };
  if (typeof value.cardId === 'string') {
    const card = await db.cards.get(value.cardId);
    if (!card) return missing('Card', value.cardId);
    const conflict = await addCardCourse(card);
    if (conflict) return conflict;
  }
  if (Array.isArray(value.ids)) {
    for (const id of value.ids) {
      if (typeof id !== 'string') continue;
      const card = await db.cards.get(id);
      if (!card) return missing('Card', id);
      const conflict = await addCardCourse(card);
      if (conflict) return conflict;
    }
  }
  if (typeof value.lessonId === 'string') {
    const lesson = await db.lessons.get(value.lessonId);
    if (!lesson) return missing('Lesson', value.lessonId);
    const conflict = addOwnedCourse(lesson.courseId);
    if (conflict) return conflict;
  }
  if (typeof value.noteId === 'string') {
    const note = await db.notes.get(value.noteId);
    if (!note) return missing('Note', value.noteId);
    const lesson = await db.lessons.get(note.lessonId);
    if (!lesson) return missing('Lesson', note.lessonId);
    const conflict = addOwnedCourse(lesson.courseId);
    if (conflict) return conflict;
  }
  if (typeof value.sequenceId === 'string') {
    const sequence = await db.sequences.get(value.sequenceId);
    if (!sequence) return missing('Sequence', value.sequenceId);
    const conflict = addOwnedCourse(sequence.courseId);
    if (conflict) return conflict;
  }
  if (typeof value.occlusionId === 'string') {
    const occlusion = await db.occlusions.get(value.occlusionId);
    if (!occlusion) return missing('Occlusion', value.occlusionId);
    const conflict = addOwnedCourse(occlusion.courseId);
    if (conflict) return conflict;
  }
  if (typeof value.assessmentId === 'string') {
    const assessment = await db.courseAssessments.get(value.assessmentId);
    if (!assessment) return missing('Course assessment', value.assessmentId);
    const conflict = addOwnedCourse(assessment.courseId);
    if (conflict) return conflict;
  }
  if (courseIds.size === 0) courseIds.add(GLOBAL_SCOPE_KEY);
  if (courseIds.size > 1) {
    return {
      ok: false,
      error: {
        kind: 'conflict',
        message: 'A single MCP tool call cannot target multiple courses.',
      },
    };
  }
  const targets = await Promise.all(
    [...courseIds].map(async (courseId) =>
      scopeTarget(
        courseId,
        courseId === GLOBAL_SCOPE_KEY
          ? 'All Lacuna data'
          : courseId === explicitCourseId
            ? explicitCourseName
            : (await db.courses.get(courseId))?.name,
      ),
    ),
  );
  return { ok: true, targets };
}
