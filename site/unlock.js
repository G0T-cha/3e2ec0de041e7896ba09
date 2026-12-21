async function sealEntry(publicKey,data){
  const rsa=await crypto.subtle.importKey('spki',Uint8Array.from(atob(publicKey),c=>c.charCodeAt(0)),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
  const aes=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12)),encoder=new TextEncoder();
  const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},rsa,await crypto.subtle.exportKey('raw',aes));
  const payload=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode('nest-inbox-v1')},aes,encoder.encode(JSON.stringify(data)));
  const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return [wrapped,iv,payload].map(b64).join('.');
}

;
(()=>{
'use strict';
const conf={"salt":"gDzed7HK4r8HME0LO2ah0g==","file":"bundle-f238d16125d91ca58e07c3e5.bin","publicKey":"MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAxDgqExrZTh82xpND7Znzjn3q7CHwxnjlIFjUFRlRtA6q7WVAmSmt6vm8dHT6AxNMx3CnKCDy+UDACzoC1mywnJSuZA7eumTtUYDwwU/c6cvlPuq9fFlh/tPImWAutYjv1ZDoL4adpC0N+LjJJgFCXGPyLkXplxJ/TYAakRk1tFGo/yEFTvWl+N+2nR964ANaId7m2Bfn30JZ3o3kmawsOfE0xC/XBnJ3I9CB7/CQ7Fo/VkVbg++h2DtiahGn81IHshMMuOtcLFY+hNRwpLzECGg2NG1CShtFBBMqr/pmGjZAxqPYjSN8t5lDOJHhCfDaKc/E//Ihuo+PIwJDx+OkK3pupCEHaUO6btX1icrhL3So3r9QqWhJDe0+tO8WrzMnbSUKVLCxd6lN30ybijq5MzWZS8cNrWC0aSFJ92H3UvceA+iXxMFZN6Xa5A92uXHcvF+EZF9E2B2RmpX6S0Fu9PmRz4FRVFF2k5ZcStswQGDXaXN9RfM2bEE8EtUvq2PhAgMBAAE=","inbox":"https://github.com/G0T-cha/House-Inbox"},q=id=>document.getElementById(id),utf=new TextEncoder(),decode=b=>new TextDecoder().decode(b);
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const storage='nest-'+location.pathname.replace(/index\.html$/,'');
const status=s=>{q('status').textContent=s};
const random=n=>crypto.getRandomValues(new Uint8Array(n));
async function derive(pass){
  const material=await crypto.subtle.importKey('raw',utf.encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:bytes(conf.salt),iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function decrypt(key,data,context){
  const buf=new Uint8Array(data);
  return crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:utf.encode(context)},key,buf.slice(12));
}
async function request(url){
  const r=await fetch(url,{cache:'default',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('下载失败，请刷新重试');
  return r.arrayBuffer();
}
function storeKey(op,key){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(storage,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('vault');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('vault',op==='get'?'readonly':'readwrite'),s=tx.objectStore('vault');
      const action=op==='put'?s.put(key,'device'):s[op]('device');
      tx.oncomplete=()=>{db.close();resolve(action.result)};
      tx.onabort=()=>{db.close();reject(tx.error)};
    };
  });
}
async function execute(js){
  const src=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));
  try{await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=src;script.onload=resolve;script.onerror=()=>reject(Error('组件加载失败'));
    document.head.append(script);
  })}finally{URL.revokeObjectURL(src)}
}
async function load(key,remember){
  const encrypted=await request(conf.file);
  let pack;
  try{pack=JSON.parse(decode(await decrypt(key,encrypted,'site-v1')))}
  catch{throw Error('密码不正确或文件已更新，请刷新后再试。')}
  status('正在打开地图和房源…');
  const {data,tiles}=pack;
  const unseal=async id=>decrypt(key,await request('assets/'+id+'.bin'),id);
  const storageKey=storage+'-prefs';
  data.prefs={};
  try{
    const raw=localStorage.getItem(storageKey);
    if(raw)data.prefs=JSON.parse(decode(await decrypt(key,bytes(raw),'preferences')));
  }catch{status('本机记录读取失败。')}
  const blobs=new Map();
  async function image(id){
    if(!blobs.has(id))blobs.set(id,unseal(id).then(b=>{
      const t=new Uint8Array(b)[0],mime=t===255?'image/jpeg':t===137?'image/png':'image/webp';
      return URL.createObjectURL(new Blob([b],{type:mime}));
    }).catch(e=>{blobs.delete(id);throw e}));
    return blobs.get(id);
  }
  const gallery=new Map();
  await Promise.all(data.listings.map(async h=>{
    gallery.set(h.id,h.images);
    h.images=h.images.length?[await image(h.images[0])]:[];
  }));
  if(remember)await storeKey('put',key).catch(()=>{});
  window.nestWeb={
    data,submit,
    async photos(h){return Promise.all(gallery.get(h.id).map(image))},
    async save(prefs){
      const iv=random(12),data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf.encode('preferences')},key,utf.encode(JSON.stringify(prefs)));
      const merged=new Uint8Array(12+data.byteLength);merged.set(iv);merged.set(new Uint8Array(data),12);
      localStorage.setItem(storageKey,btoa(Array.from(merged,n=>String.fromCharCode(n)).join('')));
      return {ok:true};
    },
    video:async id=>new Response(await unseal(id)),
    async tile(path){
      const id=tiles[path];
      if(id)try{return new Response(await unseal(id))}catch{}
      return fetch('https://tiles.openfreemap.org/planet/latest/'+path.slice(7),{referrerPolicy:'no-referrer'});
    }
  };
  const style=document.createElement('style');style.textContent=pack.css;document.head.append(style);
  document.title=pack.title;
  document.body.classList.add('online');
  q('gate').remove();
  document.body.insertAdjacentHTML('afterbegin',pack.body);
  const header=document.querySelector('header');
  header.insertAdjacentHTML('beforeend','<button id="addListing">＋ 提交房源</button><button id="lockNow">锁定</button>');
  q('addListing').onclick=()=>submit();
  q('lockNow').onclick=async()=>{
    try{await storeKey('delete')}catch{}
    location.replace(location.pathname+'?lock=1');
  };
  for(const s of pack.scripts)await execute(s);
}
async function enter(key,remember){
  q('open').disabled=true;
  try{await load(key,remember)}
  catch(e){if(q('gate')){status(e.message);q('open').disabled=false}else alert('打开失败，请刷新页面。')}
}
q('unlock').onsubmit=async e=>{
  e.preventDefault();
  if(!crypto.subtle)return status('请通过 HTTPS 打开本站。');
  status('正在核对访问密码…');
  const key=await derive(q('password').value.trim());
  q('password').value='';
  await enter(key,q('remember').checked);
};
let commentFor=null;
function resetDraft(){
  q('sendIssue').hidden=true;q('sendIssue').removeAttribute('href');
  q('copyIssue').hidden=true;q('prepare').hidden=false;q('shareStatus').textContent='';
}
function submit(id,name){
  commentFor=id||null;q('shareForm').reset();resetDraft();
  q('submissionTitle').textContent=id?'给这套留言':'提交房源';
  q('intro').textContent=id?name+' · '+id:'不用输入地图密码。最后一步需登录 GitHub。';
  q('newFields').hidden=!!id;q('sharedLink').required=!id;
  q('thoughtLabel').textContent=id?'留言':'看房想法（选填）';q('thought').required=!!id;
  q('submission').showModal();
}
q('sendOnly').onclick=()=>submit();
q('cancelShare').onclick=()=>q('submission').close();
q('shareForm').oninput=resetDraft;
q('shareForm').onsubmit=async e=>{
  e.preventDefault();
  const raw=q('sharedLink').value.trim(),note=q('thought').value.trim();
  if(!commentFor&&!/(?:^|[\s/])(?:[\w-]+\.)*(?:xiaohongshu\.com|xhslink\.com|rednote\.com)\//i.test(raw)){
    q('shareStatus').textContent='请粘贴包含小红书链接的分享文本。';return;
  }
  if(commentFor&&!note){q('shareStatus').textContent='请先填写留言。';return}
  const data=commentFor?{listing:commentFor,note}:{share:raw,rent:q('quote').value.trim(),place:q('placeName').value.trim(),note};
  try{
    const body=await sealEntry(conf.publicKey,data);
    const url=new URL(conf.inbox+'/issues/new');
    url.searchParams.set('title',commentFor?'房源留言':'新房源');
    const text='NEST1.'+body;
    if(text.length<6300)url.searchParams.set('body',text);
    q('shareStatus').textContent=text.length<6300?'已加密。请在 GitHub 页面点击 Create 或 Submit new issue 完成提交。':'内容较长，请复制密文后粘贴到 GitHub 的正文框并发布。';
    q('sendIssue').href=url.href;q('sendIssue').hidden=false;q('copyIssue').hidden=false;q('prepare').hidden=true;
    q('copyIssue').onclick=async()=>{try{await navigator.clipboard.writeText(text);q('shareStatus').textContent='已复制密文。请粘贴到 GitHub 正文并发布。'}catch{q('shareStatus').textContent='无法复制，请缩短分享内容后重试。'}};
  }catch{q('shareStatus').textContent='加密失败，未发送内容，请在支持 HTTPS 的浏览器中重试。'}
};
if(location.hash==='#submit'){submit()}
else if(!location.search.includes('lock=1')){
  storeKey('get').then(key=>{if(key)return enter(key,false)}).catch(()=>{});
}else history.replaceState(null,'',location.pathname);
})();
