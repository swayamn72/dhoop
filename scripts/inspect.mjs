// Read an actual seven-day plan and its day's computed windows from DynamoDB Local.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb'

const id = process.argv[2]
if (!id || !/^[\w-]{12}$/.test(id)) throw new Error('Pass the id after ?plan= in your local share URL.')
const endpoint = 'http://127.0.0.1:8799'
const client = DynamoDBDocumentClient.from(
  new DynamoDBClient({
    endpoint,
    region: 'local',
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  }),
)
async function read(pk) {
  const { Item } = await client.send(
    new GetCommand({
      TableName: 'DhoopLocal',
      Key: { pk },
      ConsistentRead: true,
    }),
  )
  if (!Item || Item.expiresAt * 1000 <= Date.now()) throw new Error('Local item missing or expired')
  return { data: JSON.parse(Item.data), expiresAt: Item.expiresAt }
}
const { data: plan, expiresAt } = await read('plan#' + id)
const { data: day } = await read('day#map-v1#' + plan.date)
console.log('AWS SDK for JavaScript   /   DynamoDB Local')
console.log('Table        DhoopLocal')
console.log('Endpoint     ' + endpoint)
console.log('GetItem      day#map-v1#' + plan.date)
console.log('Forecast     ' + Object.keys(day.spots).length + ' campus spots')
console.log('GetItem      plan#' + id)
console.log('Plan         ' + JSON.stringify(plan))
console.log('Expires      ' + new Date(expiresAt * 1000).toISOString())
client.destroy()
