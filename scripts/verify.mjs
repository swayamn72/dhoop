// End-to-end test for the compiled Lambda handler. Never use live credentials.
import { strict as assert } from 'node:assert'
import {
  DynamoDBClient,
  CreateTableCommand,
  DeleteTableCommand,
  GetItemCommand,
} from '@aws-sdk/client-dynamodb'
import { randomUUID } from 'node:crypto'

const endpoint = 'http://127.0.0.1:8799'
const table = 'DhoopVerification' + randomUUID().replaceAll('-', '')
process.env.DYNAMO_ENDPOINT = endpoint
process.env.TABLE_NAME = table
const db = new DynamoDBClient({
  endpoint,
  region: 'local',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
})
const { handler } = await import('../dist/handler.cjs').then((m) => m.default)
const send = (rawPath, body) =>
  handler({
    requestContext: { http: { method: body ? 'POST' : 'GET' } },
    rawPath,
    body: body && JSON.stringify(body),
  })
const get = async (pk) =>
  (await db.send(new GetItemCommand({ TableName: table, Key: { pk: { S: pk } }, ConsistentRead: true })))
    .Item
await db.send(
  new CreateTableCommand({
    TableName: table,
    AttributeDefinitions: [{ AttributeName: 'pk', AttributeType: 'S' }],
    KeySchema: [{ AttributeName: 'pk', KeyType: 'HASH' }],
    BillingMode: 'PAY_PER_REQUEST',
  }),
)
try {
  const page = await send('/')
  assert.equal(page.statusCode, 200)
  for (const [, url] of page.body.matchAll(/(?:href|src)="(\/[^"]+)"/g)) {
    const asset = await send(url)
    assert.equal(asset.statusCode, 200, url)
    if (url.endsWith('.css')) {
      for (const [, font] of asset.body.matchAll(/url\(["']?(\/assets\/[\w.-]+\.woff2)/g)) {
        const response = await send(font)
        assert.equal(response.statusCode, 200)
        assert.equal(response.isBase64Encoded, true)
      }
    }
  }
  assert.equal((await send('/handler.cjs')).statusCode, 404)
  assert.equal((await send('/LICENSES.txt')).statusCode, 200)
  const health = JSON.parse((await send('/api/health')).body)
  assert.equal(health.mode, 'local')
  console.log('DynamoDB Local accessible through bundled Lambda. Client assets served.')
  const date = '2026-12-18',
    key = '/api/day/' + date
  const a = JSON.parse((await send(key)).body)
  const b = JSON.parse((await send(key)).body)
  assert.equal(a.source, 'computed')
  assert.equal(b.source, 'cache')
  assert.deepEqual(a.forecast, b.forecast)
  assert.equal(Object.keys(a.forecast.spots).length, 5)
  assert.equal((await send('/api/day/2026-02-30')).statusCode, 400)
  console.log('Forecast computed, written and read back. Five campus spots.')
  const routeKey = '/api/walk/library/avenue/' + date + '/855'
  const first = JSON.parse((await send(routeKey)).body)
  const cached = JSON.parse((await send(routeKey)).body)
  assert.equal(first.source, 'computed')
  assert.equal(cached.source, 'cache')
  assert.deepEqual(first.forecast, cached.forecast)
  const { shortest, sunny, count } = cached.forecast
  assert.equal(Math.round(sunny.sunSeconds - shortest.sunSeconds), 53)
  assert.equal(Math.round(sunny.seconds - shortest.seconds), 14)
  assert.equal(count, 22)
  assert.equal((await send('/api/walk/library/library/' + date + '/855')).statusCode, 400)
  assert.equal((await send('/api/walk/library/avenue/' + date + '/1450')).statusCode, 400)
  console.log('22 routes compared. Library to Avenue saved and served from cache.')
  if (process.argv.includes('--weather')) {
    const forecast = await send('/api/weather')
    assert.equal(forecast.statusCode, 200)
    const cell = await get('weather#iit-v1')
    assert.deepEqual(JSON.parse(cell.data.S), JSON.parse(forecast.body))
    console.log('Open-Meteo response verified in DynamoDB Local.')
  }
  const plan = { date, minute: 855, duration: 60, spot: 'pin', point: [-145, 130] }
  const saved = await send('/api/plans', plan)
  assert.equal(saved.statusCode, 201)
  const { id, expiresAt } = JSON.parse(saved.body)
  const item = await get('plan#' + id)
  assert.deepEqual(JSON.parse(item.data.S), plan)
  assert.equal(Number(item.expiresAt.N), expiresAt)
  assert.deepEqual(JSON.parse((await send('/api/plans/' + id)).body).plan, plan)
  assert.equal((await send('/api/plans', { ...plan, point: [500, 20] })).statusCode, 400)
  console.log('Shared pin saved, independently read via AWS SDK, and reopened.')
  console.log('Invalid dates and off-campus plans rejected.')
} finally {
  await db.send(new DeleteTableCommand({ TableName: table }))
  db.destroy()
}
