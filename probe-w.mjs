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
const wait=ms=>new Promise(r=>setTimeout(r,ms));
for(const p of ['/api/home','/api/quests','/api/checkin/participation-rewards','/api/deep-core','/api/crystal-run','/api/word/today','/api/register/status','/api/join/social-complete']){
  const r=await apiGet(p); console.log('PROBE',p,r.status,r.body.slice(0,2500));
}
await browser.close(); console.log('PROBE_DONE');
