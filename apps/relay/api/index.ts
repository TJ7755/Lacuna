import { createHandler } from '../src/relay.js';
import { createVercelStore } from '../src/store.js';

const store = createVercelStore();
const handle = createHandler(store);
let usageHandlerPromise: Promise<(request: Request) => Promise<Response | undefined>> | null = null;

function isUsagePath(urlString: string): boolean {
  const url = new URL(urlString);
  const path =
    url.pathname === '/api' || url.pathname === '/api/'
      ? (url.searchParams.get('__path') ?? url.pathname)
      : url.pathname;
  return path === '/usage/collect' || path === '/usage/dashboard';
}

function getUsageHandler() {
  usageHandlerPromise ??= import('../src/usageAnalytics.js').then(({ createUsageHandler }) =>
    createUsageHandler(store),
  );
  return usageHandlerPromise;
}

export default {
  async fetch(request: Request) {
    if (isUsagePath(request.url)) {
      const handleUsage = await getUsageHandler();
      const response = await handleUsage(request);
      if (response) return response;
    }
    return handle(request);
  },
};

export const maxDuration = 60;
