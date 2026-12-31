import { chromium } from 'playwright-core'

const base = process.env.BASE_URL ?? 'http://localhost:5178'
const edge =
  process.env.EDGE_PATH ??
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

const browser = await chromium.launch({ executablePath: edge, headless: true })
const context = await browser.newContext({ viewport: { width: 420, height: 900 } })
const a = await context.newPage()
const b = await context.newPage()
a.setDefaultTimeout(25000)
b.setDefaultTimeout(25000)

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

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
  await page.getByRole('button', { name: 'Добавить', exact: true }).last().click()
  await page.getByText(title).first().waitFor()
}

async function listen(page) {
  await page.getByRole('button', { name: 'К прослушиванию' }).click()
  await page.getByRole('button', { name: 'Закончить прослушивание' }).click()
  await page.getByPlaceholder('Например, «тепло»').waitFor()
}

async function react(page, word) {
  await page.getByPlaceholder('Например, «тепло»').fill(word)
  await page.getByRole('button', { name: 'Отправить реакцию' }).click()
}

try {
  await a.goto(base)
  await passNameGate(a, 'Хозяин оценок')
  await a.getByRole('button', { name: 'Вечер по темам' }).click()
  await a.waitForURL(/\/room\/.+\/lobby/)
  await a.getByText('Темы вечера').waitFor()

  await a.getByRole('button', { name: /Пригласить/ }).click()
  const raw = (await a.locator('div.font-mono').first().innerText()).trim()
  await a.getByRole('button', { name: 'Закрыть' }).click()
  const match =
    /\/join\/([A-Za-z0-9_-]{6,64})/.exec(raw) ??
    /startapp=r_([A-Za-z0-9_-]{6,64})/.exec(raw)
  if (!match) throw new Error(`Не нашли секрет: ${raw}`)

  await b.goto(`${base}/join/${match[1]}`)
  await passNameGate(b, 'Гость оценок')
  await b.waitForURL(/\/room\/.+\/lobby/)

  for (let index = 1; index <= 3; index += 1) {
    await addTrackInTheme(a, `Rating A${index}`)
    await addTrackInTheme(b, `Rating B${index}`)
  }
  if (await a.getByText('Тизер для остальных').count()) {
    throw new Error('В themed-форме всё ещё есть тизер')
  }

  await a.getByRole('button', { name: 'Я готов' }).click()
  await b.getByRole('button', { name: 'Я готов' }).click()
  await a.getByRole('button', { name: 'Начать вечер' }).click()
  await a.waitForURL(/\/live/)
  await b.waitForURL(/\/live/)

  await a.getByRole('button', { name: 'Начинаем' }).click()
  await a.getByRole('button', { name: 'К прослушиванию' }).waitFor()
  await wait(400)

  await listen(a)
  await react(a, 'тепло')
  await react(b, 'свет')
  await a.getByRole('button', { name: 'К оценке' }).click({ timeout: 20000 })
  await a.getByText('Насколько трек отвечает теме?').waitFor()

  const isGuideA = await a.getByText('Это ваш трек').count()
  const rater = isGuideA ? b : a
  const other = isGuideA ? a : b
  const score = '7'

  await rater.locator('button', { hasText: /^7$/ }).first().click()
  await rater.getByRole('button', { name: 'Отправить оценку' }).click()
  await other.getByRole('button', { name: 'Показать оценки' }).click({ timeout: 20000 })
  await other.getByText('Оценки темы').waitFor()

  const block = other.locator('div.border-t').filter({ hasText: 'Оценки темы' }).first()
  const text = await block.innerText()
  console.log(text.split('\n').join(' | '))
  if (!text.includes(score)) {
    throw new Error(`Ожидали оценку ${score} в блоке оценок`)
  }
  console.log('• средняя и оценка видны после раскрытия')

  await other.getByRole('button', { name: 'Дальше' }).click()
  await wait(500)
  console.log('• первый трек оценён, раскрыт и перешёл дальше')

  console.log('\nOK: оценки в тематическом вечере работают')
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