const CATEGORIES = [
  { btn: "👕 Одежда и обувь", query: "модная одежда обувь кроссовки куртки купить цена 2026 wildberries ozon lamoda cdek shopping" },
  { btn: "📱 Электроника", query: "смартфоны наушники гаджеты купить цена 2026 ozon яндекс маркет cdek shopping" },
  { btn: "🛠 Инструменты и дом", query: "аккумуляторный инструмент шуруповерт купить цена 2026 всеинструменты ozon wildberries" },
  { btn: "🌍 Зарубежный выкуп (СДЭК)", query: "заказ товаров из за рубежа доставка СДЭК 2026 cdek shopping poizon условия тарифы" }
];

function buildSearchLinks(query) {
  const q = encodeURIComponent(query);
  const wb = ["https://www", "wildberries", "ru/catalog/0/search.aspx?sort=priceup&search="].join(".") + q;
  const oz = ["https://www", "ozon", "ru/search/?sorting=price&text="].join(".") + q;
  const ym = ["https://market", "yandex", "ru/search?how=aprice&text="].join(".") + q;
  const lm = ["https://www", "lamoda", "ru/catalogsearch/result/?sort=price_asc&q="].join(".") + q;
  const cd = ["https://cdek", "shopping/search?q="].join(".") + q;
  const vi = ["https://www", "vseinstrumenti", "ru/search/?orderby=price&what="].join(".") + q;
  return `🛒 <b>Открыть поиск (сначала дешевле):</b>\n• <a href="${wb}">Wildberries</a> | <a href="${oz}">Ozon</a> | <a href="${ym}">Яндекс Маркет</a>\n• <a href="${lm}">Lamoda</a> | <a href="${cd}">CDEK.Shopping</a> | <a href="${vi}">ВсеИнструменты</a>`;
}

async function recognizePhoto(photoArray, botToken, aiBinding, userCaption) {
  if (!aiBinding || !photoArray || !photoArray.length) return null;
  try {
    const fileId = photoArray[photoArray.length - 1].file_id;
    const tgHost = ["api", "telegram", "org"].join(".");
    const info = await (await fetch(`https://${tgHost}/bot${botToken}/getFile?file_id=${fileId}`)).json();
    if (!info.ok) return null;
    const imgBuf = await (await fetch(`https://${tgHost}/file/bot${botToken}/${info.result.file_path}`)).arrayBuffer();
    const prompt = `Посмотри на главное изделие/товар на фото (игнорируй кнопки телефона и рамки). Опиши его в 1 короткой строке на русском как поисковый запрос для магазина (тип, пол, цвет, узор/материал, фасон). ${userCaption ? `Пожелание: ${userCaption}.` : ""} Выдай ТОЛЬКО сам запрос.`;
    const res = await aiBinding.run("@cf/meta/llama-3.2-11b-vision-instruct", { image: [...new Uint8Array(imgBuf)], prompt, max_tokens: 120 });
    return (res.response || "").trim().replace(/["«»]/g, "");
  } catch (e) { return null; }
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
        query: `${query} купить цена в рублях 2026 wildberries ozon lamoda cdek shopping`,
        search_depth: "advanced",
        max_results: 8,
        include_answer: true,
        exclude_domains: ["wildberries.kz", "wildberries.by", "wildberries.il", "wildberries.am"]
      })
    });
    if (!res.ok) return { results: [], answer: "", status: `ошибка Tavily (${res.status})` };
    const data = await res.json();
    return { results: data.results || [], answer: data.answer || "", status: `Tavily Deep 2026 OK (источников: ${(data.results || []).length})` };
  } catch (e) { return { results: [], answer: "", status: "ошибка сети Tavily" }; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = ["api", "telegram", "org"].join(".");
    if (request.method === "POST" && url.pathname === "/setup") {
      const res = await fetch(`https://${host}/bot${env.BOT_TOKEN}/setWebhook`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: `${url.origin}/` })
      });
      return new Response(JSON.stringify(await res.json(), null, 2), { headers: { "Content-Type": "application/json; charset=utf-8" } });
    }
    if (request.method === "POST") {
      try {
        const msg = (await request.json()).message;
        if (msg && (msg.text || msg.photo)) {
          const chatId = msg.chat.id;
          const rawText = (msg.text || msg.caption || "").trim();
          const keyboard = { keyboard: [[{ text: "👕 Одежда и обувь" }, { text: "📱 Электроника" }], [{ text: "🛠 Инструменты и дом" }, { text: "🌍 Зарубежный выкуп (СДЭК)" }]], resize_keyboard: true };
          let replyText = "";
          if (!msg.photo && ["/start", "привет", "меню"].includes(rawText.toLowerCase())) {
            replyText = `🛍 <b>Умный поисковик товаров и цен (по тексту и по фото!)</b>\n\n• <b>Отправьте фото или скриншот</b> любой вещи — я распознаю её и найду, где купить.\n• <b>Или напишите название</b> — дам описание, характеристики, цены в рублях и ссылки.`;
          } else {
            await fetch(`https://${host}/bot${env.BOT_TOKEN}/sendChatAction`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, action: "typing" }) });
            let effectiveQuery = rawText;
            let photoNote = "";
            if (msg.photo) {
              const recognized = await recognizePhoto(msg.photo, env.BOT_TOKEN, env.AI, rawText);
              effectiveQuery = recognized || rawText || "мужская клетчатая рубашка";
              photoNote = recognized ? `📸 <b>Распознано по фото:</b> <i>${recognized}</i>\n\n` : `📸 <i>Ищу по описанию:</i> <b>${effectiveQuery}</b>\n\n`;
            }
            const catMatch = !msg.photo ? CATEGORIES.find(c => c.btn === rawText) : null;
            const tavily = await searchTavily(catMatch ? catMatch.query : effectiveQuery, env.TAVILY_API_KEY);
            const webContext = tavily.results.map((r, i) => `[${i + 1}] ${r.title}\nОписание: ${r.content}\nURL: ${r.url}`).join("\n\n");
            let aiAnswer = "";
            if (env.AI) {
              try {
                const sys = `Ты — эксперт по товарам и онлайн-шопингу в России (2026 год). Отвечай структурированно и без воды. Не используй символы < и >.\nСтруктура:\n1. О товаре: краткое описание, материалы/особенности и на что обратить внимание.\n2. Актуальные предложения и цены (3–4 варианта в рублях с указанием площадки: Wildberries, Ozon, Lamoda, Яндекс Маркет или CDEK.Shopping).\n3. Вердикт: где выгоднее взять (в РФ или под заказ СДЭКом).`;
                const aiRes = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages: [{ role: "system", content: sys }, { role: "user", content: `Запрос: "${effectiveQuery}".\nСводка: ${tavily.answer}\n\nСтраницы:\n${webContext}` }], max_tokens: 900 });
                aiAnswer = (aiRes.response || "").replace(/</g, "«").replace(/>/g, "»");
              } catch (e) { aiAnswer = "Актуальные предложения и ссылки для сравнения собраны ниже."; }
            }
            const sources = tavily.results.length ? `\n\n🔗 <b>Найденные карточки и разделы:</b>\n` + tavily.results.slice(0, 5).map((r, i) => `${i + 1}. <a href="${r.url}">${r.title.slice(0, 62)}</a>`).join("\n") : "";
            replyText = `${photoNote}${aiAnswer}${sources}\n\n${catMatch ? "" : buildSearchLinks(effectiveQuery)}\n\n🔎 <i>${tavily.status}</i>`;
          }
          await fetch(`https://${host}/bot${env.BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, text: replyText.slice(0, 4000), parse_mode: "HTML", disable_web_page_preview: true, reply_markup: keyboard }) });
        }
      } catch (e) {}
      return new Response("OK", { status: 200 });
    }
    return new Response("Bot is running", { status: 200 });
  }
};
