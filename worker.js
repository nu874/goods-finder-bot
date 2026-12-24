const CATEGORIES = [
  {
    btn: "👕 Одежда и обувь",
    prompt: "Пользователь ищет одежду или обувь. Порекомендуй проверенные модели/бренды, подскажи, где лучше заказать в РФ (Wildberries, Ozon, Lamoda) и через зарубежные площадки с доставкой СДЭК (CDEK.Shopping, Poizon, СДЭК Forward)."
  },
  {
    btn: "📱 Электроника",
    prompt: "Пользователь ищет электронику или гаджеты. Сравни актуальные варианты, назови на что обратить внимание и где выгоднее заказать (Ozon, Яндекс Маркет, AliExpress, CDEK.Shopping)."
  },
  {
    btn: "🛠 Инструменты и дом",
    prompt: "Пользователь ищет инструменты или товары для дома. Подбери надёжные модели по соотношению цена/качество и подскажи площадки (ВсеИнструменты, Ozon, Wildberries, Яндекс Маркет)."
  },
  {
    btn: "🌍 Зарубежный выкуп (СДЭК)",
    prompt: "Объясни кратко и понятно, как сейчас заказать оригинальные товары из США, Европы, Китая или Турции с доставкой СДЭК (через витрину CDEK.Shopping или выкуп по ссылке через СДЭК Forward), какие сроки и нюансы с пошлиной."
  }
];

function buildSearchLinks(query) {
  const q = encodeURIComponent(query);
  const wb = `https://wildberries.ru{q}`;
  const oz = `https://ozon.ru{q}`;
  const ym = `https://yandex.ru{q}`;
  const lm = `https://lamoda.ru{q}`;
  const cd = `https://cdek.shopping{q}`;
  const al = `https://aliexpress.ru{q}`;
  return (
    `🛒 <b>Быстрый поиск по площадкам:</b>\n` +
    `• <a href="${wb}">Wildberries</a> | <a href="${oz}">Ozon</a> | <a href="${ym}">Яндекс Маркет</a>\n` +
    `• <a href="${lm}">Lamoda</a> | <a href="${cd}">CDEK.Shopping</a> | <a href="${al}">AliExpress</a>`
  );
}

async function searchTavily(query, apiKey) {
  if (!apiKey) return { results: [], status: "ключ Tavily не задан" };
  try {
    const endpoint = ["https://api", "tavily", "com/search"].join(".");
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query: `${query} купить цена отзывы wildberries ozon cdek shopping`,
        search_depth: "basic",
        max_results: 4
      })
    });
    if (!res.ok) return { results: [], status: `ошибка Tavily (${res.status})` };
    const data = await res.json();
    return { results: data.results || [], status: `Tavily OK (найдено: ${(data.results || []).length})` };
  } catch (e) {
    return { results: [], status: "ошибка сети Tavily" };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = ["api", "telegram", "org"].join(".");

    if (request.method === "POST" && url.pathname === "/setup") {
      const webhookUrl = `${url.origin}/`;
      const res = await fetch(`https://${host}/bot${env.BOT_TOKEN}/setWebhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: webhookUrl })
      });
      const data = await res.json();
      return new Response(JSON.stringify(data, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8" }
      });
    }

    if (request.method === "POST") {
      try {
        const update = await request.json();

        if (update.message && update.message.text) {
          const chatId = update.message.chat.id;
          const rawText = update.message.text.trim();
          const queryLower = rawText.toLowerCase();

          const keyboard = {
            keyboard: [
              [{ text: "👕 Одежда и обувь" }, { text: "📱 Электроника" }],
              [{ text: "🛠 Инструменты и дом" }, { text: "🌍 Зарубежный выкуп (СДЭК)" }]
            ],
            resize_keyboard: true
          };

          let replyText = "";

          if (queryLower === "/start" || queryLower === "привет" || queryLower === "меню") {
            replyText =
              `👋 <b>Привет! Я ваш ИИ-помощник по поиску и доставке товаров.</b>\n\n` +
              `Напишите любой запрос (например: <i>кроссовки New Balance 574</i>, <i>шуруповёрт Makita 18V</i> или <i>оригинальный парфюм из Европы СДЭКом</i>) — я подберу варианты через интернет, подскажу цены и дам прямые ссылки на маркетплейсы и зарубежный выкуп.`;
          } else {
            await fetch(`https://${host}/bot${env.BOT_TOKEN}/sendChatAction`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: chatId, action: "typing" })
            });

            const catMatch = CATEGORIES.find((c) => c.btn === rawText);
            const searchQuery = catMatch ? `${rawText} популярные товары заказ доставка СДЭК` : rawText;

            const tavily = await searchTavily(searchQuery, env.TAVILY_API_KEY);
            const webContext = tavily.results
              .map((r, i) => `${i + 1}. ${r.title}: ${r.content} (${r.url})`)
              .join("\n");

            let aiAnswer = "";
            if (env.AI) {
              try {
                const systemPrompt =
                  `Ты — эксперт по выгодному шопингу в РФ и заказу товаров из-за рубежа с доставкой СДЭК. ` +
                  `Отвечай чётко, по делу, на русском языке, без лишней воды. Используй только простой текст и списки с тире (не используй символы < > и сложную разметку). ` +
                  `Учитывай российские маркетплейсы (Wildberries, Ozon, Яндекс Маркет, Lamoda, ВсеИнструменты) и зарубежные площадки с доставкой СДЭК (CDEK.Shopping, Poizon, СДЭК Forward).`;

                const userPrompt = catMatch
                  ? `${catMatch.prompt}\n\nСвежие данные из поиска:\n${webContext}`
                  : `Запрос покупателя: "${rawText}".\nПодбери конкретные рекомендации, примерный порядок цен, на что обратить внимание и где лучше заказать (в РФ или из-за рубежа через СДЭК).\n\nСвежие данные из поиска:\n${webContext}`;

                const aiRes = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
                  messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt }
                  ],
                  max_tokens: 900
                });
                aiAnswer = (aiRes.response || "").replace(/</g, "«").replace(/>/g, "»");
              } catch (e) {
                aiAnswer = "Не удалось получить развёрнутый ответ от ИИ, но ссылки на актуальные предложения собраны ниже.";
              }
            } else {
              aiAnswer = "ИИ-модуль Cloudflare (AI) ещё не привязан в настройках Worker, но поиск по площадкам уже работает.";
            }

            const sourcesBlock =
              tavily.results.length > 0
                ? `\n\n🌐 <b>Найдено в сети:</b>\n` +
                  tavily.results
                    .slice(0, 3)
                    .map((r) => `• <a href="${r.url}">${r.title.slice(0, 55)}...</a>`)
                    .join("\n")
                : "";

            replyText =
              `${aiAnswer}\n\n` +
              `🔎 <i>Статус поиска: ${tavily.status}</i>` +
              `${sourcesBlock}\n\n` +
              `${catMatch ? "" : buildSearchLinks(rawText)}`;
          }

          await fetch(`https://${host}/bot${env.BOT_TOKEN}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              text: replyText.slice(0, 4000),
              parse_mode: "HTML",
              disable_web_page_preview: true,
              reply_markup: keyboard
            })
          });
        }
      } catch (e) {
        console.error(e);
      }
      return new Response("OK", { status: 200 });
    }

    const html = `<!DOCTYPE html>
<html lang="ru">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="font-family: sans-serif; padding: 20px; max-width: 500px; margin: auto;">
  <h2>Бот поиска и доставки товаров готов!</h2>
  <button id="btn" style="padding: 15px 20px; font-size: 16px; background: #0088cc; color: white; border: none; border-radius: 8px; cursor: pointer;">Подключить Telegram</button>
  <pre id="out" style="margin-top: 20px; background: #f4f4f4; padding: 10px; border-radius: 6px; white-space: pre-wrap;"></pre>
  <script>
    document.getElementById('btn').onclick = async () => {
      document.getElementById('out').textContent = 'Подключаю...';
      const r = await fetch('/setup', { method: 'POST' });
      document.getElementById('out').textContent = await r.text();
    };
  </script>
</body>
</html>`;

    return new Response(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" }
    });
  }
};
