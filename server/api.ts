// server/api.ts
import { GetCommand, PutCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'
import { Logger } from '@aws-lambda-powertools/logger'
import { randomBytes } from 'node:crypto'
import { forecast, validDate, validPlan } from '../src/forecast'
import { compareWalks, stops } from '../src/walk'
import { loadWeather } from './weather'

export type ApiResponse = { statusCode: number; body: string; headers: Record<string, string> }
export type Api = (method: string, path: string, rawBody?: string) => Promise<ApiResponse>

export const MAP_VERSION = 'map-v1' // bump when landmark geometry changes
const DAY_TTL = 30 * 86_400
const PLAN_TTL = 7 * 86_400
const MAX_PLAN_BYTES = 16 * 1024
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ID_RE = /^[A-Za-z0-9_-]{12}$/

const logger = new Logger({ serviceName: 'dhoop-api' })

class AwsError extends Error {
  constructor(public readonly awsName: string) {
    super(awsName)
  }
}

const nowSec = () => Math.floor(Date.now() / 1000)
const errName = (e: unknown) =>
  typeof (e as { name?: unknown })?.name === 'string' ? (e as { name: string }).name : 'UnknownError'

function json(
  statusCode: number,
  data: unknown,
  noStore = false,
  extra: Record<string, string> = {},
): ApiResponse {
  const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8', ...extra }
  if (noStore) headers['cache-control'] = 'no-store'
  return { statusCode, body: JSON.stringify(data), headers }
}
const fail = (statusCode: number, error: string, extra?: Record<string, string>) =>
  json(statusCode, { error }, true, extra)
const notAllowed = (allow: string) => fail(405, 'Method not allowed', { allow })

/** Wraps a DynamoDB call so failures surface as AwsError carrying only the error name. */
async function guard<T>(op: Promise<T>): Promise<T> {
  try {
    return await op
  } catch (e) {
    throw new AwsError(errName(e))
  }
}

export function makeApi(doc: DynamoDBDocumentClient, table: string): Api {
  async function health(): Promise<ApiResponse> {
    await guard(doc.send(new GetCommand({ TableName: table, Key: { pk: 'health#probe' } })))
    return json(200, { ok: true, mode: process.env.DYNAMO_ENDPOINT ? 'local' : 'aws', table }, true)
  }

  async function cached(pk: string, compute: () => unknown, ttl: number): Promise<ApiResponse> {
    const now = nowSec()
    const { Item } = await guard(doc.send(new GetCommand({ TableName: table, Key: { pk } })))
    // TTL deletion is lazy, so expiry is checked here as well.
    if (
      Item &&
      typeof Item.data === 'string' &&
      typeof Item.expiresAt === 'number' &&
      Item.expiresAt > now
    ) {
      return json(200, { forecast: JSON.parse(Item.data) as unknown, source: 'cache' })
    }
    const result = compute()
    await guard(
      doc.send(
        new PutCommand({
          TableName: table,
          Item: { pk, data: JSON.stringify(result), expiresAt: now + ttl },
        }),
      ),
    )
    return json(200, { forecast: result, source: 'computed' })
  }
  async function getDay(date: string): Promise<ApiResponse> {
    if (!DATE_RE.test(date) || !validDate(date)) return fail(400, 'Invalid date')
    return cached(`day#${MAP_VERSION}#${date}`, () => forecast(date), DAY_TTL)
  }

  async function createPlan(rawBody?: string): Promise<ApiResponse> {
    if (!rawBody) return fail(400, 'Missing body')
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_PLAN_BYTES) return fail(413, 'Plan too large')
    let plan: unknown
    try {
      plan = JSON.parse(rawBody)
    } catch {
      return fail(400, 'Invalid JSON')
    }
    if (!validPlan(plan)) return fail(400, 'Invalid plan')

    const now = nowSec()
    const expiresAt = now + PLAN_TTL
    const data = JSON.stringify(plan)
    for (let attempt = 0; attempt < 3; attempt++) {
      const id = randomBytes(9).toString('base64url') // 9 bytes -> 12 chars
      try {
        await guard(
          doc.send(
            new PutCommand({
              TableName: table,
              Item: { pk: `plan#${id}`, data, createdAt: now, expiresAt },
              ConditionExpression: 'attribute_not_exists(pk)',
            }),
          ),
        )
        return json(201, { id, plan, expiresAt }, true)
      } catch (e) {
        if (!(e instanceof AwsError) || e.awsName !== 'ConditionalCheckFailedException') throw e
      }
    }
    throw new AwsError('IdCollision')
  }

  async function getPlan(id: string): Promise<ApiResponse> {
    if (!ID_RE.test(id)) return fail(404, 'Plan not found')
    const { Item } = await guard(
      doc.send(new GetCommand({ TableName: table, Key: { pk: `plan#${id}` }, ConsistentRead: true })),
    )
    if (
      !Item ||
      typeof Item.data !== 'string' ||
      typeof Item.expiresAt !== 'number' ||
      Item.expiresAt <= nowSec()
    ) {
      return fail(404, 'Plan not found')
    }
    return json(200, { id, plan: JSON.parse(Item.data) as unknown, expiresAt: Item.expiresAt }, true)
  }

  return async function api(method, path, rawBody) {
    let route = 'unknown'
    try {
      if (path === '/api/health') {
        route = 'health'
        return method === 'GET' ? await health() : notAllowed('GET')
      }
      if (path === '/api/weather') {
        route = 'weather'
        if (method !== 'GET') return notAllowed('GET')
        try {
          return json(200, await loadWeather(doc, table), true)
        } catch {
          logger.warn('weather unavailable')
          return fail(503, 'No current forecast')
        }
      }
      const walk = /^\/api\/walk\/([a-z]+)\/([a-z]+)\/([\d-]+)\/(\d{1,4})$/.exec(path)
      if (walk) {
        route = 'walk'
        if (method !== 'GET') return notAllowed('GET')
        const [, from, to, date, at] = walk
        const minute = Number(at)
        if (
          !validDate(date) ||
          minute >= 1440 ||
          from === to ||
          ![from, to].every((id) => stops.some((s) => s.id === id))
        )
          return fail(400, 'Invalid walk')
        return await cached(
          `walk#${MAP_VERSION}#${date}#${minute}#${from}#${to}`,
          () => compareWalks(from, to, date, minute),
          86400,
        )
      }
      if (path === '/api/plans') {
        route = 'createPlan'
        return method === 'POST' ? await createPlan(rawBody) : notAllowed('POST')
      }
      const day = /^\/api\/day\/([^/]+)$/.exec(path)
      if (day) {
        route = 'day'
        return method === 'GET' ? await getDay(day[1] ?? '') : notAllowed('GET')
      }
      const plan = /^\/api\/plans\/([^/]+)$/.exec(path)
      if (plan) {
        route = 'getPlan'
        return method === 'GET' ? await getPlan(plan[1] ?? '') : notAllowed('GET')
      }
      return fail(404, 'Not found')
    } catch (e) {
      // Log only the route label and error name: no bodies, ids, plans or messages.
      if (e instanceof AwsError) {
        logger.error('dynamodb failure', { route, errorName: e.awsName })
        return fail(503, 'Service unavailable')
      }
      logger.error('internal failure', { route, errorName: errName(e) })
      return fail(500, 'Internal error')
    }
  }
}
