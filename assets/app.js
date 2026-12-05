'use strict';

const $ = selector => document.querySelector(selector);
const page = document.body.dataset.page;
const params = new URLSearchParams(location.search);
const kinds = { presentation: 'Презентации и отчёты', event: 'Видео с мероприятий', creator: 'Ролики для авторов' };
const durations = ['До 1 минуты', 'От 1 до 5 минут', 'Более 5 минут'];
const volumes = ['До 30 минут', 'От 30 минут до 2 часов', 'Более 2 часов'];
const materials = ['Видеозаписи', 'Фото и графика', 'Записи и фотографии', 'Только идея'];
const deadlines = ['Обычный срок', 'Срочный монтаж'];
const price = amount => amount.toLocaleString('ru-RU') + ' ₽';
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[ch]);
const pairs = rows => '<dl>' + rows.map(([k,v]) => '<dt>'+escape(k)+'</dt><dd>'+escape(v)+'</dd>').join('') + '</dl>';
const menu = $('#mainNav');
$('#menuToggle').onclick = event => {
  const open = menu.classList.toggle('open');
  event.currentTarget.setAttribute('aria-expanded', open);
  event.currentTarget.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
};
menu.querySelector('[href="'+page+'.html"]')?.setAttribute('aria-current','page');
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.classList.contains('open')) {
    $('#menuToggle').click();
    $('#menuToggle').focus();
  }
});

const cmsFetch = (name) => fetch('content/' + name + '.json', {cache:'no-cache'}).then(r => {
  if (!r.ok) throw Error('CMS: ' + name);
  return r.json();
});
const safeAsset = value => {
  const v=String(value||'').trim();
  if (/^https:\/\/[a-z0-9.-]+(?::\d+)?\/[^\s]*$/i.test(v)) return v;
  if (/^\/?assets\/[a-z0-9/_\-.]+$/i.test(v) && !v.includes('..')) return v;
  return '';
};
const safeLink = value => {
  const v=String(value||'').trim();
  if (/^(index|cases|case|brief|team|contacts|success)\.html(?:[?#][a-z0-9%&=._\/-]*)?$/i.test(v)) return v;
  if (/^https:\/\/[a-z0-9.-]+(?:\/[^\s]*)?$/i.test(v)) return v;
  return 'index.html';
};
async function catalog() {
  const data=await cmsFetch('cases');
  if (!Array.isArray(data)) throw Error('Формат кейсов');
  const ids=new Set();
  return data.filter(r => {
    if (!r || typeof r!=='object' || typeof r.id!=='string' || !/^[a-z0-9-]+$/.test(r.id) || ids.has(r.id)) return false;
    ids.add(r.id);
    return r.published!==false && Object.hasOwn({...kinds,longform:true},r.category);
  }).sort((a,b)=>(Number(a.sort)||0)-(Number(b.sort)||0));
}
async function showCatalog() {
  const status = $('#catalogStatus') || $('#detail');
  try {
    const rows = await catalog();
    if (page === 'case') {
      const row = rows.find(item => item.id === params.get('id'));
      if (!row) {
        status.innerHTML = '<h1>Кейс не найден</h1><a class="textlink" href="cases.html">Открыть каталог</a>';
        return;
      }
      document.title = (row.subtitle||row.title) + ' · ТАБЕЛЬ';
      const video=safeAsset(row.video);
      const cover=safeAsset(row.cover);
      const gallery=(Array.isArray(row.gallery)?row.gallery:[]).map(path=>safeAsset(path)).filter(Boolean);
      const media=video ? '<div class="video-shell"><video controls playsinline preload="metadata" aria-label="'+escape(row.subtitle||row.title)+'" poster="'+escape(cover)+'" src="'+escape(video)+'"></video></div>' :
        (cover?'<img class="case-hero-image" src="'+escape(cover)+'" alt="'+escape(row.subtitle||row.title)+'">':'');
      status.innerHTML = '<a class="textlink" href="cases.html?category='+escape(row.category)+'">К каталогу</a><p class="eyebrow">Портфолио / '+escape(row.title)+'</p><h1 class="section-title">'+escape(row.subtitle||row.title)+'</h1>'+media+
        (row.description?'<p class="section-lead">'+escape(row.description)+'</p>':'')+
        '<div class="detail-copy">'+[['Задача',row.task],['Монтаж и графика',row.method],['Результат',row.result]].map(([k,v])=>'<div><h2>'+k+'</h2><p>'+escape(v)+'</p></div>').join('')+'</div>'+
        (gallery.length?'<div class="case-gallery">'+gallery.map(path=>'<img loading="lazy" src="'+escape(path)+'" alt="Дополнительный материал кейса">').join('')+'</div>':'')+
        '<a class="button" href="brief.html?type='+escape(row.category==='longform'?'creator':row.category)+'">Заказать похожее видео</a>';
      return;
    }
    function filter(key) {
      const matches = rows.filter(r => key==='all' || r.category===key);
      $('#catalog').innerHTML = matches.map(r => {
        const cover=safeAsset(r.gif)||safeAsset(r.cover);
        return '<article class="case-card"><a href="case.html?id='+encodeURIComponent(r.id)+'">'+
          (cover?'<img class="case-thumb" loading="lazy" src="'+escape(cover)+'" alt="'+escape(r.subtitle||r.title)+'">':'<div class="case-thumb"></div>')+
          '<div class="case-body"><div><span class="eyebrow">'+escape(r.title)+'</span><h3>'+escape(r.subtitle||r.title)+'</h3><p>'+escape(r.task||'')+'</p></div></div></a></article>';
      }).join('');
      status.textContent = matches.length ? 'Показано кейсов: '+matches.length : 'Кейсов в этой категории пока нет. Выберите «Все».';
      document.querySelectorAll('[data-filter]').forEach(btn => {
        const active = btn.dataset.filter === key;
        btn.classList.toggle('active',active);
        btn.setAttribute('aria-pressed',active);
      });
    }
    document.querySelectorAll('[data-filter]').forEach(btn => btn.onclick = () => {
      const key = btn.dataset.filter;
      history.replaceState(null,'',key==='all'?'cases.html':'?category='+key);
      filter(key);
    });
    filter(new URLSearchParams(location.search).get('category') || 'all');
  } catch {
    status.innerHTML = '<p>Не удалось загрузить каталог. Попробуйте обновить страницу.</p><button class="filter" type="button">Повторить загрузку</button>';
    status.querySelector('button').onclick = showCatalog;
  }
}

if (page==='cases'||page==='case') showCatalog();
if (page==='success') showReceipt();
async function showReceipt() {
  const box = $('#receipt');
  box.textContent = 'Проверяем подтверждение…';
  try {
    const response = await fetch('api/receipt', {cache:'no-store',signal:AbortSignal.timeout(8000)});
    if (!response.ok) throw Error();
    const receipt = await response.json();
    if (receipt.status !== 'sent' || !receipt.number) throw Error();
    $('h1').textContent = 'Ваша заявка принята';
    box.innerHTML = pairs([['Номер заявки',receipt.number],['Дата отправки',new Date(receipt.sent).toLocaleString('ru-RU')],...Object.entries(receipt.summary)])+
      '<p>Команда рассмотрит задачу и свяжется с вами по указанному контакту для уточнения материалов, сроков и стоимости.</p>';
  } catch {
    box.innerHTML = '<p>Подтверждённая отправка в этом браузере не найдена или сервер недоступен.</p><a class="textlink" href="brief.html">Вернуться к брифу</a>';
  }
}


// Данные публичных страниц редактируются в Pages CMS через JSON. Эти данные не содержат заявок.
async function applyCmsContent() {
  const txt=(sel,v)=>{if(typeof v==='string'){const n=$(sel);if(n)n.textContent=v;}};
  try {
    const site=await cmsFetch('site');
    document.querySelectorAll('.brand').forEach(el=>{
      const first=Array.from(el.childNodes).find(n=>n.nodeType===Node.TEXT_NODE);
      if(first && site.title) first.textContent=site.title;
    });
    if(site.navigation && Array.isArray(site.navigation) && $('#mainNav')){
      $('#mainNav').innerHTML=site.navigation.map(item=>{
        if(!item||!item.label)return '';
        const url=safeLink(item.url);
        const current=url.split(/[?#]/)[0]===location.pathname.split('/').pop()?' aria-current="page"':'';
        return '<a href="'+escape(url)+'"'+current+'>'+escape(item.label)+'</a>';
      }).join('')+
      '<a class="nav-cta" href="'+escape(safeLink(site.primaryNavUrl))+'">'+escape(site.primaryNavLabel||'Оставить заявку')+'</a>';
    }
    txt('.foot p',site.footerNote);
    const desc=$('meta[name=description]')||document.createElement('meta');
    desc.name='description';desc.content=site.seoDescription||'ТАБЕЛЬ — монтаж видео';
    if(!desc.parentNode)document.head.append(desc);
    const og=$('meta[property="og:image"]')||document.createElement('meta');
    og.setAttribute('property','og:image');og.content=safeAsset(site.ogImage)?new URL(safeAsset(site.ogImage),location.href).href:'';
    if(!og.parentNode)document.head.append(og);
    if(safeAsset(site.logo)){
      document.querySelectorAll('.brand').forEach(el=>{
        const text=Array.from(el.childNodes).find(n=>n.nodeType===Node.TEXT_NODE);
        if(text)text.textContent='';
        const img=document.createElement('img');img.className='brand-logo';
        img.src=safeAsset(site.logo);img.alt=site.title||'ТАБЕЛЬ';
        el.prepend(img);
      });
    }
    if(safeAsset(site.favicon)){
      const icon=$('link[rel=icon]')||document.createElement('link');
      icon.rel='icon';icon.href=safeAsset(site.favicon);
      if(!icon.parentNode)document.head.append(icon);
    }
    if(page==='contacts'){
      txt('#contactEyebrow',site.title?'05 / '+site.title+' / КОНТАКТЫ':'05 / КОНТАКТЫ');
      const e=$('#contactEmail'),t=$('#contactTelegram');
      if(e){e.textContent=site.email||'';e.href='mailto:'+(site.email||'').replace(/[^a-z0-9@._+-]/gi,'');}
      if(t){t.textContent=site.telegram||'';t.href=/^https:\/\/t\.me\/[A-Za-z0-9_]+$/.test(site.telegramUrl||'')?site.telegramUrl:'https://t.me/yulvim';}
    }
    const sections=await cmsFetch('sections').catch(()=>({}));
    if(page==='index'){
      txt('.contacts .section-title',sections.indexContactTitle);
      txt('.contacts p',sections.indexContactDescription);
      txt('.contacts .button',sections.indexContactButton);
    }
    if(page==='cases'){
      txt('.cases h1.section-title',sections.casesHeading);
      txt('.cases p.section-lead',sections.casesDescription);
    }
    if(page==='team'){
      txt('.team h1.section-title',sections.teamHeading);
      txt('.team p.section-lead',sections.teamDescription);
      txt('.team-work h2',sections.teamProcessHeading);
      txt('.team-work p',sections.teamProcessDescription);
      txt('.team-work .button',sections.teamButton);
    }
    if(page==='index'){
      txt('.hero-copy',null);
      const home=await cmsFetch('home');
      const title=$('.hero h1.display');
      if(title){const accent=document.createElement('span');accent.className='accent';accent.textContent=home.headlineSecond||'';title.replaceChildren(document.createTextNode(home.headlineFirst||''),accent);}
      txt('.hero .eyebrow',home.eyebrow);
      txt('.hero-copy',home.description);
      txt('.video-label',home.showreelLabel);
      txt('.videohint',home.showreelHint);
      ['captionOne','captionTwo','captionThree'].forEach((key,i)=>txt('.film-captions span:nth-child('+(i+1)+')',home[key]));
      txt('.hero-actions .button',home.primaryText);txt('.hero-actions .textlink',home.secondaryText);
      const primary=$('.hero-actions .button'),secondary=$('.hero-actions .textlink');
      if(primary)primary.href=safeLink(home.primaryUrl);
      if(secondary)secondary.href=safeLink(home.secondaryUrl);
      txt('.services .eyebrow',home.servicesEyebrow);
      txt('.services .section-title',home.servicesHeading);
      txt('.cases .eyebrow',home.workflowEyebrow);
      txt('.cases .section-title',home.workflowHeading);
      txt('.cases .section-lead',home.workflowDescription);
      const steps=$('.cases .steps');
      if(steps && Array.isArray(home.workflowSteps))steps.replaceChildren(...home.workflowSteps.map(value=>{const li=document.createElement('li');li.textContent=value;return li;}));
      if(typeof home.seoTitle==='string'&&home.seoTitle)document.title=home.seoTitle;
      const shell=$('.hero .video-shell'),vid=shell?.querySelector('video');
      const poster=safeAsset(home.showreelPoster),gif=safeAsset(home.showreelGif),video=safeAsset(home.showreelVideo);
      const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(gif && !reduced && vid){
        const img=document.createElement('img');img.className='showreel-gif';img.src=gif;img.alt='Анимированный шоурил ТАБЕЛЬ';
        img.width=1320;img.height=743;img.decoding='async';vid.replaceWith(img);
      }else if(vid){
        if(video)vid.src=video;
        if(poster)vid.poster=poster;
        vid.loop=true;
        vid.autoplay=home.autoplay===true&&!reduced;
        vid.muted=vid.autoplay;
        vid.controls=!vid.autoplay;vid.playsInline=true;
        if(vid.autoplay)vid.play().catch(()=>{vid.controls=true;});
      }
      const services=await cmsFetch('services');
      const grid=$('.services-grid');
      if(grid&&Array.isArray(services))grid.innerHTML=services.filter(item=>item&&item.title).map(item=>
        '<article class="service reveal"><span class="service-no mono">'+escape(item.number)+'</span><h3>'+escape(item.title)+'</h3><p>'+escape(item.description)+'</p><a class="textlink" href="cases.html?category='+encodeURIComponent(item.id||'presentation')+'">'+escape(item.buttonLabel||'Посмотреть формат')+'</a></article>').join('');
    }
    if(page==='team'){
      const people=await cmsFetch('team');
      const grid=$('.team-grid');
      if(grid&&Array.isArray(people)){
        grid.innerHTML=people.filter(p=>p&&p.visible!==false).sort((a,b)=>(a.sort||0)-(b.sort||0)).map((p,i)=>{
          const image=safeAsset(p.photo);
          return '<article class="reveal"><div class="team-image '+['one','two','three'][i%3]+'">'+(image?'<img loading="lazy" alt="'+escape(p.alt||p.name||p.role)+'" src="'+escape(image)+'">':'')+
            '<span class="mono">'+String(i+1).padStart(2,'0')+' / '+escape(p.competences||'КОМАНДА')+'</span><span class="team-num">'+String(i+1).padStart(2,'0')+'</span></div>'+
            (p.name?'<p class="mono">'+escape(p.name)+'</p>':'')+'<h3>'+escape(p.role)+'</h3><p>'+escape(p.description)+'</p></article>';
        }).join('');
      }
    }
    if(page==='contacts'){
      const contact=await cmsFetch('contacts');
      txt('#contactEyebrow',contact.eyebrow);
      txt('#contactHeading',contact.heading);
      txt('#contactDescription',contact.description);
      txt('#contactBrief',contact.buttonText);
    }
  } catch (error) {
    // Статическая HTML-версия остаётся доступной даже при временной ошибке CMS-файлов.
    console.warn('Не удалось загрузить настройки контента:',error);
  }
}
applyCmsContent();
