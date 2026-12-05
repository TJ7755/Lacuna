import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { coursePayload } from '../db/mergeImport.testFixtures';
import { formatClassCode } from '../insights/classCode';
import { fetchCourseLinkSource } from './linkCourseSource';

const shareId = 'a'.repeat(32);
const payload = coursePayload();
const invitation = formatClassCode({ shareId, keyId: 'b'.repeat(64) });

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request) => {
      const path = new URL(input instanceof Request ? input.url : input).pathname;
      const headers = { ETag: '"1"' };
      switch (path) {
        case '/class-codes/ABCD2345':
          return Response.json({ shareId });
        case `/shares/${shareId}/meta`:
          return Response.json(
            {
              v: 1,
              lineageId: payload.li,
              revision: payload.rv,
              publishedAt: 1000,
              byteSize: 100,
              courseName: payload.course.n,
            },
            { headers },
          );
        case `/shares/${shareId}/payload`:
          return Response.json(
            { format: 'lacuna-course', version: 1, payload, assets: [] },
            { headers },
          );
        default:
          throw new Error(`Unexpected relay request to ${path}`);
      }
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

it.each([
  shareId,
  `https://getlacuna.app/#/s/${shareId}`,
  `https://getlacuna.app/#/s/${shareId}?ref=class`,
  `https://getlacuna.app/?next=/s/${'c'.repeat(32)}#/s/${shareId}`,
  `#/s/${shareId}`,
  `/s/${shareId}/`,
  invitation,
  `https://getlacuna.app/#/s/${invitation}`,
  'abcd-2345',
  'https://getlacuna.app/#/s/ABCD2345',
])('loads the original publication from %s', async (link) => {
  await expect(fetchCourseLinkSource(link, new AbortController().signal)).resolves.toMatchObject({
    shareId,
    file: { payload: { li: payload.li, rv: payload.rv } },
  });
});
