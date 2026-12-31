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
a.setDefaultTimeout(30000)
b.setDefaultTimeout(30000)

async function passNameGate(page, name) {
  await page.getByPlaceholder('Ваше имя').fill(name)
  await page.getByRole('button', { name: 'Продолжить' }).click()
}

async function addTrackInTheme(page, title) {
  await page.getByRole('button', { name: 'Добавить трек в тему' }).first().click()
  await page.getByPlaceholder('Например, Nightcall').fill(title)
  await page.getByPlaceholder('Kavinsky').fill('Theme Artist')
  await page
    .getByPlaceholder('https://open.spotify.com/track/…')
    .fill('https://open.spotify.com/track/themed')
  await page.getByPlaceholder('Ночная дорога, которая никуда не ведёт').fill('Тизер темы')
  await page
    .getByPlaceholder('Слушал его в тот год, когда мы познакомились…')
    .fill('История под тему')
  await page.getByPlaceholder('Что ты слышишь в этом треке?').fill('Вопрос?')
  await page.getByRole('button', { name: 'Добавить', exact: true }).last().click()
  await page.getByText(title).first().waitFor()
}

try {
  await a.goto(base)
  await passNameGate(a, 'Хозяин тем')
  await a.getByRole('button', { name: 'Вечер по темам' }).click()
  await a.waitForURL(/\/room\/.+\/lobby/)
  await a.getByText('Темы вечера').waitFor()

  const themeButtons = a.getByRole('button', { name: 'Добавить трек в тему' })
  const themeCount = await themeButtons.count()
  console.log(`• тем в лобби: ${themeCount}`)
  if (themeCount !== 3) throw new Error('Ожидалось три темы')

  await a.getByRole('button', { name: /Пригласить/ }).click()
  const raw = (await a.locator('div.font-mono').first().innerText()).trim()
  await a.getByRole('button', { name: 'Закрыть' }).click()
  const match =
    /\/join\/([A-Za-z0-9_-]{6,64})/.exec(raw) ??
    /startapp=r_([A-Za-z0-9_-]{6,64})/.exec(raw)
  if (!match) throw new Error(`Не нашли секрет в приглашении: ${raw}`)
  const secret = match[1]

  await b.goto(`${base}/join/${secret}`)
  await passNameGate(b, 'Гость тем')
  await b.waitForURL(/\/room\/.+\/lobby/)
  await b.getByText('Темы вечера').waitFor()

  for (let index = 1; index <= 3; index += 1) {
    await addTrackInTheme(a, `Prod Theme A${index}`)
    await addTrackInTheme(b, `Prod Theme B${index}`)
  }
  console.log('• по три трека в темах добавлены')

  await a.getByRole('button', { name: 'Я готов' }).click()
  await b.getByRole('button', { name: 'Я готов' }).click()
  await a.getByRole('button', { name: 'Начать вечер' }).click({ timeout: 30000 })
  await a.waitForURL(/\/live/)
  await b.waitForURL(/\/live/)
  await a.getByText('Темы вечера').first().waitFor()
  console.log('• старт тематического вечера на проде')

  await a.getByRole('button', { name: 'Начинаем' }).click()
  await a.getByText('Раунд 1 из 3').first().waitFor()
  console.log('• первый раунд начался')

  console.log('\nOK: тематический вечер на Supabase/проде работает')
} catch (error) {
  console.error('\nFAIL:', error.message)
  for (const [name, page] of [
    ['A', a],
    ['B', b],
  ]) {
    console.error(`\n--- ${name} ${page.url()} ---`)
    try {
      console.error((await page.locator('body').innerText()).slice(0, 1500))
    } catch {
      // ignore
    }
  }
  process.exitCode = 1
} finally {
  await browser.close()
}
