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
function loadDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem('tabel.brief.v1'));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}
function persist(key, record) {
  const data = JSON.stringify(record);
  localStorage.setItem(key, data);
  if (localStorage.getItem(key) !== data) throw new Error('storage');
}
async function catalog() {
  const res = await fetch('assets/cases.tsv');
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
      status.innerHTML = '<a class="textlink" href="cases.html?category='+row.category+'">К каталогу</a><p class="eyebrow">Демонстрационный материал / '+escape(row.title)+'</p><h1 class="section-title">'+escape(row.subtitle)+'</h1><div class="video-shell"><video controls playsinline preload="metadata" aria-label="'+escape(row.subtitle)+'" poster="assets/media/'+row.category+'.webp" src="assets/media/'+row.category+'.mp4"></video></div><p>Фрагмент студийного 3D-ролика · 2 секунды · без звука</p><div class="detail-copy">'+[['Задача',row.task],['Монтаж и графика',row.method],['Результат',row.result]].map(([k,v])=>'<div><h2>'+k+'</h2><p>'+escape(v)+'</p></div>').join('')+'</div><a class="button" href="brief.html?type='+row.category+'">'+(row.category==='creator'?'Рассчитать похожее видео':'Заказать похожее видео')+'</a>';
      return;
    }
    function filter(key) {
      const matches = rows.filter(r => key==='all' || r.category===key);
      $('#catalog').innerHTML = matches.map(r => '<article class="case-card"><a href="case.html?id='+r.id+'"><img class="case-thumb" src="assets/media/'+r.category+'.webp" alt=""><div class="case-body"><div><span class="eyebrow">Демо / '+escape(r.title)+'</span><h3>'+escape(r.subtitle)+'</h3><p>'+escape(r.task)+'</p></div></div></a></article>').join('');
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
function estimate(d) {
  if (!Object.hasOwn(kinds,d.type) || !durations.includes(d.duration) || !volumes.includes(d.volume)) return null;
  const base = {presentation:3,event:4,creator:2}[d.type];
  const hours = base + [0,2,5][durations.indexOf(d.duration)] + [0,2,4][volumes.indexOf(d.volume)] + (d.graphics?2:0) + (d.ai?2:0);
  const factor = d.deadline === deadlines[1] ? 1.25 : 1;
  return {hours,factor,total:hours*1500*factor};
}
function summary(d, calc = estimate(d)) {
  return pairs([['Тип видео',kinds[d.type]],['Хронометраж',d.duration],['Исходники',d.material],['Объём',d.volume],['Срок',d.deadline],['Графика',d.graphics?'Да':'Нет'],['ИИ-сцены',d.ai?'Да':'Нет'],['Учебная оценка',calc && price(calc.total)]].filter(([,v])=>v));
}
function wizard() {
  const d = loadDraft();
  const incoming = params.get('type');
  if (Object.hasOwn(kinds,incoming)) {
    d.type=incoming; d.step=0;
    history.replaceState(null,'','brief.html');
  }
  let step = Number.isInteger(d.step) ? Math.min(4,Math.max(0,d.step)) : 0;
  const missing = [!Object.hasOwn(kinds,d.type),!durations.includes(d.duration),!materials.includes(d.material)||!volumes.includes(d.volume),!deadlines.includes(d.deadline)].indexOf(true);
  if (missing>=0) step=Math.min(step,missing);
  function save() {
    try { persist('tabel.brief.v1',{...d,step}); $('#message').textContent=''; return true; }
    catch { $('#message').textContent='Не удалось сохранить бриф. Проверьте доступ к хранилищу браузера и повторите.'; return false; }
  }
  function options(label,key,values) {
    return '<fieldset><legend>'+label+'</legend>'+values.map(([value,text])=>'<label class="option"><input type="radio" name="'+key+'" value="'+escape(value)+'" required '+(d[key]===value?'checked':'')+'>'+escape(text)+'</label>').join('')+'</fieldset>';
  }
  const opts = arr => arr.map(v=>[v,v]);
  function updateEstimate() {
    const calc = estimate(d);
    $('#estimate').innerHTML=calc?'<strong>'+price(calc.total)+'</strong><p>'+calc.hours+' ч × 1 500 ₽'+(calc.factor>1?' × 1,25':'')+'</p>':'<p>Выберите формат, хронометраж и объём исходников, чтобы увидеть расчёт.</p>';
  }
  function render() {
    const scenes = ['Какое видео вам нужно?','Какой хронометраж?','Какие материалы уже есть?','Когда нужен результат?','Проверьте параметры'];
    const extra = (name,label)=>'<label class="option"><input type="checkbox" name="'+name+'" '+(d[name]?'checked':'')+'>'+label+'</label>';
    const views = [()=>options(scenes[0],'type',Object.entries(kinds)),()=>options(scenes[1],'duration',opts(durations)),()=>options(scenes[2],'material',opts(materials))+options('Объём материала для просмотра','volume',opts(volumes)),()=>options(scenes[3],'deadline',opts(deadlines))+'<fieldset><legend>Дополнительные опции</legend>'+extra('graphics','Монтажная графика')+extra('ai','ИИ-сцены')+'</fieldset>',()=>'<h2>'+scenes[4]+'</h2>'+summary(d)];
    $('#questions').innerHTML=views[step]();
    $('#count').textContent='Шаг '+(step+1)+' из 5';
    $('#progress').value=step+1;
    $('#back').disabled=step===0;
    $('#next').textContent=step===4?'Перейти к заявке':'Продолжить';
    updateEstimate();
  }
  $('#wizard').onchange=e=>{
    d[e.target.name]=e.target.type==='checkbox'?e.target.checked:e.target.value;
    save(); updateEstimate();
  };
  $('#back').onclick=()=>{ step--; save(); render(); };
  $('#wizard').onsubmit=e=>{
    e.preventDefault();
    if (step===4) { if(save()) location.href='request.html'; return; }
    step++; if (!save()) { step--; return; } render();
  };
  render(); save();
}
function request() {
  const form=$('#requestForm');
  const d=loadDraft();
  const type=form.elements.type;
  type.innerHTML='<option value="">Выберите формат</option>'+Object.entries(kinds).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('');
  type.value=Object.hasOwn(kinds,d.type)?d.type:'';
  function refresh() { $('#summary').innerHTML=d.duration?summary({...d,type:type.value}):'<p>Можно заполнить заявку сразу или пройти бриф для оценки.</p>'; }
  type.onchange=refresh; refresh();
  const today=new Date();
  form.elements.date.min=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
  form.oninput=e=>e.target.setCustomValidity('');
  form.onsubmit=e=>{
    e.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    for (const key of ['name','contact','description']) {
      if (!data[key].trim()) { form.elements[key].setCustomValidity('Заполните поле.'); form.elements[key].reportValidity(); return; }
    }
    if (!/^(?:[^\s@]+@[^\s@]+\.[^\s@]+|@[\w]{3,}|\+?[\d\s()\-]{7,})$/.test(data.contact.trim()) || (/^[+\d\s()-]+$/.test(data.contact.trim()) && data.contact.replace(/\D/g,'').length<7)) {
      form.elements.contact.setCustomValidity('Укажите email, телефон или Telegram в формате @имя латиницей.'); form.elements.contact.reportValidity(); return;
    }
    for (const line of data.links.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)) {
      try { if (!['http:','https:'].includes(new URL(line).protocol)) throw Error(); }
      catch {form.elements.links.setCustomValidity('Введите полные ссылки с https:// или http://, по одной на строку.');form.elements.links.reportValidity();return;}
    }
    try {
      const id=crypto.randomUUID();
      const brief={...d,type:data.type};
      const order={id,created:new Date().toISOString(),data,brief,cost:estimate(brief)};
      persist('tabel.order.'+id,order);
      form.querySelector('button').disabled=true;
      location.assign('success.html?id='+id);
    } catch { $('#message').textContent='Не удалось сохранить заявку на устройстве. Проверьте доступ и свободное место в хранилище браузера. Данные остались в форме.'; }
  };
  window.addEventListener('pageshow',()=>{form.querySelector('button').disabled=false;});
}
function receipt() {
  const id=params.get('id');
  let order;
  try { if (id) order=JSON.parse(localStorage.getItem('tabel.order.'+id)); }
  catch { $('#receipt').textContent='Не удалось прочитать сохранённую заявку в этом браузере.';return; }
  if (!order?.data || order.id!==id || !order.brief) { $('#receipt').innerHTML='<p>В этом браузере заявка с таким номером не найдена.</p><a class="textlink" href="request.html">Оформить заявку</a>';return; }
  const v=order.data;
  $('#receipt').innerHTML='<h2>Заявка сохранена в этом браузере</h2><p>Номер заявки</p><p class="mono receipt-id">'+escape(id)+'</p>'+pairs([['Имя',v.name],['Контакт',v.contact],['Задача',v.description],['Желаемая дата',v.date||'По согласованию'],['Ссылки на исходники',v.links||'Не указаны']])+summary(order.brief,order.cost);
}
if (page==='cases'||page==='case') showCatalog();
if (page==='brief') wizard();
if (page==='request') request();
if (page==='success') receipt();
