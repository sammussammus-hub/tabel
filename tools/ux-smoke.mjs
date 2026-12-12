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
    const routes=['/cases.html','/team.html','/case.html','/brief.html','/account.html','/account-project.html','/account-settings.html','/success.html','/legal/privacy.html','/legal/consent.html'];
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
  await page.goto(base+'/brief.html?promo=CUT10',{waitUntil:'domcontentloaded'});
  await page.locator('#wizard:not([hidden])').waitFor();
  await page.locator('select[name="type"]').selectOption({label:'Мероприятие'});
  await page.locator('#next').click();
  await page.locator('select[name="duration"]').selectOption({label:'До 1 минуты'});
  await page.locator('select[name="format"]').selectOption({index:1});
  await page.locator('select[name="purpose"]').selectOption({index:1});
  await page.locator('#next').click();
  await page.locator('input[name="materials"][value="Видеозаписи"]').check();
  await page.locator('select[name="volume"]').selectOption({label:'До 30 минут'});
  await page.locator('#next').click();
  await page.locator('input[name="graphics"]').check();
  const nativeDate=page.locator('input[name="date"]');
  check(await page.locator('.brief-date-display').textContent()==='Выберите дату','Date hint is missing');
  const future=new Date(Date.now()+10*86400000).toISOString().slice(0,10);
  await nativeDate.fill(future);
  check((await page.locator('.brief-date-display').textContent())===future.slice(8)+'.'+future.slice(5,7)+'.'+future.slice(0,4),
    'Selected date did not replace hint');
  await nativeDate.fill('');
  check((await page.locator('.brief-date-display').textContent())==='Выберите дату','Date hint did not reappear');
  await page.locator('#next').click();
  check(await page.locator('.brief-order-details').count()===1,'Compact estimate missing');
  check(!(await page.locator('.brief-order-details').evaluate(el=>el.open)),'Estimate should start collapsed');
  check(await page.locator('.brief--final .brief-side').isHidden(),'Duplicate price sidebar should be hidden on final step');
  await page.locator('.brief-order-summary').click();
  check(await page.locator('.brief-order-details').evaluate(el=>el.open),'Estimate could not expand');
  await page.locator('.brief-order-summary').click();
  check(!(await page.locator('.brief-order-details').evaluate(el=>el.open)),'Estimate did not collapse');
  await page.locator('.brief-promo-details > summary').click();
  const iframe = page.locator('#tabel-yandex-order');
  await iframe.waitFor();
  const link = new URL(await iframe.getAttribute('src'));
  await page.evaluate(() => {window.__originalYandexIframe=document.getElementById('tabel-yandex-order');window.__briefMarker='preserve-brief';});
  await page.locator('#promoCode').press('Enter');
  check(await page.evaluate(() => window.__originalYandexIframe===document.getElementById('tabel-yandex-order')),
    'Enter silently reloaded embedded Yandex form');
  await page.locator('#applyPromo').click();
  check(await page.evaluate(() => window.__originalYandexIframe===document.getElementById('tabel-yandex-order')),
    'Applying unchanged promo silently reloaded Yandex form');
  check(await page.evaluate(() => window.__briefMarker==='preserve-brief'),
    'Promo interaction reloaded outer brief document');
  check(await page.locator('#next').isHidden(),'Wizard continue button was visible inside final embedded form step');
  check(link.hostname==='forms.yandex.ru','Wrong Yandex endpoint');
  check(link.searchParams.get('estimate_rub')==='8100','Promo estimate not passed: '+link);
  check(link.searchParams.get('brief_summary').includes('Мероприятие'),'Brief data absent');
  check(link.searchParams.get('brief_summary').includes('CUT10'),'Promo missing in summary');
  await page.locator('#restartBrief').click();
  check((await page.locator('#count').textContent()).includes('1 из 5'),'New application does not reset wizard');
  check(errors.length===0,'Brief JS errors: '+errors.join('; '));
  await page.screenshot({path:'qa/screenshots/brief-mobile.png',fullPage:true});
  await page.goto(base+'/brief.html?submitted=1',{waitUntil:'domcontentloaded'});
  await page.locator('#wizard:not([hidden])').waitFor();
  check((await page.locator('#count').textContent()).includes('1 из 5'),'Submit redirect reset broken');
  for(const path of ['/cases.html','/team.html','/case.html','/success.html','/account.html','/account-project.html','/account-settings.html','/legal/privacy.html','/legal/consent.html']){
    const result = await page.goto(base+path,{waitUntil:'domcontentloaded'});
    check(result?.ok(),'Route broken '+path);
  }
  await page.close();
  process.stdout.write('Brief, promo, iframe values, reset, and route smoke tests PASS\n');
} finally {
  await browser.close();
}
