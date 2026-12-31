module.exports=async(db,ids)=>{
const fs=require("fs");
const options=[];
for(const dir of fs.readdirSync("prisma/migrations").filter(s=>/options|directory_dates|contact_dropdowns/.test(s))){
const sql=fs.readFileSync("prisma/migrations/"+dir+"/migration.sql","utf8");
for(const [,group,value,label,pos] of sql.matchAll(/\('([a-zA-Z]+)',\s*'([^']+)',\s*'([^']+)',\s*(\d+)\)/g))options.push({group,value,label,position:+pos});
}
if(options.length)await db.workspaceOption.createMany({data:options,skipDuplicates:true});
const admin=await db.user.findFirstOrThrow({where:{role:"admin"}});
const product=await db.product.create({data:{sku:"TEST-021",name:"Sodium Benzoate",botanicalName:"Test",category:"Preservatives",form:"Powder",price:250,cost:125,description:"Test material",unit:"kg"}});
const contact=await db.customer.findUnique({where:{id:ids.customers}});
const date="2026-12-20",now=new Date(date);
ids.leads=(await db.lead.create({data:{name:"Test lead",email:"lead@example.invalid",phone:"123",city:"Mumbai",initials:"TL",expectedCloseAt:now,ownerId:admin.id}})).id;
ids.orders=(await db.order.create({data:{number:"SO-123",customerId:contact.id,subtotal:500,total:500,tax:0,city:"Mumbai",expectedAt:now}})).id;
await db.orderItem.create({data:{orderId:ids.orders,productId:product.id,name:product.name,sku:product.sku,quantity:2,unitPrice:250}});
ids['inventory/quotes']=(await db.quote.create({data:{id:"fixturequote",number:"Q-001",title:"Test proposal",customer:contact.name,contact:contact.name,issuedOn:date,validUntil:date,currency:"INR",lines:[],showBrand:true,customerId:contact.id,dealId:ids.deals}})).id;
ids['support/cases']=(await db.supportCase.create({data:{subject:"Delivery inquiry",customer:contact.name,contact:contact.name,channel:"email",category:"Delivery",priority:"medium",responseDueAt:now,orderId:ids.orders}})).id;
ids.samples=(await db.sampleRequest.create({data:{requestId:"sampletest",customerId:contact.id,customerName:contact.name,contactPerson:contact.name,productId:product.id,productName:product.name,productSku:product.sku,quantity:"50 g",application:"Test",requestedOn:date,assigneeId:admin.id,assigneeName:admin.name,trialStatus:"Requested",conversionStatus:"Pending",createdBy:admin.id}})).id;
const config=require("../packages/config/src/index.ts"),reports=require("../apps/web/lib/report-navigation.ts");
return Object.entries({reports:[...Object.keys(reports.businessReports),...reports.reportNavigation.map(([key])=>key)],logistics:Object.keys(config.logisticsSections),"inventory/warehouses":Object.keys(config.warehouseSections),inventory:Object.keys(config.inventoryStockSections)}).flatMap(([group,items])=>items.map(key=>"/"+group+"/"+key));
};
