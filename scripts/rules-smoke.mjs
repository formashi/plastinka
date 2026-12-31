import { chromium } from 'playwright-core'

const base = process.env.BASE_URL ?? 'http://localhost:5178'
const edge =
  process.env.EDGE_PATH ??
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

const browser = await chromium.launch({ executablePath: edge, headless: true })
const context = await browser.newContext({ viewport: { width: 390, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(25000)

try {
  await page.goto(`${base}/rules`)
  await page.getByPlaceholder('Ваше имя').fill('Правила')
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.goto(`${base}/rules`)
  await page.getByRole('heading', { name: 'Вечер, в котором слышно друг друга' }).waitFor()
  await page.getByText('Одно слово, а не оценка', { exact: true }).waitFor()
  console.log('• классические правила')

  await page.getByRole('button', { name: /По темам/ }).first().click()
  await page.waitForURL(/mode=themed/)
  await page.getByRole('heading', { name: 'Вечер по темам' }).waitFor()
  await page.getByText('Названия не прячем', { exact: true }).waitFor()
  await page.getByText('Свой трек не оценивают', { exact: true }).waitFor()
  const hiddenClaims = await page.getByText('Без названий до оценки').count()
  if (hiddenClaims !== 0) throw new Error('Остался текст про скрытие названий')
  console.log('• правила тематического режима')

  await page.getByRole('button', { name: 'Понятно' }).click()
  await page.waitForURL((url) => url.pathname === '/')
  console.log('\nOK: правила переключаются по режиму')
} catch (error) {
  console.error('\nFAIL:', error.message)
  try {
    console.error((await page.locator('body').innerText()).slice(0, 1200))
  } catch {
    // ignore
  }
  process.exitCode = 1
} finally {
  await browser.close()
}
