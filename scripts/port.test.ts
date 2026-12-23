import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

it.each([
  [undefined, 3000],
  ['3001', 3001],
] as const)('направляет запросы Vite к API при PORT=%s', async (port, expected) => {
  vi.stubEnv('PORT', port)
  const { apiPort } = await import('../packages/api-port')
  expect(apiPort).toBe(expected)
  const { default: config } = await import('../vite.config')
  expect(config.server?.proxy?.['/api']).toBe('http://127.0.0.1:' + expected)
})

it.each(['0', '65536', '1.5', 'abc'])('отклоняет некорректный PORT=%s', async (port) => {
  vi.stubEnv('PORT', port)
  await expect(import('../packages/api-port')).rejects.toThrow(/PORT/)
})
