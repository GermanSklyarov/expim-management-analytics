export const apiPort = Number(process.env.PORT || 3000)

if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) {
  throw new Error('PORT должен быть целым числом от 1 до 65535')
}
