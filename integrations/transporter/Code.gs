// Install in the Google Form's own Apps Script project. Run setup once as the owner.
function setupWithHistory() {
  setup();
  PropertiesService.getScriptProperties().setProperty('start', String(Date.now() - 30 * 86400000));
}

function setup() {
  const form = FormApp.getActiveForm();
  if (!form || !form.getPublishedUrl().includes('1FAIpQLSfsCYRknwgb5PHrdgLQR5aOMsrXGj7Dq99nR8EqJp--0s7lOQ')) {
    throw new Error('Open Apps Script from the transporter receipt form.');
  }
  const settings = PropertiesService.getScriptProperties();
  settings.setProperties({
    formId: form.getId(),
    start: settings.getProperty('start') || String(Date.now()),
    key: settings.getProperty('key') || Utilities.getUuid() + Utilities.getUuid()
  });
}

function doPost(e) {
  const json = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
  const denied = () => json({ error: 'Unauthorized' });
  const settings = PropertiesService.getScriptProperties().getProperties();
  if (!settings.key || !e || !e.postData || e.postData.contents.length > 1024) return denied();
  const {payload, signature} = JSON.parse(e.postData.contents);
  if (typeof payload !== 'string' || typeof signature !== 'string') return denied();
  const expected = Utilities.base64Encode(Utilities.computeHmacSha256Signature(payload, settings.key));
  if (signature.length !== expected.length) return denied();
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  if (mismatch) return denied();
  const {now, after, nonce} = JSON.parse(payload);
  if (!Number.isFinite(now) || Math.abs(Date.now() - now) > 90000 || !Number.isFinite(after)) return denied();
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get(nonce)) return denied();
    cache.put(nonce, 'used', 200);
  } finally { lock.releaseLock(); }
  const form = FormApp.openById(settings.formId);
  if (after === -1) {
    form.getResponses(new Date());
    return json({ ready: true });
  }
  const responses = form.getResponses(new Date(Math.max(Number(settings.start), after)));
  return json({ receipts: responses.map(response => ({
    id: response.getId(),
    submittedAt: response.getTimestamp().toISOString(),
    answers: response.getItemResponses().map(answer => {
      const item = answer.getItem();
      const value = answer.getResponse();
      const upload = String(item.getType()) === 'FILE_UPLOAD';
      return {
        question: item.getTitle(),
        value: upload ? '' : Array.isArray(value) ? value.join(', ') : String(value || ''),
        files: upload ? [].concat(value).filter(Boolean) : []
      };
    })
  })) });
}
