const assert=require("node:assert/strict");
module.exports=async(ctx,origin)=>{
const p=await ctx.newPage();
await p.setViewportSize({width:390,height:844});
await p.goto(origin+"/customers",{waitUntil:"domcontentloaded"});
const nav=p.locator(".app-mobile-nav");
await nav.waitFor();
for(const name of ["Deals","Sales Orders","Home","Customers"]){
 const link=nav.getByRole("link",{name});
 await p.waitForTimeout(900);
 console.log(name,await link.evaluate(a=>{let b=a.getBoundingClientRect();return document.elementsFromPoint(b.x+b.width/2,b.y+b.height/2).slice(0,4).map(e=>e.tagName+":"+String(e.className).slice(0,35))}));
 await link.click({timeout:4500});await nav.locator('a[aria-current="page"]').filter({hasText:name}).waitFor({timeout:10000});
}
console.log("Footer navigation passed");
};
