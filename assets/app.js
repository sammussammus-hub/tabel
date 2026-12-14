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
const menuToggle = $('#menuToggle');
function setMenuOpen(open) {
  menu.classList.toggle('open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
}
menuToggle.addEventListener('click', () => setMenuOpen(!menu.classList.contains('open')));
menu.querySelector('[href="'+(page === 'index' ? '#top' : page+'.html')+'"]')?.setAttribute('aria-current','page');
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.classList.contains('open')) {
    setMenuOpen(false);
    menuToggle.focus();
  }
});
// An internal navigation click must not re-download the current document.
// This matters in iOS in-app browsers, which visibly flash/repaint on reload.
document.addEventListener('click', event => {
  const link = event.target.closest?.('a[href]');
  if (!link || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
  let destination;
  try { destination = new URL(link.href, location.href); } catch { return; }
  if (destination.origin !== location.origin ||
      destination.pathname !== location.pathname) return;
  const rawHref = link.getAttribute('href') || '';
  // An explicitly different query is a real navigation to another state.
  // A plain link to the current file must not reload the whole document just
  // because the current page has ?category=... or ?promo=... in its URL.
  if (destination.search !== location.search && rawHref.includes('?')) return;
  if (menu.contains(link)) setMenuOpen(false);
  if (!destination.hash) {
    event.preventDefault();
    if (page === 'cases' && destination.search === '' && location.search) {
      // Reset the existing catalog without fetching the same page again.
      const all = document.querySelector('[data-filter="all"]');
      if (all) all.click();
      else history.replaceState(null, '', 'cases.html');
    }
    window.scrollTo({top:0,behavior:'smooth'});
  }
});
async function catalog() {
  const res = await fetch('assets/cases.tsv?v=itogi-4', {cache:'no-store'});
  if (!res.ok) throw new Error('table');
  const [header,...lines] = (await res.text()).trim().split(/\r?\n/);
  const keys = header.split('\t');
  if (!['id','category','title','task','method','result','subtitle'].every(k => keys.includes(k))) throw new Error('header');
  return lines.filter(Boolean).map(line => {
    const values = line.split('\t');
    const row = Object.fromEntries(keys.map((key,i) => [key, values[i]]));
    if (values.length !== keys.length || !Object.hasOwn(kinds,row.category) || !/^[a-z0-9-]+$/.test(row.id)) throw new Error('row');
    return row;
  });
}
function caseMedia(row) {
  if(row.id==='event-01')return {base:'event-itogi',label:'Кейс',caption:'Анимационная заставка · 15 секунд · без звука',vertical:false};
  return row.id==='creator-01'
    ? {base:'creator-pils',label:'Кейс',caption:'Вертикальный ролик · 13 секунд · со звуком',vertical:true}
    : {base:row.category,label:'Демо',caption:'Фрагмент студийного 3D-ролика · 2 секунды · без звука',vertical:false};
}
async function showCatalog() {
  const status = $('#catalogStatus') || $('#detail');
  try {
    const rows = await catalog();
    if (page === 'case') {
      const row = rows.find(item => item.id === params.get('id'));
      if (!row) {
        status.innerHTML = '<h1>Формат не найден</h1><a class="textlink" href="cases.html">Открыть каталог</a>';
        return;
      }
      document.title = row.subtitle + ' · ТАБЕЛЬ';
      const media=caseMedia(row);
      status.innerHTML = '<a class="textlink" href="cases.html?category='+row.category+'">К каталогу</a><p class="eyebrow">'+(media.label==='Кейс'?'Кейс':'Демонстрационный материал')+' / '+escape(row.title)+'</p><h1 class="section-title">'+escape(row.subtitle)+'</h1><div class="video-shell'+(media.vertical?' video-shell-vertical':'')+'"><video controls playsinline preload="metadata" aria-label="'+escape(row.subtitle)+'" poster="assets/media/'+media.base+'.webp" src="assets/media/'+media.base+'.mp4"></video></div><p>'+media.caption+'</p><div class="detail-copy">'+[['Задача',row.task],['Монтаж и графика',row.method],['Результат',row.result]].map(([k,v])=>'<div><h2>'+k+'</h2><p>'+escape(v)+'</p></div>').join('')+'</div><a class="button" href="request.html?type='+row.category+'">'+'Заказать похожее видео'+'</a> <a class="textlink" href="brief.html?type='+row.category+'">Рассчитать стоимость</a>';
      return;
    }
    function filter(key) {
      const matches = rows.filter(r => key==='all' || r.category===key);
      $('#catalog').innerHTML = matches.map(r => '<article class="case-card"><a href="case.html?id='+r.id+'"><img class="case-thumb" src="assets/media/'+(r.id==='creator-01'?'creator-rils-cover':caseMedia(r).base)+'.webp" alt=""><div class="case-body"><div><span class="eyebrow">'+caseMedia(r).label+' / '+escape(r.title)+'</span><h3>'+escape(r.subtitle)+'</h3><p>'+escape(r.task)+'</p></div></div></a></article>').join('');
      status.textContent = matches.length ? 'Показано форматов: '+matches.length : 'Форматов в этой категории пока нет. Выберите «Все».';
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
    status.innerHTML = '<p>Не удалось загрузить таблицу форматов.</p><button class="filter" type="button">Повторить загрузку</button>';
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


/* Keep the silent hero film running while visible, including after iOS Safari
   collapses browser chrome, restores a tab, or interrupts autoplay on scroll.
   Never seek on scroll: retaining currentTime prevents visual jumps. */
if (page === 'index') {
  const film = document.querySelector('#home .hero-background-video');
  const hero = document.querySelector('#home');
  if (film && hero) {
    film.muted = true;
    film.defaultMuted = true;
    film.loop = true;
    film.playsInline = true;
    film.setAttribute('playsinline', '');
    film.setAttribute('webkit-playsinline', '');
    let onScreen = true;
    let lastAttempt = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const ensureFilm = () => {
      if (document.hidden || !onScreen || reducedMotion.matches || !film.isConnected || !film.paused) return;
      const now = performance.now();
      if (now - lastAttempt < 450) return;
      lastAttempt = now;
      const promise = film.play();
      if (promise && typeof promise.catch === 'function') promise.catch(() => {});
    };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        onScreen = !!entries[0]?.isIntersecting;
        if (onScreen) ensureFilm();
      }, {threshold:0.01}).observe(hero);
    }
    film.addEventListener('pause', ensureFilm);
    film.addEventListener('canplay', ensureFilm);
    film.addEventListener('ended', () => {
      if (film.ended) film.currentTime = 0;
      ensureFilm();
    });
    document.addEventListener('visibilitychange', ensureFilm);
    window.addEventListener('pageshow', ensureFilm);
    window.addEventListener('focus', ensureFilm);
    window.addEventListener('scroll', ensureFilm, {passive:true});
    ensureFilm();
  }
}
