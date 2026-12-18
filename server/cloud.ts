// server/cloud.ts
import { lstat, readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { handler as apiHandler } from './handler';

export type HttpEvent = {
  rawPath: string;
  rawQueryString?: string;
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext: { http: { method: string } };
};

export type HttpResult = {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  isBase64Encoded: boolean;
};

type LooseApiResponse = {
  statusCode: number;
  headers?: Record<string, unknown>;
  body?: string;
  isBase64Encoded?: boolean;
};

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join('; ');

const SECURITY: Readonly<Record<string, string>> = {
  'content-security-policy': CSP,
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
};

const TYPES = new Map<string, { type: string; binary: boolean }>([
  ['.html', { type: 'text/html; charset=utf-8', binary: false }],
  ['.css', { type: 'text/css; charset=utf-8', binary: false }],
  ['.js', { type: 'text/javascript; charset=utf-8', binary: false }],
  ['.svg', { type: 'image/svg+xml', binary: false }],
  ['.txt', { type: 'text/plain; charset=utf-8', binary: false }],
  ['.woff2', { type: 'font/woff2', binary: true }],
]);

const TOP = new Map<string, string>([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/sun.svg', 'sun.svg'],
  ['/LICENSES.txt', 'LICENSES.txt'],
]);

// Single segment, starts alphanumeric, no "..", no separators/encoding, allowed extensions only.
const ASSET = /^\/assets\/([A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*\.(?:css|js|woff2|svg))$/;
const MAX_BYTES = 4 * 1024 * 1024; // stays under Lambda 6 MB response after base64

function resolveStatic(rawPath: string): string | undefined {
  if (rawPath.length > 200) return undefined;
  const top = TOP.get(rawPath);
  if (top !== undefined) return top;
  const m = ASSET.exec(rawPath);
  return m?.[1] !== undefined ? `assets/${m[1]}` : undefined;
}

function text(statusCode: number, body: string, extra: Record<string, string> = {}): HttpResult {
  return {
    statusCode,
    headers: { ...SECURITY, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...extra },
    body,
    isBase64Encoded: false,
  };
}

export function createRouter(root: string): (event: HttpEvent) => Promise<HttpResult> {
  const base = path.resolve(root);
  const prefix = base.endsWith(path.sep) ? base : base + path.sep;
  const cache = new Map<string, Buffer>();

  async function load(rel: string): Promise<Buffer | undefined> {
    const hit = cache.get(rel);
    if (hit) return hit;
    const full = path.resolve(base, ...rel.split('/'));
    if (!full.startsWith(prefix)) return undefined;
    try {
      const st = await lstat(full);
      if (!st.isFile() || st.size > MAX_BYTES) return undefined;
      const buf = await readFile(full);
      cache.set(rel, buf);
      return buf;
    } catch {
      return undefined;
    }
  }

  return async function route(event: HttpEvent): Promise<HttpResult> {
    const method = (event.requestContext?.http?.method ?? 'GET').toUpperCase();
    const rawPath = event.rawPath || '/';

    if (rawPath === '/api' || rawPath.startsWith('/api/')) {
      try {
        const res = (await apiHandler(event)) as LooseApiResponse;
        const apiHeaders: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.headers ?? {})) {
          if (v !== undefined && v !== null) apiHeaders[k.toLowerCase()] = String(v);
        }
        return {
          statusCode: res.statusCode,
          headers: { 'cache-control': 'no-store', ...apiHeaders, ...SECURITY },
          body: res.body ?? '',
          isBase64Encoded: res.isBase64Encoded === true,
        };
      } catch (err) {
        console.error('api error', err);
        return text(500, 'Internal Server Error');
      }
    }

    if (method !== 'GET' && method !== 'HEAD') {
      return text(405, 'Method Not Allowed', { allow: 'GET, HEAD' });
    }

    const rel = resolveStatic(rawPath);
    const kind = rel ? TYPES.get(path.extname(rel).toLowerCase()) : undefined;
    const buf = rel && kind ? await load(rel) : undefined;
    if (!rel || !kind || !buf) return text(404, 'Not Found');

    const head = method === 'HEAD';
    return {
      statusCode: 200,
      headers: {
        ...SECURITY,
        'content-type': kind.type,
        'cache-control': rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      },
      body: head ? '' : kind.binary ? buf.toString('base64') : buf.toString('utf8'),
      isBase64Encoded: !head && kind.binary,
    };
  };
}

export const handler = createRouter(__dirname);
