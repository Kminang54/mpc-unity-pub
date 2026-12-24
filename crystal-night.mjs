import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import fs from 'fs';
const require=createRequire(import.meta.url);
const { Wallet }=require('ethers');
const req2=createRequire(import.meta.url);
const puppeteer=req2('puppeteer-extra');
const Stealth=req2('puppeteer-extra-plugin-stealth');
puppeteer.use(Stealth());
const IDX=process.argv[2]||'1';
const MODE=process.argv[3]||'probe';
const FILES={'1':'nilly-wallet.txt.enc','2':'nilly-wallet-02.txt.enc','3':'nilly-wallet-03.txt.enc','4':'nilly-wallet-04.txt.enc','5':'nilly-wallet-05.txt.enc','6':'nilly-wallet-06.txt.enc'};
const _wallets=JSON.parse(fs.readFileSync('./wallets.json','utf8'));const wallet=new Wallet(_wallets[process.argv[2]||'1']);
const ADDR=wallet.address;
console.log('WALLET',IDX,ADDR,MODE,new Date().toISOString());
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function summCR(body){
  try{const j=JSON.parse(body);const c=j.current;
    return JSON.stringify({wallet:j.wallet,day:j.day,hasPlayed:j.hasPlayed,runs:j.runs,rewards:j.rewards,nextBefore:j.nextBefore,
      current:c?{slot:c.slot,seed:c.seed,moves:c.moves,lease:c.lease,version:c.version}:null});
  }catch{return body.slice(0,500)}
}
const browser=await puppeteer.launch({headless:false,protocolTimeout:30000,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--ignore-certificate-errors','--window-size=900,700','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage();
await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');
await page.exposeFunction('__mpcBridge',async(method,params)=>{
  if(method==='personal_sign'){
    let msg=params[0];
    if(/^0x[0-9a-fA-F]+$/.test(msg)) msg=Buffer.from(msg.slice(2),'hex').toString('utf8');
    if(!msg.includes('app.globalmpc.tech')) throw new Error('domain mismatch');
    return await wallet.signMessage(msg);
  }
  if(method==='eth_signTypedData_v4'){
    const data=typeof params[1]==='string'?JSON.parse(params[1]):params[1];
    console.log('TYPED',data.primaryType,JSON.stringify(data.message).slice(0,500));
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
  const info={uuid:'mpc-w'+addr.slice(2,6),name:'MetaMask',icon:'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',rdns:'io.metamask'};
  const announce=()=>window.dispatchEvent(new CustomEvent('eip6963:announceProvider',{detail:Object.freeze({info,provider})}));
  window.addEventListener('eip6963:requestProvider',announce); announce();
},ADDR);
let crPosts=0; let lastMovesLen=-1; let crCurrent='unknown';
page.on('request',r=>{const u=r.url(); if(u.includes('/api/crystal-run')){const pd=r.postData()||''; console.log('CR_REQ',r.method(),pd.slice(0,600)); try{const j=JSON.parse(pd); if(typeof j.moves==='string') lastMovesLen=j.moves.length;}catch{}}});
page.on('response',async r=>{
  const u=r.url();
  if(u.includes('/api/crystal-run')){
    let body=''; try{body=await r.text()}catch{}
    if(r.request().method()==='POST') crPosts++;
    try{const j=JSON.parse(body); crCurrent=j.current?j.current.slot:null;}catch{}
    console.log('CR_RESP',r.request().method(),r.status(),summCR(body));
  }
});
page.on('console',m=>{if(['error','warning'].includes(m.type())) console.log('CONSOLE',m.type(),m.text().slice(0,300));});
page.on('pageerror',e=>console.log('PAGEERROR',String(e).slice(0,300)));
async function clickText(texts){
  const ok=await page.evaluate((texts)=>{
    const els=[...document.querySelectorAll('button,a,[role=button]')];
    for(const t of texts){
      const el=els.find(e=>e.innerText&&e.innerText.trim().toLowerCase().includes(t.toLowerCase()));
      if(el){el.scrollIntoView({block:'center'});el.click();return el.innerText.trim().slice(0,160)}
    } return null;
  },texts).catch(e=>'EVAL_ERR '+String(e).slice(0,120));
  console.log('CLICK',JSON.stringify(texts),'->',ok);
  return ok;
}
async function apiGet(path){
  return await page.evaluate(async(path)=>{
    const r=await fetch(path,{credentials:'include'});
    return {status:r.status,body:await r.text()};
  },path);
}
async function crState(label){
  const cr=await apiGet('/api/crystal-run');
  console.log('CR_STATE',label,cr.status,summCR(cr.body));
  return JSON.parse(cr.body);
}
async function uiDump(label){
  const txt=await page.evaluate(()=>document.body.innerText.slice(0,2500)).catch(e=>'EVAL_ERR '+String(e).slice(0,120));
  console.log('UI',label,String(txt).replace(/\n+/g,' | '));
  const btns=await page.evaluate(()=>[...document.querySelectorAll('button,a')].map(e=>(e.innerText||'').trim().replace(/\s+/g,' ').slice(0,80)).filter(Boolean)).catch(()=>[]);
  console.log('BUTTONS',label,JSON.stringify([...new Set(btns)]));
  await page.screenshot({path:`./night-w${IDX}-${label}.png`}).catch(e=>console.log('SHOT_ERR',String(e).slice(0,120)));
}
await page.goto('https://app.globalmpc.tech/',{waitUntil:'domcontentloaded',timeout:60000});
await wait(8000);
await clickText(['Reject']);
const si=await clickText(['Sign in']);
if(!si) await clickText(['Join Unity']);
await wait(2000);
await clickText(['Connect Wallet']);
await wait(2000);
await clickText(['MetaMask']);
for(let i=0;i<6;i++){
  await wait(3000);
  const u=page.url();
  const txt=await page.evaluate(()=>document.body.innerText.slice(0,400)).catch(()=>'');
  console.log('WAIT_SIGNIN',i,u,String(txt).replace(/\n+/g,' | ').slice(0,220));
  if(u.includes('view=')||txt.includes('Digging')) break;
}
console.log('SIGNED_IN');
async function dismissModal(){
  for(let i=0;i<3;i++){
    const has=await page.evaluate(()=>document.body.innerText.includes('Join the community')).catch(()=>false);
    if(!has) return;
    console.log('MODAL_JOIN present, check-again then close');
    await clickText(['Check again']);
    await wait(6000);
    const txt=await page.evaluate(()=>document.body.innerText.slice(0,3000)).catch(()=>'');
    console.log('MODAL_AFTER_CHECK',String(txt).replace(/\n+/g,' | ').slice(-900));
    if(!String(txt).includes('Join the community')) return;
    await clickText(['Continue']);
    await wait(6000);
    const txt2=await page.evaluate(()=>document.body.innerText.slice(0,3000)).catch(()=>'');
    console.log('MODAL_AFTER_CONTINUE',String(txt2).replace(/\n+/g,' | ').slice(-900));
    if(!String(txt2).includes('Join the community')) return;
    await page.keyboard.press('Escape').catch(()=>{});
    await wait(1000);
    const has2=await page.evaluate(()=>document.body.innerText.includes('Join the community')).catch(()=>false);
    if(has2){ await page.mouse.click(876,331).catch(()=>{}); await wait(1500); }
  }
}
async function gotoCrystal(){
  await page.goto('https://app.globalmpc.tech/?view=crystal-run',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
  await wait(9000);
  await dismissModal();
  await clickText(['Skip introduction']);
  await clickText(['Skip tutorial']);
  await wait(3000);
  await dismissModal();
  const hasCR=await page.evaluate(()=>document.body.innerText.includes('Outrun the dragon')||document.body.innerText.includes('Loading the mine')).catch(()=>false);
  if(!hasCR){
    console.log('NO_CR_UI, retry goto');
    await page.goto('https://app.globalmpc.tech/?view=crystal-run',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
    await wait(9000);
    await dismissModal();
    await clickText(['Skip introduction']); await clickText(['Skip tutorial']); await wait(2000);
  }
}
let state=null;
if(MODE==='probe'){
  await gotoCrystal();
  for(const p of ['/api/home','/api/register/status','/api/join/social-complete']){
    const r=await apiGet(p).catch(e=>({status:'ERR',body:String(e)}));
    console.log('API',p,r.status,r.body.slice(0,600));
  }
  state=await crState('before');
  await uiDump('before');
  await browser.close(); console.log('PROBE_DONE'); process.exit(0);
}
async function enterShaft(){
  for(let i=0;i<18;i++){
    const c=await clickText(['Enter shaft']);
    if(c && !String(c).startsWith('EVAL_ERR')){ console.log('ENTER_SHAFT ok try',i); await wait(3000); return true; }
    await wait(8000);
  }
  console.log('ENTER_SHAFT not found');
  await uiDump('noenter');
  return false;
}
async function playKeys(){
  const keys=['a','d',' ','s','d','a',' ','s'];
  for(let t=0;t<260;t++){
    const k=keys[t%keys.length];
    if(k===' ') await page.keyboard.press('Space').catch(()=>{});
    else await page.keyboard.press(k).catch(()=>{});
    await wait(600);
    if(t>10 && crCurrent===null){ console.log('RUN_FINISHED t=',t,'movesLen',lastMovesLen); break; }
    if(t%40===39){ console.log('KEYS_T',t,new Date().toISOString(),'lastMovesLen',lastMovesLen);
      await page.screenshot({path:`./night-w${IDX}-keys${t}.png`}).catch(()=>{}); }
  }
  await wait(8000);
}
if(MODE==='apiplay'){
  const {randomUUID}=await import('crypto');
  async function apiPost(body){
    return await page.evaluate(async(body)=>{
      const r=await fetch('/api/crystal-run',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      return {status:r.status,body:await r.text()};
    },body);
  }
  for(let slotTry=0;slotTry<4;slotTry++){
    state=await crState('api-loop');
    if(!state.current && (state.runs||[]).length>=3) break;
    let slot=state.current?state.current.slot:(state.runs.length+1);
    if(!state.current){
      const r=await apiPost({slot,moves:'',wallet:ADDR.toLowerCase(),day:state.day,rules:4,protocol:2});
      console.log('API_START',slot,r.status,summCR(r.body));
      state=JSON.parse(r.body);
    }
    let moves=state.current.moves||'';
    const pat=(from,to)=>{let out='';for(let i=from;i<to;i++){out+= (i%14===13)? String((Math.floor(i/14)%4)+1) : '0';}return out;};
    let leaseId=randomUUID();
    moves=moves+pat(moves.length,moves.length+1);
    let r=await apiPost({slot,moves,checkpoint:{kind:'reserve',id:leaseId},wallet:ADDR.toLowerCase(),day:state.day,rules:4,protocol:2});
    console.log('API_RESERVE',slot,r.status,summCR(r.body).slice(0,400));
    state=JSON.parse(r.body);
    for(let i=0;i<40 && state.current;i++){
      await wait(2000);
      moves=moves+pat(moves.length,moves.length+20);
      const nextId=randomUUID();
      const final=moves.length>=340;
      r=await apiPost({slot,moves,checkpoint:final?{kind:'commit',id:leaseId}:{kind:'commit',id:leaseId,nextId},wallet:ADDR.toLowerCase(),day:state.day,rules:4,protocol:2});
      console.log('API_COMMIT',slot,'movesLen',moves.length,r.status,summCR(r.body).slice(0,400));
      if(r.status===409){ console.log('API_409 ABORT no further slots'); state=await crState('api-409'); console.log('FINAL_STATE',summCR(JSON.stringify(state))); await browser.close(); console.log('DONE'); process.exit(0); }
      try{state=JSON.parse(r.body)}catch{break}
      leaseId=nextId;
      if(final) break;
    }
    state=await crState('api-after-slot'+slot);
  }
  console.log('FINAL_STATE',summCR(JSON.stringify(state)));
  await browser.close(); console.log('DONE'); process.exit(0);
}
if(MODE==='claim'){
  state=await crState('claim-before');
  // 23 Des fix: 'Rewards' substring matched nav 'RulesMining rules & rewards' and
  // hidden Claim Credit fallback clicked in wrong view -> claim prepared/failed.
  // Only exact visible Back/View rewards, retry goto until Crystal Run UI present,
  // only visible Claim Credit, confirm loop.
  let claim=null;
  for(let attempt=0;attempt<4&&!claim;attempt++){
    await gotoCrystal();
    await wait(4000);
    const onCR=await page.evaluate(()=>document.body.innerText.includes('Crystal Run')).catch(()=>false);
    console.log('CLAIM_ATTEMPT',attempt,'onCR',onCR);
    if(!onCR) continue;
    const back=await page.evaluate(()=>{const bs=[...document.querySelectorAll('button,a')].filter(e=>['Back to rewards','View rewards'].includes((e.innerText||'').trim()));const b=bs.find(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&!e.disabled});if(b){b.scrollIntoView({block:'center'});b.click();return b.innerText.trim()}return null}).catch(()=>null);
    console.log('CLAIM_BACK',back);
    await wait(4000);
    await uiDump('claim');
    claim=await page.evaluate(()=>{const bs=[...document.querySelectorAll('button,a')].filter(e=>(e.innerText||'').trim()==='Claim Credit');const b=bs.find(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&!e.disabled});if(b){b.scrollIntoView({block:'center'});b.click();return b.innerText.trim()}return null}).catch(()=>null);
    console.log('CLAIM_CLICK',claim);
    if(!claim) await wait(5000);
  }
  await wait(8000);
  await uiDump('claim2');
  for(let k=0;k<3;k++){
    const c2=await page.evaluate(()=>{const bs=[...document.querySelectorAll('button,a')].filter(e=>/^(claim|confirm)/i.test((e.innerText||'').trim())&&(e.innerText||'').trim()!=='Claim Credit');const vis=bs.filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&!e.disabled});const b=vis[vis.length-1];if(b){b.scrollIntoView({block:'center'});b.click();return b.innerText.trim().slice(0,160)}return null}).catch(()=>null);
    console.log('CLAIM_CONFIRM',k,c2);
    if(!c2) break;
    await wait(12000);
  }
  await wait(8000);
  state=await crState('claim-after');
  await uiDump('claim-after');
  console.log('FINAL_STATE',summCR(JSON.stringify(state)));
  await browser.close(); console.log('DONE'); process.exit(0);
}
if(MODE==='bundle'){
  const out=await page.evaluate(async()=>{
    const urls=[...new Set(performance.getEntriesByType('resource').map(r=>r.name).filter(u=>u.includes('.js')))];
    const hits=[];
    for(const u of urls){
      try{
        const t=await (await fetch(u)).text();
        let idx=0,c=0;
        while(c<8){ const i=t.indexOf('crystal-run',idx); if(i<0)break; hits.push({u:u.split('/').pop(),ctx:t.slice(Math.max(0,i-350),i+550)}); idx=i+1; c++; }
        if(t.includes('rowSeeds')) hits.push({u:u.split('/').pop(),ctx:'ROWSEEDS '+t.slice(Math.max(0,t.indexOf('rowSeeds')-350),t.indexOf('rowSeeds')+550)});
      }catch(e){ hits.push({u,ctx:'ERR '+e}); }
    }
    return {urls,hits};
  });
  fs.writeFileSync('./bundle-hits.json',JSON.stringify(out,null,2));
  console.log('BUNDLE urls',out.urls.length,'hits',out.hits.length);
  for(const h of out.hits) console.log('HIT',h.u,h.ctx.replace(/\s+/g,' ').slice(0,900));
  await browser.close(); process.exit(0);
}
if(MODE==='diag'){
  state=await crState('diag-before');
  await page.goto('https://app.globalmpc.tech/?view=crystal-run',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
  for(const w of [10000,30000,40000]){
    await wait(w);
    console.log('DIAG_SHOT after',w,new Date().toISOString());
    await page.screenshot({path:`./night-w${IDX}-diag-${w}.png`}).then(()=>console.log('SHOT_OK',w)).catch(e=>console.log('SHOT_ERR',w,String(e).slice(0,150)));
  }
  console.log('DIAG_CLICK_CENTER');
  await page.mouse.click(816,450).catch(e=>console.log('CLICK_ERR',String(e).slice(0,120)));
  await wait(5000);
  await page.screenshot({path:`./night-w${IDX}-diag-click.png`}).then(()=>console.log('SHOT_OK click')).catch(e=>console.log('SHOT_ERR click',String(e).slice(0,150)));
  for(let t=0;t<30;t++){ await page.keyboard.press(['a','d','Space','s'][t%4]).catch(()=>{}); await wait(600); }
  await page.screenshot({path:`./night-w${IDX}-diag-keys.png`}).then(()=>console.log('SHOT_OK keys')).catch(e=>console.log('SHOT_ERR keys',String(e).slice(0,150)));
  console.log('DIAG_DONE lastMovesLen',lastMovesLen);
  await browser.close(); process.exit(0);
}
state=await crState('before-goto');
console.log('PRE runs',JSON.stringify(state.runs),'current',state.current?state.current.slot:null);
// single attempt per invocation: resume/start one run, wait for asset load, keys, no evaluate/screenshot during game
if(!state.current && (state.runs||[]).length>=3){
  console.log('ALL_RUNS_RECORDED');
  await gotoCrystal();
} else if(state.current){
  console.log('CURRENT_OPEN slot',state.current.slot,'goto+keys blind');
  await page.goto('https://app.globalmpc.tech/?view=crystal-run',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
  {
    await enterShaft();
    await playKeys();
  }
} else {
  await gotoCrystal();
  const started=await clickText(['Resume','Continue run','Start run','Play again','Run again']);
  console.log('START_CLICK',started);
  if(started && !String(started).startsWith('EVAL_ERR')){
    await enterShaft();
    await playKeys();
  } else {
    await uiDump('nostart');
  }
}
// fresh page for state (game page renderer may be saturated)
try{ await page.close(); }catch{}
const page2=await browser.newPage();
await page2.goto('https://app.globalmpc.tech/?view=crystal-run',{waitUntil:'domcontentloaded',timeout:60000}).catch(()=>{});
await wait(9000);
const cr2=await page2.evaluate(async()=>{const r=await fetch('/api/crystal-run',{credentials:'include'});return {status:r.status,body:await r.text()}}).catch(e=>({status:'ERR',body:String(e)}));
console.log('CR_STATE final',cr2.status,summCR(cr2.body));
try{state=JSON.parse(cr2.body)}catch{}
const txt2=await page2.evaluate(()=>document.body.innerText.slice(0,2000)).catch(e=>'EVAL_ERR');
console.log('UI final',String(txt2).replace(/\n+/g,' | '));
await page2.screenshot({path:`./night-w${IDX}-final.png`}).catch(()=>{});
// claim if all 3 recorded and reward offered
if(state && !state.current && (state.runs||[]).length>=3){
  const claim=await page2.evaluate(()=>{const bs=[...document.querySelectorAll('button,a')].filter(e=>/^claim/i.test((e.innerText||'').trim()));const b=bs.find(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&!e.disabled});if(b){b.scrollIntoView({block:'center'});b.click();return b.innerText.trim().slice(0,120)}return null}).catch(()=>null);
  console.log('CLAIM_CLICK',claim);
  if(claim){ await wait(8000);
    const c2=await page2.evaluate(()=>{const bs=[...document.querySelectorAll('button,a')].filter(e=>/claim|confirm/i.test(e.innerText||''));const b=bs[bs.length-1];if(b){b.click();return b.innerText.trim().slice(0,120)}return null}).catch(()=>null);
    console.log('CLAIM_CONFIRM',c2); await wait(12000);
    const cr3=await page2.evaluate(async()=>{const r=await fetch('/api/crystal-run',{credentials:'include'});return {status:r.status,body:await r.text()}}).catch(e=>({status:'ERR',body:String(e)}));
    console.log('CR_STATE after-claim',cr3.status,summCR(cr3.body));
    try{state=JSON.parse(cr3.body)}catch{}
  }
}
console.log('FINAL_STATE',summCR(JSON.stringify(state)));
await browser.close(); console.log('DONE');
