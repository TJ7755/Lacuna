import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type * as MarkdownModule from 'react-markdown';
import { answerMathPlugin } from './optionalMarkdown';
import { EMBED_REHYPE_PLUGINS, REHYPE_PLUGINS, REMARK_PLUGINS } from './markdownPipeline';
import { renderMarkdownToHtml } from './markdownRenderer';

const parser = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock('react-markdown', async (importOriginal) => {
  const actual = await importOriginal<typeof MarkdownModule>();
  parser.render.mockImplementation(actual.default);
  return { ...actual, default: parser.render };
});
const { default: FullMarkdown } = await vi.importActual<typeof MarkdownModule>('react-markdown');

const plainSources = [
  'Label 1 of 4 — Cell diagram 0',
  'Nucleus answer 0',
  '1871',
  'What is a cell?',
  'Recall the definition. Give one example.',
  'Photosynthesis: energy conversion',
  'A cell (animal or plant)',
  'It is called "the nucleus"',
  "The learner's answer",
  '日本語の答え',
];

const formattedSources = [
  '',
  ' ',
  '1) Numbered list',
  '1. Numbered list',
  '1871.',
  '- List item',
  ' Heading',
  'Trailing spaces  ',
  '    Code block',
  'First line\nSecond line',
  'First\rSecond',
  'First\tSecond',
  '**Strong**',
  '*Emphasis*',
  '~~Struck~~',
  '# Heading',
  '`Code`',
  '$x^2$',
  'https://example.com',
  'See www. example.',
  'www.example.com',
  'learner@example.com',
  '[Link](https://example.com)',
  '[[Cell]]',
  '<b>Raw HTML</b>',
  'A &amp; B',
  'A < B',
  'Literal \\*asterisk',
  'A | B',
  '---',
];

describe('Markdown renderer plain text', () => {
  it.each(plainSources)('skips parsing without changing HTML for %j', (source) => {
    for (const allowEmbeds of [false, true]) {
      const expected = renderToStaticMarkup(
        <FullMarkdown
          remarkPlugins={REMARK_PLUGINS}
          rehypePlugins={[
            ...(allowEmbeds ? EMBED_REHYPE_PLUGINS! : REHYPE_PLUGINS!),
            answerMathPlugin,
          ]}
        >
          {source}
        </FullMarkdown>,
      );
      parser.render.mockClear();
      expect(renderMarkdownToHtml(source, allowEmbeds, false)).toBe(expected);
      expect(parser.render).not.toHaveBeenCalled();
    }
  });

  it.each(formattedSources)('keeps the full pipeline for %j', (source) => {
    const expected = renderToStaticMarkup(
      <FullMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={[...REHYPE_PLUGINS!, answerMathPlugin]}
      >
        {source}
      </FullMarkdown>,
    );
    parser.render.mockClear();
    expect(renderMarkdownToHtml(source, false, false)).toBe(expected);
    expect(parser.render).toHaveBeenCalledOnce();
  });

  it('retains optional plugin execution for plain content', () => {
    const plugin = vi.fn(() => () => {});
    parser.render.mockClear();
    expect(renderMarkdownToHtml('Optional plugin content', false, false, { math: plugin })).toBe(
      '<p>Optional plugin content</p>',
    );
    expect(parser.render).toHaveBeenCalledOnce();
    expect(plugin).toHaveBeenCalledOnce();
  });

  it('matches renderToStaticMarkup for KaTeX maths, tables, images and sanitised markup', async () => {
    const [{ default: rehypeKatex }, { default: rehypeHighlight }] = await Promise.all([
      import('rehype-katex'),
      import('rehype-highlight'),
    ]);
    const cases = [
      { source: 'Euler: $e^{i\\pi} + 1 = 0$', math: rehypeKatex },
      { source: '```ts\nconst answer = 42;\n```', highlight: rehypeHighlight },
      { source: '| A | B |\n|---|---|\n| 1 | 2 |' },
      { source: '![Diagram](https://example.com/a.png)' },
      { source: '<img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a>' },
    ];
    for (const item of cases) {
      const rehypePlugins = [
        ...REHYPE_PLUGINS!,
        ...(item.math ? [item.math] : [answerMathPlugin]),
        ...(item.highlight ? [[item.highlight, { detect: true, ignoreMissing: true }]] : []),
      ];
      const expected = renderToStaticMarkup(
        <FullMarkdown
          remarkPlugins={REMARK_PLUGINS}
          rehypePlugins={rehypePlugins as never}
          components={{
            img: ({ node: _node, ...props }) => (
              <img {...props} alt={props.alt || 'Image'} loading="lazy" decoding="async" />
            ),
            table: ({ node: _node, ...props }) => (
              <div className="lacuna-table-wrap">
                <table {...props} />
              </div>
            ),
          }}
        >
          {item.source}
        </FullMarkdown>,
      );
      expect(
        renderMarkdownToHtml(item.source, false, false, {
          math: item.math as never,
          highlight: item.highlight as never,
        }),
      ).toBe(expected);
    }
  });
});
