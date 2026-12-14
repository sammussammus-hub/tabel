'use strict';
(async function startBrief(){
  const form=$('#wizard'),message=$('#message');
  const justSubmitted=params.get('submitted')==='1';
  if(justSubmitted){
    try{sessionStorage.removeItem('tabel.parameters.v2');sessionStorage.removeItem('tabel.calculation.v1');}catch{}
    if(window.parent!==window){window.parent.postMessage({type:'tabel:yandex-form-submitted'},location.origin);$('#mode').textContent='Возврат из Яндекс Формы.';message.innerHTML='<a href="request.html" target="_top">К заявке</a>';return;}
    location.replace('request.html');return;
  }
  $('#mode').textContent='Бриф необязателен: рассчитайте ориентировочную стоимость без контактных данных.';
  let options;
  try{const response=await fetch('assets/options.json');if(!response.ok)throw Error();options=await response.json();}
  catch{message.innerHTML='Не удалось загрузить параметры. <a class="textlink" href="brief.html">Повторить</a>';return;}
  let draft={};try{draft=JSON.parse(sessionStorage.getItem('tabel.parameters.v2')||'{}')||{};}catch{}
  const fields=['type','duration','format','purpose','materials','volume','date','graphics','ai','urgent','promo'];
  const d=Object.fromEntries(fields.filter(k=>Object.hasOwn(draft,k)).map(k=>[k,draft[k]]));
  if(!Array.isArray(d.materials))d.materials=[];
  if(params.get('promo')==='CUT10')d.promo='CUT10';
  const suggested={presentation:options.type[0],event:options.type[2],creator:options.type[3]}[params.get('type')];
  let step=Math.min(2,Math.max(0,Number(draft.step)||0));
  if(suggested){d.type=suggested;step=0;}
  if(!['type','duration','volume'].every(k=>options[k].includes(d[k])))step=0;
  function remember(){try{sessionStorage.setItem('tabel.parameters.v2',JSON.stringify({...Object.fromEntries(fields.map(k=>[k,d[k]])),step}));}catch{}}
  function select(key,label,required=true){return '<label class="field">'+label+'<select '+(required?'required ':'')+'name="'+key+'"><option value="">'+(required?'Выберите вариант':'По согласованию')+'</option>'+options[key].map(v=>'<option '+(d[key]===v?'selected':'')+'>'+escape(v)+'</option>').join('')+'</select></label>';}
  function checkbox(key,label){return '<label class="option"><input type="checkbox" name="'+key+'" '+(d[key]?'checked':'')+'>'+label+'</label>';}
  const summaryRows=()=>[['Тип видео',d.type],['Хронометраж',d.duration],['Объём исходников',d.volume],['Формат',d.format||'По согласованию'],['Назначение',d.purpose||'По согласованию'],['Материалы',d.materials.join(', ')||'По согласованию'],['Желаемая дата',d.date||'По согласованию'],['Графика',d.graphics?'Да':'Нет'],['ИИ-сцены',d.ai?'Да':'Нет'],['Срочный монтаж',d.urgent?'Да':'Нет'],['Промокод',validPromo()?'CUT10 (−10%)':'Нет']];
  function validPromo(){return String(d.promo||'').trim().toUpperCase()==='CUT10';}
  function baseCost() {
    if (![d.type,d.duration,d.volume].every(Boolean)) return null;
    const typeIndex=options.type.indexOf(d.type);
    const durationIndex=options.duration.indexOf(d.duration);
    const volumeIndex=options.volume.indexOf(d.volume);
    if ([typeIndex,durationIndex,volumeIndex].some(index=>index<0)) return null;
    const hours=[3,3,4,2,2][typeIndex]+[0,2,5][durationIndex]+[0,2,4][volumeIndex]+(d.graphics?2:0)+(d.ai?2:0);
    return hours*1500*(d.urgent?1.25:1);
  }
  function cost() {const base=baseCost();return base===null?null:Math.round(base*(validPromo()?0.9:1)*100)/100;}
  function priceBreakdown(){const base=baseCost();if(base===null)return '';return validPromo()?'<div style="font-size:14px;margin-bottom:8px">Без скидки: <s>'+price(base)+'</s><br>Скидка 10%: −'+price(Math.round((base-cost())*100)/100)+'</div><strong style="color:var(--accent)">'+price(cost())+'</strong>':'<strong>'+price(base)+'</strong>';}
  function priceBox() {
    $('#estimate').innerHTML=cost()!=null?priceBreakdown():'<p>Выберите тип, хронометраж и объём исходников.</p>';
  }

  function refreshDateDisplay() {
    const input = form.elements.namedItem('date');
    const display = form.querySelector('.brief-date-display');
    if (!input || !display) return;
    const value = input.value;
    display.textContent = value && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value.slice(8, 10)+'.'+value.slice(5, 7)+'.'+value.slice(0, 4)
      : 'Выберите дату';
    display.closest('.brief-date-control').classList.toggle('has-value', Boolean(value));
  }

  const dateAndOptions=()=>'<label class="field brief-date-field">Желаемая дата монтажа<span class="brief-date-control">'+
        '<span class="brief-date-display" aria-hidden="true">Выберите дату</span>'+
        '<svg class="brief-date-icon" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="1"/><path d="M7 3v4M17 3v4M3 10h18"/></svg>'+
        '<input name="date" type="date" aria-label="Желаемая дата монтажа" value="'+escape(d.date||'')+'"></span></label>'+checkbox('graphics','Монтажная графика')+checkbox('ai','ИИ-сцены')+checkbox('urgent','Срочный монтаж');
  function resultStep(){
    const shortSummary=[d.type,d.duration,d.volume].filter(Boolean).join(' · ');
    return '<div class="brief-checkout"><details class="brief-order-details"><summary class="brief-order-summary"><span class="brief-order-name">Предварительная стоимость</span><strong class="brief-order-price">'+price(cost()??0)+'</strong><span class="brief-order-caption">'+escape(shortSummary)+'</span><span class="brief-order-more">Все параметры расчёта</span></summary><div class="brief-order-content">'+pairs(summaryRows())+'<p class="smallprint">Учебный расчёт, окончательную стоимость согласуем отдельно.</p></div></details>'+
      '<details class="brief-promo-details" '+(d.promo?'open':'')+'><summary>Есть промокод?'+(validPromo()?' · CUT10 применён':'')+'</summary><div class="brief-promo-row"><label class="field">Промокод<input name="promo" id="promoCode" value="'+escape(d.promo||'')+'" placeholder="Введите промокод" autocomplete="off" maxlength="32"></label><button class="button soft" type="button" id="applyPromo">Применить</button></div><p class="smallprint" id="promoStatus" role="status">'+(validPromo()?'Скидка 10% учтена.':d.promo?'Промокод не распознан.':'Введите код, чтобы пересчитать стоимость.')+'</p></details>'+
      '<div class="yandex-form-shell"><h3>Готовы обсудить проект?</h3><p>Перейдите к короткой заявке. Расчёт будет перенесён автоматически; повторно заполнять бриф не потребуется.</p><div class="brief-buttons"><a class="button" id="continueRequest" href="request.html?from=brief">Оставить заявку с расчётом</a><button type="button" id="restartBrief" class="button soft">Новый расчёт</button></div></div></div>';
  }
  function draw(){
    document.querySelector('.brief').classList.toggle('brief--final',step===2);
    const stages=[
      ()=>select('type','Тип видео *')+select('duration','Хронометраж *')+select('volume','Объём исходников *'),
      ()=>dateAndOptions()+'<details class="brief-order-details" style="padding:16px;margin-top:16px"><summary>Уточнить формат и материалы (необязательно)</summary>'+select('format','Формат кадра',false)+select('purpose','Где покажут видео?',false)+'<fieldset><legend>Какие материалы уже есть?</legend>'+options.materials.map(v=>'<label class="option"><input type="checkbox" name="materials" value="'+escape(v)+'" '+(d.materials.includes(v)?'checked':'')+'>'+escape(v)+'</label>').join('')+'</fieldset></details>',
      ()=>resultStep()
    ];
    $('#questions').innerHTML='<h2>'+['Основные параметры','Сроки и опции','Ваш расчёт'][step]+'</h2>'+stages[step]();
    $('#count').textContent='Шаг '+(step+1)+' из 3';$('#progress').value=step+1;
    $('#back').disabled=step===0;$('#next').hidden=step===2;$('#next').textContent=step===1?'Рассчитать стоимость':'Продолжить';
    const apply=$('#applyPromo');if(apply)apply.onclick=()=>{d.promo=String($('#promoCode').value||'').trim().toUpperCase();message.textContent='';draw();};
    const restart=$('#restartBrief');if(restart)restart.onclick=()=>{for(const key of Object.keys(d))delete d[key];d.materials=[];step=0;try{sessionStorage.removeItem('tabel.calculation.v1');}catch{};message.textContent='';draw();};
    const nextRequest=$('#continueRequest');if(nextRequest)nextRequest.addEventListener('click',()=>{try{sessionStorage.setItem('tabel.calculation.v1',JSON.stringify({summary:summaryRows().map(([k,v])=>k+': '+v).join(' | '),amount:cost(),promo:validPromo()?'CUT10':''}));}catch{}});
    const date=form.elements.date;if(date)date.min=new Date().toLocaleDateString('sv-SE');
    refreshDateDisplay();priceBox();remember();
  }
  form.oninput=event=>{
    const el=event.target;message.textContent='';if(!el.name)return;
    if(el.name==='promo'){const note=$('#promoStatus');if(note)note.textContent='Нажмите «Применить», чтобы обновить расчёт.';return;}
    if(el.name==='materials'){d.materials=Array.from(form.querySelectorAll('[name=materials]:checked'),i=>i.value);if(el.value==='Только идея'&&el.checked)d.materials=['Только идея'];else if(el.checked)d.materials=d.materials.filter(v=>v!=='Только идея');form.querySelectorAll('[name=materials]').forEach(i=>i.checked=d.materials.includes(i.value));}
    else d[el.name]=el.type==='checkbox'?el.checked:el.value;
    if(el.name==='date')refreshDateDisplay();remember();priceBox();
  };
  form.addEventListener('change',e=>{if(e.target.name==='date'){d.date=e.target.value;refreshDateDisplay();remember();}});
  $('#back').onclick=()=>{if(step>0){step--;message.textContent='';draw();}};
  form.onsubmit=e=>{e.preventDefault();if(step===2){if($('#promoCode')&&String($('#promoCode').value||'').trim().toUpperCase()!==String(d.promo||'').trim().toUpperCase())message.textContent='Нажмите «Применить», чтобы обновить расчёт.';return;}step++;message.textContent='';draw();};
  form.hidden=false;draw();
})();