import { chromium } from 'playwright-core'

const base = process.env.BASE_URL ?? 'http://localhost:5174'
const edge =
  process.env.EDGE_PATH ??
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const spotify = 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT'

const browser = await chromium.launch({ executablePath: edge, headless: true })
const context = await browser.newContext({ viewport: { width: 420, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(25000)

try {
  await page.goto(base)
  await page.getByPlaceholder('Ваше имя').fill('Тест')
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.getByRole('button', { name: 'Вечер историй' }).click()
  await page.waitForURL(/\/room\/.+\/lobby/)
  await page.getByRole('button', { name: 'Добавить' }).first().click()

  await page.getByPlaceholder('https://open.spotify.com/track/…').click()
  await page.evaluate((value) => {
    const input = document.querySelector(
      'input[placeholder="https://open.spotify.com/track/…"]',
    )
    if (!input) throw new Error('URL input not found')
    const data = new DataTransfer()
    data.setData('text/plain', value)
    input.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    )
  }, spotify)

  await page.waitForFunction(() => {
    const input = document.querySelector('input[placeholder="Например, Nightcall"]')
    return input instanceof HTMLInputElement && input.value.length > 0
  })

  const title = await page.getByPlaceholder('Например, Nightcall').inputValue()
  const artist = await page.getByPlaceholder('Kavinsky').inputValue()
  await page.getByText('Название и исполнитель подставлены из Spotify.').waitFor()

  console.log(`• название: ${title}`)
  console.log(`• исполнитель: ${artist}`)

  if (title !== 'Never Gonna Give You Up' || artist !== 'Rick Astley') {
    throw new Error('Не совпали ожидаемые название/исполнитель')
  }

  console.log('\nOK: Spotify-ссылка подставила название и исполнителя')
} catch (error) {
  console.error('\nFAIL:', error.message)
  console.error((await page.locator('body').innerText()).slice(0, 1200))
  await page.screenshot({ path: 'smoke-spotify.png', fullPage: true }).catch(() => {})
  process.exitCode = 1
} finally {
  await browser.close()
}
