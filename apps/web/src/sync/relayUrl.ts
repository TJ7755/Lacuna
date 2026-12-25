export type RelayOperation = 'pull' | 'push' | 'purge';

export class RelayError extends Error {
  readonly operation: RelayOperation;
  readonly status?: number;

  constructor(message: string, options: { operation: RelayOperation; status?: number }) {
    super(message);
    this.name = 'RelayError';
    this.operation = options.operation;
    this.status = options.status;
  }
}

export class RelayConfigurationError extends RelayError {
  constructor(message: string) {
    super(message, { operation: 'pull' });
    this.name = 'RelayConfigurationError';
  }
}

export function normaliseRelayUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new RelayConfigurationError('The relay URL is invalid.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new RelayConfigurationError('The relay URL must use HTTP or HTTPS.');
  }
  // The write token rides in the Authorization header on push and purge, so
  // plaintext HTTP is only acceptable when the relay is this device itself.
  if (url.protocol === 'http:' && !isLoopbackHost(url.hostname)) {
    throw new RelayConfigurationError(
      'The relay URL must use HTTPS unless it points at this device.',
    );
  }
  if (url.username || url.password) {
    throw new RelayConfigurationError('The relay URL must not contain credentials.');
  }
  if (url.search || url.hash) {
    throw new RelayConfigurationError('The relay URL must not contain a query or fragment.');
  }
  const path = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${path}`;
}

/** Loopback only: localhost, the 127.0.0.0/8 family and IPv6 ::1. */
function isLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '[::1]') return true;
  const octets = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  return octets !== null && octets[1] === '127';
}
