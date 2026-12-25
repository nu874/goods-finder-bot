const CATS = {
  "👕 Одежда и обувь": "модная одежда обувь кроссовки куртки купить цена 2026",
  "📱 Электроника": "смартфоны наушники гаджеты купить цена 2026",
  "🛠 Инструменты и дом": "аккумуляторный инструмент шуруповерт купить цена 2026",
  "🌍 Зарубежный выкуп (СДЭК)": "заказ товаров из за рубежа доставка СДЭК 2026 cdek shopping poizon таможня"
};

function links(q) {
  const e = encodeURIComponent(q);
  const w = ["https://www", "wildberries", "ru/catalog/0/search.aspx?sort=priceup&search="].join(".") + e;
  const o = ["https://www", "ozon", "ru/search/?sorting=price&text="].join(".") + e;
  const y = ["https://market", "yandex", "ru/search?how=aprice&text="].join(".") + e;
  const l = ["https://www", "lamoda", "ru/catalogsearch/result/?sort=price_asc&q="].join(".") + e;
  const sm = ["https://www", "sportmaster", "ru/catalog/product/search.do?text="].join(".") + e;
  const c = ["https://cdek", "shopping/search?q="].join(".") + e;
  const d = ["https://www", "dns-shop", "ru/search/?q="].join(".") + e;
  const ct = ["https://www", "citilink", "ru/search/?text="].join(".") + e;
  const mv = ["https://www", "mvideo", "ru/product-list-page?q="].join(".") + e;
  const v = ["https://www", "vseinstrumenti", "ru/search/?orderby=price&what="].join(".") + e;
  const pt = ["https://velikiy-novgorod", "petrovich", "ru/search/?q="].join(".") + e;
  return `🛒 <b>Поиск «${q}» в Великом Новгороде (сначала дешевле):</b>\n• <a href="${w}">Wildberries</a> | <a href="${o}">Ozon</a> | <a href="${y}">Яндекс Маркет</a>\n• <a href="${d}">DNS</a> | <a href="${ct}">Ситилинк</a> | <a href="${mv}">М.Видео</a>\n• <a href="${l}">Lamoda</a> | <a href="${sm}">Спортмастер</a> | <a href="${c}">CDEK.Shopping</a>\n• <a href="${v}">ВсеИнструменты</a> | <a href="${pt}">Петрович</a>`;
}

async function norm(txt, ai) {
  if (!ai) return txt;
  try {
    const r = await ai.run("@cf/meta/llama-3.1-8b-instruct-fast", {
      messages: [{ role: "system", content: "Исправь опечатки в брендах/моделях ('onex book'->'ONYX BOOX') и убери слова 'найти', 'купить', 'где', 'цена', 'подскажи'. Верни ТОЛЬКО чистое название товара (2-6 слов) без кавычек и точек." }, { role: "user", content: txt }],
      max_tokens: 40
    });
    const c = (r.response || "").trim().replace(/["«».\n]/g, " ").replace(/\s+/g, " ");
    return c.length >= 2 ? c : txt;
  } catch (e) { return txt; }
}

async function vision(photos, tok, ai, cap) {
  if (!ai || !photos || !photos.length) return null;
  try {
    const fid = photos[Math.min(photos.length - 1, 1)].file_id;
    const h = ["api", "telegram", "org"].join(".");
    const inf = await (await fetch(`https://${h}/bot${tok}/getFile?file_id=${fid}`)).json();
    if (!inf.ok) return null;
    const buf = await (await fetch(`https://${h}/file/bot${tok}/${inf.result.file_path}`)).arrayBuffer();
    const ll = await ai.run("@cf/llava-hf/llava-1.5-7b-hf", { image: [...new Uint8Array(buf)], prompt: "Describe ONLY the main product or clothing item in the center (type, gender, colors, pattern, fit, brand) in 12 words.", max_tokens: 60 });
    const desc = (ll.description || "").trim();
    if (!desc) return null;
    const tr = await ai.run("@cf/meta/llama-3.1-8b-instruct-fast", { messages: [{ role: "user", content: `Переведи в точный короткий поисковый запрос для магазина на русском (4-7 слов, без кавычек): "${desc}". ${cap ? `Текст: ${cap}` : ""}` }], max_tokens: 50 });
    return (tr.response || "").trim().replace(/["«»\n.]/g, " ").replace(/\s+/g, " ") || desc;
  } catch (e) { return null; }
}

async function searchRu(q, key) {
  if (!key) return { res: [], st: "нет ключа Tavily" };
  const ep = ["https://api", "tavily", "com/search"].join(".");
  const run = async (dom) => {
    const r = await fetch(ep, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ api_key: key, query: `"${q}" купить цена руб Россия`, search_depth: "basic", max_results: 4, include_domains: dom, exclude_domains: ["wildberries.kz", "wildberries.by", "wildberries.il", "wildberries.am", "ozon.kz", "ozon.by"] }) });
    if (!r.ok) return [];
    return ((await r.json()).results || []).filter(x => !x.url.includes(".kz/") && !x.url.includes(".by/") && !x.url.includes(".il/"));
  };
  try {
    const [a, b] = await Promise.all([run(["wildberries.ru", "ozon.ru"]), run(["market.yandex.ru", "lamoda.ru", "cdek.shopping", "dns-shop.ru", "citilink.ru", "mvideo.ru", "sportmaster.ru", "vseinstrumenti.ru", "petrovich.ru"])]);
    return { res: [...a, ...b], st: `Tavily РФ OK (WB/Ozon: ${a.length}, Сети/Маркет/CDEK: ${b.length})` };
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
            await fetch(`https://${h}/bot${env.BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: cid, text: "🛍 <b>Умный поисковик товаров и цен (Великий Новгород + РФ + СДЭК)</b>\n\n• <b>Напишите товар</b> (исправлю опечатки, опишу и дам прямые ссылки на магазины города).\n• <b>Отправьте фото или пост</b> — распознаю вещь и найду её.", parse_mode: "HTML", reply_markup: kb }) });
            return new Response("OK");
          }
          await fetch(`https://${h}/bot${env.BOT_TOKEN}/sendChatAction`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: cid, action: "typing" }) });
          const isCat = !msg.photo && CATS[raw];
          let q = raw, note = "";
          if (msg.photo) {
            const v = await vision(msg.photo, env.BOT_TOKEN, env.AI, raw);
            q = v || await norm(raw || "одежда", env.AI);
            note = v ? `📸 <b>Распознано по фото:</b> <i>${v}</i>\n\n` : `⚠️ <i>Ищу по тексту:</i> <b>${q}</b>\n\n`;
          } else if (!isCat) {
            q = await norm(raw, env.AI);
            if (q.toLowerCase() !== raw.toLowerCase()) note = `🔎 <b>Уточнённый запрос:</b> <i>${q}</i>\n\n`;
          }
          const tv = await searchRu(isCat ? CATS[raw] : q, env.TAVILY_API_KEY);
          const ctx = tv.res.map((r, i) => `[${i + 1}] ${r.title}\n${r.content}\n${r.url}`).join("\n\n");
          let ans = "";
          if (env.AI) {
            try {
              const sys = isCat ? "Ты — эксперт по шопингу в РФ и доставке СДЭК (2026). Кратко расскажи об актуальных предложениях, ценах и заказе через CDEK.Shopping / Poizon (лимит 200 евро). Без < и >." : "Ты — эксперт по шопингу в РФ (2026). Без воды, без < и >.\n1. О товаре: краткое описание и характеристики.\n2. Цены и площадки: варианты в рублях из найденного (если цены нет в тексте — предложи открыть карточку ниже).\n3. Вердикт: где выгоднее взять.";
              const ar = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", { messages: [{ role: "system", content: sys }, { role: "user", content: `Товар: "${q}".\n\nСтраницы РФ:\n${ctx}` }], max_tokens: 700 });
              ans = (ar.response || "").replace(/</g, "«").replace(/>/g, "»").slice(0, 1800);
            } catch (e) { ans = "Ссылки для перехода в магазины собраны ниже."; }
          }
          const src = tv.res.length ? `\n\n🔗 <b>Найденные страницы в РФ:</b>\n` + tv.res.slice(0, 5).map((r, i) => `${i + 1}. <a href="${r.url}">${r.title.slice(0, 55)}</a>`).join("\n") : "";
          const out = `${note}${ans}${isCat ? "" : "\n\n" + links(q)}${src}\n\n🔎 <i>${tv.st}</i>`;
          await fetch(`https://${h}/bot${env.BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: cid, text: out.slice(0, 4050), parse_mode: "HTML", disable_web_page_preview: true, reply_markup: kb }) });
        }
      } catch (e) {}
      return new Response("OK");
    }
    return new Response("Bot is running");
  }
};
