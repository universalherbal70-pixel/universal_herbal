const fs=require('fs'),d='./ui-audit/'+(process.argv[2]||'verified')+'/';
const seen=new Map();let n=0;
for(const f of fs.readdirSync(d).filter(s=>s.startsWith('_')&&s.endsWith('json'))){
const x=JSON.parse(fs.readFileSync(d+f));n++;
if(x.failure||x.errors.length||x.status!==200)console.log(f,x.failure?.slice(0,25),x.status,x.errors.slice(0,1));
for(const v of x.views)for(const [id,count,ex]of v.axe||[])for(const [sel,reason]of ex){const key=id+' '+sel[0].slice(0,64);if(!seen.has(key))seen.set(key,{route:x.r,w:v.width,color:reason.split('color: ')[1]?.slice(0,7),n:0});seen.get(key).n++}
}
console.log('routes',n);
for(const [key,v]of seen)console.log(v.n,v.route,v.w,key,v.color||'');
