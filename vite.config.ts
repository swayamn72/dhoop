import { defineConfig, type Plugin } from 'vite'
import { DynamoDBClient, CreateTableCommand } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'
import { makeApi } from './server/api'

// Dev always uses the local database, even on machines with an AWS profile.
function localApi(): Plugin {
  function mount(server: import('vite').ViteDevServer | import('vite').PreviewServer) {
    process.env.DYNAMO_ENDPOINT = 'http://127.0.0.1:8799'
    const client = new DynamoDBClient({
      endpoint: process.env.DYNAMO_ENDPOINT,
      region: 'local',
      maxAttempts: 1,
      credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
    })
    const table = 'DhoopLocal'
    const api = makeApi(DynamoDBDocumentClient.from(client), table)
    let setup: Promise<unknown> | undefined
    const ensureTable = () =>
      client
        .send(
          new CreateTableCommand({
            TableName: table,
            AttributeDefinitions: [{ AttributeName: 'pk', AttributeType: 'S' }],
            KeySchema: [{ AttributeName: 'pk', KeyType: 'HASH' }],
            BillingMode: 'PAY_PER_REQUEST',
          }),
        )
        .catch((e) => {
          if (e.name !== 'ResourceInUseException') throw e
        })
    server.middlewares.use(async (req, res, next) => {
      if (!req.url?.startsWith('/api/')) return next()
      try {
        await (setup ??= ensureTable())
        let body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 16384) {
            res.writeHead(413).end()
            return
          }
        }
        const response = await api(req.method ?? 'GET', req.url.split('?')[0], body)
        res.writeHead(response.statusCode, response.headers).end(response.body)
      } catch {
        setup = undefined
        res
          .writeHead(503, { 'Content-Type': 'application/json' })
          .end(JSON.stringify({ error: 'Run npm run db in another terminal.' }))
      }
    })
  }
  return { name: 'local-aws-api', configureServer: mount, configurePreviewServer: mount }
}
export default defineConfig({
  plugins: [localApi()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/.cache/**', '**/.work/**'] },
  },
  build: { target: 'es2020' },
})
