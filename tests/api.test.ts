// tests/api.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GetCommand,
  PutCommand,
  type DynamoDBDocumentClient,
  type GetCommandOutput,
  type PutCommandOutput,
} from '@aws-sdk/lib-dynamodb';

const mocks = vi.hoisted(() => ({
  forecast: vi.fn((date: string) => ({ date, landmarks: [{ name: 'Library Lawn', sunMinutes: 312 }] })),
  validDate: vi.fn(
    (s: unknown): s is string => typeof s === 'string' && s >= '2026-11-01' && s <= '2027-02-28',
  ),
  validPlan: vi.fn(
    (v: unknown): boolean =>
      typeof v === 'object' &&
      v !== null &&
      !Array.isArray(v) &&
      Object.keys(v).every((k) => k === 'date' || k === 'spots'),
  ),
}));
vi.mock('../src/forecast', () => mocks);

import { MAP_VERSION, makeApi, type Api, type ApiResponse } from '../server/api';

type Item = { pk: string } & Record<string, unknown>;

class FakeDoc {
  items = new Map<string, Item>();
  failWith: Error | null = null;

  async send(cmd: GetCommand | PutCommand): Promise<GetCommandOutput | PutCommandOutput> {
    if (this.failWith) throw this.failWith;
    expect(cmd.input.TableName).toBe('T');
    if (cmd instanceof GetCommand) {
      const item = this.items.get(String(cmd.input.Key?.pk));
      return { $metadata: {}, Item: item && structuredClone(item) };
    }
    const item = structuredClone(cmd.input.Item) as Item;
    if (cmd.input.ConditionExpression === 'attribute_not_exists(pk)' && this.items.has(item.pk)) {
      throw Object.assign(new Error('The conditional request failed'), { name: 'ConditionalCheckFailedException' });
    }
    this.items.set(item.pk, item);
    return { $metadata: {} };
  }
}

const parse = (r: ApiResponse) => JSON.parse(r.body) as Record<string, unknown>;
const NOW = new Date('2026-12-18T06:00:00Z');

let fake: FakeDoc;
let api: Api;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.clearAllMocks();
  fake = new FakeDoc();
  api = makeApi(fake as unknown as DynamoDBDocumentClient, 'T');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('GET /api/day/:date', () => {
  it('computes once, then serves from a versioned cache', async () => {
    const first = await api('GET', '/api/day/2026-12-18');
    const second = await api('GET', '/api/day/2026-12-18');

    expect(first.statusCode).toBe(200);
    expect(parse(first)).toEqual({ forecast: mocks.forecast.mock.results[0]?.value, source: 'computed' });
    expect(parse(second).source).toBe('cache');
    expect(parse(second).forecast).toEqual(parse(first).forecast);
    expect(mocks.forecast).toHaveBeenCalledTimes(1);
    expect([...fake.items.keys()]).toEqual([`day#${MAP_VERSION}#2026-12-18`]);
    expect(fake.items.values().next().value?.expiresAt).toBeGreaterThan(NOW.getTime() / 1000);
  });

  it('recomputes when a cached item is past expiresAt even if TTL has not deleted it', async () => {
    await api('GET', '/api/day/2026-12-18');
    vi.setSystemTime(new Date(NOW.getTime() + 31 * 86_400_000));
    const again = await api('GET', '/api/day/2026-12-18');
    expect(parse(again).source).toBe('computed');
    expect(mocks.forecast).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed or out-of-range dates', async () => {
    for (const d of ['abc', '2026-1-01', '2030-01-01']) {
      const r = await api('GET', `/api/day/${d}`);
      expect(r.statusCode).toBe(400);
      expect(typeof parse(r).error).toBe('string');
    }
    expect(mocks.forecast).not.toHaveBeenCalled();
  });
});

describe('plans', () => {
  const plan = { date: '2026-12-18', spots: ['Library Lawn', 'Nilgiri Steps'] };

  it('round-trips a share link', async () => {
    const created = await api('POST', '/api/plans', JSON.stringify(plan));
    expect(created.statusCode).toBe(201);
    const body = parse(created);
    expect(body.id).toMatch(/^[A-Za-z0-9_-]{12}$/);
    expect(body.plan).toEqual(plan);
    expect(body.expiresAt).toBe(Math.floor(NOW.getTime() / 1000) + 7 * 86_400);

    const fetched = await api('GET', `/api/plans/${String(body.id)}`);
    expect(fetched.statusCode).toBe(200);
    expect(parse(fetched)).toEqual(body);
    expect(fetched.headers['cache-control']).toBe('no-store');
    expect(fetched.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('treats plans as expired after 7 days even if the item still exists', async () => {
    const { id } = parse(await api('POST', '/api/plans', JSON.stringify(plan)));
    vi.setSystemTime(new Date(NOW.getTime() + 7 * 86_400_000 + 1000));
    expect(fake.items.has(`plan#${String(id)}`)).toBe(true);
    const r = await api('GET', `/api/plans/${String(id)}`);
    expect(r.statusCode).toBe(404);
  });

  it('rejects invalid bodies', async () => {
    const cases: Array<[string | undefined, number]> = [
      [undefined, 400],
      ['{not json', 400],
      [JSON.stringify({ ...plan, admin: true }), 400],
      [JSON.stringify([1, 2]), 400],
      [JSON.stringify({ date: 'x'.repeat(20_000) }), 413],
    ];
    for (const [raw, status] of cases) {
      const r = await api('POST', '/api/plans', raw);
      expect(r.statusCode).toBe(status);
      expect(typeof parse(r).error).toBe('string');
    }
    expect(fake.items.size).toBe(0);
  });

  it('returns 404 for unknown or malformed ids', async () => {
    expect((await api('GET', '/api/plans/AAAAAAAAAAAA')).statusCode).toBe(404);
    expect((await api('GET', '/api/plans/..%2Fsecret')).statusCode).toBe(404);
  });
});

describe('health and errors', () => {
  it('reports local mode when DYNAMO_ENDPOINT is set', async () => {
    vi.stubEnv('DYNAMO_ENDPOINT', 'http://localhost:8000');
    const r = await api('GET', '/api/health');
    expect(r.statusCode).toBe(200);
    expect(parse(r)).toEqual({ ok: true, mode: 'local', table: 'T' });
  });

  it('reports aws mode otherwise', async () => {
    vi.stubEnv('DYNAMO_ENDPOINT', '');
    expect(parse(await api('GET', '/api/health')).mode).toBe('aws');
  });

  it('maps AWS failures to 503 without leaking details', async () => {
    fake.failWith = Object.assign(new Error('arn:aws:dynamodb:ap-south-1:123456789012:table/T secret'), {
      name: 'ResourceNotFoundException',
    });
    for (const [method, path, body] of [
      ['GET', '/api/health'],
      ['GET', '/api/day/2026-12-18'],
      ['POST', '/api/plans', JSON.stringify({ date: '2026-12-18' })],
      ['GET', '/api/plans/AAAAAAAAAAAA'],
    ] as const) {
      const r = await api(method, path, body);
      expect(r.statusCode).toBe(503);
      expect(parse(r)).toEqual({ error: 'Service unavailable' });
      expect(r.body).not.toMatch(/arn|secret|123456789012/);
    }
  });

  it('returns 404 for unknown routes and 405 for wrong methods', async () => {
    expect((await api('GET', '/api/nope')).statusCode).toBe(404);
    const r = await api('DELETE', '/api/plans');
    expect(r.statusCode).toBe(405);
    expect(r.headers.allow).toBe('POST');
  });
});
