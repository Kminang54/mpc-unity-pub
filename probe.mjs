import fs from 'fs';
const BASE='https://app.globalmpc.tech';
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const out={home:null,scripts:[],chunks:[],paths:[],strings:{}};
const r=await fetch(BASE+'/',{headers:{'User-Agent':UA,Accept:'text/html'}});
const html=await r.text();
out.home={status:r.status,len:html.length,title:(html.match(/<title>([^<]*)<\/title>/)||[])[1]||null};
const srcs=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>m[1]);
const links=[...html.matchAll(/<link[^>]+href="([^"]+\.js)"/g)].map(m=>m[1]);
out.scripts=[...new Set([...srcs,...links])];
const paths=new Set(); const interesting=[];
const KEYWORDS=['crystal','telegram','otp','badge','certificate','entry exam','ventures','crew','dig','refine','register','check-in','checkin','quest','oauth','sign-in','signin','nonce','challenge','relayer','typed'];
for(const s of out.scripts){
  const u=s.startsWith('http')?s:BASE+s;
  try{
    const rr=await fetch(u,{headers:{'User-Agent':UA}});
    const t=await rr.text();
    out.chunks.push({src:s,status:rr.status,len:t.length});
    for(const m of t.matchAll(/["'`](\/api\/[A-Za-z0-9\-_\/.\[\]$:{}]+)["'`]/g)) paths.add(m[1]);
    for(const m of t.matchAll(/["'`](https?:\/\/[A-Za-z0-9\-_.]+\/[A-Za-z0-9\-_\/.\[\]$:{}]*)["'`]/g)){
      if(/globalmpc|telegram|reown|walletconnect/i.test(m[1])) paths.add(m[1]);
    }
    // capture short string literals containing keywords (UI labels / endpoint fragments)
    for(const m of t.matchAll(/["'`]([^"'`]{3,120})["'`]/g)){
      const v=m[1]; const low=v.toLowerCase();
      if(KEYWORDS.some(k=>low.includes(k)) && !v.includes(' ')===false){}
      if(KEYWORDS.some(k=>low.includes(k)) && v.length<120 && !/[<>{}]/.test(v)) interesting.push(v);
    }
  }catch(e){out.chunks.push({src:s,error:e.message})}
}
out.paths=[...paths].sort();
out.strings.sample=[...new Set(interesting)].slice(0,400);
fs.writeFileSync('probe-result.json',JSON.stringify(out,null,2));
console.log(JSON.stringify({home:out.home,scripts:out.scripts.length,chunks:out.chunks,paths:out.paths},null,2));
console.log('STRINGS_SAMPLE');
for(const s of out.strings.sample) console.log(s);
