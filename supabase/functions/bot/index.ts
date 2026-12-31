import { Bot, webhookCallback } from 'npm:grammy@1.30.0'

const token = Deno.env.get('BOT_TOKEN')
const appUrl = Deno.env.get('APP_URL')
const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET') ?? ''

if (!token) throw new Error('BOT_TOKEN is not set')
if (!appUrl) throw new Error('APP_URL is not set')

const bot = new Bot(token)

const keyboard = {
  inline_keyboard: [
    [
      {
        text: 'Открыть Пластинку',
        web_app: { url: appUrl },
      },
    ],
  ],
}

bot.command('start', async (ctx) => {
  await ctx.reply(
    [
      'Пластинка — вечер-разбор треков для тех, кто далеко.',
      '',
      'Будьте на связи в удобном приложении, откройте «Пластинку» и слушайте вместе:',
      'лобби с треками, тайминги, секретные реакции и архив вечеров.',
    ].join('\n'),
    { reply_markup: keyboard },
  )
})

bot.command('help', async (ctx) => {
  await ctx.reply(
    [
      'Как это работает:',
      '1. Создайте комнату и отправьте ссылку-приглашение.',
      '2. Добавьте три трека с историей.',
      '3. Отметьте готовность и начните вечер.',
      '4. Слушайте, отвечайте и выбирайте трек вечера.',
    ].join('\n'),
    { reply_markup: keyboard },
  )
})

bot.catch((error) => {
  console.error('bot error', error)
})

try {
  await bot.api.setChatMenuButton({
    menu_button: {
      type: 'web_app',
      text: 'Пластинка',
      web_app: { url: appUrl },
    },
  })
} catch (error) {
  console.error('menu button', error)
}

const handleUpdate = webhookCallback(bot, 'std/http', {
  secretToken: webhookSecret || undefined,
})

Deno.serve(async (req) => {
  if (webhookSecret) {
    const incoming = req.headers.get('x-telegram-bot-api-secret-token')
    if (incoming !== webhookSecret) {
      return new Response('forbidden', { status: 403 })
    }
  }
  return await handleUpdate(req)
})
