import {chromium, webkit} from 'playwright';
import fs from 'node:fs/promises';

const server='http://127.0.0.1:8765';
const widths=[320,375,390,430,768];
const engines=[['Chromium',chromium],['WebKit',webkit]];
await fs.mkdir('qa/screenshots',{recursive:true});

for(const [name,engine] of engines){
  const browser=await engine.launch({headless:true});
  try {
    for(const width of widths){
      const page=await browser.newPage({
        viewport:{width,height:844},
        deviceScaleFactor:1,
        isMobile:true,
        hasTouch:true,
      });
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(server+'/',{waitUntil:'domcontentloaded'});
      await page.locator('.hero-video-bg .tk-right').waitFor();
      const metrics=await page.evaluate(()=>{
        const header=document.querySelector('.masthead');
        const hero=document.querySelector('#home');
        const title=document.querySelector('.hero-video-bg .display');
        const second=document.querySelector('.hero-video-bg .tk-edit');
        const video=document.querySelector('.hero-background-video');
        const h=header.getBoundingClientRect();
        const t=title.getBoundingClientRect();
        const sec=second.getBoundingClientRect();
        return {
          heroHeight:hero.getBoundingClientRect().height,
          heroMinHeight:getComputedStyle(hero).minHeight,
          poster:video.getAttribute('poster'),
          bgImage:getComputedStyle(hero.querySelector('.hero-video-layer')).backgroundImage,
          ogTitle:document.querySelector('meta[property="og:title"]')?.content,
          ogDescription:document.querySelector('meta[property="og:description"]')?.content,
          ogImage:document.querySelector('meta[property="og:image"]')?.content,
          bodyWidth:document.documentElement.scrollWidth,
          viewport:document.documentElement.clientWidth,
          headerTop:h.top,
          headerHeight:h.height,
          headerBackground:getComputedStyle(header).backgroundColor,
          headerBackdrop:getComputedStyle(header).backdropFilter,
          titleRight:t.right,
          titleLeft:t.left,
          titleText:title.textContent.trim().replace(/\\s+/g,' '),
          secondRight:sec.right,
          secondVisible:getComputedStyle(second).visibility,
          sources:[...video.querySelectorAll('source')].map(e=>e.getAttribute('src')),
          muted:video.muted,
          loop:video.loop,
          autoplay:video.autoplay,
          canPlayWebm:video.canPlayType('video/webm'),
          canPlayMp4:video.canPlayType('video/mp4')
        };
      });
      if(metrics.heroHeight>630||metrics.heroMinHeight!=='0px')
        throw Error(name+' '+width+' oversized blank mobile hero: '+JSON.stringify(metrics));
      if(metrics.poster!=='assets/media/TABEL_hero_poster.jpg'||!metrics.bgImage.includes('TABEL_hero_poster.jpg'))
        throw Error(name+' '+width+' missing poster fallback');
      if(!metrics.ogTitle?.includes('ТАБЕЛЬ')||!metrics.ogDescription||!metrics.ogImage?.endsWith('/TABEL_telegram_preview_v2.png'))
        throw Error(name+' '+width+' Open Graph preview metadata missing');
      if(metrics.bodyWidth>metrics.viewport+1) throw Error(name+' '+width+' horizontal overflow: '+JSON.stringify(metrics));
      if(Math.abs(metrics.headerTop)>2) throw Error(name+' '+width+' header not flush at top: '+metrics.headerTop);
      if(!metrics.headerBackground.includes('227, 236, 236')) throw Error(name+' '+width+' translucent header: '+metrics.headerBackground);
      if(metrics.titleLeft<0||metrics.titleRight>width+2||metrics.secondRight>width+2||metrics.secondVisible!=='visible')
        throw Error(name+' '+width+' clipping headline: '+JSON.stringify(metrics));
      if(!metrics.titleText.includes('ВАШИ ИСТОРИИ.')||!metrics.titleText.includes('НАШ МОНТАЖ.'))
        throw Error(name+' '+width+' headline missing');
      if(!metrics.loop||!metrics.autoplay||!metrics.muted||metrics.sources.length!==2)
        throw Error(name+' '+width+' video loop or MP4 fallback missing');
      await page.evaluate(()=>{document.documentElement.style.scrollBehavior='auto';window.scrollTo(0,550)});
      await page.waitForTimeout(90);
      const top=await page.locator('.masthead').evaluate(el=>el.getBoundingClientRect().top);
      if(Math.abs(top)>3) throw Error(name+' '+width+' sticky header gap after scroll: '+top);
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.waitForTimeout(90);
      await page.screenshot({path:'qa/screenshots/mobile-hero-'+name+'-'+width+'.png'});
      if(errors.length) throw Error(name+' '+width+' javascript errors '+errors.join('; '));
      console.log(name+' '+width+'px PASS (header, video sources, title, no overflow) '+JSON.stringify(metrics));
      await page.close();
    }
  } finally {await browser.close()}
}
