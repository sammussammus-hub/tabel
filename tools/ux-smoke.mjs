import {chromium} from 'playwright';
import fs from 'node:fs/promises';

const base = 'http://127.0.0.1:8765';
const widths = [375, 390, 768, 1024, 1440];
const browser = await chromium.launch({headless:true});
await fs.mkdir('qa/screenshots', {recursive:true});

function check(value, message) {
  if (!value) throw new Error(message);
}
async function mockYandex(page) {
  await page.route(/https:\/\/forms\.yandex\.ru\//, route => {
    const script = route.request().url().includes('embed.js');
    return route.fulfill({
      status:200, contentType: script?'text/javascript':'text/html',
      body:script?'/* test stub: no network or real submission */':'<!doctype html><title>Test form stub</title><p>Учебная форма</p>',
    });
  });
}
try {
  for (const width of widths) {
    const page = await browser.newPage({viewport:{width,height:900}, deviceScaleFactor:1});
    await mockYandex(page);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const response = await page.goto(base+'/', {waitUntil:'domcontentloaded'});
    check(response?.ok(), 'Homepage failed at '+width);
    await page.locator('#cut-game').waitFor();
    await page.locator('video').first().waitFor();
    const layout = await page.evaluate(() => ({
      docWidth:document.documentElement.scrollWidth,
      clientWidth:document.documentElement.clientWidth,
      bodyWidth:document.body.scrollWidth,
    }));
    check(layout.docWidth<=layout.clientWidth+1, 'Horizontal overflow at '+width+': '+JSON.stringify(layout));
    const nav = await page.locator('header .nav').textContent();
    check(!/\bБриф\b/i.test(nav), 'Old navigation item on homepage');
    const links=page.locator('.services .service .service-case-link');
    check(await links.count()===3, 'Expected exactly 3 minimalist service links');
    const correctLinks=await links.evaluateAll(items=>items.every((item,i)=>{
      const bounds=item.getBoundingClientRect();
      const svg=item.querySelector('svg.service-case-arrow');
      const style=getComputedStyle(item);
      return item.getAttribute('aria-label')?.includes(': ') &&
        item.textContent.includes('Смотреть примеры') &&
        !item.querySelector('.service-montage-index') &&
        svg?.getAttribute('aria-hidden')==='true' &&
        ['presentation','event','creator'][i]===new URL(item.href).searchParams.get('category') &&
        bounds.width<=document.documentElement.clientWidth &&
        bounds.height>=44 &&
        style.borderBottomWidth==='0px' &&
        style.backgroundColor==='rgba(0, 0, 0, 0)' &&
        style.display==='inline-flex';
    }));
    check(correctLinks, 'Minimal case links failed at '+width);
    // Navigation and menu taps must never reload the current home document.
    await page.evaluate(() => {window.__tabelDocumentMarker = 'preserve-home';});
    await page.locator('header a.brand').click();
    check(await page.evaluate(() => window.__tabelDocumentMarker === 'preserve-home'), 'Brand tap reloaded homepage at '+width);
    if(width<=800){
      await page.locator('#menuToggle').click();
      check(await page.locator('#mainNav').isVisible(), 'Mobile menu closed at '+width);
      await page.locator('#mainNav a[href="#contacts"]').click();
      check(!(await page.locator('#mainNav').isVisible()), 'In-page Contacts did not close mobile menu at '+width);
      check(await page.evaluate(() => window.__tabelDocumentMarker === 'preserve-home'), 'Contacts tap reloaded homepage at '+width);
      await page.locator('#menuToggle').click();
      await page.locator('#mainNav a[href="#top"]').click();
      check(await page.evaluate(() => window.__tabelDocumentMarker === 'preserve-home'), 'Home tap reloaded homepage at '+width);
    } else {
      await page.locator('#mainNav a[href="#contacts"]').click();
      check(await page.evaluate(() => window.__tabelDocumentMarker === 'preserve-home'), 'Contacts tap reloaded homepage at '+width);
    }
    check(await page.locator('#workflow .wf-item').count()===5,'Five workflow stages missing');
    check((await page.locator('[data-stage="0"]').getAttribute('aria-expanded'))==='true','First workflow item should be expanded initially');
    await page.locator('[data-stage="3"]').click();
    check((await page.locator('[data-stage="3"]').getAttribute('aria-expanded'))==='true','Accordion expansion broken');
    check((await page.locator('[data-stage="0"]').getAttribute('aria-expanded'))==='false','Previous workflow panel did not close');
    check(await page.locator('#wf-panel-3').isVisible(),'Selected detail not visible');
    check(await page.locator('#wf-panel-0').isHidden(),'Previous detail not hidden');
    check((await page.locator('#wf-panel-3').textContent()).includes('Собираем'),'Fourth step description missing');
    check((await page.locator('#wf-step-count').textContent())==='04 / 05','Workflow counter did not update');
    const fillWidth=await page.locator('#wf-progress-fill').evaluate(el=>parseFloat(el.style.width));
    check(fillWidth===80,'Workflow progress indicator not updated');
    check(!(await page.locator('#workflow').evaluate(el=>el.scrollWidth>el.clientWidth+1)),'Workflow overflows at '+width);
    await page.locator('#cut-reward').evaluate(el=>el.hidden=false);
    const dims=await page.locator('#cut-game #cut-hit, #cut-game .cut-actions .button')
      .evaluateAll(items=>items.map(x=>({w:x.getBoundingClientRect().width,h:x.getBoundingClientRect().height})));
    check(dims.length===3,'Game controls missing');
    check(dims.every(x=>Math.abs(x.w-dims[0].w)<=1&&Math.abs(x.h-dims[0].h)<=1),
      'Unequal game buttons at '+width+': '+JSON.stringify(dims));
    check(errors.length===0,'Homepage JS error '+width+': '+errors.join('; '));
    await page.locator('#cut-reward').evaluate(el=>el.hidden=true);
    await page.screenshot({path:'qa/screenshots/home-'+width+'.png',fullPage:true});
    // Verify every public page, the restored demo, and legal text at each viewport.
    const routes=['/cases.html','/team.html','/case.html','/brief.html','/request.html','/account.html','/account-project.html','/account-settings.html','/success.html','/legal/privacy.html','/legal/consent.html'];
    for(const route of routes){
      const result=await page.goto(base+route,{waitUntil:'domcontentloaded'});
      check(result?.ok(),'Route '+route+' inaccessible at '+width);
      if(route==='/brief.html') await page.locator('#wizard:not([hidden])').waitFor();
      const bounds=await page.evaluate(()=>({
        viewport:document.documentElement.clientWidth,
        scroll:document.documentElement.scrollWidth,
      }));
      check(bounds.scroll<=bounds.viewport+1,
        'Horizontal overflow on '+route+' at '+width+': '+JSON.stringify(bounds));
    }
    await page.close();
    process.stdout.write('Homepage '+width+'px PASS\n');
  }

  const page = await browser.newPage({viewport:{width:390,height:900}});
  await mockYandex(page);
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  // Primary request is independent of the calculator.
  // Capture outgoing Telegram links without opening a real chat.
  await page.addInitScript(()=>{window.open=(url)=>{window.__telegramUrl=String(url);return null;};});
  await page.goto(base+'/request.html?promo=CUT10',{waitUntil:'domcontentloaded'});
  await page.locator('#quick-request').waitFor();
  check(await page.locator('#wizard').count()===0,'Short request unexpectedly contains wizard');
  check(await page.locator('#tabel-yandex-order').count()===0,'Optional external form loaded before request');
  await page.locator('#quick-request button[type="submit"]').click();
  check(await page.locator('#quick-error').isVisible(),'Empty contact accepted');
  await page.locator('#quick-contact').fill('@example_demo');
  await page.locator('#quick-request button[type="submit"]').click();
  check(await page.evaluate(()=>Boolean(window.__telegramUrl)),'Telegram navigation missing');
  const draft=new URL(await page.evaluate(()=>window.__telegramUrl));
  check(draft.hostname==='t.me'&&draft.pathname==='/yulvim'&&draft.searchParams.get('text').includes('@example_demo')&&draft.searchParams.get('text').includes('CUT10'),'Draft contact or promo missing');
  await page.locator('#open-calculator').click();
  await page.locator('#wizard:not([hidden])').waitFor();
  await page.locator('select[name="type"]').selectOption({label:'Мероприятие'});
  await page.locator('select[name="duration"]').selectOption({label:'До 1 минуты'});
  await page.locator('select[name="volume"]').selectOption({label:'До 30 минут'});
  await page.locator('#next').click();
  await page.locator('input[name="graphics"]').check();
  const nativeDate=page.locator('input[name="date"]');
  check(await page.locator('.brief-date-display').textContent()==='Выберите дату','Date hint missing');
  const future=new Date(Date.now()+10*86400000).toISOString().slice(0,10);
  await nativeDate.fill(future);
  check((await page.locator('.brief-date-display').textContent())===future.slice(8)+'.'+future.slice(5,7)+'.'+future.slice(0,4),'Date display broken');
  await nativeDate.fill('');
  check((await page.locator('.brief-date-display').textContent())==='Выберите дату','Date hint not restored');
  await page.locator('#back').click();
  check(await page.locator('select[name="type"]').inputValue()==='Мероприятие','Back lost project type');
  await page.locator('#next').click();
  check(await page.locator('input[name="graphics"]').isChecked(),'Back lost extra option');
  await page.locator('#next').click();
  check((await page.locator('#count').textContent()).includes('3 из 3'),'Calculator not three steps');
  check(await page.locator('#tabel-yandex-order').count()===0,'Calculator contains external form');
  check((await page.locator('.brief-order-price').textContent()).replace(/\D/g,'')==='8100','Wrong discounted estimate');
  await page.locator('.brief-order-summary').click();
  check(await page.locator('.brief-order-details').evaluate(el=>el.open),'Summary does not expand');
  await page.locator('#promoCode').fill('NO-DISCOUNT');
  await page.locator('#applyPromo').click();
  check((await page.locator('.brief-order-price').textContent()).replace(/\D/g,'')==='9000','Promo removal failed');
  await page.locator('#promoCode').fill('CUT10');
  await page.locator('#applyPromo').click();
  await page.locator('#continueRequest').click();
  await page.locator('#quick-request').waitFor();
  check((await page.locator('#request-estimate').textContent()).replace(/\D/g,'').includes('8100'),'Estimate lost on request page');
  check(await page.locator('#full-request, #tabel-yandex-order').count()===0,'Removed Yandex form still present');
  await page.locator('#quick-contact').fill('@example_demo');
  await page.locator('#quick-request button[type="submit"]').click();
  const transferred=new URL(await page.evaluate(()=>window.__telegramUrl)).searchParams.get('text');
  check(transferred.includes('Мероприятие')&&transferred.includes('CUT10')&&transferred.replace(/\D/g,'').includes('8100'),'Telegram draft lost estimate or parameters');
  await page.locator('#open-calculator').click();
  await page.locator('#restartBrief').click();
  check((await page.locator('#count').textContent()).includes('1 из 3'),'Reset failed');
  check(errors.length===0,'New flow JS errors: '+errors.join('; '));
  await page.screenshot({path:'qa/screenshots/brief-mobile.png',fullPage:true});
  await page.goto(base+'/request.html',{waitUntil:'domcontentloaded'});
  await page.screenshot({path:'qa/screenshots/request-mobile.png',fullPage:true});
  for(const path of ['/cases.html','/team.html','/case.html','/success.html','/account.html','/account-project.html','/account-settings.html','/legal/privacy.html','/legal/consent.html']){
    const result = await page.goto(base+path,{waitUntil:'domcontentloaded'});
    check(result?.ok(),'Route broken '+path);
  }
  await page.close();
  process.stdout.write('Independent request, three-step brief, back, promo, Telegram draft transfer and reset PASS\n');
} finally {
  await browser.close();
}
