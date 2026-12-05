'use strict';

(async function startBrief() {
  const form = $('#wizard');
  const message = $('#message');
  const config = await fetch('api/status', {cache:'no-store',signal:AbortSignal.timeout(6000)})
    .then(r=>r.ok?r.json():null).catch(()=>null);
  const live = config?.enabled === true && typeof config.version === 'string';
  $('#mode').textContent = live ? 'Приём заявок открыт. Проверьте параметры перед отправкой.' :
    'Учебный режим. Пройдите бриф на примере: контактные поля и ссылки закрыты для ввода, письмо отправляться не будет.';
  const labels=await fetch('content/brief.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
  if(labels.heading)document.querySelector('.brief h1').textContent=labels.heading;
  if(labels.note)document.querySelector('.brief-side > p').textContent=labels.note;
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
  const fields = ['type','duration','format','purpose','materials','volume','graphics','ai','urgent'];
  const d = Object.fromEntries(fields.filter(k=>Object.hasOwn(draft,k)).map(k=>[k,draft[k]]));
  if (!Array.isArray(d.materials)) d.materials=[];
  const suggested = {presentation:options.type[0],event:options.type[2],creator:options.type[3]}[params.get('type')];
  let step = suggested ? 0 : Math.min(4,Math.max(0,Number(draft.step)||0));
  if (suggested) {
    d.type=suggested;
    history.replaceState(null,'','brief.html');
  }
  const firstGap = [!options.type.includes(d.type),!['duration','format','purpose'].every(k=>options[k].includes(d[k])),!d.materials.length||!options.volume.includes(d.volume)].indexOf(true);
  if (firstGap>=0) step=Math.min(step,firstGap);
  if (!live) Object.assign(d,{name:'Демо',email:'demo@example.org',description:'Учебный пример монтажа',links:''});
  let busy=false;
  function remember() {
    try {sessionStorage.setItem('tabel.parameters.v2',JSON.stringify({...Object.fromEntries(fields.map(k=>[k,d[k]])),step}));} catch {}
  }
  function select(key,label) {
    return '<label class="field">'+label+'<select required name="'+key+'"><option value="">Выберите вариант</option>'+options[key].map(v=>'<option '+(d[key]===v?'selected':'')+'>'+escape(v)+'</option>').join('')+'</select></label>';
  }
  function field(key,label,type='text',limit=150,required=false) {
    const lock=!live&&['links','name','email','contact','description'].includes(key)?' readonly':'';
    const attrs=' name="'+key+'" maxlength="'+limit+'"'+lock+(required?' required':'');
    const control=type==='textarea'?'<textarea'+attrs+'>'+escape(d[key])+'</textarea>':
      '<input type="'+type+'"'+attrs+' value="'+escape(d[key])+'">';
    return '<label class="field">'+label+control+'</label>';
  }
  function checkbox(key,label) {
    return '<label class="option"><input type="checkbox" name="'+key+'" '+(d[key]?'checked':'')+'>'+label+'</label>';
  }
  const summaryRows=()=>[['Тип видео',d.type],['Хронометраж',d.duration],['Формат',d.format],['Назначение',d.purpose],['Материалы',d.materials.join(', ')],['Объём',d.volume],[labels.dateLabel||'Желаемая дата',d.date||'По согласованию'],['Графика',d.graphics?'Да':'Нет'],[labels.aiLabel||'ИИ-сцены',d.ai?'Да':'Нет'],[labels.urgentLabel||'Срочный монтаж',d.urgent?'Да':'Нет']];
  function cost() {
    if (![d.type,d.duration,d.volume].every(Boolean)) return null;
    const hours=[3,3,4,2,2][options.type.indexOf(d.type)]+[0,2,5][options.duration.indexOf(d.duration)]+[0,2,4][options.volume.indexOf(d.volume)]+(d.graphics?2:0)+(d.ai?2:0);
    return hours*1500*(d.urgent?1.25:1);
  }
  function priceBox() {
    $('#estimate').innerHTML=cost()?'<strong>'+price(cost())+'</strong>':'<p>Выберите тип, хронометраж и объём исходников.</p>';
  }
  function draw() {
    const stages = [
      ()=>select('type',labels.typeLabel||'Тип видео *'),
      ()=>select('duration',labels.durationLabel||'Хронометраж *')+select('format',labels.formatLabel||'Формат кадра *')+select('purpose',labels.purposeLabel||'Где покажут видео? *'),
      ()=>'<fieldset><legend>'+(labels.materialsLabel||'Какие материалы уже есть? *')+'</legend>'+options.materials.map(v=>'<label class="option"><input type="checkbox" name="materials" value="'+escape(v)+'" '+(d.materials.includes(v)?'checked':'')+'>'+escape(v)+'</label>').join('')+'</fieldset>'+select('volume',labels.volumeLabel||'Объём материала для просмотра *')+field('links',labels.linksLabel||'Ссылки на файлы, по одной в строке','textarea',2000),
      ()=>field('date','Желаемая дата','date')+checkbox('graphics',labels.graphicsLabel||'Монтажная графика')+checkbox('ai','ИИ-сцены')+checkbox('urgent','Срочный монтаж'),
      ()=>'<details open><summary>Параметры перед отправкой</summary>'+pairs(summaryRows())+'</details>'+field('name',labels.nameLabel||'Имя *','text',100,true)+field('email',labels.emailLabel||'Email','email',200)+field('contact',labels.contactLabel||'Телефон или Telegram (достаточно одного способа связи)')+field('description',labels.descriptionLabel||'Описание задачи *','textarea',3000,true)+'<p><a class="textlink" href="legal/privacy.html" target="_blank" rel="noopener">Политика обработки данных</a></p><label class="consent"><input type="checkbox" name="consent" required '+(d.consent?'checked':'')+'><span>Даю <a href="legal/consent.html" target="_blank" rel="noopener">отдельное согласие на обработку персональных данных</a> для рассмотрения заявки.</span></label>'
    ];
    $('#questions').innerHTML='<h2>'+(Array.isArray(labels.stageTitles)&&labels.stageTitles.length===5?labels.stageTitles:['Выберите направление','Параметры видео','Исходные материалы','Сроки и опции','Контакты и проверка'])[step]+'</h2>'+stages[step]();
    $('#count').textContent='Шаг '+(step+1)+' из 5';
    $('#progress').value=step+1;
    $('#back').disabled=step===0;
    $('#next').textContent=step<4?'Продолжить':live?'Отправить заявку':'Проверить учебный бриф';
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
  $('#back').onclick=()=>{if(!busy&&step>0){step--;message.textContent='';draw();}};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(busy)return;
    if(step===2){
      if(!d.materials.length){message.textContent='Выберите хотя бы один вариант материалов.';return;}
      if((d.links||'').trim().split(/\s+/).filter(Boolean).some(v=>{try{return !['http:','https:'].includes(new URL(v).protocol);}catch{return true;}})){
        message.textContent='Проверьте ссылки: используйте полные адреса http или https.';return;
      }
    }
    if(step<4){step++;draw();message.textContent='';return;}
    if(!d.name?.trim()||!d.description?.trim()||!(d.email?.trim()||d.contact?.trim())){message.textContent='Заполните имя, задачу и хотя бы один способ связи.';return;}
    if(d.contact&&!/^(?:@[A-Za-z0-9_]{3,32}|\+?[\d\s()\-]{7,25})$/.test(d.contact.trim())){message.textContent='Проверьте телефон или укажите Telegram в формате @username.';return;}
    if(!live){message.textContent='Учебный бриф проверен. Данные не отправлялись, номер заявки не присваивался.';return;}
    busy=true;form.inert=true;message.textContent='Сохраняем заявку и передаём уведомление почтовому серверу…';
    try {
      const payload={...d,consentVersion:config.version};
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload))))).join('.');
      let attempt;
      try {attempt=JSON.parse(sessionStorage.getItem('tabel.attempt'));} catch {}
      if(attempt?.digest!==digest){attempt={digest,key:crypto.randomUUID()};sessionStorage.setItem('tabel.attempt',JSON.stringify(attempt));}
      const r=await fetch('api/orders',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':attempt.key},body:JSON.stringify(payload),signal:AbortSignal.timeout(45000)});
      const receipt=await r.json();
      if(!r.ok||receipt.status!=='sent')throw Error(receipt.error||'Подтверждение отправки не получено.');
      sessionStorage.removeItem('tabel.parameters.v2');sessionStorage.removeItem('tabel.attempt');location.assign('success.html');
    }catch(error){message.textContent=(error.name==='TimeoutError'||error.name==='TypeError'?'Не удалось получить ответ сервера.':error.message)+' Проверьте данные и повторите попытку.';}
    finally{busy=false;form.inert=false;}
  };
  form.hidden=false;draw();
})();
