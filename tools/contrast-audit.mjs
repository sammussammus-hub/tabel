
import {chromium} from 'playwright';
import axe from 'axe-core';

const base='http://127.0.0.1:8765/';
const pages=[
 ['Главная','index.html'],
 ['Кейсы','cases.html'],
 ['Карточка кейса','case.html?id=presentation-01'],
 ['Команда','team.html'],
 ['Заявка','brief.html'],
 ['Результат заявки','success.html'],
 ['Личный кабинет','account.html'],
 ['Проект','account-project.html?project=event-demo'],
 ['Настройки кабинета','account-settings.html'],
 ['Политика','legal/privacy.html'],
 ['Согласие','legal/consent.html'],
 ['Журнал итераций','iterations.html']
];
const browser=await chromium.launch({headless:true});
const all=[];
const unique=new Map();
const errors=[];
function put(page,viewport,state,node){
  const checks=[...(node.any||[]),...(node.all||[])].map(c=>c.data).filter(Boolean);
  const el={page,viewport,state,target:node.target?.[0],html:node.html?.slice(0,200),checks,summary:node.failureSummary?.slice(0,300)};
  const key=JSON.stringify({target:el.target,checks});
  if(!unique.has(key))unique.set(key,{...el,samples:[page+" / "+viewport+" / "+state]});
  else unique.get(key).samples.push(page+" / "+viewport+" / "+state);
}
async function scan(page,title,viewport,state){
  const results=await page.evaluate(async ()=>
    window.axe.run(document,{runOnly:{type:'rule',values:['color-contrast']},resultTypes:['violations','incomplete','passes']})
  );
  for(const node of (results.violations.flatMap(x=>x.nodes)))put(title,viewport,state,node);
  const incomplete=results.incomplete.find(x=>x.id==='color-contrast');
  const violation=results.violations.find(x=>x.id==='color-contrast');
  return {state,violations:violation?.nodes.length||0,incomplete:incomplete?.nodes.length||0,passes:results.passes.find(x=>x.id==='color-contrast')?.nodes.length||0};
}
async function paletteUI(page){
  return await page.evaluate(()=>{
    const selectors=['.service-montage-cta','.service-montage-index','.nav-cta','.wf-clip','.wf-index','.button.soft','.button','.eyebrow','.muted','.field input','.field select','.filter','.filter.active','.account-sidenav a','.account-chip','.account-stat','.team-image','.textlink','.brief-side'];
    return selectors.flatMap(sel=>[...document.querySelectorAll(sel)].slice(0,2).map(el=>{
      const c=getComputedStyle(el),pa=getComputedStyle(el.parentElement||el);
      return {sel,tag:el.tagName,color:c.color,bg:c.backgroundColor,border:c.borderTopColor,borderWidth:c.borderTopWidth,parentBg:pa.backgroundColor,text:el.innerText?.trim().slice(0,38)};
    }));
  });
}
try{
 for(const width of [390,1440]){
   for(const [title,route] of pages){
    const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
    await page.route(/https:\/\/forms\.yandex\.ru\//,r=>r.fulfill({status:200,contentType:r.request().url().includes('embed.js')?'text/javascript':'text/html',body:r.request().url().includes('embed.js')?'/*iframe*/':'<html><body>Educational external form — not audited</body></html>'}));
    page.on('pageerror',e=>errors.push({title,width,error:e.message}));
    try{
      const response=await page.goto(base+route,{waitUntil:'domcontentloaded'});
      if(!response?.ok())errors.push({title,width,status:response?.status()});
      await page.evaluate(async()=>{await document.fonts.ready;});
      await page.waitForTimeout(170);
      await page.evaluate(axe.source);
      const scans=[await scan(page,title,width,'default')];
      const ui=await paletteUI(page);
      if(title==='Главная'){
        const cta=page.locator('.service-montage-cta').first();
        if(await cta.count()){await cta.hover();scans.push(await scan(page,title,width,'service-cta-hover'));}
        const stage=page.locator('#workflow .wf-clip').nth(1);
        if(await stage.count()){await stage.hover();scans.push(await scan(page,title,width,'timeline-hover'));}
      }
      if(title==='Кейсы'){
        const f=page.locator('.filter').nth(1);
        if(await f.count()){await f.click();scans.push(await scan(page,title,width,'filter-selected'));}
      }
      if(width===390&&(title==='Главная'||title==='Заявка')){
        const menu=page.locator('.menubtn').first();
        if(await menu.count()){await menu.click();scans.push(await scan(page,title,width,'mobile-menu-open'));}
      }
      all.push({page:title,viewport:width,route,scans,ui:ui.slice(0,20)});
    }catch(e){errors.push({title,width,error:String(e).slice(0,500)})}
    await page.close();
   }
 }
 console.log('CONTRAST_SUMMARY_BEGIN');
 console.log(JSON.stringify({scans:all.map(({page,viewport,scans})=>({page,viewport,scans})),issueCount:unique.size,issues:[...unique.values()].slice(0,100),errors},null,2));
 console.log('CONTRAST_SUMMARY_END');
 console.log('UI_SAMPLES_BEGIN');
 console.log(JSON.stringify(all.filter(x=>['Главная','Заявка','Кейсы','Личный кабинет'].includes(x.page)).map(x=>({page:x.page,viewport:x.viewport,ui:x.ui})),null,2));
 console.log('UI_SAMPLES_END');
}finally{
 await browser.close();
}
