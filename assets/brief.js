'use strict';

(async function startBrief() {
  const form = $('#wizard');
  const message = $('#message');
  // Учебный сценарий с передачей расчёта в опубликованную Яндекс Форму.
  // Сайт не принимает и не сохраняет контактные данные: их вводят в iframe Яндекса.
  const YANDEX_FORM_URL = 'https://forms.yandex.ru/u/6b15900049af47340487881e';
  // В настройках Яндекс Формы → «Тексты и логика отправки» → «Перенаправлять на сайт»
  // нужно указать: https://sammussammus-hub.github.io/tabel/brief.html?submitted=1
  // Только этот переход после успешной отправки очищает бриф автоматически.
  const justSubmitted = new URLSearchParams(location.search).get('submitted') === '1';
  if (justSubmitted) {
    try { sessionStorage.removeItem('tabel.parameters.v2'); } catch {}
    if (window.parent !== window) {
      // Страница открылась внутри iframe после отправки Яндекс Формы.
      // Сообщаем родительской странице об успешном завершении без доступа к Яндексу.
      window.parent.postMessage({type:'tabel:yandex-form-submitted'}, location.origin);
      $('#mode').textContent = 'Учебная заявка отправлена.';
      message.innerHTML = 'Вернитесь к новому брифу на сайте. <a class="textlink" href="brief.html" target="_top">Начать новую заявку</a>';
      return;
    }
    // Если Яндекс открыл переход в основной вкладке, также показываем новый чистый бриф.
    history.replaceState(null,'','brief.html');
  }
  $('#mode').textContent =
    'Учебный проект: используйте вымышленные контакты и тестовые файлы. Сумма предварительная.';
  let options;
  try {
    const result = await fetch('assets/options.json');
    if (!result.ok) throw Error();
    options = await result.json();
  } catch {
    message.innerHTML = 'Не удалось загрузить параметры. <a class="textlink" href="brief.html">Повторить</a>';
    return;
  }
  let draft = {};
  try {draft=JSON.parse(sessionStorage.getItem('tabel.parameters.v2')) || {};} catch {}
  const fields = ['type','duration','format','purpose','materials','volume','date','graphics','ai','urgent','promo'];
  const d = Object.fromEntries(fields.filter(k=>Object.hasOwn(draft,k)).map(k=>[k,draft[k]]));
  if(params.get('promo')==='CUT10'&&!justSubmitted){d.promo='CUT10';}
  if (!Array.isArray(d.materials)) d.materials=[];
  const suggested = {presentation:options.type[0],event:options.type[2],creator:options.type[3]}[params.get('type')];
  let step = justSubmitted ? 0 : suggested ? 0 : Math.min(4,Math.max(0,Number(draft.step)||0));
  if (suggested) {
    d.type=suggested;
    history.replaceState(null,'','brief.html');
  }
  const firstGap = [!options.type.includes(d.type),!['duration','format','purpose'].every(k=>options[k].includes(d[k])),!d.materials.length||!options.volume.includes(d.volume)].indexOf(true);
  if (firstGap>=0) step=Math.min(step,firstGap);
  function remember() {
    try {sessionStorage.setItem('tabel.parameters.v2',JSON.stringify({...Object.fromEntries(fields.map(k=>[k,d[k]])),step}));} catch {}
  }
  function select(key,label) {
    return '<label class="field">'+label+'<select required name="'+key+'"><option value="">Выберите вариант</option>'+options[key].map(v=>'<option '+(d[key]===v?'selected':'')+'>'+escape(v)+'</option>').join('')+'</select></label>';
  }
  function checkbox(key,label) {
    return '<label class="option"><input type="checkbox" name="'+key+'" '+(d[key]?'checked':'')+'>'+label+'</label>';
  }
  const summaryRows=()=>[['Тип видео',d.type],['Хронометраж',d.duration],['Формат',d.format],['Назначение',d.purpose],['Материалы',d.materials.join(', ')],['Объём',d.volume],['Желаемая дата',d.date||'По согласованию'],['Графика',d.graphics?'Да':'Нет'],['ИИ-сцены',d.ai?'Да':'Нет'],['Срочный монтаж',d.urgent?'Да':'Нет'],['Промокод',validPromo()?'CUT10 (−10% на первый заказ)':'Нет']];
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
  function yandexFormLink() {
    const url = new URL(YANDEX_FORM_URL);
    url.searchParams.set('iframe', '1');
    // Идентификаторы должны совпадать с настройками двух скрытых вопросов в Яндекс Форме.
    url.searchParams.set('brief_summary', summaryRows().map(([key,value])=>key+': '+value).join(' | '));
    url.searchParams.set('estimate_rub', String(cost() ?? 0));
    return url.toString();
  }
  function yandexStep() {
    const url = yandexFormLink();
    return '<div class="yandex-transfer">'+
      '<p class="eyebrow">01 / РАСЧЁТ ПОДГОТОВЛЕН</p>'+
      '<h3>Проверьте параметры проекта</h3>'+
      pairs(summaryRows())+
      '<div class="yandex-total">Итоговая предварительная стоимость: '+priceBreakdown()+'</div>'+
      '<p class="smallprint">Сумма учебная и не является офертой. Параметры и стоимость передаются в форму автоматически.</p>'+
      '</div>'+
      '<div class="yandex-transfer"><label class="field">Промокод (необязательно)<input name="promo" id="promoCode" value="'+escape(d.promo||'')+'" placeholder="Введите промокод" autocomplete="off" maxlength="32"></label><button class="button soft" type="button" id="applyPromo">Применить / обновить расчёт</button><p class="smallprint" id="promoStatus" role="status">'+(validPromo()?'Скидка 10% на первый заказ учтена. Подтверждается менеджером.':d.promo?'Промокод не распознан.':'Есть промокод? Введите его до заполнения контактной формы.')+'</p></div>'+
      '<div class="yandex-form-shell">'+
      '<p class="eyebrow">02 / ЗАПОЛНИТЕ ЗАЯВКУ</p>'+
      '<h3>Контакты и материалы</h3>'+
      '<p class="smallprint">Введите вымышленные контактные данные, прикрепите только тестовые файлы и отметьте учебное согласие. Отправка выполняется внутри Яндекс Формы.</p>'+
      '<iframe id="tabel-yandex-order" class="yandex-form-frame" title="Учебная заявка на видеомонтаж — ТАБЕЛЬ" name="ya-form-6b15900049af47340487881e" src="'+escape(url)+'" width="100%" height="1100" frameborder="0" loading="eager" referrerpolicy="strict-origin-when-cross-origin"></iframe>'+
      '<p class="smallprint">Форма не видна? <a class="textlink" href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">Открыть анкету в новой вкладке</a></p>'+
      '<button class="button soft yandex-restart" type="button" id="restartBrief">НОВАЯ ЗАЯВКА ↗</button>'+
      '</div>';
  }
  function ensureYandexEmbed() {
    if (document.getElementById('tabel-yandex-embed-script')) return;
    const script = document.createElement('script');
    script.id = 'tabel-yandex-embed-script';
    script.src = 'https://forms.yandex.ru/_static/embed.js';
    script.async = true;
    document.body.appendChild(script);
  }

  function restartBrief(submitted=false) {
    for (const key of Object.keys(d)) delete d[key];
    d.materials = [];
    step = 0;
    try { sessionStorage.removeItem('tabel.parameters.v2'); } catch {}
    message.textContent = submitted
      ? 'Форма отправлена. Предыдущий расчёт очищен — можно заполнить новую заявку.'
      : 'Новая заявка готова. Все предыдущие параметры сброшены.';
    draw();
    // Новый бриф появляется вместо прежней формы, без нажатия «Назад».
    document.querySelector('.brief')?.scrollIntoView({block:'start',behavior:'smooth'});
  }
  window.addEventListener('message', event => {
    const iframe = document.getElementById('tabel-yandex-order');
    if (event.origin !== location.origin ||
        event.source !== iframe?.contentWindow ||
        event.data?.type !== 'tabel:yandex-form-submitted') return;
    restartBrief(true);
  });
  function draw() {
    const stages = [
      ()=>select('type','Тип видео *'),
      ()=>select('duration','Хронометраж *')+select('format','Формат кадра *')+select('purpose','Где покажут видео? *'),
      ()=>'<fieldset><legend>Какие материалы уже есть? *</legend>'+options.materials.map(v=>'<label class="option"><input type="checkbox" name="materials" value="'+escape(v)+'" '+(d.materials.includes(v)?'checked':'')+'>'+escape(v)+'</label>').join('')+'</fieldset>'+select('volume','Объём материала для просмотра *')+'<p class="smallprint">Сами файлы и ссылки на исходники можно приложить на последнем шаге в Яндекс Форме.</p>',
      ()=>'<label class="field">Желаемая дата<input name="date" type="date" value="'+escape(d.date||'')+'"></label>'+checkbox('graphics','Монтажная графика')+checkbox('ai','ИИ-сцены')+checkbox('urgent','Срочный монтаж'),
      ()=>yandexStep()
    ];
    $('#questions').innerHTML='<h2>'+['Выберите направление','Параметры видео','Исходные материалы','Сроки и опции','Контакты и проверка'][step]+'</h2>'+stages[step]();
    $('#count').textContent='Шаг '+(step+1)+' из 5';
    $('#progress').value=step+1;
    $('#back').disabled=step===0;
    $('#next').textContent='Продолжить';
    $('#next').hidden=step===4;
    if(step===4) ensureYandexEmbed();
    const apply = document.getElementById('applyPromo');
    if (apply) apply.onclick = () => {
      const proposed = String(document.getElementById('promoCode').value || '').trim().toUpperCase();
      // Keep the live Yandex iframe intact if the calculation did not change.
      if (proposed === String(d.promo || '').trim().toUpperCase()) {
        const note = document.getElementById('promoStatus');
        if (note) note.textContent = 'Расчёт уже актуален. Можно отправлять заявку.';
        return;
      }
      d.promo = proposed;
      draw(); // An explicit change needs a new prefilled URL for the Yandex form.
    };
    const restart = document.getElementById('restartBrief');
    if (restart) restart.onclick = () => restartBrief(false);
    const date=form.elements.date;
    if(date)date.min=new Date().toLocaleDateString('sv-SE');
    priceBox();remember();
  }
  form.oninput=event=>{
    const el=event.target;
    message.textContent='';
    if(!el.name)return;
    if(el.name==='materials'){
      d.materials=Array.from(form.querySelectorAll('[name=materials]:checked'),i=>i.value);
      if(el.value==='Только идея'&&el.checked)d.materials=['Только идея'];
      else if(el.checked)d.materials=d.materials.filter(v=>v!=='Только идея');
      form.querySelectorAll('[name=materials]').forEach(i=>i.checked=d.materials.includes(i.value));
    } else if(el.name==='promo'){const note=document.getElementById('promoStatus');if(note)note.textContent='Нажмите «Применить» перед заполнением контактной формы. Контактная форма будет перезагружена.';return;} else d[el.name]=el.type==='checkbox'?el.checked:el.value;
    remember();priceBox();
  };
  $('#back').onclick=()=>{if(step>0){step--;message.textContent='';draw();}};
  form.onsubmit=event=>{
    event.preventDefault();
    // Последний шаг отправляется самой Яндекс Формой внутри iframe.
    // Enter inside the promo field can submit the outer HTML form on mobile.
    // Never refresh the Yandex iframe from implicit form submission.
    if (step === 4) {
      const input = document.getElementById('promoCode');
      if (input && String(input.value || '').trim().toUpperCase() !== String(d.promo || '').trim().toUpperCase())
        message.textContent = 'Для изменения стоимости нажмите «Применить / обновить расчёт».';
      return;
    }
    if(step===2&&!d.materials.length){
      message.textContent='Выберите хотя бы один вариант материалов.';
      return;
    }
    step++;
    message.textContent='';
    draw();
  };
  form.hidden=false;draw();
  if (justSubmitted) {
    message.textContent = 'Форма отправлена. Предыдущий бриф очищен — можно заполнить новый.';
  }
})();
