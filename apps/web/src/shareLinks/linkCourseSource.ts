import { decodeCourseFile } from '../db/courseFile';
import { normaliseShortClassCode, parseClassCode } from '../insights/classCode';
import {
  DEFAULT_RELAY_URL,
  getShareBytes,
  parseShareCode,
  parseShareManifest,
  resolveShortClassCode,
} from './client';

export async function fetchCourseLinkSource(value: string, signal: AbortSignal) {
  const trimmed = value.trim();
  const path = (trimmed.split('#', 2)[1] ?? trimmed).split('?', 1)[0];
  const code = path.match(/(?:^|\/)s\/([^/]+)\/?$/)?.[1] ?? trimmed;
  const shortCode = normaliseShortClassCode(code);
  // Relinking only restores course updates. The separate join flow handles class enrolment.
  const shareId = shortCode
    ? await resolveShortClassCode({ code: shortCode, relayUrl: DEFAULT_RELAY_URL, signal })
    : code.startsWith('GAPS1_')
      ? parseClassCode(code).shareId
      : parseShareCode(code);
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
