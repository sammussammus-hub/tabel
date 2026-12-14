import {chromium, webkit} from 'playwright';

const base = 'http://127.0.0.1:8765';
const engines = [['Chromium', chromium], ['WebKit', webkit]];
function check(ok, message) {if(!ok) throw new Error(message);}
async function mockYandex(page) {
  await page.route(/https:\/\/forms\.yandex\.ru\//, route => {
    const script = route.request().url().includes('embed.js');
    return route.fulfill({
      status:200, contentType:script?'text/javascript':'text/html',
      body:script?'/* iframe autosize stub */':'<!doctype html><title>Test Yandex iframe</title>'
    });
  });
}
async function setMarker(page,value) {
  await page.evaluate(v=>{window.__tabelDocumentMarker=v},value);
}
async function preserve(page,value,action) {
  await action();
  const marker=await page.evaluate(()=>window.__tabelDocumentMarker);
  check(marker===value, 'Unexpected full page navigation: '+value+' after '+action.toString().slice(0,100));
}
for(const [engine,browserType] of engines) {
  const browser=await browserType.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await mockYandex(page);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.locator('#cut-game').waitFor();
    await setMarker(page,'home-'+engine);
    await preserve(page,'home-'+engine,()=>page.locator('header a.brand').tap());
    await preserve(page,'home-'+engine,()=>page.locator('#menuToggle').tap());
    check(await page.locator('#mainNav').isVisible(),'Mobile menu did not open');
    await preserve(page,'home-'+engine,()=>page.locator('#mainNav a[href="#contacts"]').tap());
    check(!(await page.locator('#mainNav').isVisible()),'Mobile menu did not close on section link');
    await preserve(page,'home-'+engine,()=>page.locator('#menuToggle').tap());
    await preserve(page,'home-'+engine,()=>page.locator('#mainNav a[href="#top"]').tap());
    check(!(await page.locator('#mainNav').isVisible()),'Home link left menu open');
    for(let i=0;i<15;i++) {
      await preserve(page,'home-'+engine,()=>page.locator('[data-stage="'+(i%5)+'"]').tap());
    }
    await preserve(page,'home-'+engine,()=>page.locator('#cut-hit').tap());
    await preserve(page,'home-'+engine,()=>page.locator('#cut-hit').tap());
    await preserve(page,'home-'+engine,()=>page.locator('#cut-hit').tap());
    check(errors.length===0,engine+' homepage JS errors '+errors.join('; '));
    await page.goto(base+'/cases.html',{waitUntil:'domcontentloaded'});
    await page.locator('.filter').first().waitFor();
    await setMarker(page,'cases-'+engine);
    await preserve(page,'cases-'+engine,()=>page.locator('.filter[data-filter="event"]').tap());
    await preserve(page,'cases-'+engine,()=>page.locator('.filter[data-filter="creator"]').tap());
    await preserve(page,'cases-'+engine,()=>page.locator('#menuToggle').tap());
    await preserve(page,'cases-'+engine,()=>page.locator('header a[href="cases.html"]').tap());
    check(errors.length===0,engine+' case JS errors '+errors.join('; '));
    // Capture outgoing Telegram links without opening a real chat.
    await page.addInitScript(()=>{window.open=(url)=>{window.__telegramUrl=String(url);return null;};});
    await page.goto(base+'/request.html?promo=CUT10',{waitUntil:'domcontentloaded'});
    await setMarker(page,'request-'+engine);
    await page.locator('#quick-contact').fill('+7 900 000-00-00');
    await preserve(page,'request-'+engine,()=>page.locator('#quick-request button[type="submit"]').tap());
    check(await page.evaluate(()=>Boolean(window.__telegramUrl)),'Telegram navigation missing');
    check(await page.locator('#tabel-yandex-order').count()===0,'External form must stay optional');
    await page.locator('#open-calculator').tap();
    await page.locator('#wizard:not([hidden])').waitFor();
    await page.locator('select[name="type"]').selectOption({label:'Мероприятие'});
    await page.locator('select[name="duration"]').selectOption({label:'До 1 минуты'});
    await page.locator('select[name="volume"]').selectOption({label:'До 30 минут'});
    await setMarker(page,'brief-'+engine);
    await preserve(page,'brief-'+engine,()=>page.locator('#next').tap());
    await page.locator('input[name="graphics"]').check();
    check(await page.locator('.brief-date-display').textContent()==='Выберите дату','Date hint absent in '+engine);
    await preserve(page,'brief-'+engine,()=>page.locator('#back').tap());
    check(await page.locator('select[name="volume"]').inputValue()==='До 30 минут','Back lost volume');
    await preserve(page,'brief-'+engine,()=>page.locator('#next').tap());
    check(await page.locator('input[name="graphics"]').isChecked(),'Back lost graphics');
    await preserve(page,'brief-'+engine,()=>page.locator('#next').tap());
    check((await page.locator('.brief-order-price').textContent()).replace(/\D/g,'')==='8100','Wrong discounted estimate in '+engine);
    await page.locator('#promoCode').fill('NO-DISCOUNT');
    await preserve(page,'brief-'+engine,()=>page.locator('#promoCode').press('Enter'));
    check((await page.locator('.brief-order-price').textContent()).replace(/\D/g,'')==='8100','Enter applied promo without confirmation');
    await preserve(page,'brief-'+engine,()=>page.locator('#applyPromo').tap());
    check((await page.locator('.brief-order-price').textContent()).replace(/\D/g,'')==='9000','Explicit promo change failed');
    await page.locator('#continueRequest').tap();
    check(await page.locator('#full-request, #tabel-yandex-order').count()===0,'Removed Yandex form still present');
    await page.locator('#quick-contact').fill('@example_demo');
    await page.locator('#quick-request button[type="submit"]').tap();
    const transferred=new URL(await page.evaluate(()=>window.__telegramUrl)).searchParams.get('text');
    check(transferred.includes('Мероприятие')&&transferred.replace(/\D/g,'').includes('9000'),'Telegram draft estimate lost');
    await page.locator('#open-calculator').tap();
    await page.locator('#restartBrief').tap();
    check((await page.locator('#count').textContent()).includes('1 из 3'),'New calculation failed to reset in '+engine);
    check(errors.length===0,engine+' mobile JS errors '+errors.join('; '));
    console.log(engine+' mobile touch navigation, 15 accordion taps, game, filters, separate request, calculator and Telegram draft transfer: PASS');
    await page.close();
  } finally {await browser.close();}
}
