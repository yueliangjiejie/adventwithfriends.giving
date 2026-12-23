const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const storage = new Map();
const events = [];
const context = {
  document: { addEventListener() {} },
  window: { addEventListener() {}, siteEvents: { track(name, props) { events.push({name, props}); } } },
  localStorage: {
    getItem: key => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  },
};
vm.runInNewContext(fs.readFileSync('public/paid-shop.js', 'utf8'), context);
for (const name of ['checkout_start','checkout_start','checkout_success','checkout_success']) {
  context.reportCheckoutEvent(name, 'fixture-order', 'wrap_gold', {environment: 'prod'});
}
assert.deepEqual(events.map(e => e.name), ['checkout_start','checkout_start','checkout_success']);
assert(!JSON.stringify(events).includes('fixture-order'));
for (const file of ['public/gift.js', 'public/checkout.js']) {
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /checkout_cancel/, 'Pending payment is not evidence of cancellation');
}
console.log('PASS: retries count twice, confirmed success counts once, and no order ID reaches analytics.');
