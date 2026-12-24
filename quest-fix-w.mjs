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
    let body=''; try{body=(await r.text()).slice(0,4000)}catch{}
    console.log('API',r.request().method(),r.status(),u,(u.includes('quest')||u.includes('claim')||u.includes('venture')||u.includes('referral')||u.includes('exam'))?body.slice(0,2000):body.slice(0,400));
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
// --- quest fix pass ---
async function qstate(label){
  const q=JSON.parse((await apiGet('/api/quests')).body);
  console.log('QSTATE',label,JSON.stringify(q.quests.map(x=>x.key+':'+x.state)));
  return q;
}
async function home(label){
  const h=JSON.parse((await apiGet('/api/home')).body);const st=h.mineRun.state;
  console.log('HOME',label,JSON.stringify({crew:st.energy,credit:st.credit,mined:st.mined,raw:st.raw,paidThrough:st.paidThrough,assets:(st.assets||[]).length,records:(st.records||[]).length,earnedAllTold:st.earnedAllTold}));
  return st;
}
const q0=await qstate('before'); await home('before');
console.log('QUEST_FULL',JSON.stringify(q0.quests.filter(x=>x.state!=='done')));
// ventures
await gotoView('ventures'); await wait(5000);
console.log('VENTURES_UI',(await page.evaluate(()=>document.body.innerText.replace(/\s+/g,' ').slice(0,3500))));
{
  const vc=await page.evaluate(()=>{const txt=document.body.innerText.replace(/\s+/g,' ');const m=txt.match(/READY TO CLAIM\s+Claim Crew\s+(\d+) Crew/);if(!m||+m[1]===0)return null;const b=[...document.querySelectorAll('button')].find(x=>(x.innerText||'').trim()==='Claim Crew');if(b){b.scrollIntoView({block:'center'});b.click();return 'Claim Crew '+m[1]}return null});
  console.log('VENTURES_CLAIM',JSON.stringify(vc)); await wait(10000);
  if(vc){const vc2=await page.evaluate(()=>{const bs=[...document.querySelectorAll('button')].filter(x=>/^(Claim|Confirm)/.test((x.innerText||'').trim()));const b=bs[bs.length-1];if(b){b.click();return b.innerText.trim().slice(0,80)}return null});console.log('VENTURES_CLAIM_CONFIRM',vc2);await wait(10000);}
}
// vote
{
  const v=JSON.parse((await apiGet('/api/vote/proposals')).body);
  console.log('VOTE',JSON.stringify((v.proposals||[]).map(p=>({id:p.id,state:p.state,title:p.title}))));
}
// claim passes: every non-done quest card, log API responses via page logger
for(let pass=1;pass<=2;pass++){
  const q=await qstate('pass'+pass);
  const todo=q.quests.filter(x=>x.state!=='done');
  if(!todo.length)break;
  let clicked=0;
  for(const x of todo){
    if(!x.content?.title)continue;
    console.log('TRY_CLAIM',x.key,x.state,x.content.title);
    const ok=await claimCard(x.content.title);
    console.log('TRY_CLAIM_RESULT',x.key,ok);
    if(ok)clicked++;
  }
  console.log('PASS_CLICKED',pass,clicked);
  if(!clicked)break;
}
await qstate('after'); await home('after');
await browser.close(); console.log('DONE');
