const CATEGORIES = [
  {
    btn: "👕 Одежда и обувь",
    query: "кроссовки куртки брендовая одежда купить цена wildberries ozon lamoda cdek shopping"
  },
  {
    btn: "📱 Электроника",
    query: "смартфоны наушники гаджеты купить цена ozon яндекс маркет cdek shopping"
  },
  {
    btn: "🛠 Инструменты и дом",
    query: "аккумуляторный инструмент шуруповерт купить цена всеинструменты ozon wildberries"
  },
  {
    btn: "🌍 Зарубежный выкуп (СДЭК)",
    query: "заказ товаров из за рубежа доставка СДЭК cdek shopping poizon условия цены"
  }
];

function buildSearchLinks(query) {
  const q = encodeURIComponent(query);
  const wb = ["https://www", "wildberries", "ru/catalog/0/search.aspx?sort=priceup&search="].join(".") + q;
  const oz = ["https://www", "ozon", "ru/search/?sorting=price&text="].join(".") + q;
  const ym = ["https://market", "yandex", "ru/search?how=aprice&text="].join(".") + q;
  const lm = ["https://www", "lamoda", "ru/catalogsearch/result/?sort=price_asc&q="].join(".") + q;
  const cd = ["https://cdek", "shopping/search?q="].join(".") + q;
  const vi = ["https://www", "vseinstrumenti", "ru/search/?orderby=price&what="].join(".") + q;
  return (
    `🛒 <b>Открыть поиск (сортировка: сначала дешевле):</b>\n` +
    `• <a href="${wb}">Wildberries</a> | <a href="${oz}">Ozon</a> | <a href="${ym}">Яндекс Маркет</a>\n` +
    `• <a href="${lm}">Lamoda</a> | <a href="${cd}">CDEK.Shopping</a> | <a href="${vi}">ВсеИнструменты</a>`
  );
}

async function searchTavily(query, apiKey) {
  if (!apiKey) return { results: [], answer: "", status: "ключ Tavily не задан" };
  try {
    const endpoint = ["https://api", "tavily", "com/search"].join(".");
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query: `${query} цена в рублях купить наличие wildberries ozon cdek shopping`,
        search_depth: "advanced",
        max_results: 8,
        include_answer: true
      })
    });
    if (!res.ok) return { results: [], answer: "", status: `ошибка Tavily (${res.status})` };
    const data = await res.json();
    return {
      results: data.results || [],
      answer: data.answer || "",
      status: `Tavily Deep OK (проверено источников: ${(data.results || []).length})`
    };
  } catch (e) {
    return { results: [], answer: "", status: "ошибка сети Tavily" };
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
              `🛍 <b>Поисковик товаров и цен (РФ + Зарубеж СДЭК)</b>\n\n` +
              `Напишите точное название товара (например: <i>кроссовки New Balance 574</i>, <i>шуруповёрт Makita 18V</i> или <i>iPhone 16 128GB</i>).\n\n` +
              `Я просканирую цены в сети, покажу конкретные варианты и дам прямые ссылки с сортировкой <b>«сначала дешевле»</b>.`;
          } else {
            await fetch(`https://${host}/bot${env.BOT_TOKEN}/sendChatAction`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: chatId, action: "typing" })
            });

            const catMatch = CATEGORIES.find((c) => c.btn === rawText);
            const searchQuery = catMatch ? catMatch.query : rawText;

            const tavily = await searchTavily(searchQuery, env.TAVILY_API_KEY);
            const webContext = tavily.results
              .map((r, i) => `[${i + 1}] Заголовок: ${r.title}\nТекст: ${r.content}\nСсылка: ${r.url}`)
              .join("\n\n");

            let aiAnswer = "";
            if (env.AI) {
              try {
                const systemPrompt =
                  `Ты — поисковый робот-витрина товаров. ЗАПРЕЩЕНО писать длинные вступления, общие советы и воду. ` +
                  `Выдай СТРОГО компактный список (от 3 до 5 пунктов) на основе найденных данных из интернета в формате:\n` +
                  `1. Название товара / модели — Цена (если найдена в тексте, иначе "цена по ссылке") — Магазин (WB, Ozon, CDEK.Shopping и т.д.)\n` +
                  `В конце добавь 1 короткую строку: где сейчас дешевле всего (в РФ или под заказ СДЭКом из-за рубежа). ` +
                  `Не используй символы < и >.`;

                const userPrompt =
                  `Запрос: "${rawText}".\n` +
                  `Краткая сводка поиска: ${tavily.answer}\n\n` +
                  `Найденные страницы:\n${webContext}`;

                const aiRes = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
                  messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt }
                  ],
                  max_tokens: 650
                });
                aiAnswer = (aiRes.response || "").replace(/</g, "«").replace(/>/g, "»");
              } catch (e) {
                aiAnswer = "Не удалось обработать список через ИИ, прямые ссылки на карточки ниже.";
              }
            } else {
              aiAnswer = "Модуль ИИ (AI) не подключен.";
            }

            const sourcesBlock =
              tavily.results.length > 0
                ? `\n\n🔗 <b>Прямые ссылки на найденные карточки и разделы:</b>\n` +
                  tavily.results
                    .slice(0, 5)
                    .map((r, idx) => `${idx + 1}. <a href="${r.url}">${r.title.slice(0, 60)}</a>`)
                    .join("\n")
                : "";

            replyText =
              `📦 <b>Результаты по запросу «${rawText}»:</b>\n\n` +
              `${aiAnswer}` +
              `${sourcesBlock}\n\n` +
              `${catMatch ? "" : buildSearchLinks(rawText)}\n\n` +
              `🔎 <i>${tavily.status}</i>`;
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
