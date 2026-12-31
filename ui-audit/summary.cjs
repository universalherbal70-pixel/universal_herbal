const fs=require("fs"),dir="./ui-audit/"+(process.argv[2]||"before");
const a=fs.readdirSync(dir).filter(f=>f.startsWith("_")&&f.endsWith(".json")).map(f=>JSON.parse(fs.readFileSync(dir+"/"+f)));
const counts={};for(const row of a){for(const [id,n,ex] of row.axe||[]){counts[id]=(counts[id]||0)+n}if(row.failure||row.errors.length||row.views.some(v=>v.overflow||v.bad.length||v.alerts.length))console.log(row.r,row.failure?.slice(0,40)||"",row.views.map(v=>v.overflow),row.views.at(-1)?.bad[0]||"",row.errors.slice(0,1),row.views.at(-1)?.alerts.slice(0,1))}
console.log(a.length,counts)
