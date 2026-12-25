import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// CI shards run one worker per core, so a render can take longer than Testing
// Library's one-second default while still being correct.
configure({ asyncUtilTimeout: 5_000 });

// Node 25+ can install an unusable globalThis.localStorage shim before Happy DOM starts.
// Reuse Happy DOM's own window.localStorage (or a minimal Storage fallback) without
// importing the full happy-dom package into every isolated test file.
function createFallbackStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(String(key)) ?? null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(String(key));
    },
    setItem(key: string, value: string) {
      store.set(String(key), String(value));
    },
  };
}

const windowStorage =
  typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function'
    ? window.localStorage
    : createFallbackStorage();

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  enumerable: true,
  value: windowStorage,
  writable: true,
});

// Happy DOM does not create a doctype for its test document. KaTeX quite rightly
// refuses to render in quirks mode, but the missing test-document doctype is not
// a useful signal from the component suite.
Object.defineProperty(document, 'compatMode', {
  configurable: true,
  value: 'CSS1Compat',
});

// Video-embed tests verify the generated iframe markup, not remote websites. Keep
// those two trusted hosts local and successful so iframe teardown cannot emit
// network aborts into an otherwise passing test run.
type HappyDomFrameWindow = Window & { Response: typeof Response };
type HappyDomFetchContext = {
  request: { url: string };
  window: HappyDomFrameWindow;
};
type HappyDomSettings = {
  fetch: {
    interceptor: {
      beforeAsyncRequest?: (context: HappyDomFetchContext) => Promise<unknown>;
    } | null;
  };
};

const happyDom = (window as unknown as { happyDOM?: { settings: HappyDomSettings } }).happyDOM;
if (happyDom) {
  // Happy DOM reports an unread cancelled `finished` promise as unhandled, unlike
  // browsers. Handle the current promise (play() can replace it), while preserving
  // its rejection for callers that await it.
  const cancelAnimation = Animation.prototype.cancel;
  Animation.prototype.cancel = function () {
    void this.finished.catch(() => {});
    cancelAnimation.call(this);
  };

  // Happy DOM invokes `on*` property listeners without binding `this` to the
  // target, unlike browsers. Motion 15 relies on `this` inside `Animation.onfinish`.
  // Happy DOM's per-window Animation subclasses the base Animation class where
  // the `on*` accessors live.
  const animationProto = Object.getPrototypeOf(Animation.prototype) as object | null;
  if (animationProto) {
    for (const prop of ['onfinish', 'oncancel', 'onremove'] as const) {
      const descriptor = Object.getOwnPropertyDescriptor(animationProto, prop);
      if (descriptor?.get && descriptor?.set) {
        const listeners = new WeakMap<
          Animation,
          ((this: Animation, event: Event) => unknown) | null
        >();
        Object.defineProperty(animationProto, prop, {
          configurable: true,
          enumerable: descriptor.enumerable,
          get(this: Animation) {
            return listeners.get(this) ?? descriptor.get!.call(this);
          },
          set(this: Animation, value: ((this: Animation, event: Event) => unknown) | null) {
            listeners.set(this, value);
            descriptor.set!.call(this, typeof value === 'function' ? value.bind(this) : value);
          },
        });
      }
    }
  }

  happyDom.settings.fetch.interceptor = {
    beforeAsyncRequest: async ({ request, window: frameWindow }) => {
      if (
        request.url.startsWith('https://www.youtube-nocookie.com/embed/') ||
        request.url.startsWith('https://player.vimeo.com/video/')
      ) {
        return new frameWindow.Response('<!doctype html><html><body></body></html>', {
          headers: { 'Content-Type': 'text/html' },
        });
      }
      return undefined;
    },
  };
}

// Ensure React testing library cleans up the DOM after each test.
afterEach(() => cleanup());

// Tell React we're in a test environment so act() warnings are suppressed.
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
