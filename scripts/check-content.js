/* Validate content JSON and keep js/content-data.js in step with it.
   node scripts/check-content.js --write
   node scripts/check-content.js --check
*/
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const contentDir = path.join(root, "content");
const names = fs.readdirSync(contentDir).filter((name) => name.endsWith(".json")).sort();
const bundle = {};

names.forEach((name) => {
  const raw = fs.readFileSync(path.join(contentDir, name), "utf8");
  try {
    bundle[name.replace(/\.json$/, "")] = JSON.parse(raw);
  } catch (error) {
    console.error(name + " is not valid JSON");
    console.error(error.message);
    process.exit(1);
  }
});

function fail(message) {
  console.error(message);
  process.exit(1);
}

const sites = bundle.sites || [];
function site(href) {
  return sites.find((item) => item.href === href);
}
if (!site("https://healthandwellnessmaps.com/")) fail("sites.json must link to Health and Wellness Maps.");
if (!site("https://healthandwellnessmaps.com/who-did-you-help/")) fail("sites.json must link to Who Did You Help.");
if (!site("https://clubsforlove.com/")) fail("sites.json must link to Clubs for Love.");
if (!sites.find((item) => item.here)) fail("sites.json must mark this site.");

const categories = new Set((bundle.categories || []).map((item) => item.id));
const towns = new Set((bundle.towns || []).map((item) => item.id));
const conditions = new Map((bundle.conditions || []).map((item) => [item.id, item]));
["furniture", "clothing", "kids", "kitchen", "tools", "sports", "electronics", "books", "other"].forEach((id) => {
  if (!categories.has(id)) fail("categories.json is missing " + id);
});
if (towns.size < 15) fail("towns.json should list the Cape Cod towns.");
if (![...towns].every((id) => /, MA$/.test(id))) fail("town ids should look like 'Falmouth, MA'.");

const phone = /\d(?:[\s().-]*\d){6,}/;
const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
(bundle.samples || []).forEach((sample) => {
  const blob = [sample.title, sample.pickup, sample.displayName, sample.town].join("\n");
  if (phone.test(blob) || email.test(blob)) fail("Sample " + sample.id + " has a phone or email in public text.");
  if (!categories.has(sample.category)) fail("Sample " + sample.id + " has an unknown category.");
  if (!towns.has(sample.town)) fail("Sample " + sample.id + " has an unknown town.");
  const condition = conditions.get(sample.condition);
  if (!condition) fail("Sample " + sample.id + " has an unknown condition.");
  if (sample.kind === "offer" && !condition.offers) fail("Sample " + sample.id + " uses a request-only condition.");
  if (sample.kind === "request" && sample.priceCents != null) fail("Requests should not have a price.");
  if (!/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.test(sample.deedKey || "")) {
    fail("Sample " + sample.id + " needs a deedKey UUID.");
  }
});

const offerBike = (bundle.samples || []).find((item) => item.id === "sample-bike");
const needBike = (bundle.samples || []).find((item) => item.id === "sample-bike-need");
if (!offerBike || !needBike || offerBike.category !== needBike.category || offerBike.town !== needBike.town) {
  fail("Samples should include a same-town bike offer and request so matching is visible.");
}

const groups = (bundle.prohibited && bundle.prohibited.groups) || [];
["weapons", "drugs", "alcohol", "medications", "recalled", "animals"].forEach((id) => {
  if (!groups.find((group) => group.id === id)) fail("prohibited.json is missing " + id);
});
const alcohol = groups.find((group) => group.id === "alcohol");
["alcohol", "beer", "wine", "liquor"].forEach((term) => {
  if (!alcohol || alcohol.terms.indexOf(term) === -1) fail("Alcohol terms must include " + term);
});

if (!bundle.config || bundle.config.deedType !== "gave-items") fail("config.json deedType must be gave-items.");
if (!bundle.config || bundle.config.golfDeedType !== "golf-clubs") fail("config.json should keep the golf-clubs deed type.");
if (!/who-did-you-help\/$/.test(bundle.config.wdyhDeedUrl || "")) fail("config.json must point deeds at Who Did You Help.");

const themes = JSON.parse(fs.readFileSync(path.join(root, "theme", "themes.json"), "utf8"));
const tokens = fs.readFileSync(path.join(root, "theme", "tokens.css"), "utf8");
if (themes.default !== "rtr" || !themes.themes.rtr || themes.themes.rtr.moss !== "#2f5c40") {
  fail("themes.json default palette must be rtr moss #2f5c40.");
}
Object.keys(themes.themes).forEach((id) => {
  if (!tokens.includes('[data-theme="' + id + '"]') && id !== "rtr") fail("tokens.css is missing theme " + id);
});

const schemaPath = path.join(root, "supabase", "schema.sql");
if (!fs.existsSync(schemaPath)) fail("supabase/schema.sql is missing.");
const schema = fs.readFileSync(schemaPath, "utf8");
if (/facebook/i.test(schema)) fail("schema.sql must not include Facebook posting.");
if (schema.includes("public.gag_")) fail("schema.sql must use the gag schema, not public.gag_* tables.");
if (!/create schema if not exists gag/.test(schema)) fail("schema.sql must create schema gag.");
if (!/security definer/i.test(schema)) fail("schema.sql writes must be security definer.");
if (!/set search_path/i.test(schema)) fail("schema.sql functions must set search_path.");
if (!/enable row level security/i.test(schema)) fail("schema.sql must enable row level security.");
if (!/force row level security/i.test(schema)) fail("schema.sql must force row level security.");
const view = (schema.split("create view gag.listings_public")[1] || "").split(";")[0];
if (!view) fail("schema.sql needs gag.listings_public.");
if (/contact_value|contact_method|owner_hash|requester_value/.test(view)) {
  fail("listings_public must not expose contact fields.");
}
["submit_listing", "request_contact", "decide_contact", "report_listing", "my_inbox", "my_outgoing"].forEach((name) => {
  if (!schema.includes("function gag." + name)) fail("schema.sql is missing gag." + name);
});
(bundle.profanity.terms || []).forEach((term) => {
  if (!schema.includes("'" + term + "'")) fail("schema.sql is missing blocked term: " + term);
});
groups.forEach((group) => {
  (group.terms || []).forEach((term) => {
    if (!schema.includes("'" + term + "'")) fail("schema.sql is missing prohibited term: " + term);
  });
});
(bundle.categories || []).forEach((item) => {
  if (!schema.includes("'" + item.id + "'")) fail("schema.sql is missing category " + item.id);
});
(bundle.towns || []).forEach((item) => {
  if (!schema.includes("'" + item.id + "'")) fail("schema.sql is missing town " + item.id);
});

const configJs = fs.readFileSync(path.join(root, "js", "config.js"), "utf8");
// Either empty (sample board) or the public project URL plus a publishable key.
const urlOk = /SUPABASE_URL:\s*"(|https:\/\/[a-z0-9]+\.supabase\.co)"/.test(configJs);
const keyOk = /SUPABASE_ANON_KEY:\s*"(|sb_publishable_[A-Za-z0-9_-]+)"/.test(configJs);
if (!urlOk || !keyOk) {
  fail("js/config.js must be empty or hold only the project URL and a sb_publishable_ key.");
}
if (/sb_secret_|eyJ[A-Za-z0-9_-]{10,}\./.test(configJs)) fail("js/config.js must not hold a secret or JWT key.");
if (/service_role/i.test(configJs)) fail("js/config.js must not mention a service-role key value.");

const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
[
  "https://healthandwellnessmaps.com/",
  "https://healthandwellnessmaps.com/who-did-you-help/",
  "https://clubsforlove.com/"
].forEach((href) => {
  if (!index.includes(href)) fail("index.html is missing " + href);
});
["privacy.html", "terms.html", "data-deletion.html"].forEach((file) => {
  if (!fs.existsSync(path.join(root, file))) fail("Missing " + file);
  if (!index.includes(file)) fail("index.html should link to " + file);
});
if (fs.existsSync(path.join(root, "CNAME"))) fail("Do not add a CNAME.");
const app = fs.readFileSync(path.join(root, "js", "app.js"), "utf8");
if (!app.includes("Log this as a deed")) fail("app.js should label the deed link 'Log this as a deed'.");
if (/innerHTML/.test(app) || /innerHTML/.test(fs.readFileSync(path.join(root, "js", "store.js"), "utf8"))) {
  fail("Do not build listings with innerHTML.");
}

const text = "/* Generated from content/*.json. Do not edit by hand.\n   Refresh with: node scripts/check-content.js --write */\nwindow.GAG_CONTENT = " + JSON.stringify(bundle, null, 2) + ";\n";
const out = path.join(root, "js", "content-data.js");

if (process.argv.includes("--check")) {
  const current = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
  if (current !== text) {
    fail("js/content-data.js does not match content/*.json. Run: node scripts/check-content.js --write");
  }
  console.log("content ok (" + names.length + " files)");
} else {
  fs.writeFileSync(out, text);
  console.log("wrote " + out);
}
