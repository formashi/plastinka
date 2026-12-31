import { chromium } from 'playwright-core'

const base = process.env.BASE_URL ?? 'https://plastinka-app.pages.dev'
const edge =
  process.env.EDGE_PATH ??
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

const browser = await chromium.launch({ executablePath: edge, headless: true })
const ctxA = await browser.newContext({ viewport: { width: 420, height: 900 } })
const ctxB = await browser.newContext({ viewport: { width: 420, height: 900 } })
const a = await ctxA.newPage()
const b = await ctxB.newPage()
a.setDefaultTimeout(25000)
b.setDefaultTimeout(25000)

async function passNameGate(page, name) {
  await page.getByPlaceholder('Ваше имя').fill(name)
  await page.getByRole('button', { name: 'Продолжить' }).click()
}

try {
  await a.goto(base)
  await passNameGate(a, 'Хозяин ссылки')
  await a.getByRole('button', { name: 'Вечер историй' }).click()
  await a.waitForURL(/\/room\/.+\/lobby/)

  await a.getByRole('button', { name: /Пригласить/ }).click()
  const raw = (await a.locator('div.font-mono').first().innerText()).trim()
  await a.getByRole('button', { name: 'Закрыть' }).click()
  console.log(`• приглашение: ${raw}`)
  if (!/^https:\/\/t\.me\/[^/]+\/[^/?]+\?startapp=r_/.test(raw)) {
    throw new Error('Ожидалась t.me-ссылка с short name и startapp')
  }

  const match = /\/join\/([A-Za-z0-9_-]{6,64})/.exec(raw) ?? /startapp=r_([A-Za-z0-9_-]{6,64})/.exec(raw)
  if (!match) throw new Error(`Не нашли секрет в приглашении: ${raw}`)
  const secret = match[1]
  console.log(`• секрет из приглашения: ${secret}`)

  const startUrl = new URL(`/?startapp=r_${secret}`, base).toString()
  await b.goto(startUrl)
  await passNameGate(b, 'Гость по ссылке')
  await b.getByText('Участники').waitFor({ timeout: 30000 })
  await b.waitForURL(/\/room\/.+\/lobby/, { timeout: 30000 })
  await b.getByText('создатель комнаты').first().waitFor()
  await b.getByText('гость').first().waitFor()
  console.log('\nOK: startapp открыл приложение и сразу ввёл в комнату')
} catch (error) {
  console.error('\nFAIL:', error.message)
  for (const [name, page] of [
    ['A', a],
    ['B', b],
  ]) {
    console.error(`\n--- ${name} ${page.url()} ---`)
    try {
      console.error((await page.locator('body').innerText()).slice(0, 1200))
    } catch {
      // ignore
    }
  }
  process.exitCode = 1
} finally {
  await browser.close()
}
