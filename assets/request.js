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
})();
