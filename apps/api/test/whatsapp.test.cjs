const test = require("node:test");
const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const { WhatsAppController, sendGreeting } = require("../dist/whatsapp.controller");
const env = { WHATSAPP_VERIFY_TOKEN: "verify", WHATSAPP_APP_SECRET: "secret",
  WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_ACCESS_TOKEN: "test" };
const config = { get: key => env[key] };

test("verify, authenticate, filter and reply to WhatsApp greetings", async t => {
  const jobs = new Map();
  const webhook = new WhatsAppController(config, { enqueueGreeting: (id, data) => jobs.set(id, data) });
  const query = {"hub.mode":"subscribe","hub.verify_token":"verify","hub.challenge":"234"};
  assert.equal(webhook.verify(query), "234");
  assert.throws(() => webhook.verify({...query, "hub.verify_token":"wrong"}));
  const metadata = {phone_number_id:"123", display_phone_number:"+91 7575897170"};
  const msg = {id:"wamid.1", type:"text", from:"15550102030", text:{body:" Hi! "}};
  function request(value) {
    const body = {object:"whatsapp_business_account",entry:[{changes:[{field:"messages",value}]}]};
    const rawBody = Buffer.from(JSON.stringify(body));
    const signature = "sha256=" + createHmac("sha256","secret").update(rawBody).digest("hex");
    return {body,rawBody,get:()=>signature};
  }
  const valid = request({metadata,messages:[msg]});
  await assert.rejects(webhook.receive({...valid,rawBody:Buffer.from("tampered")}), /Forbidden/);
  await webhook.receive(request({metadata,statuses:[{}]}));
  await webhook.receive(request({metadata:{...metadata,display_phone_number:"999"},messages:[msg]}));
  await webhook.receive(request({metadata,messages:[{...msg,text:{body:"price"}}]}));
  assert.equal(jobs.size,0);
  await webhook.receive(valid);
  await webhook.receive(valid);
  assert.equal(jobs.size,1);
  const mock = t.mock.method(global,"fetch", async () => ({ok:true}));
  await sendGreeting([...jobs.values()][0],config);
  const [url,options] = mock.mock.calls[0].arguments;
  assert.equal(url,"https://graph.facebook.com/v23.0/123/messages");
  assert.equal(JSON.parse(options.body).to,msg.from);
  assert.match(JSON.parse(options.body).text.body,/Universal Herbal/);
});
