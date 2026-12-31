const fs=require("fs"), path=require("path");
const source="apps/api/test/projects.integration.cjs";
const tmp="apps/api/test/chemflow-audit-runner-"+process.pid+".cjs";
const code=fs.readFileSync(source,"utf8").replace('require("./projects.browser.cjs")','require("../../../ui-audit/browser.cjs")').replace("base, token: salesToken, other, call","base, token, salesToken, other, db, call");
fs.writeFileSync(tmp,code,{flag:"wx"});
try {
const result=require("child_process").spawnSync(process.execPath,[tmp],{stdio:"inherit",env:{...process.env,PROJECT_BROWSER:"1"}});
if(result.error) throw result.error;
process.exitCode=result.status??1;
}finally{fs.unlinkSync(tmp)}
