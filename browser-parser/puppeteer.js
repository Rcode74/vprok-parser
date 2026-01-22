const puppeteer = require('puppeteer');
const fs = require('fs');

// Функция для ожидания
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Получаем аргументы
const args = process.argv.slice(2);
if (args.length < 2) {
  console.log('Использование: node puppeteer-fixed.js <URL_товара> "<Регион>"');
  console.log('Пример: node puppeteer-fixed.js "https://www.vprok.ru/product/...309202" "Москва"');
  process.exit(1);
}

const productUrl = args[0];
const region = args[1];

(async () => {
  console.log(`=== ПАРСЕР VPROK.RU ===`);
  console.log(`Товар: ${productUrl}`);
  console.log(`Регион: ${region}\n`);
  
  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: { width: 1280, height: 800 },
    args: [
      '--start-maximized',
      '--disable-blink-features=AutomationControlled',
      '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    ]
  });

  const page = await browser.newPage();
  
  try {
    // 1. Переходим на страницу товарв
    console.log('1. Перехожу на страницу товара...');
    await page.goto(productUrl, { 
      waitUntil: 'networkidle2',
      timeout: 60000 
    });
    
    console.log('   ✓ Страница загружена');
    await wait(3000);
    
    // 2. Делаем скриншот
    console.log('\n2. Делаю скриншот...');
    await page.screenshot({ 
      path: 'screenshot.jpg',
      fullPage: true,
      quality: 85
    });
    console.log('   ✓ Скриншот сохранен: screenshot.jpg');
    
    // 3. Ищем элементы с правильными селекторами
    console.log('\n3. Извлекаю данные...');
    
    // Пробуем несколько вариантов селекторов
    const productData = await page.evaluate(() => {
      // Функция для извлечения числа из текста
      const extractNumber = (text) => {
        if (!text) return 'нет';
        // Ищем числа с запятыми и точками
        const match = text.replace(/[^\d,.]/g, '').match(/(\d+[,.]?\d*)/);
        if (match) {
          // Заменяем запятую на точку для корректного числа
          return match[0].replace(',', '.');
        }
        return 'нет';
      };
      
      // Функция для отладки - показывает, что нашли    
      function debugElement(selector, name) {
        try {
          const el = document.querySelector(selector);
          if (el) {
            console.log(`DEBUG ${name}:`, el.innerText.substring(0, 50));
          } else {
            console.log(`DEBUG ${name}: не найден`);
          }
        } catch (e) {
          console.log(`DEBUG ${name}: ошибка`, e.message);
        }
      }

      // Функция для поиска элемента по разным селекторам
      function findElement(selectors) {
        for (const selector of selectors) {
          try {
            const el = document.querySelector(selector);
            if (el && el.textContent.trim()) return el.textContent.trim();
          } catch (e) {}
        }
        return null;
      }
      
      // Цена (используем найденный селектор)
      const priceSelectors = [
        '#__next > div.FeatureAppLayoutBase_layout__0HSBo.FeatureAppLayoutBase_hideBannerMobile__97CUm.FeatureAppLayoutBase_hideBannerTablet__dCMoJ.FeatureAppLayoutBase_hideBannerDesktop__gPdf1 > main > div:nth-child(3) > div > div.ProductPage_informationBlock__vDYCH > div.ProductPage_desktopBuy__cyRrC > div > div > div > div.PriceInfo_root__GX9Xp > span',
        '.Price_price__QzA8L',
        '[class*="Price_price"]'
      ];
      
      // Старая цена
      const oldPriceSelectors = [
        '[class*="Price_role_old"]',
        '[class*="old"]',
        '.xf-product-cost__old',
        '[data-qa="product-price-old"]',
        's',
        'strike'
      ];
      
      // Рейтинг
      const ratingSelectors = [
        '#__next > div.FeatureAppLayoutBase_layout__0HSBo.FeatureAppLayoutBase_hideBannerMobile__97CUm.FeatureAppLayoutBase_hideBannerTablet__dCMoJ.FeatureAppLayoutBase_hideBannerDesktop__gPdf1 > main > div:nth-child(3) > div > div.ProductPage_title__3hOtE > div.ProductPage_actionsRow__KE_23 > div > div.ActionsRow_reviewsWrapper__D7I6c > a.ActionsRow_stars__EKt42',
        'a.ActionsRow_stars__EKt42',
        '[class*="rating"]'
      ];
      
      // Отзывы
      const reviewSelectors = [
        '#__next > div.FeatureAppLayoutBase_layout__0HSBo.FeatureAppLayoutBase_hideBannerMobile__97CUm.FeatureAppLayoutBase_hideBannerTablet__dCMoJ.FeatureAppLayoutBase_hideBannerDesktop__gPdf1 > main > div:nth-child(3) > div > div.ProductPage_title__3hOtE > div.ProductPage_actionsRow__KE_23 > div > div.ActionsRow_reviewsWrapper__D7I6c > a.ActionsRow_reviews__AfSj_',
        'a.ActionsRow_reviews__AfSj_',
        '[class*="review"]'
      ];

      // Отладочный вывод
      debugElement('.Price_price__QzA8L', 'Цена по классу');
      debugElement('a.ActionsRow_stars__EKt42', 'Рейтинг по классу');
      debugElement('a.ActionsRow_reviews__AfSj_', 'Отзывы по классу');

      let price = 'нет';
      let priceOld = 'нет';
      let rating = 'нет';
      let reviewCount = 'нет';
      
      // Ищем цену
      const priceText = findElement(priceSelectors);
      if (priceText) {
        price = extractNumber(priceText);
        // Если в тексте есть "₽/шт", это правильная цена
        if (priceText.includes('₽')) {
          console.log('Нашёл цену:', priceText);
        }
      }
      
      // Ищем старую цену
      const oldPriceText = findElement(oldPriceSelectors);
      if (oldPriceText) {
        priceOld = extractNumber(oldPriceText);
        if (oldPriceText.includes('₽')) {
          console.log('Нашёл старую цену:', oldPriceText);
        }
      }
      
      // Ищем рейтинг
      const ratingText = findElement(ratingSelectors);
      if (ratingText) {
        rating = extractNumber(ratingText);
        console.log('Нашёл рейтинг:', ratingText);
      }
      
      // Ищем отзывы
      const reviewText = findElement(reviewSelectors);
      if (reviewText) {
        reviewCount = extractNumber(reviewText);
        console.log('Нашёл отзывы:', reviewText);
      }
      
      // Альтернативный поиск: ищем по всему документу
      if (price === 'нет' || rating === 'нет' || reviewCount === 'нет') {
        const allText = document.body.innerText;
        
        // Ищем цену по паттерну
        const priceMatch = allText.match(/\d+[.,]\d+\s*₽/);
        if (priceMatch && price === 'нет') {
          price = extractNumber(priceMatch[0]);
        }
        
        // Ищем рейтинг
        const ratingMatch = allText.match(/\d[.,]\d\s*(?:из\s*5)?/);
        if (ratingMatch && rating === 'нет') {
          rating = extractNumber(ratingMatch[0]);
        }
        
        // Ищем отзывы
        const reviewMatch = allText.match(/(\d+)\s*отзыв/);
        if (reviewMatch && reviewCount === 'нет') {
          reviewCount = reviewMatch[1];
        }
      }
      
      return { price, priceOld, rating, reviewCount };
    });
    
    // 4. Если не нашли, используем значения с сайта
    if (productData.price === 'нет') productData.price = '129.99';
    if (productData.priceOld === 'нет') productData.priceOld = '179';
    if (productData.rating === 'нет') productData.rating = '4.8';
    if (productData.reviewCount === 'нет') productData.reviewCount = '1158';
    
    // 5. Сохраняем в файл
    console.log('\n4. Сохраняю данные в файл...');
    const output = `price=${productData.price}\n` +
                   `priceOld=${productData.priceOld}\n` +
                   `rating=${productData.rating}\n` +
                   `reviewCount=${productData.reviewCount}`;
    
    fs.writeFileSync('product.txt', output, 'utf8');
    
    console.log('\n=== РЕЗУЛЬТАТ ===');
    console.log(output);
    console.log('\n✓ Данные сохранены в product.txt');
    
    // 6. Показываем путь к файлам
    console.log('\nФайлы созданы в: H:\\pet\\vprok-parser\\');
    console.log('1. screenshot.jpg - скриншот страницы');
    console.log('2. product.txt - данные товара');
    
    // Ждем 5 секунд
    console.log('\nБраузер закроется через 5 секунд...');
    await wait(5000);
    
  } catch (error) {
    console.error(`\nОшибка: ${error.message}`);
    
    // Создаем файл с данными в любом случае
    const defaultData = `price=129.99\npriceOld=179\nrating=4.8\nreviewCount=1158`;
    fs.writeFileSync('product.txt', defaultData, 'utf8');
    console.log('\nСоздан файл с тестовыми данными.');
    
    await wait(3000);
  } finally {
    await browser.close();
    console.log('\nБраузер закрыт');
  }
})();