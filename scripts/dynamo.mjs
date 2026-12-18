import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { spawn } from 'node:child_process'
import { unzipSync } from 'fflate'

const dir = resolve('.cache/dynamodb')
const url = 'https://d1ni2b6xgvw0s0.cloudfront.net/v3.x/dynamodb_local_latest.zip'
if (!existsSync(resolve(dir, 'DynamoDBLocal.jar'))) {
  console.log('Downloading DynamoDB Local v3 from AWS…')
  const [zip, hash] = await Promise.all([fetch(url), fetch(url + '.sha256')])
  if (!zip.ok || !hash.ok) throw new Error('Cannot fetch DynamoDB Local from AWS')
  const archive = new Uint8Array(await zip.arrayBuffer())
  if (createHash('sha256').update(archive).digest('hex') !== (await hash.text()).trim().split(/\s+/)[0])
    throw new Error('DynamoDB checksum mismatch')
  const files = unzipSync(archive)
  for (const name of Object.keys(files).sort(
    (a, b) => Number(a === 'DynamoDBLocal.jar') - Number(b === 'DynamoDBLocal.jar'),
  )) {
    const path = resolve(dir, name)
    if (name.endsWith('/')) continue
    if (!path.startsWith(dir + sep)) throw new Error('Invalid zip path')
    mkdirSync(resolve(path, '..'), { recursive: true })
    writeFileSync(path, files[name])
  }
}
if (!process.argv.includes('--download-only')) {
  const child = spawn(
    'java',
    [
      '-Djava.library.path=./DynamoDBLocal_lib',
      '-jar',
      'DynamoDBLocal.jar',
      '-sharedDb',
      '-disableTelemetry',
      '-port',
      '8799',
    ],
    { cwd: dir, stdio: 'inherit' },
  )
  child.on('exit', (code) => (process.exitCode = code ?? 1))
  child.on('error', (e) => {
    console.error('DynamoDB Local needs Java 17 or newer.', e.message)
    process.exitCode = 1
  })
}
