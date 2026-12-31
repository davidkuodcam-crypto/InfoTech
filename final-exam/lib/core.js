import { createHash, pbkdf2, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import previousItems from './previous.js';

const bank = JSON.parse(readFileSync(new URL('./bank.json', import.meta.url),'utf8'));
const byId = new Map(bank.map(q => [q.id, q]));
// The Word answer keys apply to newly drawn papers. Older records have no version tag.
const BANK_VERSION=2;
const oldById=new Map(bank.map(({fixedOrder,...q})=>[q.id,q]));
for(const q of previousItems)oldById.set(q.id,q);
const oldBank=[...oldById.values()];
function questionsFor(p){return p.bankVersion===BANK_VERSION?byId:oldById;}
const allChapters=Array.from({length:13},(_,i)=>i+1);
const catalog=allChapters.map(chapter=>{
  const rows=bank.filter(q=>q.chapter===chapter);
  return {chapter,title:rows[0]?.title,count:rows.length};
});
// Only an official round opened before chapter selection existed uses the old pool.
const legacyBank=oldBank.filter(q=>q.chapter>=4 && !q.revised);
if (byId.size!==156 || bank.length!==156 || legacyBank.length!==108 ||
    !catalog.every(ch=>ch.count===12 && ch.title) ||
    !bank.every(q=>q.options.length===4 && new Set(q.options).size===4 && Number.isInteger(q.answer) && q.answer>=0 && q.answer<=3)) throw Error('Invalid question bank');

function canonicalChapters(list){
  check(Array.isArray(list) && list.length>0 && list.length<=13 &&
    list.every(n=>Number.isInteger(n) && allChapters.includes(n)) &&
    new Set(list).size===list.length,'請勾選有效且不重複的章節。');
  return [...list].sort((a,b)=>a-b);
}
function poolFor(chapters){
  const pool=bank.filter(q=>chapters.includes(q.chapter));
  check(pool.length>=50,'目前共 '+pool.length+' 題，還差 '+(50-pool.length)+' 題。請至少選 5 章。');
  return pool;
}
// A round already in progress at the time of the upgrade keeps the legacy pool.
function legacyRound(c){return c.enabled && c.chapters===undefined;}
export function examScope(c={}){
  const legacy=legacyRound(c);
  const chapters=legacy?allChapters.slice(3):canonicalChapters(c.chapters??allChapters);
  return {chapters,pool:legacy?legacyBank.length:poolFor(chapters).length,practiceCount:bank.length,
    catalog:legacy?catalog.map(ch=>({...ch,count:legacyBank.filter(q=>q.chapter===ch.chapter).length})):catalog};
}
const derive = promisify(pbkdf2);
const current = () => Math.floor(Date.now()/1000);
const random = () => randomBytes(32).toString('hex');
export const digest = str => createHash('sha256').update(str).digest('hex');
const equal = (a,b) => typeof a==='string' && typeof b==='string' && a.length===b.length && /^[a-f0-9:]+$/.test(a) && timingSafeEqual(Buffer.from(a),Buffer.from(b));
async function hashed(pw,salt=randomBytes(16).toString('hex')) {
  return salt+':'+(await derive(pw,Buffer.from(salt,'hex'),600000,32,'sha256')).toString('hex');
}
async function matches(pw,hash) { return equal(await hashed(pw,hash.split(':')[0]),hash); }
function check(ok,msg,status=400) { if(!ok) throw Object.assign(Error(msg),{status}); }
function shuffle(items) {
  const a=items.slice();
  for (let i=a.length-1;i>0;i--) {const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
function generate(drill,round,history,pool) {
  for(let tries=0;tries<12;tries++){
    const picked=shuffle(pool).slice(0,50);
    const signature=digest(picked.map(q=>q.id).sort().join(','));
    // When a practice set fits on one paper every attempt contains the same IDs.
    if(pool.length>picked.length && history.some(p=>p.drill===drill && p.signature===signature))continue;
    const items=picked.map(q=>{
      // A reference to a letter or an option such as "all of the above" depends on the printed order.
      const fixed=q.fixedOrder===true || /[A-DＡ-Ｄ]|以上|上述|前述|前兩|前三|皆是|皆非|皆對|皆錯/.test([q.question,...q.options,q.explanation].join(' '));
      return [q.id, fixed?'0123':shuffle([0,1,2,3]).join('')];
    });
    return {paper:random(),drill,round,signature,items,answers:Array(items.length).fill(-1),state:'active',start:current(),end:null,exits:0,score:null,rev:0};
  }
  check(false,'請重新抽題',409);
}
// Formal papers and administrator trials use the same edition, drawing rule and grading.
function drawPaper(c,history,chapters,drill=false){
  // Keep the original edition for a round opened before the Word update.
  const useWord=drill || !c.enabled || c.bankVersion===BANK_VERSION;
  const source=useWord?bank:legacyRound(c)?legacyBank:oldBank;
  const pool=source.filter(q=>chapters.includes(q.chapter));
  if(!drill)check(pool.length>=50,'正式試卷至少需要 50 題，請多選章節。');
  const p=generate(drill,c.round,history,pool);
  p.bankVersion=useWord?BANK_VERSION:1;
  if(drill)p.chapters=chapters;
  return p;
}
function recordAnswers(active,f,action){
  check(active && active.paper===f.paper,'試卷已結束，無法重交。',409);
  check(Array.isArray(f.answers)&&f.answers.length===active.items.length&&f.answers.every(i=>Number.isInteger(i)&&i>=-1&&i<=3),'作答格式錯誤');
  const exits=f.exits??0;
  check(Number.isSafeInteger(exits)&&exits>=0&&exits<=1000000,'離開次數錯誤');
  if(f.rev!==undefined)check(f.rev===active.rev,'另有分頁更新此試卷，請重新整理後作答。',409);
  active.answers=[...f.answers];active.exits=Math.max(exits,active.exits);active.rev++;
  if(action!=='save'){
    active.end=current();
    active.state=action==='submit'?'submitted':'abandoned';
    if(action==='submit'){
      const correct=answerKey(active).filter((k,i)=>k.correct===active.answers[i]).length;
      active.score=active.drill?Math.round(correct*100/active.items.length):correct*2;
    }
  }
}
function drillScope(p){
  // Existing paused practices were drawn from chapters 4–13. Never redraw them.
  return {chapters:p.chapters??allChapters.slice(3),size:p.items.length};
}
function summary(p){
  const {paper,state,start,end,score,exits}=p;
  return {paper,state,start,end,score,exits,...(p.drill?drillScope(p):{}),
    ...(p.trial?{trial:true,sequence:p.sequence,chapters:p.chapters,size:p.items.length,answered:p.answers.filter(a=>a>=0).length}:{})};
}
function answerKey(p) {
  return p.items.map(([id,order])=>{
    const q=questionsFor(p).get(id);
    return {correct:order.indexOf(String(q.answer)),why:q.explanation};
  });
}
function view(p) {
  return {...summary(p),answers:p.answers,rev:p.rev,key:p.state==='active'?null:answerKey(p),
    questions:p.items.map(([id,order])=>{
      const q=questionsFor(p).get(id);
      return {title:q.question,chapter:q.chapter,options:[...order].map(i=>q.options[i]),
        ...(q.optionImages?{optionImages:[...order].map(i=>'/icons/'+q.optionImages[i].split('/').pop())}:{})};
    })};
}
function blank(){return {session:'',expires:0,failures:0,until:0,password:null,papers:[]};}
function newAdmin(){return {...blank(),extra:{},round:0,enabled:false,closed:{}};}
function normalize(u,c){
  for(const p of u.papers) if(!p.drill && p.state==='active' && (!c.enabled || p.round!==c.round)){
    p.state='closed';p.end=c.closed[p.round]||current();
  }
  return u;
}
function progress(u,drill) {
  const all=u.papers.filter(p=>p.drill===drill);
  const scores=all.filter(p=>p.state==='submitted').map(p=>p.score);
  const active=all.find(p=>p.state==='active');
  return {active:active?.paper||'',...(drill && active?{activeScope:drillScope(active)}:{}),count:scores.length,
    best:scores.length?Math.max(...scores):null,...(drill?{total:scores.reduce((a,b)=>a+b,0)}:{scores})};
}
async function mapLimit(keys,fn){
  let i=0;const rows=[];
  await Promise.all(Array.from({length:8},async()=>{while(i<keys.length){const index=i++;rows[index]=await fn(keys[index]);}}));
  return rows;
}
const studentId=s=>typeof s==='string' && /^[0-9]{10}$/.test(s);
const authError='登入已逾時，請重新登入';
const badLogin='帳號或密碼不正確';
const allowedAccount=s=>studentId(s)||s==='test'||s==='admin';
const validString=(s,n)=>typeof s==='string' && s.length>0 && s.length<=n;
// This private object is separate from the exam controls and all student accounts.
const trialStore='admin-trials';
const trialActions={trialStart:'start',trialSave:'save',trialSubmit:'submit',trialAbandon:'abandon',trialHistory:'history',trialReview:'review'};
export function createExam({read,write,roster,initialHash,setupHash,activate}) {
  check(roster && Object.keys(roster).length===49 && Object.entries(roster).every(([k,v])=>studentId(k)&&validString(v,50)) &&
    /^[a-f0-9]{32}:[a-f0-9]{64}$/.test(initialHash) && /^[a-f0-9]{64}$/.test(setupHash),'系統設定尚未完成',503);
  async function once(f,cookie) {
    const action=f?.action;
    check(typeof action==='string','缺少操作項目');
    const login=action==='login';
    const [who,token]=cookie.split('.');
    const uid=login && typeof f.uid==='string'?f.uid.trim():who;
    check(allowedAccount(uid) && (login||/^[a-f0-9]{64}$/.test(token)),login?badLogin:'請重新登入',401);
    const admin=uid==='admin';
    const control=await read('admin');
    const c=control?.data??newAdmin();
    const names={...roster,...(c.names||{}),...c.extra,admin:'課程管理員',test:'測試學生'};
    if(!Object.hasOwn(names,uid)) {
      if(login && validString(f.password,100))await matches(f.password,initialHash);
      check(false,badLogin,401);
    }
    const record=admin?control:await read(uid);
    const u=admin?c:normalize(record?.data??blank(),c);
    const save=()=>write(uid,u,record?.etag);
    const profile=(id,user)=>({uid:id,name:!admin&&studentId(id)&&!user.password?'考生':names[id],enabled:c.enabled,initial:!user.password,
      ...progress(user,false),...(admin&&id!=='admin'?{paperCount:user.papers.filter(p=>p.drill===false).length}:{})});
    const self=()=>({...profile(uid,u),scope:examScope(c),...(!admin?{drill:progress(u,true)}:{})});
    async function rotate(){
      const session=random();
      Object.assign(u,{session:digest(session),expires:current()+21600,failures:0,until:0});
      await save();
      return {body:self(),cookie:uid+'.'+session};
    }
    if(login) {
      check(validString(f.password,100),badLogin,401);
      if(admin && !u.password){
        check(validString(f.setup,120) && equal(digest(f.setup),setupHash),'管理者首次登入請使用私人啟用碼。',403);
      }
      check(u.until<=current(),'密碼連續錯誤，請稍後再試。',429);
      if(!await matches(f.password,u.password||initialHash)){
        if(++u.failures>=5){u.failures=0;u.until=current()+300;}
        await save();
        check(false,badLogin,401);
      }
      if(admin && !u.password && activate && !c.names){
        const names=activate(f.setup);
        check(Object.keys(names).length===49 && Object.keys(roster).every(id=>validString(names[id],50)),'請核對名單設定。',503);
        c.names=names;
      }
      return rotate();
    }
    check(u.expires>current() && equal(digest(token),u.session),authError,401);
    if(action==='me')return {body:self()};
    if(action==='logout'){
      check(!progress(u,false).active,'請先交卷或放棄本次考試，才能登出。',409);
      u.session='';u.expires=0;await save();
      return {body:{},cookie:''};
    }
    if(action==='password'){
      check(validString(f.password,100)&&await matches(f.password,u.password||initialHash),'目前密碼錯誤');
      check(validString(f.new,100)&&f.new.trim().length>=8&&Buffer.byteLength(f.new)<=72&&f.new!==f.password&&
        !await matches(f.new,initialHash),'請使用不同於目前及預設密碼的新密碼，至少 8 字，最多 72 位元組。');
      u.password=await hashed(f.new);
      return rotate();
    }
    check(!admin||u.password,'管理者須先修改密碼。',403);
    if(Object.hasOwn(trialActions,action)){
      check(admin,'僅限管理員試做',403);
      check(f.uid===undefined||f.uid==='admin','試做不能指定學生',403);
      const op=trialActions[action];
      const trials=await read(trialStore);
      const papers=trials?.data.papers??[];
      if(op==='history')return {body:{rows:papers.map(summary).reverse(),scope:examScope(c)}};
      if(op==='review'){
        const p=papers.find(x=>x.paper===f.paper);
        check(p,'找不到試做卷',404);
        return {body:view(p)};
      }
      let p=papers.find(x=>x.state==='active');
      if(op==='start'){
        if(p)return {body:view(p)};
        const chapters=f.chapters===undefined?examScope(c).chapters:canonicalChapters(f.chapters);
        p=drawPaper(c,papers,chapters);
        Object.assign(p,{trial:true,chapters,sequence:papers.length+1});
        papers.push(p);
      }else{
        check(Number.isSafeInteger(f.rev),'請重新載入試做卷。',409);
        recordAnswers(p,f,op);
      }
      await write(trialStore,{papers},trials?.etag);
      return {body:op==='save'?{saved:true,rev:p.rev}:view(p)};
    }
    const loadStudent=async id=>normalize((await read(id))?.data??blank(),c);
    if(['open','close','class','create','reset','scope'].includes(action)) {
      check(admin,'限管理者操作',403);
      if(action==='scope'){
        check(!c.enabled,'正式考試開放中，請在關閉後再修改範圍。',409);
        const chapters=canonicalChapters(f.chapters);
        poolFor(chapters);
        c.chapters=chapters;
        await save();
        return {body:{enabled:false,scope:examScope(c)}};
      }
      if(action==='open'||action==='close'){
        const enabled=action==='open';
        if(enabled && f.chapters!==undefined){
          check(canonicalChapters(f.chapters).join()===examScope(c).chapters.join(),
            '考試範圍已變動，請重新整理並確認已儲存的範圍。',409);
        }
        if(enabled!==c.enabled){
          if(enabled){c.chapters=examScope(c).chapters;c.bankVersion=BANK_VERSION;c.round++;}
          else c.closed[c.round]=current();
          c.enabled=enabled;await save();
        }
        return {body:{enabled,scope:examScope(c)}};
      }
      if(action==='create'){
        check(studentId(f.uid)&&validString(f.name,50)&&f.name.trim(),'請輸入 10 位數學號與姓名。');
        check(!Object.hasOwn(names,f.uid),'帳號已存在',409);
        c.extra[f.uid]=f.name.trim();await save();
        return {body:{created:true}};
      }
      if(action==='reset'){
        check((studentId(f.uid)||f.uid==='test')&&Object.hasOwn(names,f.uid),'找不到學生。',404);
        const old=await read(f.uid);
        if(old)await write(f.uid,{...old.data,session:'',expires:0,failures:0,until:0,password:null},old.etag);
        return {body:{reset:true}};
      }
      const rows=await mapLimit(Object.keys(names).filter(studentId),async id=>profile(id,await loadStudent(id)));
      return {body:{enabled:c.enabled,scope:examScope(c),rows,practice:profile('test',await loadStudent('test'))}};
    }
    const id=f.uid||uid;
    check(id!=='admin' && (id===uid || (admin&&allowedAccount(id)&&Object.hasOwn(names,id))),'無權查看',403);
    check(f.drill===undefined || typeof f.drill==='boolean','試卷類型錯誤');
    const drill=!!f.drill;
    if(drill){
      check(!admin,'僅限本人查看練習',403);
      check(!c.enabled,'正式考試期間暫停練習',423);
    }
    if(action==='history'||action==='review'){
      check(admin||!c.enabled,'正式考試期間暫停查閱紀錄',423);
      const list=(admin?await loadStudent(id):u).papers.filter(p=>p.drill===drill);
      if(action==='history'){
        let submitted=0;
        const rows=list.map((p,i)=>admin?{
          ...summary(p),sequence:i+1,submission:p.state==='submitted'?++submitted:null,
          size:p.items.length,answered:p.answers.filter(a=>a>=0).length
        }:summary(p));
        return {body:{rows:rows.reverse()}};
      }
      const p=list.find(x=>x.paper===f.paper);
      check(p,'找不到試卷',404);
      check(admin||p.state!=='active','請繼續作答',409);
      return {body:view(p)};
    }
    check(!admin,'請以學生身分應試',403);
    check(drill||c.enabled,'考試已關閉，未交卷的試卷不計分。',423);
    const active=u.papers.find(p=>p.drill===drill&&p.state==='active');
    if(action==='start'){
      if(active)return {body:view(active)};
      // Omit chapters to follow the teacher's latest scope at the moment of drawing.
      // An explicit selection is private to this practice and cannot change an exam.
      const chapters=drill && f.chapters!==undefined?canonicalChapters(f.chapters):examScope(c).chapters;
      const p=drawPaper(c,u.papers,chapters,drill);
      u.papers.push(p);await save();return {body:view(p)};
    }
    check(['save','submit','abandon'].includes(action),'無效操作');
    recordAnswers(active,f,action);
    if(action!=='save'){
      // Recheck the gate at hand-in, after the potentially slow student read.
      const latest=await read('admin');
      check((latest?.data.round??0)===c.round && !!latest?.data.enabled===c.enabled,'考試開放狀態已變更，請回到考試首頁。',423);
    }
    await save();
    return {body:action==='save'?{saved:true,rev:active.rev}:view(active)};
  }
  return async function run(form,cookie=''){
    for(let i=0;i<5;i++){
      try{return await once(form,cookie);}
      catch(err){if(!err.conflict)throw err;await new Promise(done=>setTimeout(done,25+randomInt(75)));}
    }
    check(false,'資料正在更新，請稍後再試。',409);
  };
}
