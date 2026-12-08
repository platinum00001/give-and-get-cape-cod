/* Local checks for the board: samples, matching, privacy, and the deed link.
   node scripts/self-check.js
*/
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const failures = [];

function fail(message) {
  failures.push(message);
  console.error("FAIL  " + message);
}

function pass(message) {
  console.log("PASS  " + message);
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(String(key), String(value)); },
    removeItem(key) { data.delete(key); }
  };
}

const context = {
  console,
  URLSearchParams,
  Date,
  Math,
  JSON,
  Promise,
  setInterval,
  clearInterval,
  setTimeout,
  clearTimeout
};
context.window = context;
context.global = context;
context.localStorage = memoryStorage();
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "js", "content-data.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(root, "js", "store.js"), "utf8"), context);

const store = context.GAGStore;

function blob(value) {
  return JSON.stringify(value);
}

function leaks(value, secret) {
  return blob(value).indexOf(secret) !== -1;
}

async function main() {
  const snap = store.getSnapshot();
  const publicText = blob(snap.listings) + blob(snap.mine) + blob(snap.matches);
  if (publicText.indexOf("555-") !== -1 || publicText.indexOf("@") !== -1 || publicText.indexOf("contactValue") !== -1) {
    fail("sample board includes a phone, email, or contact field");
  } else pass("sample cards have no contact details");

  const bike = snap.matches.filter((pair) => pair.offerId === "sample-bike" && pair.requestId === "sample-bike-need" && pair.sameTown);
  if (!bike.length) fail("bike offer and request should match in Barnstable");
  else pass("bike offer matches the bike request");

  const offer = snap.listings.filter((item) => item.id === "sample-bike")[0];
  const href = store.deedHref(offer);
  if (href.indexOf("https://healthandwellnessmaps.com/who-did-you-help/") !== 0 || href.indexOf("deed=gave-items") === -1) {
    fail("deed link should prefill gave-items on Who Did You Help: " + href);
  } else pass("deed link prefills gave-items");

  const clubs = snap.listings.filter((item) => item.id === "sample-clubs")[0];
  const golf = store.deedHref(clubs, "golf-clubs");
  if (golf.indexOf("deed=golf-clubs") === -1) fail("golf clubs can also use the golf-clubs deed");
  else pass("golf-clubs deed link is available");

  const beer = await store.saveListing({
    kind: "offer",
    title: "A case of beer",
    category: "other",
    condition: "good",
    town: "Falmouth, MA",
    free: true,
    contactMethod: "phone",
    contactValue: "(508) 555-0100"
  });
  if (beer.ok) fail("alcohol listing should be refused");
  else pass("alcohol listing refused");

  const phoneTitle = await store.saveListing({
    kind: "offer",
    title: "Call 508-555-0199",
    category: "other",
    condition: "good",
    town: "Falmouth, MA",
    free: true,
    contactMethod: "phone",
    contactValue: "(508) 555-0100"
  });
  if (phoneTitle.ok) fail("a phone number in the title should be refused");
  else pass("phone number in the title refused");

  const posted = await store.saveListing({
    kind: "offer",
    title: "Blue reading lamp",
    category: "electronics",
    condition: "good",
    town: "Falmouth, MA",
    free: true,
    pickup: "Meet at the library parking lot.",
    displayName: "Sam",
    contactMethod: "phone",
    contactValue: "(508) 555-0121"
  });
  if (!posted.ok) fail("a normal offer should save: " + posted.error);
  else pass("normal offer saved");

  const afterPost = store.getSnapshot();
  const card = afterPost.listings.filter((item) => item.id === posted.id)[0];
  if (!card) fail("posted offer missing from the board");
  if (leaks(afterPost.listings, "555-0121") || leaks(afterPost.mine, "555-0121")) {
    fail("posted phone leaked onto a public or mine card");
  } else pass("posted phone stays off the cards");

  const ask = await store.requestContact({
    listingId: posted.id,
    message: "I can pick this up Thursday.",
    name: "Jo",
    contactMethod: "phone",
    contactValue: "(508) 555-0177"
  });
  if (!ask.ok) fail("contact ask should save: " + ask.error);
  const waiting = store.getSnapshot();
  const waitingText = blob(waiting.listings) + blob(waiting.inbox) + blob(waiting.outgoing);
  if (waitingText.indexOf("555-0177") !== -1 || waitingText.indexOf("555-0121") !== -1) {
    fail("a pending ask revealed a phone");
  } else pass("pending ask keeps both numbers private");

  const approved = await store.decideContact({ id: ask.id, action: "approve" });
  if (!approved.ok || approved.status !== "approved") fail("lister should be able to approve");
  const revealed = store.getSnapshot();
  if (leaks(revealed.listings, "555-0177") || leaks(revealed.listings, "555-0121")) {
    fail("approval put a phone back on a public card");
  } else pass("public cards stay redacted after approval");
  if (!leaks(revealed.inbox, "555-0177")) fail("inbox should show the requester number after approval");
  else pass("inbox reveals the requester only after approval");
  if (!leaks(revealed.outgoing, "555-0121")) fail("outgoing should show the lister number after approval");
  else pass("outgoing reveals the lister only after approval");

  const sampleAsk = await store.requestContact({
    listingId: "sample-table",
    message: "Could I pick up the table?",
    name: "Ari",
    contactMethod: "email",
    contactValue: "ari.sample@example.com"
  });
  if (!sampleAsk.ok) fail("sample contact ask should save");
  const before = store.getSnapshot();
  if (leaks(before.listings, "555-0148") || leaks(before.outgoing, "555-0148")) {
    fail("sample lister phone showed up before approval");
  }
  await store.decideContact({ id: sampleAsk.id, action: "approve" });
  const sampleAfter = store.getSnapshot();
  if (leaks(sampleAfter.listings, "555-0148") || leaks(sampleAfter.listings, "ari.sample@example.com")) {
    fail("sample approval leaked onto a card");
  } else if (!leaks(sampleAfter.outgoing, "555-0148")) {
    fail("approved sample ask should reveal the sample contact in the private list");
  } else pass("sample lister approval stays off the cards");

  await store.reportListing("sample-lamp");
  if (store.getSnapshot().listings.some((item) => item.id === "sample-lamp")) fail("report should hide the listing on this device");
  else pass("report hides the listing on this device");

  const ignored = await store.saveListing({ honeypot: "bot", kind: "offer", title: "Ignore me please" });
  if (!ignored.ignored) fail("honeypot should pretend to succeed and store nothing");
  else pass("honeypot stores nothing");

  if (!failures.length) console.log("self-check ok");
  else process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
