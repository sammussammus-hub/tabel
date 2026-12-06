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
      message.innerHTML = 'Вернитесь к новому брифу на сайте. <a class="textlink" href="brief.html" target="_top">Начать новый бриф</a>';
      return;
    }
    // Если Яндекс открыл переход в основной вкладке, также показываем новый чистый бриф.
    history.replaceState(null,'','brief.html');
  }
  $('#mode').textContent =
    'Учебный режим. Рассчитайте предварительную стоимость, затем заполните встроенную Яндекс Форму. Используйте только вымышленные контакты и тестовые материалы.';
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
  const fields = ['type','duration','format','purpose','materials','volume','date','graphics','ai','urgent'];
  const d = Object.fromEntries(fields.filter(k=>Object.hasOwn(draft,k)).map(k=>[k,draft[k]]));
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
  const summaryRows=()=>[['Тип видео',d.type],['Хронометраж',d.duration],['Формат',d.format],['Назначение',d.purpose],['Материалы',d.materials.join(', ')],['Объём',d.volume],['Желаемая дата',d.date||'По согласованию'],['Графика',d.graphics?'Да':'Нет'],['ИИ-сцены',d.ai?'Да':'Нет'],['Срочный монтаж',d.urgent?'Да':'Нет']];
  function cost() {
    if (![d.type,d.duration,d.volume].every(Boolean)) return null;
    const typeIndex=options.type.indexOf(d.type);
    const durationIndex=options.duration.indexOf(d.duration);
    const volumeIndex=options.volume.indexOf(d.volume);
    if ([typeIndex,durationIndex,volumeIndex].some(index=>index<0)) return null;
    const hours=[3,3,4,2,2][typeIndex]+[0,2,5][durationIndex]+[0,2,4][volumeIndex]+(d.graphics?2:0)+(d.ai?2:0);
    return hours*1500*(d.urgent?1.25:1);
  }
  function priceBox() {
    $('#estimate').innerHTML=cost()!=null?'<strong>'+price(cost())+'</strong>':'<p>Выберите тип, хронометраж и объём исходников.</p>';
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
      '<p class="yandex-total">Предварительная стоимость: <strong>'+price(cost() ?? 0)+'</strong></p>'+
      '<p class="smallprint">Сумма учебная и не является офертой. Параметры и стоимость передаются в форму автоматически.</p>'+
      '</div>'+
      '<div class="yandex-form-shell">'+
      '<p class="eyebrow">02 / ЗАПОЛНИТЕ ЗАЯВКУ</p>'+
      '<h3>Контакты и материалы</h3>'+
      '<p class="smallprint">Введите вымышленные контактные данные, прикрепите только тестовые файлы и отметьте учебное согласие. Отправка выполняется внутри Яндекс Формы.</p>'+
      '<iframe id="tabel-yandex-order" class="yandex-form-frame" title="Учебная заявка на видеомонтаж — ТАБЕЛЬ" name="ya-form-6b15900049af47340487881e" src="'+escape(url)+'" width="100%" height="1100" frameborder="0" loading="eager" referrerpolicy="strict-origin-when-cross-origin"></iframe>'+
      '<p class="smallprint">Форма не видна? <a class="textlink" href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">Открыть анкету в новой вкладке</a></p>'+
      '<p class="smallprint">После отправки заявки, если игра не открылась автоматически, нажмите кнопку ниже.</p>'+
      '<button class="button" type="button" id="openCutGame">Я отправил заявку — поймать склейку</button>'+
      '<button class="button soft yandex-restart" type="button" id="restartBrief">НАЧАТЬ НОВЫЙ БРИФ ↗</button>'+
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

  function showCutGame(confirmed=true) {
    if (document.getElementById('cut-game')) return;
    const panel = document.createElement('section');
    panel.id = 'cut-game';
    panel.setAttribute('aria-labelledby','cut-title');
    panel.innerHTML = `<style>
      #cut-game{margin:24px 0;padding:24px;border:1px solid var(--line);background:var(--surface);min-width:0}
      #cut-game h2{font:700 clamp(30px,5vw,48px)/1.1 'Oswald',sans-serif;text-transform:uppercase;margin:10px 0}
      #cut-game .cut-deck{background:#24232e;color:#fff;padding:16px;margin:20px 0;overflow:hidden}
      #cut-game .cut-meta{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font:12px monospace}
      #cut-game .cut-track{position:relative;height:66px;margin:22px 0 12px;background:repeating-linear-gradient(90deg,transparent 0,transparent calc(10% - 1px),#ffffff22 calc(10% - 1px),#ffffff22 10%)}
      #cut-game .cut-clips{position:absolute;inset:18px 0 5px;display:flex}
      #cut-game .cut-clips span{background:#65569a;border:1px solid #a69acb;display:flex;align-items:center;padding:4px;font:10px monospace;overflow:hidden;white-space:nowrap}
      #cut-game .cut-target{position:absolute;top:8px;bottom:0;width:8%;background:#5DD88833;transform:translateX(-50%);border-inline:1px dashed #5DD888}
      #cut-game .cut-cursor{position:absolute;top:0;bottom:0;width:2px;background:#5DD888;z-index:2;left:0}
      #cut-game .cut-cursor:before{content:'';position:absolute;top:0;left:-5px;width:12px;height:10px;background:#5DD888;clip-path:polygon(0 0,100% 0,100% 50%,50% 100%,0 50%)}
      #cut-game .cut-actions{display:flex;flex-wrap:wrap;gap:10px}
      #cut-game .cut-status{min-height:3em;margin:10px 0;color:#5DD888;font-weight:700}
      #cut-game .cut-ruler{display:flex;justify-content:space-between;font:10px monospace;color:#c9c4d6}
      @media(max-width:600px){#cut-game{padding:14px}#cut-game .cut-deck{padding:12px}}
    </style>
    <p class="eyebrow">BONUS / CUT CHALLENGE</p>
    <h2 id="cut-title">Поймайте склейку</h2>
    <p>Пока вы ждете ответ попробуйте себя в роли монтажера - поймайте склейку</p>
    <p>Нажмите «Склейка» или пробел, когда зелёный курсор совпадёт с границей двух клипов. Всего пять попыток.</p>
    <div class="cut-deck">
      <div class="cut-meta"><span>SEQ_001 / V1</span><span id="cut-round">0 / 5</span><span id="cut-score">0 / 500</span></div>
      <div class="cut-track" aria-hidden="true"><div class="cut-clips"><span id="cut-a" style="width:50%">CLIP_01</span><span style="flex:1">CLIP_02</span></div><div class="cut-target" style="left:50%"></div><div class="cut-cursor"></div></div>
      <div class="cut-ruler"><span>00:00</span><span>00:01</span><span>00:02</span><span>00:03</span></div>
      <p class="cut-status" role="status" aria-live="polite">Готовы к монтажу?</p>
      <button type="button" class="button" id="cut-hit">Начать игру</button>
    </div>
    <div class="cut-actions"><button type="button" class="button soft" id="cut-close">${confirmed?"Начать новый бриф":"Вернуться к заявке"}</button></div>`;
    form.before(panel);
    form.hidden=true;
    $('#count').hidden=true;
    $('#progress').hidden=true;
    const hit=panel.querySelector('#cut-hit'), status=panel.querySelector('.cut-status'), cursor=panel.querySelector('.cut-cursor');
    let round=0,score=0,active=false,frame=0,start=0,target=50,duration=3000;
    function finish(points,label) {
      if(!active)return;
      active=false;cancelAnimationFrame(frame);score+=points;
      panel.querySelector('#cut-score').textContent=score+' / 500';
      status.textContent=label+' · +'+points+' баллов';
      if(round===5){status.textContent+=' · Итог: '+score+'/500. '+(score>=400?'Мастер монтажа!':score>=200?'Отличное начало!':'Каждая склейка — опыт.');hit.textContent='Играть снова';}
      else hit.textContent='Следующая попытка';
    }
    function tick(now){
      if(!active)return;
      const pos=Math.min(100,(now-start)/duration*100);
      cursor.style.left=pos+'%';
      if(pos>=100)finish(0,'MISSED CUT — промах');
      else frame=requestAnimationFrame(tick);
    }
    function play(){
      if(active){
        const pos=Math.min(100,(performance.now()-start)/duration*100);
        const error=Math.abs(pos-target);
        finish(error<=2?100:error<=5?60:0,error<=2?'PERFECT CUT — идеально':error<=5?'GOOD CUT — хорошая склейка':'MISSED CUT — промах');
        return;
      }
      if(round===5){round=0;score=0;panel.querySelector('#cut-score').textContent='0 / 500';}
      round++;target=30+Math.random()*40;duration=3400-(round-1)*350;
      panel.querySelector('#cut-a').style.width=target+'%';
      panel.querySelector('.cut-target').style.left=target+'%';
      panel.querySelector('#cut-round').textContent=round+' / 5';
      cursor.style.left='0%';status.textContent='Ловите момент!';hit.textContent='Склейка';
      active=true;start=performance.now();frame=requestAnimationFrame(tick);
    }
    hit.onclick=play;
    const onKey=event=>{
      if(event.code!=='Space'||event.repeat||!active||event.target===hit||/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(event.target.tagName)||event.target.isContentEditable)return;
      event.preventDefault();play();
    };
    document.addEventListener('keydown',onKey);
    panel.querySelector('#cut-close').onclick=()=>{
      active=false;cancelAnimationFrame(frame);document.removeEventListener('keydown',onKey);
      panel.remove();form.hidden=false;$('#count').hidden=false;$('#progress').hidden=false;
      if(confirmed) restartBrief(false);
      else message.textContent='Вы вернулись к брифу. Проверьте отправку в Яндекс Форме.';
      $('#questions').querySelector('select')?.focus();
    };
    hit.focus({preventScroll:true});panel.scrollIntoView({block:'start',behavior:'smooth'});
  }

  function restartBrief(submitted=false) {
    for (const key of Object.keys(d)) delete d[key];
    d.materials = [];
    step = 0;
    try { sessionStorage.removeItem('tabel.parameters.v2'); } catch {}
    message.textContent = submitted
      ? 'Форма отправлена. Предыдущий расчёт очищен — можно заполнить новую заявку.'
      : 'Новый бриф готов. Все предыдущие параметры сброшены.';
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
    showCutGame();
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
    const gameButton = document.getElementById('openCutGame');
    if(gameButton) gameButton.onclick = () => showCutGame(false);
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
    } else d[el.name]=el.type==='checkbox'?el.checked:el.value;
    remember();priceBox();
  };
  $('#back').onclick=()=>{if(step>0){step--;message.textContent='';draw();}};
  form.onsubmit=event=>{
    event.preventDefault();
    // Последний шаг отправляется самой Яндекс Формой внутри iframe.
    if(step===4)return;
    if(step===2&&!d.materials.length){
      message.textContent='Выберите хотя бы один вариант материалов.';
      return;
    }
    step++;
    message.textContent='';
    draw();
  };
  form.hidden=false;draw();
  if (new URLSearchParams(location.search).get('play') === '1') showCutGame(false);
  if (justSubmitted) {
    message.textContent = 'Форма отправлена. Предыдущий бриф очищен — можно заполнить новый.';
    showCutGame();
  }
})();
