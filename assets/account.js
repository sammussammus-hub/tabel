'use strict';
(() => {
  const view=document.body.dataset.accountView;
  const $=selector=>document.querySelector(selector);
  const menu=$('#accountMenuToggle');
  if(menu){
    const nav=$('#accountHeaderNav');
    menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню');});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&nav.classList.contains('open'))menu.click();});
  }
  const store={
    get(key){try{return sessionStorage.getItem('tabel.demo.account.'+key)}catch{return null}},
    set(key,value){try{sessionStorage.setItem('tabel.demo.account.'+key,String(value))}catch{}},
    clear(){try{Object.keys(sessionStorage).filter(key=>key.startsWith('tabel.demo.account.')).forEach(key=>sessionStorage.removeItem(key))}catch{}}
  };
  if(store.get('reduceMotion')==='1')document.body.classList.add('account-reduced-motion');
  const projects={
    'event-demo':{title:'ВИДЕО С МЕРОПРИЯТИЯ',description:'Демонстрационный проект • сдача 15 декабря',status:'В РАБОТЕ',progress:65,cover:'assets/media/event.webp',tasks:['Бриф принят','Материалы проверены','Черновой монтаж — демо'],pending:2},
    'presentation-demo':{title:'ПРЕЗЕНТАЦИЯ ПРОЕКТА',description:'Демонстрационный проект • готовый ролик',status:'ГОТОВО',progress:100,cover:'assets/media/presentation.webp',tasks:['Бриф принят','Материалы проверены','Видео готово'],pending:-1},
    'reels-demo':{title:'REELS / SHORTS',description:'Демонстрационный проект • готовый выпуск',status:'ГОТОВО',progress:100,cover:'assets/media/creator.webp',tasks:['Бриф принят','Материалы проверены','Видео готово'],pending:-1}
  };
  if(view==='project'){
    const param=new URLSearchParams(location.search).get('project');
    const id=Object.hasOwn(projects,param)?param:'event-demo';
    const project=projects[id];
    store.set('selected',id);
    $('[data-project-title]').textContent=project.title;
    $('[data-project-subtitle]').textContent=project.description;
    const status=$('[data-project-status]');
    status.textContent=project.status;
    status.classList.toggle('done',project.status==='ГОТОВО');
    status.classList.toggle('working',project.status!=='ГОТОВО');
    $('[data-project-progress]').value=project.progress;
    $('[data-project-progress-label]').textContent=project.progress+'% / ДЕМО';
    $('[data-project-cover]').src=project.cover;
    $('[data-project-timeline]').replaceChildren(...project.tasks.map((item,i)=>{const li=document.createElement('li');li.textContent=item;if(i===project.pending)li.className='pending';return li;}));
    const reviewed=$('#reviewedCheck');
    reviewed.checked=store.get('reviewed-'+id)==='1';
    reviewed.addEventListener('change',()=>store.set('reviewed-'+id,reviewed.checked?'1':'0'));
    $('#downloadDemoBrief').addEventListener('click',()=>{
      const content=['ТАБЕЛЬ / УЧЕБНЫЙ БРИФ','Демонстрационные данные. Реальных клиентов или заказов нет.','','Проект: '+project.title,'Статус: '+project.status,'Ход работы: '+project.progress+'%','Задача: собрать видеоматериал в цельную историю.','','Сайт: ТАБЕЛЬ'].join('\n');
      const blob=new Blob(['\uFEFF',content],{type:'text/plain;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');a.href=url;a.download='tabel-demo-brief.txt';document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
  }
  if(view==='settings'){
    const motion=$('#reduceMotion');
    motion.checked=store.get('reduceMotion')==='1';
    motion.addEventListener('change',()=>{store.set('reduceMotion',motion.checked?'1':'0');document.body.classList.toggle('account-reduced-motion',motion.checked);});
    $('#resetDemo').addEventListener('click',()=>{store.clear();motion.checked=false;document.body.classList.remove('account-reduced-motion');$('#resetStatus').textContent='Учебные настройки и отметки сброшены.';});
  }
})();
