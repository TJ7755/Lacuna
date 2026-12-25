import {
  array,
  instanceof as zInstanceof,
  literal,
  NEVER,
  null as zNull,
  number,
  object,
  record,
  string,
  union,
  unknown,
  type input as ZodInput,
  type output as ZodOutput,
  type ZodType,
} from 'zod';
import { parseInsightEnvelope, INSIGHT_MAX_ENVELOPE_BYTES } from '../insights/insightsProtocol.js';

export const relayLimits = {
  channel: 25 * 1024 * 1024,
  sharePayload: 4 * 1024 * 1024,
  shareMeta: 8192,
  shareCreate: 128,
  aiJson: 4096,
  aiMailbox: 1024 * 1024,
  insight: INSIGHT_MAX_ENVELOPE_BYTES,
} as const;
// Pure initialisers let feature clients discard schemas for unrelated relay operations.
export const relayIdSchema = /*#__PURE__*/ (() => string().regex(/^[0-9a-f]{32}$/))();
export const relayTokenSchema = /*#__PURE__*/ (() => string().regex(/^[0-9a-f]{64}$/))();
export const relayErrorSchema = /*#__PURE__*/ (() => object({ error: string().min(1) }).strict())();
const empty = /*#__PURE__*/ (() => zNull())();
const bytes = /*#__PURE__*/ (() => zInstanceof(Uint8Array))();
const publicKey = /*#__PURE__*/ (() => string().regex(/^[A-Za-z0-9_-]{80,100}$/))();
const client = /*#__PURE__*/ (() =>
  object({
    name: string().trim().min(1).max(100),
    version: string().trim().min(1).max(100).optional(),
  }).strict())();
const timestamp = /*#__PURE__*/ (() => number().finite().nonnegative())();
const sessionId = /*#__PURE__*/ (() => string().regex(/^[A-HJ-KM-NP-TV-Z2-9]{20}$/))();
const envelope = /*#__PURE__*/ (() =>
  unknown().transform((value, ctx) => {
    try {
      return parseInsightEnvelope(value);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Invalid insight envelope' });
      return NEVER;
    }
  }))();
const page = /*#__PURE__*/ (() =>
  object({
    v: literal(2),
    envelopes: array(object({ slotId: relayIdSchema, envelope }).strict()).max(16),
    cursor: string().min(1).max(2048).nullable(),
  })
    .strict()
    .superRefine((value, ctx) => {
      if (new Set(value.envelopes.map((row) => row.slotId)).size !== value.envelopes.length)
        ctx.addIssue({ code: 'custom', message: 'Duplicate insights slot' });
    }))();
const errors = {
  400: relayErrorSchema,
  401: relayErrorSchema,
  404: relayErrorSchema,
  405: relayErrorSchema,
  409: relayErrorSchema,
  410: relayErrorSchema,
  411: relayErrorSchema,
  412: relayErrorSchema,
  413: relayErrorSchema,
  428: relayErrorSchema,
  429: relayErrorSchema,
  500: relayErrorSchema,
  503: relayErrorSchema,
};
export const relayRequestHeadersSchema = /*#__PURE__*/ (() =>
  object({
    authorization: string().optional(),
    'content-length': string()
      .regex(/^[0-9]+$/)
      .optional(),
    'content-type': string().optional(),
    'if-match': string().min(1).optional(),
    'x-lacuna-pairing-code': string().optional(),
    'x-insights-revision': string()
      .regex(/^[1-9][0-9]*$/)
      .optional(),
  }).passthrough())();
export const relayResponseHeadersSchema = /*#__PURE__*/ (() =>
  object({
    etag: string().min(1).optional(),
    'x-lacuna-generation': string().min(1).optional(),
    'content-type': string().optional(),
  }).passthrough())();
function route<
  const P extends string,
  const K extends string,
  S extends ZodType,
  const Status extends number = 200,
  R extends ZodType = typeof empty,
>(
  path: P,
  method: string,
  kind: K,
  response: S,
  status: Status = 200 as Status,
  request: R = empty as unknown as R,
  maxBytes = 0,
) {
  return {
    requestHeaders: relayRequestHeadersSchema,
    responseHeaders: relayResponseHeadersSchema,
    path,
    method,
    kind,
    request,
    maxBytes,
    responses: { ...errors, [status]: response } as typeof errors & Record<Status, S>,
  };
}
const mintChannel = /*#__PURE__*/ (() =>
  object({ channelId: relayIdSchema, writeToken: relayTokenSchema }).strict())();
const mintShare = /*#__PURE__*/ (() =>
  object({ shareId: relayIdSchema, writeToken: relayTokenSchema }).strict())();
const receipt = /*#__PURE__*/ (() => object({ generation: string().min(1) }).strict())();
const code = /*#__PURE__*/ (() =>
  object({ code: string().regex(/^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{8}$/) }).strict())();
export const channelCreateRoute = /*#__PURE__*/ (() =>
  route('/channel', 'POST', 'channel', mintChannel, 201))();
export const channelDeleteRoute = /*#__PURE__*/ (() =>
  route('/c/:id', 'DELETE', 'item', empty, 204))();
export const channelReadRoute = /*#__PURE__*/ (() => route('/c/:id/:slot', 'GET', 'slot', bytes))();
export const channelWriteRoute = /*#__PURE__*/ (() =>
  route('/c/:id/:slot', 'PUT', 'slot', empty, 204, bytes, relayLimits.channel))();
export const shareCreateRoute = /*#__PURE__*/ (() =>
  route(
    '/shares',
    'POST',
    'share-collection',
    mintShare,
    201,
    object({ sourceShareId: relayIdSchema }).strict().optional(),
    relayLimits.shareCreate,
  ))();
export const shareDeleteRoute = /*#__PURE__*/ (() =>
  route('/shares/:id', 'DELETE', 'share-item', empty, 204))();
export const shareVerifyRoute = /*#__PURE__*/ (() => ({
  ...route('/shares/:id', 'HEAD', 'share-item', empty, 204),
  responses: { ...errors, 204: empty, 401: empty, 404: empty, 410: empty },
}))();
export const shareReadRoute = /*#__PURE__*/ (() =>
  route('/shares/:id/:slot', 'GET', 'share-slot', bytes))();
export const shareWriteRoute = /*#__PURE__*/ (() =>
  route('/shares/:id/:slot', 'PUT', 'share-slot', empty, 204, bytes, relayLimits.sharePayload))();
export const classCodeCreateRoute = /*#__PURE__*/ (() => ({
  ...route('/shares/:id/class-code', 'POST', 'share-class-code', code, 201),
  responses: { ...errors, 200: code, 201: code },
}))();
export const classCodeLookupRoute = /*#__PURE__*/ (() =>
  route('/class-codes/:code', 'GET', 'class-code', object({ shareId: relayIdSchema }).strict()))();
export const aiCreateRoute = /*#__PURE__*/ (() =>
  route(
    '/ai/sessions',
    'POST',
    'ai-session-collection',
    object({
      sessionId,
      pairingCode: string(),
      browserToken: relayTokenSchema,
      expiresAt: timestamp,
    }).strict(),
    201,
    object({ browserPublicKey: publicKey }).strict(),
    relayLimits.aiJson,
  ))();
export const aiClaimRoute = /*#__PURE__*/ (() =>
  route(
    '/ai/claim',
    'POST',
    'ai-claim',
    object({
      sessionId,
      browserPublicKey: publicKey,
      terminalToken: relayTokenSchema,
      expiresAt: timestamp,
    }).strict(),
    200,
    object({ terminalPublicKey: publicKey, client }).strict(),
    relayLimits.aiJson,
  ))();
export const aiPeerRoute = /*#__PURE__*/ (() =>
  route(
    '/ai/s/:id/peer',
    'GET',
    'ai-peer',
    object({ terminalPublicKey: publicKey, client, expiresAt: timestamp }).strict(),
  ))();
export const aiReadRoute = /*#__PURE__*/ (() =>
  route('/ai/s/:id/:mailbox', 'GET', 'ai-mailbox', union([bytes, receipt])))();
export const aiWriteRoute = /*#__PURE__*/ (() =>
  route('/ai/s/:id/:mailbox', 'PUT', 'ai-mailbox', receipt, 200, bytes, relayLimits.aiMailbox))();
export const aiDeleteRoute = /*#__PURE__*/ (() =>
  route('/ai/s/:id', 'DELETE', 'ai-session', empty, 204))();
export const insightReadRoute = /*#__PURE__*/ (() =>
  route('/insights/:id/:day', 'GET', 'insight', page))();
export const insightWriteRoute = /*#__PURE__*/ (() => ({
  ...route(
    '/insights/:id/:day/:slotId',
    'PUT',
    'insight',
    empty,
    204,
    envelope,
    relayLimits.insight,
  ),
  responses: { ...errors, 204: empty, 409: empty },
}))();
export const maintenanceRoute = /*#__PURE__*/ (() =>
  route(
    '/ai/maintenance',
    'GET',
    'ai-maintenance',
    record(string(), number().int().nonnegative()),
  ))();
export const syncRoutes = {
  channelCreate: channelCreateRoute,
  channelDelete: channelDeleteRoute,
  channelRead: channelReadRoute,
  channelWrite: channelWriteRoute,
} as const;
export const shareRoutes = {
  shareCreate: shareCreateRoute,
  shareDelete: shareDeleteRoute,
  shareVerify: shareVerifyRoute,
  shareRead: shareReadRoute,
  shareWrite: shareWriteRoute,
  classCodeCreate: classCodeCreateRoute,
  classCodeLookup: classCodeLookupRoute,
} as const;
export const aiRoutes = {
  aiCreate: aiCreateRoute,
  aiClaim: aiClaimRoute,
  aiPeer: aiPeerRoute,
  aiRead: aiReadRoute,
  aiWrite: aiWriteRoute,
  aiDelete: aiDeleteRoute,
} as const;
export const relayRoutes = {
  channelCreate: channelCreateRoute,
  channelDelete: channelDeleteRoute,
  channelRead: channelReadRoute,
  channelWrite: channelWriteRoute,
  shareCreate: shareCreateRoute,
  shareDelete: shareDeleteRoute,
  shareVerify: shareVerifyRoute,
  shareRead: shareReadRoute,
  shareWrite: shareWriteRoute,
  classCodeCreate: classCodeCreateRoute,
  classCodeLookup: classCodeLookupRoute,
  aiCreate: aiCreateRoute,
  aiClaim: aiClaimRoute,
  aiPeer: aiPeerRoute,
  aiRead: aiReadRoute,
  aiWrite: aiWriteRoute,
  aiDelete: aiDeleteRoute,
  insightRead: insightReadRoute,
  insightWrite: insightWriteRoute,
  maintenance: maintenanceRoute,
} as const;
export type RelayEndpoint = keyof typeof relayRoutes;

interface CompiledRelayRoute {
  endpoint: RelayEndpoint;
  definition: (typeof relayRoutes)[RelayEndpoint];
  names: string[];
  regex: RegExp;
}

let compiledRelayRoutes: CompiledRelayRoute[] | null = null;
function getCompiledRelayRoutes(): CompiledRelayRoute[] {
  if (compiledRelayRoutes) return compiledRelayRoutes;
  compiledRelayRoutes = (Object.keys(relayRoutes) as RelayEndpoint[]).map((endpoint) => {
    const definition = relayRoutes[endpoint];
    const names: string[] = [];
    const pattern = definition.path.replace(/:([A-Za-z]+)/g, (_, name: string) => {
      names.push(name);
      return '([^/]+)';
    });
    return { endpoint, definition, names, regex: new RegExp(`^${pattern}$`) };
  });
  return compiledRelayRoutes;
}

function relayPathname(url: string): string {
  const parsed = new URL(url, 'http://relay.invalid');
  return parsed.pathname === '/api'
    ? (parsed.searchParams.get('__path') ?? parsed.pathname)
    : parsed.pathname;
}

export function matchRelayRoute(url: string, method?: string) {
  const pathname = relayPathname(url);
  for (const compiled of getCompiledRelayRoutes()) {
    const { endpoint, definition, names, regex } = compiled;
    if (method && definition.method !== method) continue;
    const match = regex.exec(pathname);
    if (!match) continue;
    const params: Record<string, string> = {};
    for (let i = 0; i < names.length; i++) params[names[i]!] = match[i + 1]!;
    if (
      definition.kind === 'ai-mailbox' &&
      params.mailbox !== 'browser' &&
      params.mailbox !== 'terminal'
    )
      continue;
    if (definition.kind === 'slot' && params.slot !== 'state' && params.slot !== 'keybag') continue;
    if (
      definition.kind === 'share-slot' &&
      params.slot !== 'payload' &&
      params.slot !== 'meta' &&
      params.slot !== 'teacher'
    )
      continue;
    return { endpoint, definition, params };
  }
  return null;
}
export function relayResponseSchema(endpoint: RelayEndpoint, status: number): ZodType | undefined {
  return (relayRoutes[endpoint].responses as Record<number, ZodType>)[status];
}
export function createRelayClient<Routes extends Partial<typeof relayRoutes>>(
  routes: Routes,
  baseUrl: string,
  fetchImpl: typeof fetch = globalThis.fetch,
) {
  const fetcher = fetchImpl.bind(globalThis);
  let baseEnd = baseUrl.length;
  while (baseEnd > 0 && baseUrl[baseEnd - 1] === '/') baseEnd -= 1;
  const base = baseUrl.slice(0, baseEnd);
  return {
    async request<K extends keyof Routes & RelayEndpoint>(
      endpoint: K,
      options: Omit<RequestInit, 'method'> & {
        params?: Record<string, string>;
        query?: Record<string, string>;
        json?: RelayRequestBody<K>;
      } = {},
    ) {
      const definition = routes[endpoint]!;
      const { params = {}, query = {}, json, ...init } = options;
      if (json !== undefined) {
        definition.request.parse(json);
        init.body = JSON.stringify(json);
      }
      const path = definition.path.replace(/:([A-Za-z]+)/g, (_, name: string) => {
        const value = params[name];
        if (value === undefined) throw new Error(`Missing relay parameter ${name}`);
        return encodeURIComponent(value);
      });
      if (typeof init.body === 'string' && definition.maxBytes > 0 && definition.request !== bytes)
        definition.request.parse(JSON.parse(init.body));
      const response = await fetcher(
        `${base}${path}${Object.keys(query).length ? `?${new URLSearchParams(query)}` : ''}`,
        { ...init, method: definition.method },
      );
      return response;
    },
  };
}

export type RelayRequestBody<K extends RelayEndpoint> = ZodInput<
  (typeof relayRoutes)[K]['request']
>;
export type RelayResponseBody<K extends RelayEndpoint> = ZodOutput<
  (typeof relayRoutes)[K]['responses'][keyof (typeof relayRoutes)[K]['responses']] & ZodType
>;
export function parseRelayResponse<K extends RelayEndpoint>(
  endpoint: K,
  status: number,
  value: unknown,
): RelayResponseBody<K> {
  const schema = relayResponseSchema(endpoint, status);
  if (!schema) throw new Error(`Unexpected relay status ${status}`);
  return schema.parse(value) as RelayResponseBody<K>;
}

const CHANNEL_SLOT_SHAPE = /^\/c\/[^/]+\/[^/]+$/;
const SHARE_SLOT_SHAPE = /^\/shares\/[^/]+\/[^/]+$/;

export function matchRelayInvalidSlot(url: string): 'slot-invalid' | 'share-slot-invalid' | null {
  const path = relayPathname(url);
  if (CHANNEL_SLOT_SHAPE.test(path) && !matchRelayRoute(url)) return 'slot-invalid';
  if (SHARE_SLOT_SHAPE.test(path) && !matchRelayRoute(url)) return 'share-slot-invalid';
  return null;
}
