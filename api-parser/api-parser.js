import puppeteer from "puppeteer";
import fs from "fs";


const url = process.argv[2];
if (!url) {
  console.log("Передай URL категории");
  process.exit(1);
}

(async () => {
  console.log("Запускаю браузер во весь экран...");
  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: null,
    args: ['--start-maximized']
  });
  const page = await browser.newPage();

  console.log("Открываю категорию...");
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await new Promise(r => setTimeout(r, 10000)); // ожидание для загрузки

  // Применяем сортировку
  try {
    const sortButton = await page.$("div.LayoutListing_header__V3B34 div:nth-child(2)"); // селектор кнопки
    if (sortButton) {
      console.log("Применяю сортировку...");
      await sortButton.click();
      await new Promise(r => setTimeout(r, 6000)); // ждём подгрузку после сортировки
      console.log("Сортировка применена");
    } else {
      console.log("Сортировка не найдена, продолжаю");
    }
  } catch (err) {
    console.log("Ошибка сортировки:", err.message);
  }




  // Скроллим до конца, чтобы подгрузились все товары
  const distance = 1000; // шаг скролла
  let previousHeight;
  try {
    previousHeight = await page.evaluate('document.body.scrollHeight');
    while (true) {
      await page.evaluate(`window.scrollBy(0, ${distance});`);
      await new Promise(r => setTimeout(r, 1000)); // ждём подгрузку
      const newHeight = await page.evaluate('document.body.scrollHeight');
      if (newHeight === previousHeight) break; // достигли конца
      previousHeight = newHeight;
    }
} catch (e) {
  console.log("Ошибка скролла, продолжаею...");
}





  // 🔹 Читаем данные с использованием найденных в DevTools селекторовв
  const products = await page.evaluate(() => {
    const articles = document.querySelectorAll("div.CatalogPage_productTilesListing__rz6_a > div > article");
    const results = [];

    articles.forEach(article => {
      const nameEl = article.querySelector("a.UiProductTileMain_longName__29CCd");
      const priceEl = article.querySelector("div.Purchase_totalPrice__5sEl8 > div > span.Price_price__QzA8L.Price_role_regular__X6X4D");
      const promoPriceEl = article.querySelector("div.Purchase_totalPrice__5sEl8.Purchase_hasDiscount__zetqT > div.Purchase_currentPrice__YpgC0 > span.Price_price__QzA8L.Price_role_discount__l_tpE");
      const oldPriceEl = article.querySelector("div.Purchase_totalPrice__5sEl8.Purchase_hasDiscount__zetqT > div.Purchase_oldPrice__ggExE > span.Price_price__QzA8L.Price_role_old__r1uT1");
      const ratingEl = article.querySelector("div.UiProductButtonRating_root___A_Z4 > a.UiProductButtonRating_rating__I6GGP");
      const reviewsEl = article.querySelector("div.UiProductButtonRating_root___A_Z4 > a.UiProductButtonRating_reviews__w_V1_");

      const name = nameEl ? nameEl.textContent.trim() : "—";
      const link = nameEl ? "https://www.vprok.ru" + nameEl.getAttribute("href") : "—";
      const price = priceEl ? priceEl.textContent.trim() : "—";
      const promoPrice = promoPriceEl ? promoPriceEl.textContent.trim() : price;
      const oldPrice = oldPriceEl ? oldPriceEl.textContent.trim() : "—";
      const rating = ratingEl ? ratingEl.textContent.trim() : "—";
      const reviews = reviewsEl ? reviewsEl.textContent.trim() : "—";

      let discount = "—";
      if (oldPrice !== "—" && promoPrice !== "—") {
        const oldNum = parseInt(oldPrice.replace(/\D/g, ""));
        const promoNum = parseInt(promoPrice.replace(/\D/g, ""));
        if (!isNaN(oldNum) && !isNaN(promoNum)) {
          discount = `${oldNum - promoNum} ₽`;
        }
      }

      results.push({ name, link, price, promoPrice, oldPrice, discount, rating, reviews });
    });

    return results;
  });

  await browser.close();

  if (!products.length) {
    console.log("Товары не найдены");
    return;
  }

  console.log(`Найдено товаров: ${products.length}`);

  // 🔹 Сохраняем в файл
  const lines = products.map(p => `
Название товара: [${p.name}]
Ссылка на страницу товара: [${p.link}]
Рейтинг: [${p.rating}]
Количество отзывов: [${p.reviews}]
Цена: [${p.price}]
Акционная цена: [${p.promoPrice}]
Цена до акции: [${p.oldPrice}]
Размер скидки: [${p.discount}]
`.trim()).join("\n\n");

  fs.writeFileSync("products-api.txt", lines, "utf-8");
  console.log("💾 products-api.txt сохранён");
})();
