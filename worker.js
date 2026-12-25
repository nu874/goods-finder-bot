const CATS = {
  "👕 Одежда и обувь": "модная одежда обувь кроссовки куртки купить цена 2026",
  "📱 Электроника": "смартфоны наушники гаджеты купить цена 2026",
  "🛠 Инструменты и дом": "аккумуляторный инструмент шуруповерт купить цена 2026",
  "🌍 Зарубежный выкуп (СДЭК)": "заказ товаров из за рубежа доставка СДЭК 2026 cdek shopping poizon таможня"
};

function links(q) {
  const e = encodeURIComponent(q);
  const w = ["https://www", "wildberries", "ru/catalog/0/search.aspx?search="].join(".") + e;
  const o = ["https://www", "ozon", "ru/search/?text="].join(".") + e;
  const y = ["https://market", "yandex", "ru/search?text="].join(".") + e;
  const l = ["https://www", "lamoda", "ru/catalogsearch/result/?q="].join(".") + e;
  const sm = ["https://www", "sportmaster", "ru/catalog/product/search.do?text="].join(".") + e;
  const c = ["https://cdek", "shopping/search?q="].join(".") + e;
  const d = ["https://www", "dns-shop", "ru/search/?q="].join(".") + e;
  const ct = ["https://www", "citilink", "ru/search/?text="].join(".") + e;
  const mv = ["https://www", "mvideo", "ru/product-list-page?q="].join(".") + e;
  const v = ["https://www", "vseinstrumenti", "ru/search/?what="].join(".") + e;
  const pt = ["https://velikiy-novgorod", "petrovich", "ru/search/?q="].join(".") + e;
  return `🛒 <b>Искать «${q}» в магазинах Великого Новгорода:</b>\n• <a href="${w}">Wildberries</a> | <a href="${o}">Ozon</a> | <a href="${y}">Яндекс Маркет</a>\n• <a href="${d}">DNS</a> | <a href="${ct}">Ситилинк</a> | <a href="${mv}">М.Видео</a>\n• <a href="${l}">Lamoda</a> | <a href="${sm}">Спортмастер</a> | <a href="${c}">CDEK.Shopping</a>\n• <a href="${v}">ВсеИнструменты</a> | <a href="${pt}">Петрович</a>`;
}

async function vision(photos, tok, ai, cap) {
  if (!ai || !photos || !photos.length) return null;
  try {
    const fid = photos[0].file_id;
    const h = ["api", "telegram", "org"].join(".");
    const inf = await (await fetch(`https://${h}/bot${tok}/getFile?file_id=${fid}`)).json();
    if (!inf.ok) return null;
    const buf = await (await fetch(`https://${h}/file/bot${tok}/${inf.result.file_path}`)).arrayBuffer();
    const bytes = [...new Uint8Array(buf)];
    const uform = await ai.run("@cf/unum/uform-gen2-qwen-500m", {
      image: bytes,
      prompt: "Describe the main clothing item or product worn or shown in the center (type, gender, colors, pattern, style). Ignore phone UI."
    });
    const desc = (uform.description || "").trim();
    if (!desc) return null;
    const tr = await ai.run("@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [{ role: "user", content: `Переведи описание товара в точный короткий поисковый запрос для русского интернет-магазина (3–6 слов, без кавычек и пояснений): "${desc}". ${cap ? `Уточнение: ${cap}` : ""}` }],
      max_tokens: 40
    });
    return (tr.response || "").trim().replace(/["«»\n.]/g, " ").replace(/\s+/g, " ") || desc;
  } catch (e) { return null; }
}

async function searchRu(q, key) {
  if (!key) return { res: [], st: "нет ключа Tavily" };
  const ep = ["https://api", "tavily", "com/search"].join(".");
  const doms = ["wildberries.ru", "ozon.ru", "market.yandex.ru", "dns-shop.ru", "citilink.ru", "mvideo.ru", "lamoda.ru", "sportmaster.ru", "vseinstrumenti.ru", "petrovich.ru", "cdek.shopping"];
  try {
    const r = await fetch(ep, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: key, query: `${q} купить цена руб`, search_depth: "basic", max_results: 6, include_domains: doms })
    });
    if (!r.ok) return { res: [], st: `ошибка Tavily (${r.status})` };
    const items = (await r.json()).results || [];
    return { res: items, st: `Найдено карточек в РФ: ${items.length}` };
  } catch (e) { return { res: [], st: "ошибка сети Tavily" }; }
}

export default {
  async fetch(req, env) {
    const h = ["api", "telegram", "org"].join(".");
    if (req.method === "POST") {
      try {
        const msg = (await req.json()).message;
        if (msg && (msg.text || msg.photo)) {
          const cid = msg.chat.id, raw = (msg.text || msg.caption || "").trim();
          const kb = { keyboard: [[{ text: "👕 Одежда и обувь" }, { text: "📱 Электроника" }], [{ text: "🛠 Инструменты и дом" }, { text: "🌍 Зарубежный выкуп (СДЭК)" }]], resize_keyboard: true };
          if (!msg.photo && ["/start", "привет", "меню"].includes(raw.toLowerCase())) {
            await fetch(`https://${h}/bot${env.BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: cid, text: "🛍 <b>Поиск товаров и цен (Великий Новгород + РФ + СДЭК)</b>\n\nНапишите название товара или отправьте фото — я распознаю вещь, найду цены в рублях и дам ссылки на магазины города.", parse_mode: "HTML", reply_markup: kb }) });
            return new Response("OK");
          }
          await fetch(`https://${h}/bot${env.BOT_TOKEN}/sendChatAction`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: cid, action: "typing" }) });
          const isCat = !msg.photo && CATS[raw];
          let q = raw.replace(/\b(найти|купить|где|цена|подскажи|покажи)\b/gi, "").replace(/\s+/g, " ").trim();
          let note = "";
          if (msg.photo) {
            const v = await vision(msg.photo, env.BOT_TOKEN, env.AI, q);
            if (!v && !q) {
              await fetch(`https://${h}/bot${env.BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: cid, text: "📸 Не удалось автоматически прочитать детали этого фото. Напишите 2–3 слова о товаре (например: <i>мужская рубашка в красную клетку</i>), и я сразу найду её во всех магазинах!", parse_mode: "HTML", reply_markup: kb }) });
              return new Response("OK");
            }
            q = v || q;
            if (v) note = `📸 <b>На фото распознано:</b> <i>${v}</i>\n\n`;
          }
          const tv = await searchRu(isCat ? CATS[raw] : q, env.TAVILY_API_KEY);
          const ctx = tv.res.map((r, i) => `[${i + 1}] ${r.title} | ${r.content} | ${r.url}`).join("\n");
          let ans = "";
          if (env.AI) {
            try {
              const sys = isCat
                ? "Ты — помощник по покупкам в РФ и доставке СДЭК. Кратко и по делу подскажи актуальные условия и лимит 200 евро для зарубежного заказа через CDEK.Shopping / Poizon. Без воды, без < и >."
                : "Ты — строгий поисковик цен в российских магазинах (только рубли РФ!). ЗАПРЕЩЕНО объяснять, что такое этот товар. ЗАПРЕЩЕНО упоминать другие страны и валюты. Исправь опечатку в названии если есть и выдай ТОЛЬКО 3–5 коротких строк с конкретными вариантами/моделями и ценами в рублях из найденного текста (если точной цены в тексте нет — напиши 1 строку: 'Актуальные цены и наличие смотрите по прямым ссылкам ниже'). Без < и >.";
              const ar = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", { messages: [{ role: "system", content: sys }, { role: "user", content: `Запрос: "${q}".\n\nДанные с российских сайтов:\n${ctx}` }], max_tokens: 400 });
              ans = (ar.response || "").replace(/</g, "«").replace(/>/g, "»").slice(0, 1200);
            } catch (e) { ans = "Актуальные цены и наличие смотрите по ссылкам ниже."; }
          }
          const src = tv.res.length ? `\n\n🔗 <b>Найденные карточки:</b>\n` + tv.res.slice(0, 5).map((r, i) => `${i + 1}. <a href="${r.url}">${r.title.slice(0, 55)}</a>`).join("\n") : "";
          const out = `${note}${ans}${isCat ? "" : "\n\n" + links(q)}${src}\n\n🔎 <i>${tv.st}</i>`;
          await fetch(`https://${h}/bot${env.BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: cid, text: out.slice(0, 4050), parse_mode: "HTML", disable_web_page_preview: true, reply_markup: kb }) });
        }
      } catch (e) {}
      return new Response("OK");
    }
    return new Response("Bot is running");
  }
};
