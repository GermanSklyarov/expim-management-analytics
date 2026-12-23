import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { apiPort } from '../../packages/api-port'
import { createApp } from './app'

const path = process.env.DB_PATH || 'data/expim.sqlite'
mkdirSync(dirname(path), { recursive: true })
const app = createApp(path)
const url = await app.listen({ host: '127.0.0.1', port: apiPort })
console.log('EXPIM API', url)
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void app.close())
