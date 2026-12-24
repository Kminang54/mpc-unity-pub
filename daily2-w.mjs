import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import fs from 'fs';
const require=createRequire(import.meta.url);
const { Wallet }=require('ethers');
const req2=createRequire(import.meta.url);
const puppeteer=req2('puppeteer-extra');
const Stealth=req2('puppeteer-extra-plugin-stealth');
puppeteer.use(Stealth());
const ADDR='0xd62E4085CA6785a5B2c5C82EDbdfaB99eeF90906';
const EMAIL='singkatcerita800@gmail.com';
const _wallets=JSON.parse(fs.readFileSync('./wallets.json','utf8'));const wallet=new Wallet(_wallets[process.argv[2]||'1']);
const ADDR2=wallet.address;
console.log('WALLET OK',wallet.address,new Date().toISOString());
const browser=await puppeteer.launch({headless:false,protocolTimeout:180000,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--ignore-certificate-errors','--window-size=1366,900']});
const page=await browser.newPage();
await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
await page.exposeFunction('__mpcBridge',async(method,params)=>{
  console.log('BRIDGE',method,JSON.stringify(params).slice(0,1000));
  if(method==='personal_sign'){
    let msg=params[0];
    if(/^0x[0-9a-fA-F]+$/.test(msg)) msg=Buffer.from(msg.slice(2),'hex').toString('utf8');
    console.log('SIGN_MSG:',msg);
    if(!msg.includes('app.globalmpc.tech')) throw new Error('domain mismatch');
    return await wallet.signMessage(msg);
  }
  if(method==='eth_signTypedData_v4'){
    const data=typeof params[1]==='string'?JSON.parse(params[1]):params[1];
    console.log('TYPED_DOMAIN',JSON.stringify(data.domain));
    console.log('TYPED_PRIMARY',data.primaryType,JSON.stringify(data.message).slice(0,1000));
    fs.writeFileSync('./typed-data-last.json',JSON.stringify(data,null,2));
    const {EIP712Domain,...types}=data.types;
    return await wallet.signTypedData(data.domain,types,data.message);
  }
  throw new Error('unsupported '+method);
});
await page.evaluateOnNewDocument((addr)=>{
  const provider={isMetaMask:true,isConnected:()=>true,selectedAddress:addr,chainId:'0x38',networkVersion:'56',
    on:()=>{},removeListener:()=>{},
    request:async({method,params=[]})=>{
      switch(method){
        case 'eth_requestAccounts': case 'eth_accounts': return [addr];
        case 'eth_chainId': return provider.chainId;
        case 'net_version': return String(parseInt(provider.chainId,16));
        case 'wallet_requestPermissions': case 'wallet_getPermissions': return [{parentCapability:'eth_accounts'}];
        case 'eth_getBalance': return '0x0';
        case 'eth_blockNumber': return '0x1';
        case 'wallet_switchEthereumChain': provider.chainId=params[0].chainId; return null;
        case 'wallet_addEthereumChain': return null;
        case 'personal_sign': case 'eth_signTypedData_v4': case 'eth_signTypedData': return await window.__mpcBridge(method,params);
        case 'eth_sendTransaction': throw new Error('tx blocked: relayed path only');
        default: throw new Error('unsupported method '+method);
      }
    }};
  window.ethereum=provider;
  const info={uuid:'mpc-w1-provider',name:'MetaMask',icon:'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',rdns:'io.metamask'};
  const announce=()=>window.dispatchEvent(new CustomEvent('eip6963:announceProvider',{detail:Object.freeze({info,provider})}));
  window.addEventListener('eip6963:requestProvider',announce); announce();
},ADDR2);
page.on('response',async r=>{
  const u=r.url();
  if(u.includes('/api/')){
    let body=''; try{body=(await r.text()).slice(0,600)}catch{}
    console.log('API',r.request().method(),r.status(),u,body.slice(0,400));
    if(u.includes('/api/telegram/mini-app/start')&&r.status()===200){
      try{const j=JSON.parse(body); if(j.url) fs.writeFileSync('./telegram-link.txt',j.url+'\nttl='+j.ttlSeconds+' at='+new Date().toISOString()+'\n')}catch{}
    }
  }
});
async function snap(label){
  await new Promise(r=>setTimeout(r,3000));
  const txt=await page.evaluate(()=>document.body.innerText.slice(0,3000));
  console.log('===',label,page.url());
  console.log(txt.replace(/\n+/g,' | '));
  await page.screenshot({path:'./live-'+label+'.png'}).catch(()=>{});
  return txt;
}
async function clickText(texts){
  const ok=await page.evaluate((texts)=>{
    const els=[...document.querySelectorAll('button,a,[role=button]')];
    for(const t of texts){
      const el=els.find(e=>e.innerText&&e.innerText.trim().toLowerCase().includes(t.toLowerCase()));
      if(el){el.click();return el.innerText.trim().slice(0,160)}
    } return null;
  },texts);
  console.log('CLICK',JSON.stringify(texts),'->',ok);
  return ok;
}
async function apiGet(path){
  return await page.evaluate(async(path)=>{
    const r=await fetch(path,{credentials:'include'});
    return {status:r.status,body:await r.text()};
  },path);
}
await page.goto('https://app.globalmpc.tech/',{waitUntil:'domcontentloaded',timeout:60000});
await new Promise(r=>setTimeout(r,8000));
await clickText(['Reject']);
await clickText(['Join Unity']);
await new Promise(r=>setTimeout(r,2000));
await clickText(['MetaMask']);
await new Promise(r=>setTimeout(r,8000)); console.log('SIGNED_IN');
async function energy(){const q=await apiGet('/api/quests');try{return JSON.parse(q.body).energy}catch{return null}}
async function gotoQuests(){await page.goto('https://app.globalmpc.tech/?view=quests',{waitUntil:'networkidle2',timeout:60000}).catch(()=>{});await new Promise(r=>setTimeout(r,3500));await clickText(['Skip introduction']);}
async function clickCard(title,btn){
  return await page.evaluate((title,btn)=>{
    const titles=[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&(e.innerText||'').trim()===title);
    for(const t of titles){
      let el=t;
      for(let d=0;d<7&&el;d++){
        el=el.parentElement; if(!el) break;
        const txt=(el.innerText||'');
        if(txt.length>700) continue;
        const b=[...el.querySelectorAll('button,a')].find(x=>(x.innerText||'').trim()===btn);
        if(b){b.scrollIntoView({block:'center'});b.click();return true;}
      }
    }
    return false;
  },title,btn);
}


const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function gotoView(v){await page.goto('https://app.globalmpc.tech/?view='+v,{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});await wait(7000);await clickText(['Skip introduction']);}
async function claimCard(title){await gotoQuests();const ok=await clickCard(title,'Claim');console.log('CLAIM',title,ok);await wait(9000);return ok;}
async function linkQuest(title){await gotoQuests();const ok=await clickCard(title,'Go');console.log('GO',title,ok);if(!ok)return;await wait(19000);for(const pg of await browser.pages()){if(pg!==page)await pg.close().catch(()=>{});}await claimCard(title);}

async function snapshot(label){
  const out={label};
  try{const h=JSON.parse((await apiGet('/api/home')).body);const st=h.mineRun.state;
    out.crew=st.energy;out.credit=st.credit;out.mined=st.mined;out.raw=st.raw;out.hold=st.hold;
    out.assets=(st.assets||[]).length;out.records=(st.records||[]).length;out.earnedPerDay=st.earnedAllTold;out.paidThrough=st.paidThrough;out.streak=st.streak;out.member=h.member;
  }catch(e){out.homeErr=String(e)}
  try{const q=JSON.parse((await apiGet('/api/quests')).body);out.day=q.day;out.quests=q.quests.map(x=>({key:x.key,state:x.state,title:x.content?.title,amount:x.amount,kind:x.kind,link:!!x.linkUrl}));}catch(e){out.questErr=String(e)}
  try{const c=JSON.parse((await apiGet('/api/checkin/participation-rewards')).body);out.checkin=c.participation?{checkedToday:c.participation.checkedToday,grants:c.participation.grants}:c;}catch(e){}
  try{const d=JSON.parse((await apiGet('/api/deep-core')).body);out.deepCore={runs:d.runs,rewards:d.rewards,current:!!d.current};}catch(e){}
  try{const d=JSON.parse((await apiGet('/api/crystal-run')).body);out.crystal={runs:d.runs,rewards:d.rewards,current:!!d.current};}catch(e){}
  try{out.word=JSON.parse((await apiGet('/api/word/today')).body);}catch(e){}
  try{out.social=JSON.parse((await apiGet('/api/join/social-complete')).body);}catch(e){}
  try{const v=JSON.parse((await apiGet('/api/vote/proposals')).body);out.vote=(v.proposals||[]).map(p=>({id:p.id,state:p.state,title:p.title,endBlock:p.endBlock}));}catch(e){out.voteErr=String(e)}
  console.log('SNAPSHOT',JSON.stringify(out));
  return out;
}
const before=await snapshot('before');
// 0. check-in + 7-day
if(!before.checkin?.checkedToday){
  console.log('CHECKIN_CLICK',await clickText(['Open check-in \u2197','Check in','Check-in','Daily check-in']));
  await wait(6000);
  console.log('GO_CHECKIN',await clickText(['Go to check-in']));
  await wait(4000);
  await claimCard('Daily check-in');
  for(const t of ['Check in today','Check in now','Claim reward','Claim today','Confirm check-in','Check in']){
    const ci=await apiGet('/api/checkin/participation-rewards');
    try{if(JSON.parse(ci.body).participation.checkedToday)break;}catch{}
    const r=await clickText([t]); console.log('CI_TRY',t,r); await wait(6000);
    for(const pg of await browser.pages()){if(pg!==page)await pg.close().catch(()=>{});}
  }
}
const ci=await apiGet('/api/checkin/participation-rewards');console.log('CHECKIN_STATE',ci.body.slice(0,700));
// 1. link quests not done (daily visit/medium + any new)
{
  const q=JSON.parse((await apiGet('/api/quests')).body);
  for(const x of q.quests){
    if(x.state!=='done' && x.linkUrl && x.content?.title){
      console.log('LINKQUEST',x.key,x.state,x.content.title);
      await linkQuest(x.content.title);
    }
  }
}
// 2. dig 20 + send cart (only if not mined today)
{
  const h=JSON.parse((await apiGet('/api/home')).body);
  console.log('MINED_BEFORE_DIG',h.mineRun.state.mined,'raw',JSON.stringify(h.mineRun.state.raw));
  if(h.mineRun.state.mined<20){
    await gotoView('dig');
    console.log('DIG20',await clickText(['Dig ×20','Dig x20']));
    await wait(12000);
    console.log('SEND_CART',await clickText(['Send the cart']));
    await wait(20000);
    const h2=JSON.parse((await apiGet('/api/home')).body);
    console.log('MINED_AFTER_DIG',h2.mineRun.state.mined,'raw',JSON.stringify(h2.mineRun.state.raw),'hold',JSON.stringify(h2.mineRun.state.hold));
    const rawTot=Object.values(h2.mineRun.state.raw||{}).reduce((a,b)=>a+b,0);
    if(h2.mineRun.state.mined>=20 && rawTot<=2){
      await gotoView('dig'); await wait(4000);
      console.log('DIG_UI_RETRY',(await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(-900))));
      console.log('SEND_CART_AGAIN',await clickText(['Send the cart']));
      await wait(20000);
      const h4=JSON.parse((await apiGet('/api/home')).body);
      console.log('RAW_AFTER_SEND_AGAIN',JSON.stringify(h4.mineRun.state.raw),'mined',h4.mineRun.state.mined);
    }
    if(h2.mineRun.state.mined<20){
      // retry once: dump buttons, dig again + send
      await gotoView('dig');
      console.log('DIG_BUTTONS',JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('button')].map(b=>(b.innerText||'').trim()).filter(Boolean).slice(0,40))));
      console.log('DIG_RETRY',await clickText(['Dig ×20','Dig x20','Dig']));
      await wait(12000);
      console.log('SEND_CART_RETRY',await clickText(['Send the cart']));
      await wait(20000);
      const h3=JSON.parse((await apiGet('/api/home')).body);
      console.log('MINED_AFTER_RETRY',h3.mineRun.state.mined,'raw',JSON.stringify(h3.mineRun.state.raw));
    }
  }
}
// 2b. refine once ONLY if quest not done and a grade-C stack >=5 exists (5C->1B credit-neutral)
{
  const q=JSON.parse((await apiGet('/api/quests')).body);
  const rq=q.quests.find(x=>x.key==='daily-refine-1');
  console.log('REFINE_QUEST_STATE',rq?.state);
  if(rq && rq.state!=='done'){
    await gotoView('refine'); await wait(4000);
    const pick=await page.evaluate(()=>{
      const txt=document.body.innerText.replace(/\s+/g,' ');
      const stacks=[...txt.matchAll(/(Silica|Silicon|Lithium|Rare Earth|Rare earth)\s+([CBAS])\s+(\d+)\s+Select/g)].map(m=>({name:m[1],grade:m[2],count:+m[3]}));
      const btns=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='Select');
      let idx=stacks.findIndex(s=>s.grade==='C'&&s.count>=5); if(idx<0)idx=stacks.findIndex(s=>s.grade==='B'&&s.count>=5); if(idx<0)idx=stacks.findIndex(s=>s.grade==='A'&&s.count>=5);
      if(idx<0) return {stacks,btns:btns.length,picked:null};
      const b=btns[idx]; if(!b) return {stacks,btns:btns.length,picked:null,err:'no btn idx'};
      b.scrollIntoView({block:'center'}); b.click();
      return {stacks,btns:btns.length,picked:stacks[idx],idx};
    });
    console.log('REFINE_PICK',JSON.stringify(pick));
    if(pick.picked){
      await wait(3000);
      console.log('REFINE_START',await clickText(['Start the shift']));
      await wait(18000);
    } else {
      console.log('REFINE_SKIPPED no C stack 5-9 (preserve ore)');
    }
  }
}
// 3. register all raw ore (sequential Max clicks; batched clicks lose React state)
for(let attempt=1;attempt<=3;attempt++){
  await gotoView('register'); await wait(6000);
  const ui=await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' '));
  console.log('REG_UI attempt',attempt,ui.slice(ui.indexOf('READY TO REGISTER'),ui.indexOf('READY TO REGISTER')+700));
  if(!/in pile/.test(ui)){console.log('REG_NO_PILE');break;}
  if(ui.includes('Syncing today')){console.log('REG_SYNCING wait');await wait(20000);continue;}
  const maxIdx=await page.evaluate(()=>[...document.querySelectorAll('button')].map((b,i)=>((b.innerText||'').trim()==='Max')?i:-1).filter(i=>i>=0));
  console.log('REGISTER_MAX_IDX',JSON.stringify(maxIdx));
  for(const i of maxIdx){
    await page.evaluate((i)=>{const b=[...document.querySelectorAll('button')][i];if(b){b.scrollIntoView({block:'center'});b.click()}},i);
    await wait(1100);
  }
  const sel=await page.evaluate(()=>{const m=document.body.innerText.match(/Register (\d+) ore/);return m?+m[1]:0});
  console.log('REGISTER_SELECTED',sel);
  if(!sel){await wait(10000);continue;}
  const regBtn=await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/^Register [1-9]\d* ore/.test((x.innerText||'').trim()));if(b){b.click();return b.innerText}return null});
  console.log('REGISTER_BTN',regBtn); await wait(5000);
  if(regBtn){
    const rc=await page.evaluate(()=>{const bs=[...document.querySelectorAll('button')].filter(x=>/^Register \d+ ore/.test((x.innerText||'').trim()));const b=bs[bs.length-1];if(b){b.click();return bs.length}return 0});
    console.log('REGISTER_CONFIRM',rc); await wait(20000);
  }
  const h=JSON.parse((await apiGet('/api/home')).body);
  console.log('RAW_AFTER_REGISTER',JSON.stringify(h.mineRun.state.raw));
  if(!Object.keys(h.mineRun.state.raw||{}).length) break;
}
// 4. claim daily Credit
await gotoView('register'); await wait(8000);
console.log('CLAIM_UI',(await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(-900))));
let c=await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>/Claim today/.test(x.innerText||''));if(b){b.click();return b.innerText}return null});
console.log('CLAIM_CREDIT',c); await wait(5000);
if(c){
  c=await page.evaluate(()=>{const bs=[...document.querySelectorAll('button')].filter(x=>/Claim today/.test(x.innerText||''));const b=bs[bs.length-1];if(b){b.click();return bs.length}return 0});
  console.log('CLAIM_CREDIT_CONFIRM',c); await wait(15000);
}
// 5. Daily Word
{
  const w0=JSON.parse((await apiGet('/api/word/today')).body);
  console.log('WORD_BEFORE',JSON.stringify(w0));
  if(w0.status==='playing'){
    await gotoQuests(); await clickText(['Play Daily Word']); await wait(4500);
    for(const g of ['CRANE','SLOTH','PUDGY','WIMPY','FJORD','VEXED']){
      const w=await apiGet('/api/word/today'); try{if(JSON.parse(w.body).status!=='playing')break;}catch{}
      await page.keyboard.type(g); await page.keyboard.press('Enter'); await wait(3500);
    }
  }
  await claimCard('Play Daily Word');
  const w1=JSON.parse((await apiGet('/api/word/today')).body);
  console.log('WORD_AFTER',JSON.stringify({status:w1.status,reward:w1.reward,claim:w1.claim}));
  if(w1.status==='solved'&&w1.reward&&!w1.claim){
    await gotoView('word'); await wait(5000);
    const wc=await page.evaluate(()=>{const bs=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='Claim Credit');const b=bs.find(x=>{const r=x.getBoundingClientRect();return r.width&&r.height&&!x.disabled});if(b){b.scrollIntoView({block:'center'});b.click();return 1}return 0});
    console.log('WORD_REWARD_CLAIM',wc); await wait(20000);
  }
}
// 6. Deep Core 3 runs (only remaining)
{
  let dc0=JSON.parse((await apiGet('/api/deep-core')).body);
  console.log('DC_BEFORE',JSON.stringify({runs:dc0.runs,rewards:dc0.rewards,current:dc0.current}));
  let done=(dc0.runs||[]).length;
  for(let run=done+1;run<=3;run++){
    await gotoView('core');
    let dive=await clickText(['Dive']);
    if(!dive){await clickText(['Skip tutorial']);await wait(3000);await clickText(['Start run 1 of 3','Start run 2 of 3','Start run 3 of 3']);await wait(4000);dive=await clickText(['Dive']);}
    console.log('DC_DIVE',run,dive);
    for(let t=0;t<48;t++){
      const txt=await page.evaluate(()=>document.body.innerText).catch(()=>'');
      if(t>4&&txt.includes('Start run'))break;
      const key=(Math.floor(t/3)%2)?'a':'d';
      await page.keyboard.down(key);await wait(700);await page.keyboard.up(key);await wait(1300);
    }
    const dc=await apiGet('/api/deep-core');console.log('DC_STATE',run,dc.body.slice(0,600));
  }
  await gotoView('core'); await wait(3000);
  let cc=await page.evaluate(()=>{const bs=[...document.querySelectorAll('button')].filter(x=>(x.innerText||'').trim()==='Claim Credit');const b=bs.find(x=>{const r=x.getBoundingClientRect();return r.width&&r.height&&!x.disabled});if(b){b.scrollIntoView({block:'center'});b.click();return 1}return 0});
  console.log('DC_CLAIM',cc);await wait(20000);
}
// 7. Ventures claim (referral rewards) then referral quest; vote if proposal open
await gotoView('ventures'); await wait(4000);
console.log('VENTURES_UI',(await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,2500))));
{
  const vc=await page.evaluate(()=>{const txt=document.body.innerText.replace(/\s+/g,' ');const m=txt.match(/READY TO CLAIM\s+Claim Crew\s+(\d+) Crew/);if(!m||+m[1]===0)return null;const b=[...document.querySelectorAll('button')].find(x=>(x.innerText||'').trim()==='Claim Crew');if(b){b.scrollIntoView({block:'center'});b.click();return ['Claim Crew '+m[1]]}return null});
  console.log('VENTURES_CLAIM',JSON.stringify(vc)); await wait(10000);
  if(vc){
    const vc2=await page.evaluate(()=>{const bs=[...document.querySelectorAll('button')].filter(x=>/^(Claim|Confirm)/.test((x.innerText||'').trim()));const b=bs[bs.length-1];if(b){b.click();return b.innerText.trim().slice(0,80)}return null});
    console.log('VENTURES_CLAIM_CONFIRM',vc2); await wait(10000);
  }
}
{
  const v=JSON.parse((await apiGet('/api/vote/proposals')).body);
  console.log('VOTE_PROPOSALS_SUM',JSON.stringify((v.proposals||[]).map(p=>({id:p.id,state:p.state,title:p.title}))));
  const open=(v.proposals||[]).filter(p=>p.state!==5);
  if(open.length){
    await gotoView('vote'); await wait(4000);
    console.log('VOTE_UI',(await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,2500))));
    console.log('VOTE_BUTTONS',JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('button')].map(b=>(b.innerText||'').trim().replace(/\s+/g,' ').slice(0,90)).filter(Boolean).slice(0,40))));
  }
}
// 8. claim every quest card that offers Claim (dynamic titles), two passes
for(let pass=1;pass<=2;pass++){
  const q=JSON.parse((await apiGet('/api/quests')).body);
  const todo=q.quests.filter(x=>x.state!=='done');
  console.log('QUEST_TODO_PASS',pass,JSON.stringify(todo.map(x=>x.key+':'+x.state)));
  let any=false;
  for(const x of todo){
    if(!x.content?.title) continue;
    const ok=await claimCard(x.content.title);
    if(ok) any=true;
  }
  if(!any) break;
}
const after=await snapshot('after');
await browser.close();console.log('DAILY_DONE');
