import type { Plugin, Rolldown, ResolvedConfig } from 'vite';
import type { VitePluginPWAAPI } from 'vite-plugin-pwa';

type OutputChunk = Rolldown.OutputChunk;
type StaticChunk = Pick<OutputChunk, 'fileName' | 'imports' | 'isEntry'> & {
  viteMetadata?: { importedCss: Set<string> };
};

function collectStaticImports(chunks: readonly StaticChunk[], root: StaticChunk): string[] {
  const byFileName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const eagerFiles = new Set<string>();
  const visit = (chunk: StaticChunk) => {
    if (eagerFiles.has(chunk.fileName)) return;
    eagerFiles.add(chunk.fileName);
    for (const imported of chunk.imports) {
      const dependency = byFileName.get(imported);
      if (dependency) visit(dependency);
    }
  };
  visit(root);
  return [...eagerFiles];
}

export function collectAppShellScripts(chunks: readonly StaticChunk[]): string[] {
  const entry = chunks.find((chunk) => chunk.isEntry && /^assets\/app-/.test(chunk.fileName));
  if (!entry) throw new Error('Could not find the application entry for shell precaching.');
  // First offline use also needs deferred shell controls, embedded-image imports,
  // lesson-order writes, the welcome-course seed and motion features after first paint.
  // Restore also needs the decoder and its mandatory device-local AI cleanup hook.
  const deferredControls = chunks.filter((chunk) =>
    /^assets\/(?:RouteAnnouncement|CourseActions|CommandPalette|ForecastChart|SyncStatus|seed|motionFeatures|markdownAssets|lessonOrder|backups|portability|relay)-[A-Za-z0-9_-]{8}\.js$/.test(
      chunk.fileName,
    ),
  );
  return [
    ...new Set([
      ...collectStaticImports(chunks, entry),
      ...deferredControls.flatMap((control) => collectStaticImports(chunks, control)),
    ]),
  ];
}

/** CSS names change when a second HTML entry creates shared chunks. */
export function collectAppShellStyles(chunks: readonly StaticChunk[]): string[] {
  const scripts = new Set(collectAppShellScripts(chunks));
  return [
    ...new Set(
      chunks
        .filter((chunk) => scripts.has(chunk.fileName))
        .flatMap((chunk) => [...(chunk.viteMetadata?.importedCss ?? [])]),
    ),
  ];
}

/** Keep the Cards route's shared import spine available after an offline reload. */
export function collectOfflineCardsDependencies(chunks: readonly StaticChunk[]): string[] {
  const cards = chunks.find((chunk) =>
    /^assets\/CardsPage-[A-Za-z0-9_-]{8}\.js$/.test(chunk.fileName),
  );
  if (!cards) throw new Error('Could not find the Cards route for offline dependency precaching.');
  const eager = new Set(collectAppShellScripts(chunks));
  return collectStaticImports(chunks, cards).filter(
    (fileName) => fileName !== cards.fileName && !eager.has(fileName),
  );
}

/**
 * Receiving a course file must work on first use offline, and it happens on Import, which a
 * learner may never have opened online. Precache the pages that lead there, its panel, their
 * static imports and stylesheets, leaving out what the shell already holds.
 */
const IMPORT_MODULES = ['pages/AddCourse', 'pages/ImportPage', 'components/import/ImportPanel'];

export function collectOfflineImportRoute(
  chunks: readonly (StaticChunk & Pick<OutputChunk, 'moduleIds'>)[],
): string[] {
  const routes = IMPORT_MODULES.map((module) => {
    const route = chunks.find((chunk) =>
      chunk.moduleIds.some((id) => id.replaceAll('\\', '/').endsWith(`/src/${module}.tsx`)),
    );
    if (!route) throw new Error(`Could not find ${module} for offline precaching.`);
    return route;
  });
  const eager = new Set([...collectAppShellScripts(chunks), ...collectAppShellStyles(chunks)]);
  const scripts = routes.flatMap((route) => collectStaticImports(chunks, route));
  const byFileName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const styles = scripts.flatMap((fileName) => [
    ...(byFileName.get(fileName)?.viteMetadata?.importedCss ?? []),
  ]);
  return [...new Set([...scripts, ...styles])].filter((fileName) => !eager.has(fileName));
}

/** Precache the exact static entry graph, which Rolldown may split into many files. */
export function appShellPrecachePlugin(): Plugin {
  let pwa: VitePluginPWAAPI;

  return {
    name: 'lacuna-app-shell-precache',
    apply: 'build',
    configResolved(config: ResolvedConfig) {
      const plugin = config.plugins.find((candidate) => candidate.name === 'vite-plugin-pwa') as
        (Plugin & { api: VitePluginPWAAPI }) | undefined;
      if (!plugin)
        throw new Error('Could not find the PWA plugin for application shell precaching.');
      pwa = plugin.api;
    },
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter(
        (entry): entry is OutputChunk => entry.type === 'chunk',
      );
      const eagerFiles = [...collectAppShellScripts(chunks), ...collectAppShellStyles(chunks)];
      const cardsDependencies = collectOfflineCardsDependencies(chunks);
      const importRoute = collectOfflineImportRoute(chunks).filter(
        (fileName) => !cardsDependencies.includes(fileName),
      );

      pwa.extendManifestEntries((entries) => [
        ...entries,
        ...[...eagerFiles, ...cardsDependencies, ...importRoute].map((url) => ({
          url,
          revision: null,
        })),
      ]);
      const importBytes = importRoute.reduce((total, fileName) => {
        const output = bundle[fileName];
        return total + (output?.type === 'chunk' ? output.code.length : 0);
      }, 0);
      this.info(
        `Application shell precache: ${eagerFiles.length} shell scripts, ${cardsDependencies.length} shared Cards dependencies and ${importRoute.length} Import route files (${Math.round(importBytes / 1024)} KiB of script).`,
      );
    },
  };
}
