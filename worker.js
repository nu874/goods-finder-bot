const CATEGORIES = [
  { btn: "👕 Одежда и обувь", query: "модная одежда обувь кроссовки куртки купить цена 2026" },
  { btn: "📱 Электроника", query: "смартфоны наушники гаджеты купить цена 2026" },
  { btn: "🛠 Инструменты и дом", query: "аккумуляторный инструмент шуруповерт купить цена 2026" },
  { btn: "🌍 Зарубежный выкуп (СДЭК)", query: "заказ товаров из за рубежа доставка СДЭК 2026 cdek shopping poizon" }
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

async function recognizePhotoFast(photoArray, botToken, aiBinding, userCaption) {
  if (!aiBinding || !photoArray || !photoArray.length) return { query: null, err: "нет фото" };
  try {
    const fileId = photoArray[Math.min(photoArray.length - 1, 1)].file_id;
    const tgHost = ["api", "telegram", "org"].join(".");
    const info = await (await fetch(`https://${tgHost}/bot${botToken}/getFile?file_id=${fileId}`)).json();
    if (!info.ok) return { query: null, err: "ошибка загрузки из TG" };
    const imgBuf = await (await fetch(`https://${tgHost}/file/bot${botToken}/${info.result.file_path}`)).arrayBuffer();
    const llava = await aiBinding.run("@cf/llava-hf/llava-1.5-7b-hf", {
      image: [...new Uint8Array(imgBuf)],
      prompt: "Describe ONLY the main clothing item or product in the center of the photo (type, gender, exact colors, pattern, fit) in 12 words. Ignore phone screen borders.",
      max_tokens: 60
    });
    const desc = (llava.description || "").trim();
    if (!desc) return { query: null, err: "пустой ответ зрения" };
    const tr = await aiBinding.run("@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [{ role: "user", content: `Переведи описание товара в точный короткий поисковый запрос на русском для Wildberries и Ozon (4-7 слов, без кавычек и пояснений): "${desc}". ${userCaption ? `Учти: ${userCaption}` : ""}` }],
      max_tokens: 50
    });
    const clean = (tr.response || "").trim().replace(/["«»\n.]/g, " ").replace(/\s+/g, " ");
    return clean ? { query: clean, err: null } : { query: desc, err: null };
  } catch (e) {
    return { query: null, err: String(e).slice(0, 70) };
  }
}

async function searchTavilyMulti(query, apiKey) {
  if (!apiKey) return { results: [], status: "ключ Tavily не задан" };
  const endpoint = ["https://api", "tavily", "com/search"].join(".");
  const runSearch = async (domains) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query: `${query} купить цена руб`,
        search_depth: "basic",
        max_results: 4,
        include_domains: domains
      })
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.results || [];
  };
  try {
    const [r1, r2] = await Promise.all([
      runSearch(["wildberries.ru", "ozon.ru"]),
      runSearch(["lamoda.ru", "market.yandex.ru", "cdek.shopping", "vseinstrumenti.ru"])
    ]);
    return { results: [...r1, ...r2], status: `Tavily Multi OK (WB/Ozon: ${r1.length}, Lamoda/YM/CDEK: ${r2.length})` };
  } catch (e) {
    return { results: [], status: "ошибка сети Tavily" };
  }
}

export default {
  async fetch(request, env) {
    const host = ["api", "telegram", "org"].join(".");
    if (request.method === "POST") {
      try {
        const msg = (await request.json()).message;
        if (msg && (msg.text || msg.photo)) {
          const chatId = msg.chat.id;
          const rawText = (msg.text || msg.caption || "").trim();
          const keyboard = { keyboard: [[{ text: "👕 Одежда и обувь" }, { text: "📱 Электроника" }], [{ text: "🛠 Инструменты и дом" }, { text: "🌍 Зарубежный выкуп (СДЭК)" }]], resize_keyboard: true };
          let replyText = "";
          if (!msg.photo && ["/start", "привет", "меню"].includes(rawText.toLowerCase())) {
            replyText = `🛍 <b>Умный поисковик товаров и цен (по тексту и по фото!)</b>\n\n• <b>Отправьте фото или скриншот</b> любой вещи — я распознаю цвет, фасон и найду её на WB, Ozon, Lamoda и CDEK.Shopping.\n• <b>Или напишите название</b> — дам описание, характеристики и ссылки с сортировкой «сначала дешевле».`;
          } else {
            await fetch(`https://${host}/bot${env.BOT_TOKEN}/sendChatAction`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, action: "typing" }) });
            let effectiveQuery = rawText;
            let photoNote = "";
            if (msg.photo) {
              const vis = await recognizePhotoFast(msg.photo, env.BOT_TOKEN, env.AI, rawText);
              if (vis.query) {
                effectiveQuery = vis.query;
                photoNote = `📸 <b>Распознано по фото:</b> <i>${vis.query}</i>\n\n`;
              } else {
                effectiveQuery = rawText || "одежда купить";
                photoNote = `⚠️ <i>Ошибка зрения (${vis.err}), ищу по тексту:</i> <b>${effectiveQuery}</b>\n\n`;
              }
            }
            const catMatch = !msg.photo ? CATEGORIES.find(c => c.btn === rawText) : null;
            const tavily = await searchTavilyMulti(catMatch ? catMatch.query : effectiveQuery, env.TAVILY_API_KEY);
            const webContext = tavily.results.map((r, i) => `[${i + 1}] ${r.title}\nТекст: ${r.content}\nURL: ${r.url}`).join("\n\n");
            let aiAnswer = "";
            if (env.AI) {
              try {
                const sys = `Ты — эксперт по онлайн-шопингу в России (2026 год). Отвечай чётко, без воды, без символов < и >.\nСтруктура:\n1. О товаре: краткое описание, материалы/особенности.\n2. Найдено на площадках (3–5 вариантов с ценами в рублях с РАЗНЫХ площадок: Wildberries, Ozon, Lamoda, Яндекс Маркет, CDEK.Shopping).\n3. Вердикт: где выгоднее заказать.`;
                const aiRes = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", { messages: [{ role: "system", content: sys }, { role: "user", content: `Запрос: "${effectiveQuery}".\n\nНайденные страницы:\n${webContext}` }], max_tokens: 750 });
                aiAnswer = (aiRes.response || "").replace(/</g, "«").replace(/>/g, "»");
              } catch (e) { aiAnswer = "Актуальные предложения и ссылки для сравнения собраны ниже."; }
            }
            const sources = tavily.results.length ? `\n\n🔗 <b>Найденные карточки и разделы:</b>\n` + tavily.results.slice(0, 6).map((r, i) => `${i + 1}. <a href="${r.url}">${r.title.slice(0, 60)}</a>`).join("\n") : "";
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
