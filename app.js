'use strict';
const $=s=>document.querySelector(s);
const key='krok-fitness-v1';
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const parseDate=s=>new Date(s+'T12:00:00');
const addDay=(s,n)=>{const d=parseDate(s);d.setDate(d.getDate()+n);return dateKey(d)};
const dayNum=(a,b)=>Math.round((Date.UTC(...a.split('-').map((v,i)=>+v-(i===1?1:0)))-Date.UTC(...b.split('-').map((v,i)=>+v-(i===1?1:0))))/86400000);
const today=()=>dateKey(new Date());
const fmt=(s,opt={day:'numeric',month:'long'})=>parseDate(s).toLocaleDateString('uk-UA',opt);
let state={start:today(),logs:{},weights:{},session:null};
let storageOK=true;try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.start&&saved.logs&&saved.weights)state=saved;}catch{storageOK=false}
function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch{storageOK=false}}
if(state.programVersion!==3){
 for(const record of Object.values(state.logs))if(record&&typeof record==='object'&&!record.planVersion)record.planVersion=(record.finished||record.completed?.length||record.skipped?.length||record.next>0)?2:3;
 if(state.session&&!state.session.planVersion)state.session.planVersion=(state.session.index>0||state.session.completed?.length||state.session.skipped?.length)?2:3;
 state.programVersion=3;
}
save();
let altPush=false;let view='today', selected=today(), artTimer=0, clockTimer=0, artPaused=matchMedia('(prefers-reduced-motion: reduce)').matches, timerEnd=null, timerLeft=0;
const ex={
 warm:{name:'Легка розминка',type:'time',duration:180,guide:['Почни з легкої ходьби на місці.','М’яко порухай плечима та руками; відео показує лише кроки.','Дихай рівно, не поспішай.']},
 squat:{name:'Присідання до стільця',type:'reps',reps:10,guide:['Постав стійкий стілець позаду, ноги приблизно на ширині плечей.','Відведи таз назад, сядь неглибоко або легко торкнись стільця.','Встань, спираючись на всю стопу. Не затримуй дихання.']},
 pushwall:{name:'Відтискання від стіни',type:'reps',reps:5,guide:['Долоні на стіні на висоті грудей.','Зігни лікті й повільно наблизь груди до стіни.','Повернись у вихідне положення, тримай тулуб рівним.']},
 push:{name:'Відтискання від підлоги',type:'reps',reps:5,guide:['Долоні трохи ширше плечей, тіло рівне.','Контрольовано опусти груди, не прогинай поперек.','Відтиснись, видихаючи. Заверши підхід до втрати техніки.']},
 bridge:{name:'Сідничний місток',type:'reps',reps:10,guide:['Ляж на спину, зігни коліна, стопи на підлозі.','Стисни сідниці й підніми таз до комфортної висоти, не прогинаючи поперек.','Плавно опусти таз.']},
 bird:{name:'Bird dog — стабілізація корпуса',type:'reps',reps:10,guide:['Стань на карачки, долоні під плечима, коліна під тазом.','Повільно підніми протилежні руку й ногу до комфортної висоти (нога може бути зігнута). Не повертай таз.','Повернись і зміни сторону. 5 повторів на кожну сторону; якщо важко, підіймай лише руку або ногу.']},
 back:{name:'T-підйом рук лежачи',type:'reps',reps:8,guide:['Ляж животом на комфортну поверхню, шия нейтральна.','Руки в сторони, злегка підніми їх, зводячи лопатки. Не підіймай груди й не прогинай поперек.','Повільно опусти руки. Якщо положення викликає біль, пропусти.']},
 calf:{name:'Підйоми на носки',type:'reps',reps:10,guide:['Стань біля стіни або стійкого стільця, тримайся за опору.','Повільно підніми п’яти, без різкого руху.','Опусти п’яти. Якщо стопі некомфортно, пропусти.']},
 walk:{name:'Ходьба на місці',type:'time',duration:300,guide:['Ходи у зручному темпі, без стрибків.','Тримай корпус прямо, крокуй невисоко.','Сповільнись, якщо важко говорити повними реченнями.']},
 rest:{name:'Відпочинок',type:'time',duration:60,guide:['Віднови рівне дихання.','За потреби зроби ковток води.','Продовжуй, коли комфортно.']}
};
function legacyPlan(date,block='main'){
 const day=Math.max(0,dayNum(date,state.start)), week=Math.min(4,1+Math.floor(day/7)), strong=[0,2,4].includes(day%7);
 const walkM=week===1?5:week===2?8:week===3?10:15;
 const make=(id,o={})=>({id,...ex[id],...o});
 if(block==='extra')return [make('walk',{name:'Вечірня легка ходьба',duration:(week===1?5:10)*60})];
 if(!strong)return [make('walk',{name:'Відновлювальна ходьба',duration:(week===1?5:week===2?8:week===3?10:15)*60})];
 const out=[make('warm')];const rounds=week>1?2:1;
 for(let i=0;i<rounds;i++){if(i)out.push(make('rest'));out.push(make('squat',{reps:week>=3?12:10,set:i+1,sets:rounds}),make('pushwall',{reps:week>=3?6:5,set:i+1,sets:rounds}),make('calf',{set:i+1,sets:rounds}));}
 out.push(make('walk',{duration:walkM*60}));return out;
}
function makePlan(date,block='main'){
 const old=state.logs[date+'|'+block],active=state.session?.date===date&&state.session?.block===block?state.session:null;
 if(old?.planVersion===2||active?.planVersion===2)return legacyPlan(date,block);
 const day=Math.max(0,dayNum(date,state.start)),week=Math.min(4,1+Math.floor(day/7)),strength=[0,2,4].includes(day%7);
 const make=(id,o={})=>({id,...ex[id],...o});
 const cardio=[8,10,12,15][week-1]*60;
 if(block==='extra')return [make('walk',{name:'Вечірня ходьба',duration:[8,10,12,15][week-1]*60})];
 if(!strength)return [make('walk',{name:'Відновлювальна ходьба',duration:[10,12,15,20][week-1]*60})];
 const squat=week>=3?12:10, push=week===1?5:week===2?6:week===3?7:8, bridge=week>=3?12:10, calf=week>=3?15:10;
 const out=[make('warm',{duration:240})];
 for(let round=1;round<=2;round++){
 const moves=[make('squat',{name:'Присідання',reps:squat,guide:['Ноги приблизно на ширині плечей, погляд перед собою.','Відведи таз назад і зігни коліна до комфортної глибини. За потреби постав стілець як орієнтир.','Встань, спираючись на всю стопу. Не затримуй дихання.']}),make('push',{reps:push}),make('bridge',{reps:bridge}),make('bird'),make('back'),make('calf',{reps:calf})];
 moves.forEach((move,i)=>{out.push({...move,set:round,sets:2});if(i<moves.length-1)out.push(make('rest',{duration:60}));});
 if(round===1)out.push(make('rest',{name:'Відпочинок між колами',duration:90}));
 }
 out.push(make('walk',{duration:cardio}));return out;
}
const identity=(date,block)=>date+'|'+block;
const slot=(date,block)=>state.logs[identity(date,block)]||null;
const done=(date,block)=>!!slot(date,block)?.finished;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=e=>e.type==='time'?(Math.floor(e.duration/60)+' хв'+(e.duration%60?' '+e.duration%60+' с':'')):e.id==='bird'?'5 на сторону':e.reps+' разів';
const shortDate=s=>fmt(s,{day:'numeric',month:'short'});
const progress=(num,total)=>'<div class="progress" role="progressbar" aria-valuenow="'+num+'" aria-valuemax="'+total+'"><i style="width:'+Math.max(0,Math.min(100,num/Math.max(total,1)*100))+'%"></i></div>';
function header(){
 let w=Math.min(4,Math.max(1,Math.floor(dayNum(selected,state.start)/7)+1));$('#weekBadge').textContent='Тиждень '+w+' / 4';
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
}
function render(){
 clearInterval(artTimer);clearInterval(clockTimer);document.body.classList.toggle('session-mode',view==='session');window.scrollTo(0,0);header();
 const app=$('#app');if(view==='session'&&state.session){renderSession();return;}
 if(view==='plan'){renderPlan();return;}if(view==='progress'){renderProgress();return;}
 let d=selected, day=Math.max(0,dayNum(d,state.start)), week=Math.min(4,1+Math.floor(day/7)), start=addDay(state.start,Math.floor(day/7)*7);
 let exercises=makePlan(d), strength=exercises.some(e=>e.id==='squat'), count=exercises.length, saved=slot(d,'main');
 let minutes=Math.ceil(exercises.reduce((n,e)=>n+(e.type==='time'?e.duration:e.reps*4),0)/60);
 let days=Array.from({length:7},(_,i)=>addDay(start,i));
 app.innerHTML='<div class="eyebrow">'+(d===today()?'Сьогодні':fmt(d,{weekday:'long'}))+'</div><h1>'+fmt(d)+'</h1><p class="muted">Маленькі кроки. Помітний результат.</p>'+
 '<div class="nav-day"><button id="prevDay" '+(day<=0?'disabled':'')+'>Попередній</button><span class="muted">День '+(day+1)+'</span><button id="nextDay" '+(day>=27?'disabled':'')+'>Наступний</button></div>'+
 '<div class="calendar">'+days.map(d2=>'<button data-day="'+d2+'" class="'+(d2===d?'selected ':'')+(done(d2,'main')?'finished':'')+'">'+fmt(d2,{weekday:'short'}).replace('.','')+'<strong>'+parseDate(d2).getDate()+'</strong>'+(done(d2,'main')?'✓':'·')+'</button>').join('')+'</div>'+
 '<div class="card hero"><div class="hero-content"><div><div class="eyebrow">Основний блок • '+(done(d,'main')?'завершено':'після пробудження')+'</div><h2>'+(strength?'Тренування всього тіла':'Активне відновлення')+'</h2><p class="muted">'+(strength?(exercises.some(e=>e.sets===2)?'Два кола силових вправ без інвентарю':'Попередня програма тренування'):'Легка ходьба, без навантаження на суглоби')+'</p><div class="stats"><div class="stat"><strong>'+minutes+' хв</strong><span>приблизно</span></div><div class="stat"><strong>'+count+'</strong><span>кроків</span></div><div class="stat"><strong>'+(saved?.completed?.length||0)+'/'+count+'</strong><span>виконано</span></div></div>'+
 '</div>'+rings(d,exercises.length)+'</div><button class="primary" data-start="main">'+(done(d,'main')?'Переглянути результат':state.session?.date===d&&state.session?.block==='main'?'Продовжити тренування':'Почати тренування')+'</button></div>'+ '<button class="weight-shortcut" id="weightShortcut"><span class="shortcut-icon">⌁</span><span><strong>Вага сьогодні</strong><small>'+(state.weights[d]?Number(state.weights[d]).toLocaleString('uk-UA',{maximumFractionDigits:1})+' кг':'Ще не записана')+'</small></span><span class="chevron">›</span></button>'+
 '<div class="card exercise-list"><h2>Вправи</h2>'+exercises.map((e,i)=>e.id==='rest'?'':'<div class="exrow"><span class="exercise-thumb">'+(assetFor(e.id)?'<img src="./'+assetFor(e.id)+'-poster.jpg" alt="">':'<span>Ⅱ</span>')+(saved?.completed?.includes(i)?'<i>✓</i>':'')+'</span><div class="grow"><h3>'+e.name+'</h3><small>'+(e.set?'Підхід '+e.set+' з '+e.sets:e.id==='walk'?'Легка інтенсивність':'Комфортний темп')+'</small></div><span class="detail">'+label(e)+'</span></div>').join('')+'</div>'+
 '<div class="card"><div class="row"><div><div class="eyebrow">Необов’язково</div><h2 style="margin:5px 0">Вечірній рух</h2><p class="muted">'+label(makePlan(d,'extra')[0])+' ходьби, якщо комфортно.</p></div><span class="check">'+(done(d,'extra')?'✓':'')+'</span></div><button class="secondary" style="margin-top:15px" data-start="extra">'+(done(d,'extra')?'Переглянути результат':'Почати вечірній блок')+'</button></div>'+
 '<div class="notice">Якщо біль у спині, колінах або стопі посилюється, пропусти вправу. Не тренуйся через біль.</div>'+(!storageOK?'<div class="notice">Браузер не дозволив зберегти дані. Не закривай вкладку, доки не збережеш резервну копію.</div>':'')+
 '<p class="footerNote">План на 4 тижні. Якщо потрібно, зроби одне коло замість двох або повтори поточний тиждень замість збільшення навантаження. <a href="https://www.nhs.uk/live-well/exercise/strength-exercises/" style="color:var(--accent)">Прості вправи NHS</a>.</p>';
 if($('#weightShortcut'))$('#weightShortcut').onclick=()=>{view='progress';render()};
 app.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{selected=b.dataset.day;render()});
 $('#prevDay').onclick=()=>{selected=addDay(selected,-1);render()};$('#nextDay').onclick=()=>{selected=addDay(selected,1);render()};
 app.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>startSession(d,b.dataset.start));
}
function startSession(date,block){
 const old=slot(date,block);
 if(old?.finished){showResult(old,date,block);return;}
 if(state.session?.date!==date||state.session?.block!==block){
 if(state.session){ask('Зберегти інше тренування?','Можна продовжити активне тренування або почати цей блок. Поточні позначки залишаться в історії.',()=>{begin(date,block)});return;}begin(date,block);return;
 }
 view='session';timerEnd=null;timerLeft=0;render();
}
function begin(date,block){
 let old=slot(date,block);state.session={date,block,planVersion:old?.planVersion||3,index:old?.next||0,completed:old?.completed||[],skipped:old?.skipped||[]};
 view='session';timerEnd=null;timerLeft=0;save();render();
}
function persistSession(finished=false){
 const s=state.session;state.logs[identity(s.date,s.block)]={finished,planVersion:s.planVersion||3,completed:[...s.completed],skipped:[...s.skipped],next:s.index};save();
}
function markStep(skip){
 const s=state.session;if(!s)return;
 const plan=makePlan(s.date,s.block);if(skip)s.skipped.push(s.index);else s.completed.push(s.index);
 s.index++;altPush=false;timerEnd=null;timerLeft=0;
 if(s.index>=plan.length){persistSession(true);const log=slot(s.date,s.block);const date=s.date,block=s.block;state.session=null;save();showResult(log,date,block);return;}
 persistSession();render();
}
function renderSession(){
 const s=state.session,plan=makePlan(s.date,s.block);
 if(s.index>=plan.length){persistSession(true);let log=slot(s.date,s.block);let date=s.date,block=s.block;state.session=null;save();showResult(log,date,block);return;}
 const base=plan[s.index];const e=base.id==='push'&&altPush?{id:'pushwall',...ex.pushwall,reps:base.reps,set:base.set,sets:base.sets}:base;if(!timerLeft&&!timerEnd)timerLeft=e.duration||0;
 $('#app').innerHTML='<div class="row"><button class="ghost" id="exit">Закрити й зберегти</button><small>Крок '+(s.index+1)+' з '+plan.length+'</small></div>'+progress(s.index,plan.length)+
 '<h1 class="stepTitle">'+e.name+'</h1><p class="muted">'+(e.set?'Підхід '+e.set+' з '+e.sets:'У комфортному темпі')+'</p><div class="art" id="art">'+(assetFor(e.id)?'<img id="demo" src="./'+assetFor(e.id)+(artPaused?'-poster.jpg':'.gif')+'" alt="Демонстрація руху"><button class="pause" id="pauseArt">'+(artPaused?'Відтворити':'Пауза')+'</button>':'<div class="rest-art"><strong>Відновлення</strong><p>Дихай рівно</p></div>')+'</div>'+
 (assetFor(e.id)?'<p class="credit"><a href="https://assets.owngym.app/" target="_blank" rel="noopener">OwnGym exercise library</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></p>':'')+
 (e.id==='squat'&&e.name.includes('стільця')?'<p class="notice">Відео показує звичайне присідання. Ти додаєш стійкий стілець позаду й обираєш комфортну амплітуду.</p>':'')+
 (base.id==='push'?'<button class="secondary" id="togglePush" style="margin:10px 0">'+(altPush?'Повернути відтискання від підлоги':'Полегшений варіант від стіни')+'</button>':'')+
 '<div class="quantity" id="quantity">'+(e.type==='time'?timeFmt(timerLeft):e.id==='bird'?'5 + 5':e.reps+' разів')+'</div>'+
 '<ul class="guide">'+e.guide.map(x=>'<li>'+x+'</li>').join('')+'</ul>'+
 (e.type==='time'?'<button class="secondary" id="timer" style="margin-bottom:10px">Запустити таймер</button>':'')+
 '<button class="primary" id="doneStep">Готово</button><div class="btnrow"><button class="secondary" id="prevStep" '+(s.index===0?'disabled':'')+'>Назад</button><button class="secondary" id="skipStep">Пропустити</button></div><p class="footerNote">Тисни «Пропустити», якщо відчуваєш біль або некомфортно.</p>';
 if($('#togglePush'))$('#togglePush').onclick=()=>{altPush=!altPush;render()};
 $('#exit').onclick=()=>{persistSession();view='today';selected=s.date;render()};$('#doneStep').onclick=()=>markStep(false);$('#skipStep').onclick=()=>markStep(true);
 $('#prevStep').onclick=()=>{if(s.index){s.index--;altPush=false;s.completed=s.completed.filter(i=>i<s.index);s.skipped=s.skipped.filter(i=>i<s.index);timerEnd=null;timerLeft=0;persistSession();render()}};
 if($('#pauseArt'))$('#pauseArt').onclick=()=>{artPaused=!artPaused;$('#pauseArt').textContent=artPaused?'Відтворити':'Пауза';$('#demo').src='./'+assetFor(e.id)+(artPaused?'-poster.jpg':'.gif')};
  if(e.type==='time'){
 const update=()=>{if(timerEnd){timerLeft=Math.max(0,Math.ceil((timerEnd-Date.now())/1000));if(timerLeft===0){timerEnd=null;$('#timer').textContent='Час вийшов';$('#timer').disabled=true;}}$('#quantity').textContent=timeFmt(timerLeft);};
 $('#timer').onclick=()=>{if(timerEnd){timerLeft=Math.max(0,Math.ceil((timerEnd-Date.now())/1000));timerEnd=null;$('#timer').textContent='Продовжити таймер'}else if(timerLeft){timerEnd=Date.now()+timerLeft*1000;$('#timer').textContent='Пауза таймера'}update()};if(timerEnd)$('#timer').textContent='Пауза таймера';clockTimer=setInterval(update,200)
 }
}
function timeFmt(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function ask(title,body,callback){const d=$('#modal');d.innerHTML='<h2>'+esc(title)+'</h2><p class="muted">'+esc(body)+'</p><div class="btnrow"><button class="secondary" id="cancel">Скасувати</button><button class="primary" id="confirm">Продовжити</button></div>';d.showModal();$('#cancel').onclick=()=>d.close();$('#confirm').onclick=()=>{d.close();callback()}}
function showResult(log,date,block){
 clearInterval(artTimer);clearInterval(clockTimer);document.body.classList.remove('session-mode');window.scrollTo(0,0);view='result';selected=date;header();const total=makePlan(date,block).length,num=log.completed?.length||0, skipped=log.skipped?.length||0;
 $('#app').innerHTML='<div class="card hero" style="margin-top:28px;text-align:center"><div class="eyebrow">Підсумок тренування</div><div style="font-size:64px;color:var(--accent)">✓</div><h1>Блок завершено</h1><p class="muted">Кожен крок має значення.</p><div class="stats" style="justify-content:center"><div class="stat"><strong>'+num+'/'+total+'</strong><span>виконано</span></div><div class="stat"><strong>'+skipped+'</strong><span>пропущено</span></div></div>'+progress(num,total)+'<button class="primary" id="return">На головну</button></div><p class="footerNote">Пропущені вправи — не невдача. Краще адаптувати навантаження, ніж тренуватися через біль.</p>';
 $('#return').onclick=()=>{view='today';render()};
}
function renderPlan(){
 $('#app').innerHTML='<div class="eyebrow">Програма</div><h1>Твій план</h1><p class="muted">28 днів, без інвентарю. Темп можна зменшувати.</p>'+
 [1,2,3,4].map(w=>'<div class="card weekcard" data-week="'+w+'"><span class="num">'+w+'</span><div class="grow"><h3>Тиждень '+w+'</h3><small>'+['База • два кола','Стійкість • трохи більше повторів','Поступове збільшення повторів','Витривалість • довша ходьба'][w-1]+'</small></div><button aria-label="Відкрити тиждень '+w+'">Відкрити</button></div>').join('')+
 '<div class="card"><h2>Графік</h2><p>3 силові дні через день, два кола по 6 вправ. У кожному підході залишай 2–3 можливі повторення; за потреби зменшуй кількість. В інші дні — легка ходьба. Вечірній блок лише за бажанням.</p><div class="divider"></div><p class="muted">Після 4-го тижня не підвищуй інтенсивність автоматично. Спочатку оцінюй самопочуття.</p></div><div class="card"><h2>Дата старту</h2><p class="muted">Поточна дата: '+fmt(state.start)+'</p><input aria-label="Дата початку" type="date" class="field" id="startDate" value="'+esc(state.start)+'" style="margin-top:12px"><button class="secondary" id="changeDate" style="margin-top:10px">Змінити дату старту</button><p class="footerNote">Зміна дати не стирає історію, але зміщує розклад.</p></div>';
 document.querySelectorAll('[data-week]').forEach(b=>b.onclick=()=>{selected=addDay(state.start,(+b.dataset.week-1)*7);view='today';render()});
 $('#changeDate').onclick=()=>{const val=$('#startDate').value;if(!/^\d{4}-\d\d-\d\d$/.test(val))return;ask('Змінити дату?','Розклад буде перераховано, історія залишиться.',()=>{state.start=val;state.session=null;selected=val;save();render()})}
}
function renderProgress(){
 const weights=Object.entries(state.weights).sort((a,b)=>a[0].localeCompare(b[0]));const last=weights.at(-1),first=weights[0],delta=last&&first?last[1]-first[1]:0;
 const eligible=Math.min(28,Math.max(1,dayNum(today(),state.start)+1));const main=Object.entries(state.logs).filter(([k,v])=>k.endsWith('|main')&&v.finished&&v.completed?.length>0).length;const extra=Object.entries(state.logs).filter(([k,v])=>k.endsWith('|extra')&&v.finished&&v.completed?.length>0).length;
 $('#app').innerHTML='<div class="eyebrow">Твоя історія</div><h1>Прогрес</h1><p class="muted">Тенденція важливіша за один показник.</p>'+
 '<div class="card"><h2>Вага сьогодні</h2><div class="bigmetric">'+(last?Number(last[1]).toLocaleString('uk-UA',{maximumFractionDigits:1}):'—')+' <small>кг</small></div><small>'+ (last?'Останній запис: '+shortDate(last[0]):'Перший запис ще попереду')+'</small><form id="weightForm" class="weightform"><input id="weight" class="field" aria-label="Поточна вага в кілограмах" inputmode="decimal" placeholder="кг" value="'+(state.weights[today()]??'')+'"><button class="primary" type="submit">Записати</button></form><p class="footerNote">Зважуйся в однакових умовах після пробудження.</p></div>'+
 '<div class="card"><h2>Зміни ваги</h2><div class="row"><strong class="bigmetric" style="font-size:31px">'+(weights.length>=2?(delta>0?'+':'')+delta.toFixed(1).replace('.',',')+' кг':'—')+'</strong><small>від першого запису</small></div>'+buildChart(weights)+'</div>'+
 '<div class="card"><h2>Активність</h2><div class="stats"><div class="stat"><strong>'+main+'</strong><span>основних блоків</span></div><div class="stat"><strong>'+extra+'</strong><span>вечірніх блоків</span></div></div>'+progress(Math.min(main,eligible),eligible)+'<small>'+Math.min(100,Math.round(main/eligible*100))+'% доступних днів із виконаними вправами</small></div>'+
 '<div class="card"><h2>Історія ваги</h2>'+(weights.length?weights.slice().reverse().map(([d,w])=>'<div class="weight-item"><span>'+shortDate(d)+'</span><strong>'+Number(w).toLocaleString('uk-UA',{maximumFractionDigits:1})+' кг</strong><button data-delete="'+d+'" aria-label="Видалити запис '+shortDate(d)+'">×</button></div>').join(''):'<p class="muted">Тут з’являться щоденні записи.</p>')+'</div>'+
 '<div class="card"><h2>Резервна копія</h2><p class="muted">Дані зберігаються лише в цьому браузері або вебдодатку. Перед зміною пристрою експортуй копію.</p><div class="btnrow"><button class="secondary" id="export">Експорт</button><button class="secondary" id="import">Імпорт</button></div><input type="file" id="importFile" accept=".json,application/json" hidden></div>'+
 '<div class="notice">iPhone: відкрий у Safari → Поділитися → На початковий екран. Записи між Safari й установленим вебдодатком можуть не переноситися автоматично.</div>';
 $('#weightForm').onsubmit=e=>{e.preventDefault();const n=Number($('#weight').value.trim().replace(',','.'));if(!Number.isFinite(n)||n<25||n>350){alert('Введи коректну вагу у кілограмах.');return;}state.weights[today()]=Math.round(n*10)/10;save();render()};
 document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>ask('Видалити запис?','Цей запис буде прибрано з графіка.',()=>{delete state.weights[b.dataset.delete];save();render()}));
 $('#export').onclick=()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='fitness-chill-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 $('#import').onclick=()=>$('#importFile').click();$('#importFile').onchange=async e=>{try{const f=e.target.files[0];if(!f||f.size>2000000)return;const data=JSON.parse(await f.text());if(!validateBackup(data))throw Error('Неправильний формат');ask('Відновити копію?','Поточні локальні дані буде замінено записами з файлу.',()=>{state=data;state.session=null;save();render()})}catch{alert('Не вдалося відкрити резервну копію.')}};
}
function validateBackup(d){return d&&/^\d{4}-\d\d-\d\d$/.test(d.start)&&d.logs&&typeof d.logs==='object'&&d.weights&&typeof d.weights==='object'&&Object.entries(d.weights).every(([k,v])=>/^\d{4}-\d\d-\d\d$/.test(k)&&typeof v==='number'&&v>=25&&v<=350)&&Object.entries(d.logs).every(([k,v])=>/^\d{4}-\d\d-\d\d\|(main|extra)$/.test(k)&&v&&typeof v.finished==='boolean'&&Array.isArray(v.completed)&&v.completed.every(Number.isInteger)&&Array.isArray(v.skipped)&&v.skipped.every(Number.isInteger)&&Number.isInteger(v.next)&&v.next>=0&&v.next<=40)}
function buildChart(weights){
 if(!weights.length)return '<p class="muted">Додай перший запис, щоб побачити графік.</p>';
 const vals=weights.map(x=>x[1]),lo=Math.min(...vals)-.6,hi=Math.max(...vals)+.6,range=hi-lo,firstDay=weights[0][0],lastDay=weights.at(-1)[0],days=Math.max(1,dayNum(lastDay,firstDay));
 let coords=weights.map(([d,v])=>[weights.length===1?170:24+dayNum(d,firstDay)/days*292,18+(hi-v)/range*105]);
 const p=coords.map(x=>x.join(',')).join(' ');
 return '<svg class="chart" viewBox="0 0 340 158" role="img" aria-label="Графік ваги"><g stroke="#3c4b40" stroke-dasharray="3 5"><path d="M24 25H316 M24 75H316 M24 125H316"/></g><polyline fill="none" stroke="#b4f477" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="'+p+'"/>'+coords.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3.8" fill="#b4f477"/>').join('')+'<g fill="#a8b6ab" font-size="12"><text x="24" y="150">'+shortDate(firstDay)+'</text><text x="316" y="150" text-anchor="end">'+shortDate(lastDay)+'</text></g></svg>'
}
// Actual licensed exercise guides, stored locally for offline use.
function assetFor(id){return ({warm:'walk',walk:'walk',squat:'squat',push:'push-floor',pushwall:'push',calf:'calf',bridge:'bridge',bird:'bird',back:'back'})[id]||null}
function rings(date,total){const m=(slot(date,'main')?.completed?.length||0)/Math.max(total,1),x=(slot(date,'extra')?.completed?.length||0),w=state.weights[date]?1:0;
const r=[{radius:43,color:'#fa2852',q:m},{radius:34,color:'#b8ff35',q:x},{radius:25,color:'#37d7ff',q:w}];
return '<div class="rings"><svg viewBox="0 0 104 104" role="img" aria-label="Прогрес основного блоку, вечірнього блоку і запису ваги">'+r.map(({radius,color,q})=>{let c=2*Math.PI*radius;return '<circle cx="52" cy="52" r="'+radius+'" fill="none" stroke="'+color+'" stroke-opacity=".16" stroke-width="7"/><circle cx="52" cy="52" r="'+radius+'" fill="none" stroke="'+color+'" stroke-width="7" stroke-linecap="round" stroke-dasharray="'+(c*Math.max(0,Math.min(1,q)))+' '+c+'" transform="rotate(-90 52 52)"/>'}).join('')+'</svg><small>Рух · Блок · Вага</small></div>'}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{if(state.session&&view==='session')persistSession();view=b.dataset.view;if(view==='today')selected=today();render()});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
if(state.session){selected=state.session.date;view='session'}render();
