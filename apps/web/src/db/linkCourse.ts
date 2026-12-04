import Dexie from 'dexie';
import type { CourseDistributedCopy } from '@lacuna/core/db/types';
import { db } from './schema';
import { type CourseFile, withCourseFileAssets } from './courseFile';
import { clearTombstone, stampUpdatedAt } from './mutationStamp';
import { emptyMapping, isLineagePayload } from './lineageImportModel';
import { prepareLineageMapping } from './lineageIntegrity';
import { mergeLineageUpdate } from './mergeImport';
import { planLineageMerge } from './lineageMergePlanning';
import { MERGE_TABLES } from './lineageImportTables';

async function planCourseLink(courseId: string, file: CourseFile, shareId: string) {
  const payload = file.payload;
  if (!isLineagePayload(payload)) throw new Error('This source does not publish course updates.');
  const course = await db.courses.get(courseId);
  if (!course || course.archived || course.distributedCopy) {
    throw new Error('Choose an editable course to link.');
  }
  const source = course.detachedSource;
  if (source && source.lineageId !== payload.li) {
    throw new Error(`Use the original share link for ${source.source?.name ?? course.name}.`);
  }
  if (source && source.revision > payload.rv) {
    throw new Error('This link offers an older version of the course.');
  }
  const active = await db.courses
    .filter((row) => row.distributedCopy?.lineageId === payload.li)
    .first();
  if (active) throw new Error('Another course is already linked to this source.');
  const mapping =
    (await db.lineageIdMappings.get(payload.li)) ?? emptyMapping(payload.li, course.id);
  await prepareLineageMapping(payload, course.id, mapping, { reviewContentOnly: true });
  if (!source && !mapping.lessonIds.length && !mapping.noteIds.length && !mapping.cardIds.length) {
    throw new Error('This source has no matching lesson, note or card IDs in your course.');
  }

  const lessons = await db.lessons.where('courseId').equals(course.id).toArray();
  const cards = await db.cards.where('courseId').equals(course.id).toArray();
  const notes = await db.notes
    .where('lessonId')
    .anyOf(lessons.map((lesson) => lesson.id))
    .toArray();
  const { diff, conflicts, removalLessonIds, removalNoteIds, removalCardIds } = planLineageMerge(
    payload,
    mapping,
    lessons,
    notes,
    cards,
    true,
  );
  const distributedCopy: CourseDistributedCopy = {
    ...source,
    lineageId: payload.li,
    revision: payload.rv - 1,
    sourceLabel: payload.by ?? source?.sourceLabel,
    locked: true,
    autoAcceptUpdates: false,
    reviewContentUpdates: true,
    shareId,
  };
  return {
    course,
    mapping,
    distributedCopy,
    preview: {
      fingerprint: JSON.stringify([
        course.updatedAt,
        diff,
        conflicts,
        removalLessonIds,
        removalNoteIds,
        removalCardIds,
      ]),
      name: payload.course.n,
      revision: payload.rv,
      additions:
        diff.creates.lessons.length + diff.creates.notes.length + diff.creates.cards.length,
      changes:
        diff.updates.lessons.length +
        diff.updates.notes.length +
        diff.updates.cards.length +
        removalLessonIds.length +
        removalNoteIds.length +
        removalCardIds.length,
      conflicts: conflicts.length,
    },
  };
}

export async function previewCourseLink(courseId: string, file: CourseFile, shareId: string) {
  return db.transaction('r', MERGE_TABLES, async () => {
    return (await planCourseLink(courseId, file, shareId)).preview;
  });
}

export async function linkCourse(
  courseId: string,
  file: CourseFile,
  shareId: string,
  fingerprint: string,
) {
  return withCourseFileAssets(file, async () => {
    const { course, mapping, distributedCopy, preview } = await planCourseLink(
      courseId,
      file,
      shareId,
    );
    if (fingerprint !== preview.fingerprint) {
      throw new Error('The course changed during review. Review the link again.');
    }
    await db.lineageIdMappings.put(mapping);
    await clearTombstone(Dexie.currentTransaction!, 'lineageIdMappings', mapping.id);
    await db.courses.update(
      course.id,
      stampUpdatedAt({
        distributedCopy,
        detachedSource: undefined,
      }),
    );
    return mergeLineageUpdate(course.id, file.payload);
  });
}
