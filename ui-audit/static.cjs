const ts=require('typescript'),fs=require('fs');
const inventory=[];
for(const root of ['apps/web/app','apps/web/components','apps/web/lib']){
for(const file of fs.readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.tsx'))){
const path=root+'/'+file.replaceAll(String.fromCharCode(92),'/');
const src=ts.createSourceFile(path,fs.readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const result={path,jsx:{},issues:[]};
function walk(node){
 if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
 const tag=node.tagName.getText(src);
 result.jsx[tag]=(result.jsx[tag]||0)+1;
 const attrs=node.attributes.properties.map(a=>a.name?.getText(src));
 const has=(...keys)=>keys.some(k=>attrs.includes(k));
 function flag(message){result.issues.push([src.getLineAndCharacterOfPosition(node.getStart(src)).line+1,message])}
 if(tag==='img'&&!has('alt'))flag('Missing img alt');
 if(['div','span','li'].includes(tag)&&has('onClick')&&!has('onKeyDown','role'))flag('Check pointer-only handler or backdrop');
 if(tag==='button'&&!has('aria-label','aria-labelledby','title')&&ts.isJsxSelfClosingElement(node))flag('Check button name');
 if(['input','textarea','select'].includes(tag)&&!has('aria-label','aria-labelledby','id','title')&&!node.getText(src).includes('type="hidden"')){
 let p=node.parent;while(p&&!ts.isSourceFile(p)&&!(ts.isJsxElement(p)&&['label','Field'].includes(p.openingElement.tagName.getText(src))))p=p.parent;
 if(!p||ts.isSourceFile(p))flag('Check field label');
 }
 }
 ts.forEachChild(node,walk);
}
walk(src);inventory.push(result)
}}
fs.writeFileSync('ui-audit/components.json',JSON.stringify(inventory,null,2));
console.log(inventory.length,inventory.flatMap(x=>x.issues).length);
for(const row of inventory.filter(x=>x.issues.length))console.log(row.path.split('/').at(-1),row.issues.map(x=>x[0]).join(','));
