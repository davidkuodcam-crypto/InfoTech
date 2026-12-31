'use strict';
if(location.hostname==='davidkuodcam-crypto.github.io')location.replace('https://infotech-final-115-jet.vercel.app/');
let setupCode = new URLSearchParams(location.hash.slice(1)).get('setup') || '';
if (setupCode) history.replaceState(null, '', location.pathname+location.search);
const $=s=>document.getElementById(s),app=$('app'),letter='ABCD';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const courseUrl=$('home').href;
const questionsPerPaper=50;
const channel=window.BroadcastChannel?new BroadcastChannel('exam-state'):null;
function broadcast(event){
 channel?.postMessage(event);
 try{localStorage.setItem('exam-event',event+'-'+Date.now())}catch{}
}
function sync(event){
 if(event==='logout'){stop();login();return}
 if(event==='login'||event==='start'||event==='end'){stop(); location.reload()}
}
if(channel)channel.onmessage=e=>sync(e.data);
else addEventListener('storage',e=>{if(e.key==='exam-event'&&e.newValue)sync(e.newValue.split('-')[0])});
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
let practiceSelection=null;
let me,paper,pos=0,timer,warning,saving=Promise.resolve(),ending=false;
function error(t){clearTimeout(warning);$('error').textContent=t;warning=setTimeout(()=>$('error').textContent='',7000)}
async function api(action,data={},keepalive=false){
 const r=await fetch('/api/main',{method:'POST',headers:{'Content-Type':'application/json','X-Exam':'1'},body:JSON.stringify({action,...data}),keepalive});
 const v=await r.json().catch(()=>{throw Error('考試服務暫時無法連線，請稍後再試。')});
 if(r.status===409 && paper && ['save','submit','abandon','trialSave','trialSubmit','trialAbandon'].includes(action) && data.paper===paper.paper){
  stop();
  show('<section><h2>試卷狀態已更新</h2><p>'+esc(v.detail)+'</p><p>請關閉其他作答分頁，再回首頁繼續。系統會保留已儲存的答案。</p><button id="reloadPaper">重新載入考試首頁</button></section>');
  click('reloadPaper',()=>location.reload());
  throw Error(v.detail)
 }
 if(r.status===423){stop();location.reload();throw Error(v.detail)}
 if(!r.ok){if(r.status===401&&action!=='login'){stop();login();if(action==='me')throw Error('請重新登入')}throw Error(v.detail||'連線失敗，請重試')}
 return v
}
function run(fn){return async e=>{e?.preventDefault();const b=e?.currentTarget; if(b?.tagName==='BUTTON')b.disabled=true;
 try{error('');await fn(e)}catch(x){error(x.message)}finally{if(b?.tagName==='BUTTON')b.disabled=false}}}
function click(id,fn){$(id).onclick=run(fn)}
function show(html){
 app.innerHTML=html;
 for(const input of app.querySelectorAll('input[type=password]')){
  const label=input.closest('label');
  const name=label?.textContent.trim()||input.placeholder||'密碼';
  const box=document.createElement('div'),button=document.createElement('button');
  box.className='secret-field';
  if(label){
   input.id='secret-'+input.name;
   label.htmlFor=input.id;
   label.after(box);
  }else input.before(box);
  box.append(input,button);
  button.type='button';button.className='reveal';
  button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3L21 21"/></svg>';
  function reveal(on){
   input.type=on?'text':'password';
   const title=(on?'隱藏':'顯示')+name;
   button.title=title;
   button.setAttribute('aria-label',title);
   button.setAttribute('aria-pressed',String(on));
  }
  reveal(false);
  button.onmousedown=e=>e.preventDefault();
  button.onclick=()=>reveal(input.type==='password');
 }
 scrollTo(0,0)
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)app.querySelectorAll('.reveal[aria-pressed=true]').forEach(b=>b.click())
});
const field=(label,name,type='text',extra='')=>'<label>'+label+'<input required name="'+name+'" type="'+type+'" '+extra+'></label>';
function submitForm(fn){$('form').onsubmit=run(async e=>{let form=e.currentTarget,b=form.querySelector('button[type=submit]');if(b.disabled)return;b.disabled=true;try{await fn(Object.fromEntries(new FormData(form)))}finally{b.disabled=false}})}
function login(){
 me=null;practiceSelection=null;$('home').href=courseUrl;$('user').textContent='';$('home').hidden=false;
 show(`<div class="gate">
 <div class="intro"><small>115 學年度第 1 學期</small>
 <h1>資訊科技期末考</h1><p>登入後可依正式考試範圍練習，也可自選章節。</p>
 <div class="grid"><div><b>50<em>題</em></b>正式考試</div><div><b>2<em>分</em></b>正式考每題</div><div><b>100<em>分</em></b>滿分</div></div>
 <p class="rules">平時可自由練習，練習成績不列入期末考。老師開啟正式考試後，可多次應試，<strong>採計最高分</strong>。</p></div>
 <section><h2>考試登入</h2><form id="form" method="post">
 ${field('學號或管理員帳號','uid','text','autocomplete="username" maxlength="32" autocapitalize="off" spellcheck="false" placeholder="請輸入帳號"')}
 ${field('密碼','password','password','autocomplete="current-password" placeholder="請輸入密碼"')}
 <details id="setupBox" hidden><summary>管理員首次啟用</summary><label>啟用碼<input type="password" autocomplete="off" name="setup" maxlength="256"></label></details>
 <button type="submit" class="wide">登入 →</button></form>
 <p class="muted">學生請用學號登入。登入後可修改密碼，若忘記密碼，請聯絡老師。</p></section></div>`);
 const f=$('form').elements;
 if(setupCode){f.uid.value='admin';f.setup.value=setupCode;setupCode=''}
 function toggleSetup(){
  const admin=f.uid.value.trim()==='admin';
  $('setupBox').hidden=!admin;
  $('setupBox').querySelector('summary').textContent=f.setup.value?'已填入管理員啟用碼':'管理員首次啟用';
 }
 f.uid.addEventListener('input',toggleSetup);f.setup.addEventListener('input',toggleSetup);toggleSetup();
 submitForm(async d=>{
  d.uid=d.uid.trim();
  if(d.uid!=='admin'||!d.setup)delete d.setup;
  me=await api('login',d);broadcast('login');await dashboard()
 })
}
function accountBar(){
 $('user').textContent=me.name+'　'+me.uid;
 return '<div class="row" style="margin-bottom:20px"><button id="pass" class="soft">修改密碼</button><button class="soft" id="out">登出</button></div>'
}
function bindBar(){click('pass',password);click('out',async()=>{await api('logout');broadcast('logout');login()})}
function password(){
 const required=me.uid==='admin'&&me.initial;
 show(accountBar()+'<section style="max-width:490px;margin:auto"><h2>修改密碼</h2><p>至少 8 個字元，最多 72 個 UTF-8 位元組。</p><form id="form" method="post">'+field('目前密碼','password','password','autocomplete="current-password"')+field('新密碼','new','password','autocomplete="new-password" minlength="8"')+field('再次輸入新密碼','again','password','autocomplete="new-password"')+'<div class="row"><button type=submit>儲存新密碼</button><button type=button class="soft" id="back">返回</button></div></form></section>');
 bindBar();click('back',dashboard);
 if(required){
  $('pass').hidden=$('back').hidden=true;
  app.querySelector('h2').textContent='首次啟用管理員帳號';
  app.querySelector('p').prepend('請先變更預設密碼，完成後即可管理考試。新密碼');
 }
 submitForm(async d=>{if(d.new!==d.again)throw Error('兩次密碼輸入不同');me=await api('password',{password:d.password,new:d.new});broadcast('login');await dashboard();$('panel').insertAdjacentHTML('beforebegin','<p class="note" role="status">密碼已更新。</p>')})
}
function chapterText(chapters){
 const groups=[],ids=[...chapters].sort((a,b)=>a-b);
 for(let i=0;i<ids.length;i++){
  const first=ids[i];
  while(ids[i+1]===ids[i]+1)i++;
  groups.push(first===ids[i]?first:first+' 至 '+ids[i])
 }
 return groups.length?'第 '+groups.join('、')+' 章':'未選取章節'
}
function practiceControls(d){
 if(me.enabled||d.active||!me.scope)return '';
 return `<div class="practice-mode" role="group" aria-label="選擇練習範圍">
  <button id="practiceOfficial" type="button">正式考試範圍</button>
  <button id="practiceCustom" type="button" aria-haspopup="dialog" aria-controls="practicePicker">自訂章節</button>
 </div>`
}
function practicePicker(){
 return `<dialog id="practicePicker" aria-labelledby="practiceTitle">
  <div><h2 id="practiceTitle">自訂練習章節</h2>
   <p class="muted">可單選或複選，僅套用於自己的練習。</p>
   <div class="row"><button id="practiceUseScope" class="soft">選取正式範圍</button>
    <div class="row"><button id="practiceAll" class="soft">全選</button><button id="practiceClear" class="soft">清除</button></div>
   </div>
  </div>
  <fieldset class="chapter-grid" id="practiceChapters" aria-labelledby="practiceTitle"></fieldset>
  <div class="row picker-actions"><b id="practiceTotal" role="status"></b>
   <div class="row"><button id="practiceCancel" class="soft">取消</button><button id="practiceApply">套用範圍</button></div>
  </div>
 </dialog>`
}
function rangeSize(chapters){
 return me.scope.catalog.reduce((sum,c)=>sum+(chapters.includes(c.chapter)?c.count:0),0)
}
function bindPracticePicker(){
 const dialog=$('practicePicker'),fields=$('practiceChapters');
 const catalog=me.scope.catalog;
 fields.innerHTML=chapterOptions(catalog,[],'practiceChapter');
 const inputs=[...fields.querySelectorAll('input')];
 const selection=()=>inputs.filter(b=>b.checked).map(b=>+b.value);
 function update(){
  const ids=selection(),pool=rangeSize(ids);
  $('practiceTotal').textContent=pool?'已選 '+ids.length+' 章，共 '+pool+' 題，本次練習 '+Math.min(questionsPerPaper,pool)+' 題':'請至少選擇一章';
  $('practiceApply').disabled=$('practiceClear').disabled=!pool;
  $('practiceAll').disabled=ids.length===catalog.length
 }
 function select(ids){inputs.forEach(b=>b.checked=ids.includes(+b.value));update()}
 fields.onchange=update;
 $('practiceOfficial').onclick=()=>{practiceSelection=null;showRanges(me.scope)};
 $('practiceCustom').onclick=()=>{
  select(practiceSelection??me.scope.chapters);
  dialog.showModal();fields.scrollTop=0
 };
 $('practiceUseScope').onclick=()=>select(me.scope.chapters);
 $('practiceAll').onclick=()=>select(catalog.map(c=>c.chapter));
 $('practiceClear').onclick=()=>select([]);
 $('practiceCancel').onclick=()=>dialog.close();
 $('practiceApply').onclick=()=>{
  const ids=selection();
  if(!ids.length)return;
  practiceSelection=ids;dialog.close();showRanges(me.scope)
 }
}
function showRanges(scope){
 const practice=$('practiceRange'),formal=$('formalRange');
 if(!practice||!formal)return;
 formal.textContent=scope?'正式範圍｜'+chapterText(scope.chapters)+'，共 '+scope.pool+' 題':'正在確認正式考試範圍';
 if(me.enabled){practice.textContent='正式考試期間暫停練習與查閱紀錄。';return}
 if(me.drill.active){
  const active=me.drill.activeScope;
  practice.textContent=active?'未完成｜'+chapterText(active.chapters)+'，共 '+active.size+' 題':'上次練習尚未完成';
  $('practiceHint').textContent='繼續上次進度，或在作答頁結束這份練習後重選範圍。';
  return
 }
 if(!scope){practice.textContent='請更新考試狀態以取得練習範圍。';return}
 const ids=practiceSelection??scope.chapters,pool=rangeSize(ids);
 $('practiceOfficial').setAttribute('aria-pressed',String(!practiceSelection));
 $('practiceCustom').setAttribute('aria-pressed',String(!!practiceSelection));
 practice.textContent=chapterText(ids)+'，共 '+pool+' 題';
 $('practiceHint').textContent=(pool<questionsPerPaper?'本次練習全部 '+pool+' 題，按答對比例換算為百分制。':'隨機抽取 '+questionsPerPaper+' 題，每題 2 分。')+'練習不列入正式成績。'
}
function chapterOptions(catalog,saved,name){
 return catalog.map(c=>`
   <label><input type="checkbox" name="${name}" value="${esc(c.chapter)}" ${saved.includes(c.chapter)?'checked':''}>
    <span>第 ${esc(c.chapter)} 章</span><b>${esc(c.title)}</b><span>${esc(c.count)} 題</span></label>`).join('')
}
async function dashboard(){
 $('home').href=courseUrl+(me.uid==='admin'?'#it-teacher-return':'');
 $('home').hidden=me.uid!=='admin'&&me.enabled;$('user').textContent=me.name+'　'+me.uid;
 show(accountBar()+'<section id="panel">讀取中…</section><div id="records"></div>');bindBar();
 if(me.uid==='admin')return me.initial ? password() : classroom();
 if(me.initial)$('panel').insertAdjacentHTML('beforebegin','<p class="note">您正在使用預設密碼，建議先按「修改密碼」設定個人密碼。</p>');
 const d=me.drill;
 $('panel').outerHTML=`<div id="panel" class="modes">
  <section class="study"><small>平時練習　／　僅自己可見</small>
   <h2>練習最高分　${d.best??'—'}</h2><p>已練習 ${d.count} 次　・　平均 ${d.count?(d.total/d.count).toFixed(1):'—'} 分</p>
   ${practiceControls(d)}
   <p class="range" id="practiceRange" aria-live="polite"></p><p id="practiceHint"></p>
   <div class="row"><button id="drill">${d.active?'繼續練習':'開始練習'}</button><button class="soft" id="drillList">練習紀錄</button></div>
  </section>
  <section class="hero"><small>正式考試　／　${me.enabled?'已開放':'已關閉'}</small>
   <h2>正式最高分　${me.best??'—'}</h2><p>已交卷 ${me.count} 次</p>
   <p class="range" id="formalRange" aria-live="polite"></p>
   <p>不限次數，每次隨機抽取 ${questionsPerPaper} 題，採計最高分。</p>
   <p>${me.enabled?'請留在考試視窗，並在老師關閉前交卷。':'老師開啟後，請按「更新考試狀態」。'}</p>
   <div class="row"><button class="gold" id="start">${me.active?'繼續正式考試':'正式考試・隨機出題'}</button><button class="soft" id="formalList">正式紀錄</button></div>
  </section></div>`;
 if(!me.enabled&&!d.active&&me.scope){
  $('panel').insertAdjacentHTML('afterend',practicePicker());
  bindPracticePicker()
 }
 showRanges(me.scope);
 if(me.uid==='test')$('panel').insertAdjacentHTML('beforebegin','<p class="note">學生測試帳號・不列入全班統計。</p>');
 $('panel').insertAdjacentHTML('afterend','<button class="soft" id="refreshGate">更新考試狀態</button>');
 click('refreshGate',async()=>{await refreshGate(true)});
 $('drill').disabled=me.enabled||(!d.active&&!me.scope);
 $('drillList').disabled=$('formalList').disabled=me.enabled;
 $('start').disabled=!me.enabled;
 click('drillList',()=>historyList(me,true));click('formalList',()=>historyList(me));
 async function begin(drill){
  const progress=drill?me.drill:me;
  const args={drill};
  if(drill&&!progress.active&&practiceSelection)args.chapters=practiceSelection;
  const response=await api('start',args);
  paper={...response,drill};
  if(drill)progress.activeScope={chapters:paper.chapters,size:paper.questions.length};
  if(!progress.active)broadcast('start');
  progress.active=paper.paper;pos=Math.max(0,paper.answers.indexOf(-1));
  $('home').hidden=!drill;draw();if(document.hidden)away()
 }
 click('start',()=>begin(false));click('drill',()=>begin(true));
 if(me.enabled&&me.active){$('out').hidden=true;$('records').textContent='請繼續原試卷。交卷或放棄後才能登出。'}
}
let checking=false;
async function refreshGate(manual=false){
 if(checking||!me||me.uid==='admin'||ending||(!paper&&!$('start')&&!$('bottom')))return;
 checking=true;
 const previous=me,current=paper;
 try{
  const next=await api('me');
  if(previous!==me||current!==paper||ending)return;
  if(manual||next.enabled!==me.enabled||next.active!==me.active||next.drill.active!==me.drill.active){
   stop();me=next;await dashboard();
   broadcast('mode');if(current)error(current.drill?'練習已暫停，正式考試結束後可繼續。':'本次試卷已結束。')
  }else if(next.scope){
   me.scope=next.scope;
   showRanges(me.scope)
  }
 }finally{checking=false}
}
// Visible, recently used screens only. Active answers also revalidate via saves.
let lastUse=Date.now();
for(const event of ['pointerdown','keydown','focus'])window.addEventListener(event,()=>{lastUse=Date.now()});
setInterval(()=>{
 if(!document.hidden && Date.now()-lastUse<5*60*1000 && (!paper||paper.drill))run(refreshGate)()
},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)run(refreshGate)()});
function table(labels,rows){return '<div class="wrap"><table><thead><tr>'+labels.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'}
function examControls({scope,enabled},active){
 const host=$('examControls');
 if(!host)return;
 me.enabled=enabled;me.scope=scope;
 const catalog=scope?.catalog||[],saved=scope?.chapters??catalog.map(c=>c.chapter);
 const savedRange=scope?chapterText(saved)+'，共 '+scope.pool+' 題':'尚未取得範圍，請更新成績。';
 host.innerHTML=`
 <div class="row control"><div><small>考試控制</small>
  <h2>${enabled?'已開放考試':'考試已關閉'}</h2>
  <div>正式範圍｜${esc(savedRange)}</div>
  <span>${enabled?'作答中 '+active+' 人，關閉前請提醒學生交卷。':'開啟後，學生只能進行正式考試。'}</span></div>
  <button id="toggle" class="${enabled?'danger':'gold'}">${enabled?'關閉正式考試':'開啟正式考試'}</button>
 </div>
 <div class="row trial-entry">
  <div><h2>正式考試試做</h2><span>管理員可隨時出題、作答與核對答案。試做不會開放學生考試。</span></div>
  <button id="enterTrial">出題與試做</button>
 </div>
 <div class="scope">
  <div class="row"><h2 id="scopeTitle">正式考試範圍</h2>
   <div class="row"><button class="soft" id="selectAll">全選</button><button class="soft" id="clearAll">清除</button></div>
  </div>
  <fieldset class="chapter-grid" aria-labelledby="scopeTitle" id="chapters">${chapterOptions(catalog,saved,'chapter')}</fieldset>
  <div class="row"><div role="status" aria-live="polite">
   <b id="scopeCount"></b><div class="muted" id="scopeHint"></div></div>
   <div class="row"><button id="restoreScope" class="soft" hidden>還原</button>
    <button id="saveScope">儲存範圍</button></div>
  </div>
 </div>`;
 const inputs=[...host.querySelectorAll('input[name="chapter"]')];
 let busy=false;
 function update(){
  const selected=catalog.filter((_,i)=>inputs[i].checked);
  const chapters=selected.map(c=>c.chapter);
  const pool=selected.reduce((n,c)=>n+c.count,0);
  const shortage=questionsPerPaper-pool;
  const dirty=chapters.length!==saved.length||chapters.some(n=>!saved.includes(n));
  const locked=busy||enabled||!catalog.length;
  $('enterTrial').disabled=busy||!scope;
  $('chapters').disabled=locked;
  $('selectAll').disabled=locked||chapters.length===catalog.length;
  $('clearAll').disabled=locked||!chapters.length;
  $('restoreScope').hidden=!dirty;
  $('restoreScope').disabled=locked;
  $('saveScope').disabled=locked||!dirty||shortage>0;
  $('toggle').disabled=busy||(!enabled&&(!scope||dirty||shortage>0));
  $('scopeCount').textContent='已選 '+chapters.length+' / '+catalog.length+' 章，可抽 '+pool+' 題';
  $('scopeHint').textContent=!catalog.length?'請更新成績以取得題庫。'
    :enabled?'考試開放中，關閉後才能修改範圍。'
    :busy?'正在更新…'
    :shortage>0?'至少需 '+questionsPerPaper+' 題，還差 '+shortage+' 題。'
    :dirty?'變更尚未儲存，請先儲存範圍再開考。'
    :'已儲存。每卷隨機抽取 '+questionsPerPaper+' 題。';
  $('scopeHint').className=dirty?'warn':'muted';
  return chapters
 }
 function select(ids){inputs.forEach(b=>b.checked=ids.includes(+b.value));update()}
 $('chapters').onchange=update;
 $('selectAll').onclick=()=>select(catalog.map(c=>c.chapter));
 $('clearAll').onclick=()=>select([]);
 $('restoreScope').onclick=()=>select(saved);
 // Keep controls locked until the response is applied, even if a request fails.
 async function send(action){
  if(busy)return;
  const chapters=update();
  if($(action==='scope'?'saveScope':'toggle').disabled)return;
  if(action==='open'&&!confirm('正式考試範圍為'+savedRange+'，每卷隨機抽取 '+questionsPerPaper+' 題。開考後將鎖定範圍並暫停練習。確定開啟正式考試？'))return;
  error('');busy=true;update();
  try{
   if(action==='close'){
    const latest=await api('class');
    if(!host.isConnected)return;
    if(!latest.enabled)return await dashboard();
    if(!confirm('目前有 '+latest.rows.filter(u=>u.active).length+' 位學生作答中（不含測試帳號）。關閉後所有未交卷試卷將立即結束、不計分，且無法繼續。確定關閉考試？'))return
   }
   const result=await api(action,action==='close'?{}:{chapters});
   if(!host.isConnected)return;
   examControls(result,active);
   if(action!=='scope')await dashboard()
  }catch(e){error(e.message)}
  finally{if(fields.isConnected){busy=false;update()}}
 }
 const fields=$('chapters');
 click('enterTrial',openTrials);
 $('saveScope').onclick=()=>send('scope');
 $('toggle').onclick=()=>send(enabled?'close':'open');
 update()
}
async function classroom(){
 const state=await api('class'),{rows,practice,enabled}=state,done=rows.filter(u=>u.count);
 rows.sort((a,b)=>a.uid.localeCompare(b.uid,'zh-TW',{numeric:true}));
 const active=rows.filter(u=>u.active).length, attempts=Math.max(1,...rows.map(u=>u.scores.length));
 const columns=Array.from({length:attempts},(_,i)=>'第 '+(i+1)+' 次');
 $('panel').innerHTML='<small>CLASS REPORT　 /　 正式成績</small><div class="row"><h1>正式考試成績清冊</h1><div class="row"><button id="reload" class="soft">更新成績</button><button id="csv">下載全班 CSV</button></div></div><p>共 '+rows.length+' 人　已交卷 '+done.length+' 人　未交卷 '+(rows.length-done.length)+' 人</p><details><summary>＋ 新增學生帳號</summary><form id="form" method="post">'+field('學號（10 位數）','uid','text','maxlength="10" pattern="[0-9]{10}" inputmode="numeric"')+field('姓名','name','text','maxlength="50"')+'<p>使用班級預設密碼，登入後可自行修改。</p><button type=submit>建立帳號</button></form></details><input placeholder="搜尋姓名或學號" aria-label="搜尋姓名或學號" id="search"><div id="roster"></div>';
 $('panel').insertAdjacentHTML('afterbegin','<div id="examControls"></div>');
 examControls(state,active);
 $('roster').insertAdjacentHTML('beforebegin','<p class="muted">依每人交卷順序列分，未交卷以「—」表示。點選學生的「全部試卷」可查看每次正式考試的原題與填答結果。</p>');
 if(practice){
  $('panel').insertAdjacentHTML('beforeend','<div class="note row"><span>測試學生（test）・不列入全班統計</span><button type="button" class="soft" id="practice">查看正式試卷</button></div>');
  click('practice',e=>adminPapers(practice,e.currentTarget))
 }
 click('csv',async()=>{
  const {rows}=await api('class');
  rows.sort((a,b)=>a.uid.localeCompare(b.uid,'zh-TW',{numeric:true}));
  const count=Math.max(1,...rows.map(u=>u.scores.length));
  const header=['學號','姓名','交卷次數',...Array.from({length:count},(_,i)=>'第 '+(i+1)+' 次'),'最高分'];
  const data=rows.map(u=>[u.uid,u.name,u.count,...Array.from({length:count},(_,i)=>u.scores[i]??''),u.best??'']);
  const cell=v=>{
   let t=String(v).replace(/[\u0000-\u001F]/g,' ');
   if(/^\s*[=+@-]/.test(t))t="'"+t;
   return '"'+t.replaceAll('"','""')+'"'
  };
  const text=[header,...data].map(row=>row.map(cell).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download='資訊科技期末考_正式成績.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000)
 });
 click('reload',dashboard);submitForm(async d=>{await api('create',d);await dashboard();$('search').value=d.uid;$('search').oninput()});
 $('search').oninput=()=>{let shown=rows.filter(u=>(u.uid+u.name).includes($('search').value.trim()));
 $('roster').innerHTML=table(['學號與姓名',...columns,'最高分'],shown.map((u,i)=>'<tr><td><button class="soft" id="r'+i+'">'+esc(u.uid)+'　'+esc(u.name)+'<span class="all-papers">全部試卷 '+(u.paperCount??u.count)+' 份 ›</span>'+(u.active&&enabled?'<small>作答中</small>':'')+'</button>'+'</td>'+columns.map((_,j)=>'<td>'+(u.scores[j]??'—')+'</td>').join('')+'<td><b>'+(u.best??'—')+'</b></td></tr>'));
 shown.forEach((u,i)=>click('r'+i,e=>adminPapers(u,e.currentTarget)))};
 $('search').oninput()
}
const paperState={submitted:'已交卷',active:'作答中',abandoned:'已放棄',closed:'老師關閉'};
const taiwanTime=t=>t?new Date(t*1000).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false}):'—';
let adminRequest=0;
// Keep the class roster and unsaved exam controls intact while the teacher tries a paper.
function leaveTrials(){
 ++adminRequest;
 $('records').replaceChildren();
 $('panel').hidden=false;
 $('enterTrial').focus({preventScroll:true});
 $('enterTrial').scrollIntoView({block:'center'})
}
async function openTrials(){
 const host=$('records'),request=++adminRequest;
 const {rows,scope}=await api('trialHistory');
 if(request!==adminRequest||!host.isConnected)return;
 $('panel').hidden=true;
 const active=rows.find(p=>p.state==='active');
 const past=rows.filter(p=>p.state!=='active');
 host.innerHTML=`<section class="trial-room">
   <div class="row"><button class="soft" id="trialBack">← 返回考試管理</button><small>僅管理員可見</small></div>
   <h1>正式考試試做</h1>
   <p>使用正式題庫，隨機抽 50 題，每題 2 分。交卷後可核對我的答案與正解，試做不列入班級成績。</p>
   ${active?`<div class="note"><b>試做卷 #${active.sequence}　·　${esc(chapterText(active.chapters))}</b>
    <p>已答 ${active.answered} / ${active.size} 題。請先完成或結束這份試卷，再重新出題。</p></div>
    <button class="wide" id="trialStart">繼續試做</button>`:`
   <div class="practice-mode" role="group" aria-label="試做範圍">
    <button id="trialOfficial" aria-pressed="true">正式考試範圍</button>
    <button id="trialCustom" aria-pressed="false">自訂試做章節</button>
   </div>
   <div id="trialOptions" hidden>
    <div class="row"><span>只套用於本次試做</span><div class="row"><button class="soft" id="trialAll">全選</button><button class="soft" id="trialClear">清除</button></div></div>
    <fieldset class="chapter-grid" id="trialChapters" aria-label="自訂試做章節">${chapterOptions(scope.catalog,scope.chapters,'trialChapter')}</fieldset>
   </div>
   <div role="status" class="range" id="trialCount"></div>
   <button class="wide" id="trialStart">隨機出題並試做</button>`}
  </section>
  <section><h2>我的試做紀錄</h2>
   ${past.length?past.map((p,i)=>`<div class="paper-row">
    <div><strong>試做卷 #${p.sequence}　·　${esc(chapterText(p.chapters))}</strong>
    <div class="muted">${taiwanTime(p.start)}（臺灣時間）　已答 ${p.answered} / ${p.size} 題</div></div>
    <div class="row"><b>${p.state==='submitted'?p.score+' 分':'已放棄・不計分'}</b>
    <button id="myTrial${i}" aria-label="試做卷 #${p.sequence} 查看作答">查看作答</button></div>
   </div>`).join(''):'<p class="muted">尚無已結束的試做卷。</p>'}
  </section>`;
 host.scrollIntoView();
 click('trialBack',leaveTrials);
 let custom=false;
 if(active)click('trialStart',()=>startTrial());
 else{
  const inputs=[...$('trialChapters').querySelectorAll('input')];
  const selected=()=>inputs.filter(b=>b.checked).map(b=>+b.value);
  function update(){
   const ids=custom?selected():scope.chapters;
   const count=scope.catalog.reduce((n,c)=>n+(ids.includes(c.chapter)?c.count:0),0);
   $('trialOfficial').setAttribute('aria-pressed',String(!custom));
   $('trialCustom').setAttribute('aria-pressed',String(custom));
   $('trialOptions').hidden=!custom;
   $('trialStart').disabled=count<questionsPerPaper;
   $('trialCount').textContent=(custom?'本次試做｜':'已儲存的正式範圍｜')+chapterText(ids)+'，共 '+count+' 題'+(count<questionsPerPaper?'，還差 '+(questionsPerPaper-count)+' 題，請多選章節。':'');
   $('trialCount').classList.toggle('warn',count<questionsPerPaper)
  }
  $('trialOfficial').onclick=()=>{custom=false;update()};
  $('trialCustom').onclick=()=>{custom=true;update()};
  $('trialAll').onclick=()=>{inputs.forEach(b=>b.checked=true);update()};
  $('trialClear').onclick=()=>{inputs.forEach(b=>b.checked=false);update()};
  $('trialChapters').onchange=update;
  update();click('trialStart',()=>startTrial(custom?selected():undefined))
 }
 async function reviewTrial(index){
  const ticket=++adminRequest;
  const p=await api('trialReview',{paper:past[index].paper});
  if(ticket!==adminRequest||!host.isConnected)return;
  adminReview(host,'我的試做結果',p,p,index,past.length,reviewTrial,openTrials,!active)
 }
 past.forEach((_,i)=>click('myTrial'+i,()=>reviewTrial(i)))
}
async function startTrial(chapters){
 const host=$('records'),request=++adminRequest;
 const p=await api('trialStart',chapters?{chapters}:{});
 if(request!==adminRequest||!host.isConnected)return;
 paper=p;pos=Math.max(0,paper.answers.indexOf(-1));
 $('pass').hidden=$('out').hidden=$('home').hidden=true;
 draw()
}
function presentPaper(html){
 if(!paper.trial)return show(html);
 $('records').innerHTML=html;
 scrollTo(0,0)
}
async function adminPapers(u,source=document.activeElement){
 const host=$('records'),panel=$('panel'),request=++adminRequest;
 const {rows}=await api('history',{uid:u.uid,drill:false});
 if(request!==adminRequest||!host.isConnected)return;
 panel.hidden=true;
 const student=esc(u.name)+'　'+esc(u.uid);
 const graded=rows.filter(p=>p.state==='submitted');
 const best=graded.length?Math.max(...graded.map(p=>p.score)):null;
 host.innerHTML=`<section class="paper-list">
   <div class="row"><button id="toClass" class="soft">← 返回成績清冊</button><button class="soft" id="updatePapers">更新試卷</button></div>
   <h1>${student}</h1><h2>全部正式試卷 ${rows.length} 份　·　已交卷 ${graded.length} 份${best==null?'':'　·　最高 '+best+' 分'}</h2>
   ${rows.length?'<p class="muted">依開卷時間由新到舊排列。交卷次序對應成績清冊，時間均為臺灣時間。</p>':'<p class="note">這位學生尚無正式考試試卷。</p>'}
   ${rows.map((p,i)=>`<div class="paper-row">
     <div><strong>試卷 #${p.sequence}　${paperState[p.state]}</strong>
       ${p.submission?' · 第 '+p.submission+' 次交卷':''}
       <div class="muted">開始 ${taiwanTime(p.start)}${p.end?'　結束 '+taiwanTime(p.end):''}</div>
       <div>已答 ${p.answered} / ${p.size} 題　未答 ${p.size-p.answered} 題　離開視窗 ${p.exits} 次</div>
     </div>
     <div class="row"><b>${p.score==null?(p.state==='active'?'尚未交卷':'不計分'):p.score+' 分'+(p.score===best?' ・最高分':'')}</b>
       <button id="h${i}" aria-label="試卷 #${p.sequence} 查看試卷與作答">查看試卷與作答</button>
     </div></div>`).join('')}
   <div class="row reset-row"><span class="muted">${student}</span><button class="danger" id="reset">重設學生密碼</button></div>
 </section>`;
 host.scrollIntoView();
 click('toClass',()=>{
  ++adminRequest;
  host.replaceChildren();panel.hidden=false;
  const target=source?.isConnected&&panel.contains(source)?source:$('search');
  target.focus({preventScroll:true});target.scrollIntoView({block:'center'})
 });
 click('updatePapers',()=>adminPapers(u,source));
 click('reset',async()=>{
  if(!confirm('確定將 '+u.uid+' '+u.name+' 的密碼重設為班級預設密碼？學生需重新登入。'))return;
  const button=$('reset');
  await api('reset',{uid:u.uid});
  if(button.isConnected)button.outerHTML='<strong role="status">密碼已重設，請通知學生重新登入。</strong>'
 });
 async function openPaper(index){
  const requested=++adminRequest;
  const row=rows[index];
  const p=await api('review',{uid:u.uid,paper:row.paper,drill:false});
  if(requested!==adminRequest||!host.isConnected)return;
  adminReview(host,student,p,row,index,rows.length,openPaper,()=>adminPapers(u,source))
 }
 rows.forEach((_,i)=>click('h'+i,()=>openPaper(i)))
}
function adminReview(host,student,p,row,index,count,openPaper,back,canRetry=false){
 const trial=p.trial===true,backTitle=trial?'試做首頁':'全部試卷';
 const total=p.questions.length,active=p.state==='active',graded=p.state==='submitted';
 const results=p.answers.map((a,i)=>a<0?'blank':!p.key?'saved':a===p.key[i].correct?'right':'wrong');
 const labels={blank:'未答',right:'答對',wrong:'答錯',saved:'已答'};
 const amount=kind=>results.filter(r=>r===kind).length;
 const filters=active?['all','saved','blank']:['all','right','wrong','blank'];
 host.innerHTML=`<section class="hero">
   <div class="row"><button id="toPapers" class="gold">← ${backTitle}</button>
     <div class="row">${trial&&canRetry?'<button id="trialAgain" class="soft">同範圍再出一卷</button>':''}
     ${index<count-1?'<button id="olderPaper" class="soft">上一份</button>':''}
     ${index>0?'<button id="newerPaper" class="soft">下一份</button>':''}</div></div>
   <h1>${student}</h1><h2>${trial?'試做卷':'正式試卷'} #${row.sequence}　·　${paperState[p.state]}${graded?'　·　'+p.score+' 分':active?'':'　·　不計分'}</h2>
   ${trial?`<p>${esc(chapterText(p.chapters))}　·　答對 ${amount('right')} 題，答錯 ${amount('wrong')} 題，未答 ${amount('blank')} 題。試做不列入班級成績。</p>`:''}
   <div>開始 ${taiwanTime(p.start)}${p.end?'　結束 '+taiwanTime(p.end):''}（臺灣時間）</div>
   <div>已答 ${total-amount('blank')} / ${total} 題${trial?'':'　離開視窗 '+p.exits+' 次'}　試卷編號 ${esc(p.paper.slice(0,8))}</div>
   ${active?'<div class="row live-info"><span>僅顯示已儲存的作答，交卷後才顯示正解與得分。</span><button id="updateAnswers" class="soft">更新作答</button></div>':''}
 </section>
 <section id="answerSheet"><h2>填答結果</h2>
   <div class="answer-filters" role="group" aria-label="篩選題目">${filters.map(kind=>`<button class="soft" id="filter-${kind}" aria-pressed="${kind==='all'}">${kind==='all'?'全部 '+total:labels[kind]+' '+amount(kind)}</button>`).join('')}</div>
   <p class="muted">點選題號可跳到原題。每格顯示${trial?'我的':'學生的'}選項${active?'。':'，✓ 為答對，✕ 為答錯。'}</p>
   <div class="map sheet">${results.map((r,i)=>`<button id="jump${i}" class="${r}" aria-label="第 ${i+1} 題 ${letter[p.answers[i]]??''} ${labels[r]}">${i+1}<br>${letter[p.answers[i]]??'未答'}${r==='right'?' ✓':r==='wrong'?' ✕':''}</button>`).join('')}</div>
   <div id="emptyFilter" role="status"></div>
 </section>
 ${p.questions.map((q,i)=>{
  const a=p.answers[i],k=p.key?.[i],r=results[i];
  return `<article id="detail${i}" tabindex="-1">${question(q,i,a,total,k)}
    <div class="note"><b>${trial?'我的作答':'學生作答'} ${letter[a]??'未答'}${k?'　正解 '+letter[k.correct]+(a<0?'':'　'+labels[r]):''}${graded?'　'+(r==='right'?2:0)+' 分':''}</b></div>
    <button class="soft up" data-up="${i}">↑ 回填答結果</button></article>`
 }).join('')}
 <button id="toPapersBottom">返回${backTitle}</button>`;
 host.scrollIntoView();
 click('toPapers',back);click('toPapersBottom',back);
 if(trial&&canRetry)click('trialAgain',()=>startTrial(p.chapters));
 if(active)click('updateAnswers',()=>openPaper(index));
 if(index<count-1)click('olderPaper',()=>openPaper(index+1));
 if(index>0)click('newerPaper',()=>openPaper(index-1));
 filters.forEach(kind=>{
  $('filter-'+kind).onclick=()=>{
   filters.forEach(f=>$('filter-'+f).setAttribute('aria-pressed',String(f===kind)));
   results.forEach((r,i)=>{$('detail'+i).hidden=$('jump'+i).hidden=kind!=='all'&&kind!==r});
   $('emptyFilter').textContent=kind!=='all'&&!amount(kind)?'本卷沒有「'+labels[kind]+'」的題目。':''
  }
 });
 results.forEach((_,i)=>$('jump'+i).onclick=()=>{
  const el=$('detail'+i);el.focus({preventScroll:true});el.scrollIntoView()
 });
 host.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{
  $('jump'+b.dataset.up).focus({preventScroll:true});$('answerSheet').scrollIntoView()
 })
}
async function historyList(u,drill=false){
 const {rows}=await api('history',{uid:u.uid,drill});
 if(!$('records'))return;
 $('records').innerHTML='<section><h2>'+esc(u.name)+(drill?' 的平時練習':' 的正式考試')+'紀錄</h2>'+(rows.length?table(['開始時間（臺灣）',...(drill?['練習範圍']:[]),'狀態','得分','離開次數','結果'],rows.map((p,i)=>'<tr><td>'+new Date(p.start*1000).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+'</td>'+(drill?'<td>'+esc(chapterText(p.chapters))+'・'+p.size+' 題</td>':'')+'<td>'+({submitted:'已交卷',active:'作答中',abandoned:'已放棄',closed:'老師關閉・不計分'})[p.state]+'</td><td>'+(p.score??'—')+'</td><td>'+p.exits+'</td><td><button id="h'+i+'">查看</button></td></tr>')):'尚無試卷紀錄。')+'</section>';
 rows.forEach((p,i)=>click('h'+i,async()=>{if(p.state==='active')return $(drill?'drill':'start').click();review(await api('review',{uid:u.uid,paper:p.paper,drill}),u,drill)}));
 $('records').scrollIntoView()
}
function question(q,i,a,total,k){
 const chapter=q.chapter?'第 '+esc(q.chapter)+' 章　／　':'';
 const opts=q.options.map((o,j)=>{
  const tag=paper?'button':'div';
  const css=k?.correct===j?'good':a===j?(k?'bad':'picked'):'';
  const img=q.optionImages?.[j];
  return `<${tag} class="opt ${css}" data-j="${j}" ${paper?'aria-pressed="'+(a===j)+'"':''}><b>${letter[j]}</b>${img?'<img src="'+esc(img)+'" alt="">':''}<span>${esc(o)}</span></${tag}>`
 }).join('');
 return `<small>${chapter}第 ${i+1} 題，共 ${total} 題</small><h2>${esc(q.title)}</h2>${opts}`
}
function draw(){
 const n=paper.answers.filter(x=>x>=0).length,total=paper.questions.length;
 const progress=answered=>'已答 '+answered+' / '+total+'　・　剩餘 '+(total-answered)+' 題';
 const trialTools=paper.trial?'<div class="row"><button id="pause" class="soft">儲存並返回管理</button><button id="restartDrill" class="danger">放棄試做</button></div>':'';
 presentPaper('<div class="row"><b>'+(paper.trial?'管理員試做 #'+paper.sequence+'・'+esc(chapterText(paper.chapters)):paper.drill?'練習試卷・'+esc(chapterText(paper.chapters)):'正式考試')+'</b>'+(paper.drill?'<div class="row"><button id="pause" class="soft">暫停練習</button><button id="restartDrill" class="danger">結束並重選</button></div>':trialTools)+'<b id="progressText">'+progress(n)+'</b><span id="saved" class="muted" role="status"></span><button id="end">'+(paper.trial?'試做交卷':'交卷')+'</button></div><progress aria-label="已答題數" value="'+n+'" max="'+total+'"></progress><article>'+question(paper.questions[pos],pos,paper.answers[pos],total)+'<div class="row"><button id="prev" class="soft">← 上一題</button><button id="next">'+(pos===total-1?'確認交卷':'下一題 →')+'</button></div></article><section><h2>答題卡</h2><div class="map">'+paper.answers.map((a,i)=>'<button class="'+(a<0?'soft ':'')+(pos===i?' here':'')+'" id="q'+i+'" aria-label="第 '+(i+1)+' 題，'+(a<0?'未答':'已答')+'">'+(i+1)+'</button>').join('')+'</div></section>');
 if(paper.drill||paper.trial)click('restartDrill',async()=>{
  if(confirm(paper.trial?'確定放棄本次試做？作答會保留在試做紀錄中，無法續答。':'確定要放棄這份練習並重選範圍？本次不計分，結束後無法續答。'))await finish(true)
 });
 if(paper.drill||paper.trial)click('pause',async()=>{
  if(ending)return;ending=true;app.inert=true;
  try{clearTimeout(timer);const current=paper;await saving;if(paper!==current)return;await api(current.trial?'trialSave':'save',payload());if(paper!==current)return;stop();if(current.trial)return leaveTrials();await dashboard()}
  finally{app.inert=false;ending=false}
 });
 document.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{if(ending)return;paper.answers[pos]=+b.dataset.j;
 document.querySelectorAll('.opt').forEach(x=>{x.classList.toggle('picked',x===b);x.setAttribute('aria-pressed',String(x===b))});
 const answered=paper.answers.filter(x=>x>=0).length;
 $('q'+pos).classList.remove('soft');$('q'+pos).setAttribute('aria-label','第 '+(pos+1)+' 題，已答');
 $('app').querySelector('progress').value=answered;
 $('progressText').textContent=progress(answered);
 $('saved').textContent='等待儲存…';clearTimeout(timer);timer=setTimeout(save,1400)});
 paper.answers.forEach((_,i)=>click('q'+i,()=>{pos=i;draw()}));
 $('prev').disabled=!pos;click('prev',()=>{pos--;draw()});click('next',()=>{if(pos===total-1)return finish();pos++;draw()});click('end',()=>finish())
}
function payload(){return {drill:paper.drill,paper:paper.paper,answers:[...paper.answers],exits:paper.exits,rev:paper.rev}}
function save(){
 if(!paper||ending)return;
 const current=paper,data=payload();
 saving=saving.then(async()=>{
  if(paper!==current)return;
  const reply=await api(current.trial?'trialSave':'save',{...data,rev:current.rev},true);
  if(paper!==current)return;
  current.rev=reply.rev;
  if($('saved')&&String(current.answers)===String(data.answers))$('saved').textContent='已自動儲存'
 }).catch(()=>{if(current===paper)error('暫存失敗，請確認網路並留在此頁。')})
}
function stop(){
 if(paper?.trial&&$('pass')&&$('out'))$('pass').hidden=$('out').hidden=false;
 app.inert=false;clearTimeout(timer);paper=null;ending=false;$('leave').close();document.body.classList.remove('lock');$('home').hidden=me?.uid!=='admin'&&me?.enabled
}
async function finish(drop=false){
 if(!paper||ending)return;
 ending=true;
 try{
 const blank=paper.answers.filter(x=>x<0).length;
 if(!drop&&!confirm((blank?'尚有 '+blank+' 題未答，未答不計分。':'已完成 '+paper.questions.length+' 題。')+'確定交卷？交卷後不能重答。'))return;
 const current=paper;clearTimeout(timer);app.inert=true;await saving;if(paper!==current)return;
 if(current.trial){
  const result=await api(drop?'trialAbandon':'trialSubmit',payload());
  if(paper!==current)return;
  stop();
  if(drop){leaveTrials();return await openTrials()}
  return adminReview($('records'),'我的試做結果',result,result,0,1,null,openTrials,true)
 }
 const p=await api(drop?'abandon':'submit',payload());if(paper!==current)return;
 const drill=paper.drill,progress=drill?me.drill:me;stop();broadcast('end');progress.active='';
 if(drop){if(drill)practiceSelection=null;return await dashboard()}
 progress.best=Math.max(progress.best??0,p.score);progress.count++;if(drill)progress.total+=p.score;review(p,me,drill)
 }catch(e){$('leave').close();document.body.classList.remove('lock');throw e}
 finally{ending=false;app.inert=false}
}
function away(){
 if(!paper||paper.drill||paper.trial||ending||$('leave').open)return;
 paper.exits++;document.body.classList.add('lock');$('leave').showModal();clearTimeout(timer);save()
}
$('leave').oncancel=e=>e.preventDefault();
click('stay',()=>{$('leave').close();document.body.classList.remove('lock')});click('quit',()=>finish(true));
window.addEventListener('blur',away);document.addEventListener('visibilitychange',()=>{if(document.hidden)away()});
window.addEventListener('beforeunload',e=>{if(paper&&!ending){e.preventDefault();e.returnValue=true}});
function review(p,u,drill=false){
 const correct=p.key?.filter((k,i)=>k.correct===p.answers[i]).length;
 const short=drill&&p.questions.length<questionsPerPaper;
 const range=drill?'　·　'+esc(chapterText(p.chapters)):'';
 show('<section class="hero"><small>'+(drill?'平時練習':'正式考試')+'　·　'+esc(u.name)+'　 /　 '+esc(u.uid)+range+'</small><h1>'+(p.score==null?(p.state==='active'?'作答中':p.state==='closed'?'老師關閉・不計分':'已放棄'):p.score+' 分　・　答對 '+correct+' / '+p.questions.length+' 題')+'</h1>'+(short?'<p>按答對比例換算為百分制，四捨五入至整數。</p>':'')+'<p>離開視窗 '+p.exits+' 次　・　試卷 '+p.paper.slice(0,8)+'</p><button class="gold" id="back">返回考試首頁</button></section>'+
 p.questions.map((q,i)=>{let k=p.key?.[i],a=p.answers[i];return '<article>'+question(q,i,a,p.questions.length,k)+'<div class="note"><b>作答 '+(letter[a]??'未答')+(k?'　正解 '+letter[k.correct]+'　'+(short?(a===k.correct?'✓ 答對':a<0?'未答':'答錯'):(a===k.correct?'✓ 2 分':'0 分')):'')+'</b>'+(k?.why?'<p>'+esc(k.why)+'</p>':'')+'</div></article>'}).join('')+'<button id="bottom">返回</button>');
 click('back',dashboard);click('bottom',()=>$('back').click())
}
run(async()=>{try{me=await api('me');await dashboard()}catch(e){if(!me&&!e.message.includes('重新登入')){show('<section>暫時無法確認登入狀態，請重新整理。</section>');throw e}if(me)throw e}})()
