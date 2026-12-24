// Enregistre une vidéo chapitre par chapitre, sur une base de démonstration en mémoire.
// node filmer.cjs <locatif|foncier> <dossier de travail> <part> <parts>   (les voix sont déjà dans <travail>/voix)
const {chromium}=require('playwright')
const {spawn,execFileSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
const [kind,work,part='0',parts='1',only]=process.argv.slice(2)
const scenes=require('./scenes-'+kind+'.cjs')
const {titles}=require('./titres.cjs')
const root=path.resolve(__dirname,'../..'),W=1280,H=720,K=1
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const length=file=>{const b=fs.readFileSync(file);return (b.length-44)/b.readUInt32LE(28)}
// Curseur, cadre et titre : une couche transparente, toujours au-dessus des fenêtres.
function overlay(){
  const make=()=>{
    if(document.getElementById('film'))return
    const f=document.createElement('div');f.id='film';f.popover='manual'
    f.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;pointer-events:none;overflow:hidden'
    f.innerHTML='<div data-ring></div><div data-title></div><svg data-cursor width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.6.9L9 21z" fill="#fff" stroke="#0b2f2a" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    const [ring,title,cur]=f.children
    ring.style.cssText='position:absolute;border:3px solid #f59e0b;border-radius:12px;box-shadow:0 0 0 5px #f59e0b33;opacity:0;transition:opacity .25s'
    title.style.cssText='position:absolute;left:50%;bottom:34px;transform:translateX(-50%);background:#06372ff2;color:#fff;padding:14px 26px;border-radius:14px;font:600 24px/1.25 inherit;font-family:inherit;opacity:0;transition:opacity .35s;white-space:nowrap;box-shadow:0 10px 30px #0004'
    cur.style.cssText='position:absolute;left:0;top:0;transform:translate(640px,380px);transition:transform .5s cubic-bezier(.3,.1,.2,1);filter:drop-shadow(0 2px 3px #0006)'
    document.body.append(f);f.showPopover()
  }
  window.film={
    top(){make();const f=document.getElementById('film');f.hidePopover();f.showPopover()},
    move(x,y){make();document.querySelector('#film [data-cursor]').style.transform=`translate(${x}px,${y}px)`},
    ring(b){make();const r=document.querySelector('#film [data-ring]');if(!b){r.style.opacity=0;return}
      Object.assign(r.style,{left:b.x-7+'px',top:b.y-7+'px',width:b.width+8+'px',height:b.height+8+'px',opacity:1})},
    title(t){make();const n=document.querySelector('#film [data-title]');if(t)n.textContent=t;n.style.opacity=t?1:0}
  }
}
async function main(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  const url=await new Promise(r=>server.stdout.on('data',d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m)r(m[0])}))
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--lang=fr-FR'],env:{...process.env,LANG:'fr_FR.UTF-8',LANGUAGE:'fr'}})
  const page=await (await browser.newContext({viewport:{width:W,height:H},deviceScaleFactor:K,locale:'fr-FR',timezoneId:'Africa/Abidjan',permissions:[],serviceWorkers:'block'})).newPage()
  page.setDefaultTimeout(2500)
  const cdp=await page.context().newCDPSession(page)
  await page.addInitScript(overlay)
  await page.goto(url);await page.click(kind==='locatif'?'#demoRental':'#demoLand');await page.waitForSelector('#side',{timeout:15000});await sleep(1500)
  const errors=[]
  const see=async(sel,ring=true)=>{
    if(typeof sel==='string'&&sel.includes('text='))sel=page.locator(sel.replace(/ >> nth=0$/,'').replace(/text=(.+)$/,(_,t)=>`text=/${t.replace(/[.*+?^${}()|[\]\\\/]/g,'\\$&').replace(/[’']/g,"[’']")}/i`))
    const n=(typeof sel==='string'?page.locator(sel):sel).filter({visible:true}).first()
    await n.waitFor();await n.evaluate(e=>{const r=e.getBoundingClientRect();if(r.top<70||r.bottom>innerHeight-20)e.scrollIntoView({block:'center',behavior:'smooth'})});await sleep(380)
    const b=await n.boundingBox();b.width=Math.min(b.width,W-b.x-12);b.height=Math.min(b.height,H-b.y-12)
    await page.evaluate(([b,r])=>{film.top();film.move(b.x+Math.min(b.width*.6,b.width-12),b.y+Math.min(b.height*.6,60));film.ring(r?b:null)},[b,ring]);await sleep(520)
    return n
  }
  const closeAll=()=>page.evaluate(()=>{film.ring(null);document.querySelectorAll('dialog[open]').forEach(d=>d.close())})
  const acts={
    wait:ms=>sleep(ms),see:s=>see(s),
    btn:async t=>{
      const open=await page.locator('dialog[open]').count(),set=/^[#.[]/.test(t)?page.locator(t):page.locator(open?'dialog[open] button, dialog[open] a':'main button, main a, #content button, #content [role=tab]').filter({hasText:t})
      let n;try{n=await see(set)}catch(e){n=await see(page.locator(open?'dialog[open]':'#content').getByText(t))}
      await n.click();await sleep(350);await page.evaluate(()=>{film.top();film.ring(null)})},
    menu:async k=>{await closeAll()
      const n=page.locator(`#side [data-route="${k}"]`).first()
      await n.evaluate(e=>{for(let d=e.closest('details');d;d=d.parentElement.closest('details'))d.open=true;e.scrollIntoView({block:'center'})});await sleep(250)
      const b=await n.boundingBox();await page.evaluate(b=>{film.top();film.ring(null);film.move(b.x+60,b.y+b.height*.6)},b);await sleep(520)
      await n.click();await page.waitForTimeout(450);await page.evaluate(()=>film.top())},
    fill:async(name,v)=>{const n=await see(`dialog[open] [name="${name}"]`);await n.fill('');await n.pressSequentially(v,{delay:Math.min(55,900/v.length)});await page.evaluate(()=>film.ring(null))},
    fillcss:async(s,v)=>{const n=await see(s);await n.fill(v)},
    pick:async(name,i)=>{const n=await see(`dialog[open] [name="${name}"]`);await n.selectOption({index:i})},
    keys:t=>page.keyboard.type(t,{delay:45}),press:k=>page.keyboard.press(k),
    scroll:y=>page.evaluate(y=>{film.ring(null);scrollBy({top:y,behavior:'smooth'})},y).then(()=>sleep(500)),
    scrolldlg:y=>page.evaluate(y=>{film.ring(null);const d=[...document.querySelectorAll('dialog[open]')].at(-1);const n=[d,...(d?.querySelectorAll('*')||[])].find(e=>e&&e.scrollHeight>e.clientHeight+20&&/auto|scroll/.test(getComputedStyle(e).overflowY));n?.scrollBy({top:y,behavior:'smooth'})},y).then(()=>sleep(500)),
    side:y=>page.evaluate(y=>{const s=document.querySelector('#side');const n=[s,...s.querySelectorAll('*')].find(e=>e.scrollHeight>e.clientHeight+20&&/auto|scroll/.test(getComputedStyle(e).overflowY));n?.scrollBy({top:y,behavior:'smooth'})},y).then(()=>sleep(500)),
    close:closeAll,closeall:closeAll
  }
  let sink=null
  cdp.on('Page.screencastFrame',async f=>{cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{});sink?.(f)})
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:W*K,maxHeight:H*K,everyNthFrame:2})
  let last=null
  for(const [i,[id,lines]] of scenes.entries()){
    if(only?!only.split(',').includes(id):Math.floor(i*Number(parts)/scenes.length)!==Number(part))continue
    const dir=path.join(work,'film',id);fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true})
    const frames=[],marks=[];let start=Date.now()/1000
    if(last)frames.push([0,last])
    sink=f=>{const file=path.join(dir,String(frames.length).padStart(5,'0')+'.jpg');fs.writeFileSync(file,Buffer.from(f.data,'base64'));frames.push([Math.max(0,f.metadata.timestamp-start),file]);last=file}
    await page.evaluate(t=>{film.top();film.ring(null);film.title(t)},`${i+1} · ${titles[kind][id]}`)
    const hide=setTimeout(()=>page.evaluate(()=>film.title('')).catch(()=>{}),3200)
    await sleep(500)
    for(const [n,[text,todo]] of lines.entries()){
      const wav=path.join(work,'voix',`${id}-${n}.wav`),d=length(wav),at=Date.now()/1000-start
      marks.push({at,d,text,wav})
      for(const [k,[name,...args]] of todo.entries()){
        // La fenêtre reste ouverte jusqu’à la fin de la phrase.
        if(name==='close'&&k===todo.length-1)await sleep(Math.max(0,(at+d-(Date.now()/1000-start))*1000))
        try{await acts[name](...args)}catch(e){errors.push(`${id} ${n} ${name} ${args[0]} · ${e.message.split('\n')[0]}`)}}
      await sleep(Math.max(0,(at+d+.35-(Date.now()/1000-start))*1000))
    }
    clearTimeout(hide);await page.evaluate(()=>{film.title('');film.ring(null)});await sleep(300)
    const total=Date.now()/1000-start;sink=null
    if(id==='accueil'||frames.length)fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify({id,total,frames,marks}))
    await page.screenshot({path:path.join(work,'film',id+'.png')}).catch(()=>{})
  }
  await browser.close();server.kill()
  console.log(errors.length?errors.join('\n'):'sans erreur')
}
main().catch(e=>{console.error(e);process.exit(1)})
