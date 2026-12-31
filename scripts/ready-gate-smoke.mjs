import { chromium } from 'playwright-core'

const base = process.env.BASE_URL ?? 'http://localhost:5178'
const edge =
  process.env.EDGE_PATH ??
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

const browser = await chromium.launch({ executablePath: edge, headless: true })
const context = await browser.newContext({ viewport: { width: 400, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(20000)

try {
  await page.goto(base)
  await page.getByPlaceholder('Ваше имя').fill('Готовность')
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.getByRole('button', { name: 'Вечер историй' }).click()
  await page.waitForURL(/\/room\/.+\/lobby/)

  const ready = page.getByRole('button', { name: 'Я готов' })
  const disabled = await ready.getAttribute('aria-disabled')
  if (disabled !== 'true') throw new Error('«Я готов» не помечена как заблокированная')
  console.log('• без треков: «Я готов» заблокирована')

  await ready.dispatchEvent('click')
  await page.getByText(/До готовности добавьте ещё 3 трека/).waitFor()
  console.log('• всплывает уведомление про нехватку треков')

  console.log('\nOK: готовность блокируется до полного набора треков')
} catch (error) {
  console.error('\nFAIL:', error.message)
  try {
    console.error((await page.locator('body').innerText()).slice(0, 900))
  } catch {
    // ignore
  }
  process.exitCode = 1
} finally {
  await browser.close()
}
