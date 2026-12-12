import type { Occlusion, OcclusionRegion } from '@lacuna/core/db/types';
import { createOcclusion } from './occlusionRepository';
import { db, makeId } from './schema';
import type { ShareOcclusion } from './sharePayload';

export type MergeImage = Pick<Occlusion, 'name' | 'assetHash' | 'regions'>;

export function unpackMergeImage(image: ShareOcclusion): MergeImage {
  return {
    name: image.n,
    assetHash: image.ah,
    regions: image.regions.map((region): OcclusionRegion => ({
      id: region.id,
      shape: 'rectangle',
      role: region.r === 1 ? 'feature' : 'label',
      x: region.x,
      y: region.y,
      w: region.w,
      h: region.h,
      ...(region.a ? { answerText: region.a } : {}),
      ...(region.p ? { pairedRegionId: region.p } : {}),
      ...(region.bn ? { backNote: region.bn } : {}),
    })),
  };
}

export function mergeImageKey(image: MergeImage) {
  const positions = new Map(image.regions.map(({ id }, index) => [id, index]));
  return JSON.stringify([
    image.name.trim().toLowerCase(),
    image.assetHash,
    image.regions.map((region) => [
      region.role,
      region.x,
      region.y,
      region.w,
      region.h,
      region.answerText ?? '',
      region.backNote ?? '',
      positions.get(region.pairedRegionId ?? '') ?? -1,
    ]),
  ]);
}

export async function copyMergeImage(courseId: string, lessonId: string | null, image: MergeImage) {
  if (!(await db.assets.get(image.assetHash))) {
    throw new Error(`The image for ${image.name} is missing.`);
  }
  const newIds = new Map(image.regions.map(({ id }) => [id, makeId()]));
  const regions = image.regions.map((region) => ({
    ...region,
    id: newIds.get(region.id)!,
    pairedRegionId: region.pairedRegionId ? newIds.get(region.pairedRegionId) : undefined,
  }));
  return createOcclusion(courseId, lessonId, image.name, image.assetHash, regions);
}
