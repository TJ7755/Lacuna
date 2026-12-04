import { decodeCourseFile } from '../db/courseFile';
import { DEFAULT_RELAY_URL, getShareBytes, parseShareCode, parseShareManifest } from './client';

export async function fetchCourseLinkSource(code: string, signal: AbortSignal) {
  const shareId = parseShareCode(code.trim());
  const options = { shareId, relayUrl: DEFAULT_RELAY_URL, signal };
  const [meta, contents] = await Promise.all([
    getShareBytes({ ...options, slot: 'meta' }),
    getShareBytes({ ...options, slot: 'payload' }),
  ]);
  if (!meta || !contents) throw new Error('This course source could not be found.');
  const manifest = parseShareManifest(meta.bytes);
  const file = await decodeCourseFile(new TextDecoder().decode(contents.bytes));
  if (file.payload.li !== manifest.lineageId || file.payload.rv !== manifest.revision) {
    throw new Error('The source is being updated. Try again shortly.');
  }
  return { file, shareId };
}
