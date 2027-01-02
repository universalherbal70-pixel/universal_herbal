const fs=require('fs'),{chromium}=require('playwright-core');
const phase=process.env.PHASE||'before',out='ui-audit/'+phase;
const origin='http://localhost:3000';
const sizes=[[1440,900],[768,1024],[390,844]];
const write=(file,obj)=>fs.writeFileSync(out+'/'+file+'.json',JSON.stringify(obj,null,2));
const fileName=r=>r.replaceAll('/','_').replaceAll(/[^a-z0-9_-]/gi,'');
module.exports=async({base,token,other,salesToken,db,contactId,dealId})=>{
fs.mkdirSync(out,{recursive:true});
const ids={customers:contactId,deals:dealId,accounts:(await db.businessAccount.findFirstOrThrow()).id};
const extra=await require("./fixtures.cjs")(db,ids);
const routes=fs.readdirSync('apps/web/app',{recursive:true}).map(s=>s.replaceAll(String.fromCharCode(92),'/')).filter(s=>s.endsWith('/page.tsx')).map(s=>'/'+s.replace('(app)/','').replace('/page.tsx',''));
const links=['packages/config/src/index.ts',...fs.readdirSync('apps/web/lib').filter(s=>s.endsWith('navigation.ts')).map(s=>'apps/web/lib/'+s)].flatMap(f=>Array.from(fs.readFileSync(f,'utf8').matchAll(/href:\s*"([^"?]+)"/g),m=>m[1]));
const paths=[...new Set(['/login','/dashboard','/customers','/deals','/accounts','/samples','/orders','/customers/[id]','/deals/[id]','/accounts/[id]',...routes.filter(r=>!r.includes('[')||ids[r.split("/[id]")[0].slice(1)]),...extra,...links.filter(r=>routes.some(t=>t.endsWith('[section]')&&r.startsWith(t.slice(0,-9))&&!r.slice(t.length-9).includes('/')))])];
write('inventory',{routes,paths});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe'});
const queue=paths.filter(r=>{if(!process.env.FIXED)return true;const f=out+"/"+fileName(r)+".json";if(!fs.existsSync(f))return false;const x=JSON.parse(fs.readFileSync(f));return x.views.some(v=>v.axe?.length)||x.failure||x.errors.length||x.status!==200}).filter(r=>{if(!process.env.RETEST)return true;const f=out+"/"+fileName(r)+".json";if(!fs.existsSync(f))return true;const x=JSON.parse(fs.readFileSync(f));return x.status!==200||x.failure||x.axe?.length||x.errors.length||x.views.some(v=>v.overflow||/^Loading/.test(v.text))||["/customers","/inventory/quotes/new","/dashboard","/deals","/deals/[id]","/samples/[id]"].includes(r)}).filter(r=>!process.env.MISSING||!fs.existsSync(out+"/"+fileName(r)+".json")||!JSON.parse(fs.readFileSync(out+"/"+fileName(r)+".json")).views[2]).filter(r=>!process.env.ONLY||new RegExp(process.env.ONLY).test(r));
async function worker(){
const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
await ctx.addCookies([{name:'uh_session',value:'1',url:origin}]);
let errors=[],auth=token;
await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.origin!==origin)return route.abort();
 if(!u.pathname.startsWith('/api/'))return route.continue();
 const p=u.pathname==='/api/auth/session'?'auth/me':u.pathname.replace(/^\/api\/crm\//,'')+u.search;
 if(p.startsWith('/'))return route.abort();
 try{
 const res=await fetch(base+p,{method:req.method(),headers:{authorization:'Bearer '+auth,'content-type':'application/json'},body:req.postData()??undefined,signal:AbortSignal.timeout(10000)});
 if(!res.ok)errors.push(res.status+' '+p.split('?')[0]);
 await route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/json',body:Buffer.from(await res.arrayBuffer())});
 }catch{await route.abort().catch(()=>{})}
});
if(process.env.CHECKS)await require(process.env.CHECKS==="footer"?"./footer.cjs":"./checks.cjs")(ctx,origin,ids,out,()=>{auth=other});
while(queue.length){
 const r=queue.shift(),name=fileName(r),url=origin+r.replace('[id]',ids[r.split("/[id]")[0].slice(1)]);
 const page=await ctx.newPage();errors=[];
 page.on('pageerror',e=>errors.push(e.message.slice(0,160)));
 const row={r,views:[]};
 try{
 if(r==='/login')await ctx.clearCookies();
 const res=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});row.status=res.status();
 await page.locator('main,form,h1').first().waitFor({timeout:5500}).catch(()=>{});
 await page.waitForTimeout(process.env.RETEST?2700:1100);
 if(["/batch-expiry/tracking","/batch-expiry/expiry-alerts","/suppliers/products","/quality-control/issues","/quality-control/incoming-inspection","/quality-control/specifications","/purchasing/rfq","/payments","/marketing","/purchasing/approvals","/support","/inventory/vendors","/inventory/invoices","/inventory/invoices/new","/transporter-receipts"].includes(r))await page.waitForTimeout(2300);
 if(await page.evaluate(()=>/^(Loading|Opening|Redirecting)/i.test(document.querySelector("main")?.innerText.trim()||"")).catch(()=>true))await page.waitForTimeout(1600);
 row.to=new URL(page.url()).pathname.replace(ids[r.split("/[id]")[0].slice(1)],'[id]');
 for(const [width,height] of sizes){
 await page.setViewportSize({width,height});await page.waitForTimeout(240);
 if(width===390 && r==="/inventory/quotes/new"){
 row.wide=await page.evaluate(()=>[...document.querySelectorAll("*")].filter(e=>e.scrollWidth>e.clientWidth+10&&e.clientWidth>0).map(e=>[e.tagName,String(e.className).slice(0,64),e.clientWidth,e.scrollWidth,getComputedStyle(e).overflowX]).slice(0,18));
 await page.screenshot({path:out+"/quote-full.jpg",fullPage:true,quality:78});
 }
 if(r==="/dashboard"||r==="/admin")await page.waitForFunction(()=>{const el=document.querySelector(".chemical-hero");return el&&getComputedStyle(el).opacity==="1"},null,{timeout:6500});
 const data=await page.evaluate(()=>{
 const root=document.querySelector('main')||document.body;
 const all=sel=>[...root.querySelectorAll(sel)].filter(e=>e.getClientRects().length);
 const bad=all('*').filter(e=>{const b=e.getBoundingClientRect();if(b.right<=innerWidth+2||b.width<1)return false;for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement)if(getComputedStyle(p).overflowX!=='visible')return false;return true});
 return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,h:root.querySelector('h1,h2')?.innerText,text:root.innerText.slice(0,100),bad:bad.slice(0,3).map(e=>e.tagName+'.'+String(e.className).slice(0,80)),tables:all('table').length,forms:all('form').length,buttons:all('button').length,alerts:all('[role=alert]').map(e=>e.innerText.slice(0,80))};
 });row.views.push(data);
 if(process.env.AXE!=='0'){
 await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
 data.axe=await page.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.length,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary.slice(0,200)])]));
 }

 await page.screenshot({path:out+'/'+name+'-'+width+'.jpg',quality:68,timeout:8000,animations:'disabled',style:'nextjs-portal{display:none!important}'});
 }
 row.axe=row.views.at(-1)?.axe;
 }catch(e){row.failure=e.message.slice(0,180)}
 row.errors=[...new Set(errors)].slice(0,10);write(name,row);
 console.log(queue.length,r,row.status,row.views.map(v=>v.overflow),row.failure||row.views[0]?.text?.slice(0,25),row.errors.slice(0,1));
 await page.close();if(r==='/login')await ctx.addCookies([{name:'uh_session',value:'1',url:origin}]);
}
await ctx.close();
}
try{await Promise.all(Array.from({length:process.env.CHECKS?1:process.env.FIXED?2:3},worker))}finally{await browser.close()}
};
