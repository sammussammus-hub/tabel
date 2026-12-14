'use strict';
(function(){
  const form=document.getElementById('quick-request'), contact=document.getElementById('quick-contact'), result=document.getElementById('quick-result'), error=document.getElementById('quick-error');
  const q=new URLSearchParams(location.search);
  let calculation=null;
  if(q.get('from')==='brief'){try{calculation=JSON.parse(sessionStorage.getItem('tabel.calculation.v1')||'null');}catch{}}
  const promo=q.get('promo')==='CUT10'||calculation?.promo==='CUT10';
  const typeNames={presentation:'Презентации и отчёты',event:'Видео с мероприятий',creator:'Ролики для авторов'};
  const type=typeNames[q.get('type')]||'';
  const info=document.getElementById('request-estimate');
  const calcUrl=new URL('brief.html',location.href);
  if(promo)calcUrl.searchParams.set('promo','CUT10');
  if(type)calcUrl.searchParams.set('type',q.get('type'));
  for(const id of ['open-calculator','next-brief'])document.getElementById(id).href=calcUrl.href;
  if(calculation&&Number.isFinite(calculation.amount)){info.textContent='Предварительный расчёт: '+price(calculation.amount)+(promo?' · промокод CUT10':'');info.hidden=false;}
  else if(promo){info.textContent='Ваш промокод CUT10 · скидка 10% на первый заказ';info.hidden=false;}
  function draftText(value){return ['Здравствуйте! Хочу обсудить монтаж видео.','Контакт: '+value,type?'Направление: '+type:'',calculation?.summary?'Параметры: '+calculation.summary:'',Number.isFinite(calculation?.amount)?'Предварительная стоимость: '+price(calculation.amount):'',promo?'Промокод: CUT10':'','Учебная заявка.'].filter(Boolean).join('\n');}
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const value=contact.value.trim();
    const phone=/^\+?[\d\s()\-]+$/.test(value)&&value.replace(/\D/g,'').length>=7&&value.replace(/\D/g,'').length<=15;
    const telegram=/^@?[A-Za-z][A-Za-z0-9_]{4,31}$/.test(value);
    if(!phone&&!telegram){error.textContent='Введите телефон или имя пользователя Telegram, например @example.';error.hidden=false;contact.setAttribute('aria-invalid','true');contact.focus();result.hidden=true;return;}
    error.hidden=true;contact.removeAttribute('aria-invalid');
    const text=draftText(value);
    document.getElementById('quick-draft').textContent=text;
    const url=new URL('https://t.me/yulvim');url.searchParams.set('text',text);
    document.getElementById('telegram-draft').href=url.href;
    result.hidden=false;document.getElementById('copy-status').textContent='';
  });
  contact.addEventListener('input',()=>{error.hidden=true;contact.removeAttribute('aria-invalid');result.hidden=true;});
  document.getElementById('copy-draft').onclick=async()=>{const status=document.getElementById('copy-status');try{await navigator.clipboard.writeText(document.getElementById('quick-draft').textContent);status.textContent='Текст скопирован.';}catch{status.textContent='Выделите и скопируйте сообщение вручную.';}};
  const formUrl=new URL('https://forms.yandex.ru/u/6b15900049af47340487881e');
  formUrl.searchParams.set('iframe','1');
  if(calculation?.summary)formUrl.searchParams.set('brief_summary',calculation.summary);
  else if(promo||type)formUrl.searchParams.set('brief_summary',[type,promo?'Промокод: CUT10':''].filter(Boolean).join(' | '));
  if(Number.isFinite(calculation?.amount))formUrl.searchParams.set('estimate_rub',String(calculation.amount));
  document.getElementById('yandex-request-link').href=formUrl.href;
  document.getElementById('full-request').addEventListener('toggle',e=>{
    if(!e.target.open||document.getElementById('tabel-yandex-order'))return;
    const frame=document.createElement('iframe');frame.id='tabel-yandex-order';frame.className='yandex-form-frame';frame.title='Расширенная учебная заявка ТАБЕЛЬ';frame.name='ya-form-6b15900049af47340487881e';frame.src=formUrl.href;frame.referrerPolicy='strict-origin-when-cross-origin';document.getElementById('yandex-request-mount').append(frame);
    const script=document.createElement('script');script.src='https://forms.yandex.ru/_static/embed.js';script.async=true;document.body.append(script);
  });
  window.addEventListener('message',e=>{const frame=document.getElementById('tabel-yandex-order');if(!frame||e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=='tabel:yandex-form-submitted')return;
    document.getElementById('yandex-request-status').textContent='Возврат из Яндекс Формы. Проверьте подтверждение отправки в форме.';try{sessionStorage.removeItem('tabel.calculation.v1');}catch{};document.getElementById('full-request').open=false;
  });
})();