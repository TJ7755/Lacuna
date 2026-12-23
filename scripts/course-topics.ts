import type { Plugin } from 'vite';
import { libraryCourses } from '../apps/web/src/library/catalogue.ts';
import {
  courseBoardPath,
  courseSubjectPath,
  courseTopicPath,
} from '../apps/web/src/pages/courses/topic-paths.ts';
import samples from '../apps/web/src/pages/courses/topic-samples.json' with { type: 'json' };

interface TopicSample {
  id: string;
  title: string;
  points: { code: string; title: string }[];
  flashcards: { question: string; answer: string }[];
  questions: { question: string; answer: string }[];
}
export interface CourseSamples {
  courseId: string;
  specificationCode: string;
  specificationTitle: string;
  topics: TopicSample[];
}
const origin = 'https://getlacuna.app';
const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
const link = (path: string, title: string) => `<a href="${escape(path)}">${escape(title)}</a>`;
const openLink = (path: string) =>
  `<a class="open" href="${escape(path)}">Open this course in Lacuna</a>`;
function page(
  path: string,
  title: string,
  description: string,
  body: string,
  structured?: object,
): string {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} | Lacuna</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${origin}${path}"><meta property="og:type" content="website"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${origin}${path}"><style>@font-face{font-family:'Instrument Sans';src:url('/fonts/InstrumentSans-Variable.ttf') format('truetype');font-weight:400 700;font-display:swap}:root{color-scheme:light dark;--paper:light-dark(hsl(82 30% 94%),hsl(90 10% 4%));--ink:light-dark(hsl(92 30% 10%),hsl(81 75% 93%));--quiet:color-mix(in srgb,var(--ink) 64%,var(--paper));--line:color-mix(in srgb,var(--ink) 16%,var(--paper));--fill:color-mix(in srgb,var(--ink) 9%,var(--paper))}body{margin:0;background:var(--paper);color:var(--ink);font:18px/1.5 'Instrument Sans',system-ui,sans-serif}header,main,footer{max-width:1104px;margin:auto;padding:24px 32px;box-sizing:border-box}a{color:inherit;display:inline-block;min-height:44px;padding:9px 0;box-sizing:border-box;text-decoration-color:var(--quiet);text-underline-offset:.18em}a:hover{text-decoration-color:currentColor}header a{font-weight:600;text-decoration:none}a:focus-visible,summary:focus-visible{outline:3px solid;outline-offset:4px;border-radius:4px}.skip{position:absolute;left:-9999px}.skip:focus{left:24px;background:var(--paper)}h1,h2,h3{letter-spacing:-.03em;line-height:1.1;font-weight:600;text-wrap:balance}h1{font-size:clamp(2.25rem,5vw,3.75rem);margin:5vh 0 0}h1+p{font-size:1.375rem;line-height:1.4;color:var(--quiet);max-width:34em;margin:18px 0 28px}h2{font-size:clamp(1.75rem,3vw,2.5rem);margin:72px 0 20px}h3{font-size:1.25rem;line-height:1.3;letter-spacing:-.01em;margin:0}article{border-top:2px solid var(--line);padding:22px 0 12px}summary{cursor:pointer;min-height:44px;line-height:44px;color:var(--quiet)}details p{margin:0 0 12px;max-width:46em}ul{list-style:none;margin:0;padding:0}li{border-top:1px solid var(--line);padding:6px 0}nav{display:flex;gap:12px;flex-wrap:wrap}nav a,.open{padding:10px 24px;border-radius:24px;background:var(--fill);font-weight:600;text-decoration:none}.open{margin-top:28px;padding:14px 32px;border-radius:28px;background:hsl(73 100% 59%);color:hsl(92 30% 10%)}footer{color:var(--quiet);font-size:1rem;padding-block:72px 40px}</style>${structured ? `<script type="application/ld+json">${JSON.stringify(structured).replace(/</g, '\\u003c')}</script>` : ''}</head><body><a class="skip" href="#content">Skip to content</a><header>${link('/courses/', 'Lacuna courses')}</header><main id="content"><h1>${escape(title)}</h1><p>${escape(description)}</p>${body}</main><footer>Original Lacuna revision material. Independent of the awarding bodies.</footer></body></html>`;
}
const list = (items: string[]) => `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
export function generateTopicPages(input: readonly CourseSamples[]): Map<string, string> {
  const assertKeys = (value: object, allowed: string[]) => {
    if (Object.keys(value).some((key) => !allowed.includes(key)))
      throw new Error(
        'Unapproved sample field. Only original samples and specification codes and titles may be published.',
      );
  };
  for (const source of input) {
    if (
      !libraryCourses.some(
        (course) => course.id === source.courseId && course.shareUrl && course.author === 'Lacuna',
      )
    )
      throw new Error('Samples require a published Lacuna course.');
    assertKeys(source, ['courseId', 'specificationCode', 'specificationTitle', 'topics']);
    for (const topic of source.topics) {
      assertKeys(topic, ['id', 'title', 'points', 'flashcards', 'questions']);
      for (const point of topic.points) assertKeys(point, ['code', 'title']);
      for (const sample of [...topic.flashcards, ...topic.questions])
        assertKeys(sample, ['question', 'answer']);
    }
  }
  const pages = new Map<string, string>();
  const add = (path: string, html: string) => {
    if (pages.has(path)) throw new Error(`Duplicate topic path: ${path}`);
    pages.set(path, html);
  };
  const boards = new Map<string, { title: string; links: string[] }>();
  const sources = libraryCourses
    .filter((course) => course.shareUrl)
    .map(
      (course) =>
        input.find((entry) => entry.courseId === course.id) ?? {
          courseId: course.id,
          specificationCode: course.code,
          specificationTitle: course.subject,
          topics: [],
        },
    );
  for (const source of sources) {
    const course = libraryCourses.find(
      (item) => item.id === source.courseId && item.shareUrl && item.author === 'Lacuna',
    );
    if (!course) throw new Error(`Samples require a published Lacuna course: ${source.courseId}`);
    const subject = courseSubjectPath(course);
    const board = courseBoardPath(course);
    const boardEntry = boards.get(board) ?? { title: course.board, links: [] };
    boardEntry.links.push(link(subject, `${course.subject} ${course.code}`));
    boards.set(board, boardEntry);
    add(
      subject,
      page(
        subject,
        `${course.subject} ${course.code} revision topics`,
        `Explore original ${course.qualification} revision samples and specification references.`,
        `<nav>${link(board, course.board)}${link(`/courses/${course.id}/`, 'About this course')}</nav>${source.topics.length ? list(source.topics.map((topic) => link(courseTopicPath(course, topic.id), topic.title))) : '<p>Topic samples are being prepared. Open the published course to start revising.</p>'}${openLink(course.shareUrl!)}`,
      ),
    );
    for (const topic of source.topics) {
      if (!topic.points.length || !topic.flashcards.length || !topic.questions.length)
        throw new Error('Each topic needs references, flashcards and practice questions.');
      const path = courseTopicPath(course, topic.id);
      const title = `${topic.title} — ${course.subject} ${course.code}`;
      const description = `Revise ${topic.title} with original Lacuna flashcards and practice questions for ${course.qualification} ${course.subject}.`;
      const examples = (heading: string, values: TopicSample['questions']) =>
        `<section><h2>${heading}</h2>${values.map((item) => `<article><h3>${escape(item.question)}</h3><details><summary>Show answer</summary><p>${escape(item.answer)}</p></details></article>`).join('')}</section>`;
      add(
        path,
        page(
          path,
          title,
          description,
          `<nav>${link(subject, `${course.subject} topics`)}${link(board, course.board)}</nav><h2>Specification references</h2><p>${escape(source.specificationCode)}: ${escape(source.specificationTitle)}</p>${list(topic.points.map((point) => `${escape(point.code)}: ${escape(point.title)}`))}${examples('Sample flashcards', topic.flashcards)}${examples('Practice questions', topic.questions)}<h2>Start revising</h2><p>Import the published course into Lacuna to study these topics.</p>${openLink(course.shareUrl!)}<h2>More topics</h2>${list(source.topics.filter((sibling) => sibling.id !== topic.id).map((sibling) => link(courseTopicPath(course, sibling.id), sibling.title)))}`,
          {
            '@context': 'https://schema.org',
            '@type': 'LearningResource',
            name: title,
            description,
            url: `${origin}${path}`,
            inLanguage: 'en-GB',
            learningResourceType: ['Flashcard', 'Practice question'],
            isAccessibleForFree: true,
            provider: { '@type': 'Organization', name: 'Lacuna', url: origin },
          },
        ),
      );
    }
  }
  for (const [path, board] of boards)
    add(
      path,
      page(
        path,
        `${board.title} revision courses`,
        'Choose a subject to explore original revision resources.',
        list(board.links),
      ),
    );
  return pages;
}
export function topicSitemap(pages: ReadonlyMap<string, string>): string {
  const paths = new Set([
    '/',
    '/compare/quizlet/',
    '/courses/',
    ...libraryCourses.map((course) => `/courses/${course.id}/`),
    ...pages.keys(),
  ]);
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[
    ...paths,
  ]
    .sort()
    .map((path) => `<url><loc>${origin}${escape(path)}</loc></url>`)
    .join('')}</urlset>`;
}
export function topicPagesPlugin(): Plugin {
  return {
    name: 'lacuna-topic-pages',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler() {
        const pages = generateTopicPages(samples);
        for (const [path, source] of pages)
          this.emitFile({ type: 'asset', fileName: `${path.slice(1)}index.html`, source });
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: topicSitemap(pages) });
      },
    },
  };
}
