import { chromium } from 'playwright-core'

const base = process.env.BASE_URL ?? 'http://localhost:5174'
const edge =
  process.env.EDGE_PATH ??
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

function step(message) {
  console.log(`• ${message}`)
}

const browser = await chromium.launch({ executablePath: edge, headless: true })
const ctxA = await browser.newContext({ viewport: { width: 420, height: 900 } })
const ctxB = await browser.newContext({ viewport: { width: 420, height: 900 } })
const a = await ctxA.newPage()
const b = await ctxB.newPage()
a.setDefaultTimeout(25000)
b.setDefaultTimeout(25000)

const titleA = 'Supabase Track A1'
const titleB = 'Supabase Track B1'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function joinUrlFromInvite(raw, baseUrl) {
  const match = /startapp=r_([A-Za-z0-9_-]+)/.exec(raw)
  return match ? `${baseUrl}/join/${match[1]}` : raw
}

async function passNameGate(page, name) {
  await page.getByPlaceholder('Ваше имя').fill(name)
  await page.getByRole('button', { name: 'Продолжить' }).click()
}

async function addTrack(page, title, teaser) {
  if (await page.getByPlaceholder('Например, Nightcall').count()) {
    await page.getByRole('button', { name: 'Отмена' }).click()
    await page.getByPlaceholder('Например, Nightcall').waitFor({ state: 'detached' })
  }
  await page.getByRole('button', { name: 'Добавить' }).first().click()
  await page.getByPlaceholder('Например, Nightcall').fill(title)
  await page.getByPlaceholder('Kavinsky').fill('Supabase Artist')
  await page
    .getByPlaceholder('https://open.spotify.com/track/…')
    .fill('https://open.spotify.com/track/supabase')
  await page.getByPlaceholder('Ночная дорога, которая никуда не ведёт').fill(teaser)
  await page
    .getByPlaceholder('Слушал его в тот год, когда мы познакомились…')
    .fill('История для Supabase')
  await page.getByPlaceholder('Что ты слышишь в этом треке?').fill('Вопрос?')
  await page.getByRole('button', { name: 'Добавить', exact: true }).last().click()
  await page.getByText(title).first().waitFor()
}

async function startListening(page) {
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
  await passNameGate(a, 'Хозяин Supabase')
  await a.locator('[data-avatar]').first().waitFor()
  const homeVariant = await a.locator('[data-avatar]').first().getAttribute('data-variant')
  await a.getByRole('button', { name: 'Вечер историй' }).click()
  await a.waitForURL(/\/room\/.+\/lobby/)
  step('комната создана')

  await a.getByRole('button', { name: /Пригласить/ }).click()
  const rawInvite = (await a.locator('div.font-mono').first().innerText()).trim()
  await a.getByRole('button', { name: 'Закрыть' }).click()
  const invite = joinUrlFromInvite(rawInvite, base)
  step(`инвайт: ${rawInvite}`)

  await b.goto(invite)
  await passNameGate(b, 'Гость Supabase')
  await b.waitForURL(/\/room\/.+\/lobby/)
  await b.getByText('Участники').waitFor()
  await a.getByText('создатель комнаты').first().waitFor()
  await a.getByText('гость').first().waitFor()
  const avatarCount = await a.locator('[data-avatar]').count()
  if (avatarCount < 2) throw new Error('В лобби не отрисовались аватарки')
  const myRow = a.locator('li').filter({ hasText: 'Ты' }).first()
  const lobbyVariant = await myRow.locator('[data-avatar]').first().getAttribute('data-variant')
  if (homeVariant !== lobbyVariant) throw new Error('Аватарка изменилась между экранами')
  step('второй участник вошёл через Supabase; роли и аватарки показаны')

  for (const suffix of ['A1', 'A2', 'A3']) {
    await addTrack(a, 'Supabase Track ' + suffix, 'Тизер ' + suffix)
  }
  for (const suffix of ['B1', 'B2', 'B3']) {
    await addTrack(b, 'Supabase Track ' + suffix, 'Тизер ' + suffix)
  }
  step('треки добавлены')

  await a.getByRole('button', { name: 'Я готов' }).click()
  await b.getByRole('button', { name: 'Я готов' }).click()
  await a.getByRole('button', { name: 'Начать вечер' }).click()
  await a.waitForURL(/\/live/)
  await b.waitForURL(/\/live/)
  step('вечер начался')

  await a.getByRole('button', { name: 'Начинаем' }).click()
  await a.getByRole('button', { name: 'К прослушиванию' }).waitFor()
  await wait(700)
  step('фаза заявки')

  await startListening(a)
  await b.getByPlaceholder('Например, «тепло»').waitFor()
  await react(a, 'тепло')
  await react(b, 'свет')
  await a.getByRole('button', { name: 'Показать реакции' }).click({ timeout: 25000 })
  await a.getByRole('button', { name: 'Дальше' }).waitFor()
  step('первый трек раскрыт')

  await wait(500)
  await a.getByRole('button', { name: 'Дальше' }).click()
  await wait(500)
  const noteText = 'Заметка из Supabase-теста'
  await a.getByPlaceholder('Пара мыслей, которые не хочется потерять…').fill(noteText)
  await a.getByText('Сохранено').first().waitFor()
  await a.getByRole('button', { name: 'Дальше' }).click()
  await a.getByRole('button', { name: 'К прослушиванию' }).waitFor()
  await wait(600)
  step('вопрос первого трека пройден')

  await startListening(a)
  await b.getByPlaceholder('Например, «тепло»').waitFor()
  await react(a, 'ещё')
  await react(b, 'дальше')
  await a.getByRole('button', { name: 'Показать реакции' }).click({ timeout: 25000 })
  await a.getByRole('button', { name: 'Дальше' }).waitFor()
  await wait(500)
  await a.getByRole('button', { name: 'Дальше' }).click()
  await wait(500)
  await a.getByRole('button', { name: 'Дальше' }).click()
  step('второй трек пройден')

  await a.getByText('Финал').first().waitFor()
  await wait(600)
  const closingText = 'Строка из Supabase-теста'
  await a.getByPlaceholder('Что осталось после этого вечера?').fill(closingText)
  await a.getByText('Сохранено').first().waitFor()
  await a.getByRole('button', { name: new RegExp(titleA) }).click()
  await a.getByRole('button', { name: 'Завершить вечер' }).click()
  await a.waitForURL(/\/archive\/.+/)
  await a.getByText(titleA).first().waitFor()
  await a.getByText(titleB).first().waitFor()
  await a.getByText(noteText).first().waitFor()
  await a.getByText('трек вечера').first().waitFor()
  await a.getByText(closingText).first().waitFor()
  step('архив Supabase и строка на память на месте')

  console.log('\nOK: UI-сценарий на Supabase прошёл полностью')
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