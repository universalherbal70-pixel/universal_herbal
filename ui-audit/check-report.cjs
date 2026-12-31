const {chromium}=require("playwright-core"),fs=require("fs"),assert=require("assert/strict");
(async()=>{
const paths=require("./verified/inventory.json").paths;
for(const r of paths)for(const dir of ["before","verified"])for(const w of [390,768,1440]){
const name=r.replaceAll("/","_").replaceAll(/[^a-z0-9_-]/gi,"");
assert(fs.statSync(__dirname+"/"+dir+"/"+name+"-"+w+".jpg").size>2000,r);
}
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.LOCALAPPDATA+"/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe"});
try{
const page=await browser.newPage();
const errors=[];page.on("pageerror",e=>errors.push(e.message));
await page.goto(require("url").pathToFileURL(__dirname+"/report.html").href);
assert.equal(await page.locator("#route option").count(),paths.length);
for(const width of [390,768,1440]){
await page.setViewportSize({width,height:900});
await page.selectOption("#width",String(width));await page.click("#next");
await page.waitForFunction(()=>["before","after"].every(id=>document.getElementById(id).naturalWidth>0));
assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}
assert.deepEqual(errors,[]);console.log("Report verified",paths.length*6,"images");
}finally{await browser.close()}
})();
