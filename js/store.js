/* Data access for Give & Get Cape Cod.
   The page should call window.GAGStore only.

   Public cards never include a phone number or email address.
   Those stay on this device until the lister approves an ask.
   When js/config.js has a URL and anon key, shared writes go through
   gag RPC functions (never a direct table insert) and reads use
   gag.listings_public. Empty config uses this browser and the samples. */
(function (global) {
  "use strict";

  var STORAGE_KEY = "gag.board.v1";
  var DEVICE_KEY = "gag.device";
  var SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js";

  var SAMPLE_PRIVATE = {
    "sample-table": { method: "phone", value: "(508) 555-0148" },
    "sample-bike": { method: "email", value: "bike.sample@example.com" },
    "sample-bike-need": { method: "phone", value: "(508) 555-0104" },
    "sample-books": { method: "email", value: "books.sample@example.com" },
    "sample-books-need": { method: "phone", value: "(508) 555-0160" },
    "sample-clubs": { method: "phone", value: "(508) 555-0133" },
    "sample-coats": { method: "email", value: "coats.sample@example.com" },
    "sample-pan": { method: "phone", value: "(508) 555-0177" },
    "sample-pans-need": { method: "phone", value: "(508) 555-0199" },
    "sample-tools": { method: "email", value: "tools.sample@example.com" },
    "sample-lamp": { method: "phone", value: "(508) 555-0112" }
  };

  var memory = null;
  var memoryFlash = null;
  var client = null;
  var mode = "local";
  var live = "off";
  var remoteRows = null;
  var remoteError = "";
  var bootPromise = Promise.resolve();
  var listeners = [];
  var pollTimer = 0;

  function content() {
    return global.GAG_CONTENT || {};
  }

  function rules() {
    return content().config || {};
  }

  function strings() {
    return content().strings || {};
  }

  function cfg() {
    var raw = global.GAG_CONFIG || {};
    return {
      url: String(raw.SUPABASE_URL || "").trim(),
      anonKey: String(raw.SUPABASE_ANON_KEY || "").trim()
    };
  }

  function hasRemoteConfig() {
    var c = cfg();
    return !!(c.url && c.anonKey);
  }

  function emit() {
    var snap = getSnapshot();
    listeners.slice().forEach(function (fn) { fn(snap); });
  }

  function uid() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (ch) {
      var r = Math.random() * 16 | 0;
      var v = ch === "x" ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function deviceToken() {
    try {
      var existing = global.localStorage.getItem(DEVICE_KEY);
      if (existing && existing.length >= 20) return existing;
      var created = uid() + uid();
      global.localStorage.setItem(DEVICE_KEY, created);
      return created;
    } catch (error) {
      return uid() + uid();
    }
  }

  function todayIso() {
    var date = new Date();
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  }

  function trim(value) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  }

  function piiProblem(value) {
    var text = String(value || "");
    if (!text) return "";
    if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) return "email";
    if (/https?:\/\//i.test(text) || /\bwww\./i.test(text) || /javascript:|data:/i.test(text)) return "link";
    if (/\d(?:[\s().-]*\d){6,}/.test(text)) return "phone";
    if (/\d{1,6}\s+\S+(?:\s+\S+){0,3}\s+(street|st|avenue|ave|road|rd|drive|dr|lane|ln|boulevard|blvd|court|ct)\b/i.test(text)) return "address";
    if (/\bP\.?\s*O\.?\s*Box\b/i.test(text)) return "address";
    return "";
  }

  function wordHit(text, term) {
    if (term.indexOf(" ") >= 0) return text.toLowerCase().indexOf(term.toLowerCase()) >= 0;
    var pattern = new RegExp("\\b" + term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
    return pattern.test(text);
  }

  function prohibitedHit(value) {
    var text = String(value || "");
    var groups = (content().prohibited && content().prohibited.groups) || [];
    for (var i = 0; i < groups.length; i += 1) {
      var terms = groups[i].terms || [];
      for (var j = 0; j < terms.length; j += 1) {
        if (wordHit(text, terms[j])) return groups[i].label || "that";
      }
    }
    return "";
  }

  function isBlocked(value) {
    var text = String(value || "");
    var terms = (content().profanity && content().profanity.terms) || [];
    return terms.some(function (term) { return wordHit(text, term); });
  }

  function isShouting(value) {
    var letters = String(value || "").replace(/[^A-Za-z]/g, "");
    if (letters.length < 12) return false;
    var upper = letters.replace(/[^A-Z]/g, "").length;
    return upper / letters.length >= 0.8;
  }

  function categoryOk(id) {
    return (content().categories || []).some(function (item) { return item.id === id; });
  }

  function townOk(id) {
    return (content().towns || []).some(function (item) { return item.id === id; });
  }

  function conditionOk(kind, id) {
    var found = (content().conditions || []).filter(function (item) { return item.id === id; })[0];
    if (!found) return false;
    return kind === "request" ? !!found.requests : !!found.offers;
  }

  function validContact(method, value) {
    var v = trim(value);
    if (method === "phone") {
      var digits = v.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 15) return "";
      return v.slice(0, 40);
    }
    if (method === "email") {
      if (v.length > 80 || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(v)) return "";
      return v;
    }
    return "";
  }

  function contactCopiedInto(text, method, value) {
    if (!value) return false;
    if (method === "email") return text.toLowerCase().indexOf(value.toLowerCase()) >= 0;
    var digits = value.replace(/\D/g, "");
    return digits.length >= 10 && text.replace(/\D/g, "").indexOf(digits) >= 0;
  }

  function safePhoto(src) {
    if (typeof src !== "string") return "";
    if (!/^data:image\/(jpeg|png|webp|gif);base64,/.test(src)) return "";
    if (src.length > 450000) return "";
    return src;
  }

  function emptyState() {
    return {
      listings: [],
      contacts: [],
      hidden: {},
      reports: {},
      queue: [],
      preferences: { town: rules().defaultTown || "Falmouth, MA", displayName: "" }
    };
  }

  function loadState() {
    if (memory) return memory;
    memory = emptyState();
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return memory;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return memory;
      ["listings", "contacts", "queue"].forEach(function (key) {
        if (!Array.isArray(parsed[key])) parsed[key] = [];
      });
      parsed.hidden = parsed.hidden && typeof parsed.hidden === "object" ? parsed.hidden : {};
      parsed.reports = parsed.reports && typeof parsed.reports === "object" ? parsed.reports : {};
      parsed.preferences = parsed.preferences || emptyState().preferences;
      memory = parsed;
    } catch (error) {
      memory = emptyState();
    }
    return memory;
  }

  function saveState() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(loadState()));
    } catch (error) {
      memoryFlash = { text: "This browser couldn’t store that. A smaller photo, or clearing old listings, can help." };
    }
  }

  function sampleListings() {
    var now = Date.now();
    return (content().samples || []).map(function (row) {
      return {
        id: row.id,
        kind: row.kind === "request" ? "request" : "offer",
        title: row.title,
        category: row.category,
        condition: row.condition,
        town: row.town,
        priceCents: row.kind === "offer" ? (row.priceCents == null ? null : Number(row.priceCents)) : null,
        pickup: row.pickup || "",
        displayName: row.displayName || "A neighbor",
        status: "open",
        sample: true,
        demoInbox: !!row.demoInbox,
        ownerLocal: false,
        createdAt: now - (Number(row.daysAgo) || 0) * 86400000,
        deedKey: row.deedKey || ""
      };
    });
  }

  function toPublic(listing) {
    var photo = safePhoto(listing.photoData);
    return {
      id: listing.id,
      kind: listing.kind,
      title: listing.title,
      category: listing.category,
      condition: listing.condition,
      town: listing.town,
      priceCents: listing.kind === "offer" && listing.priceCents != null ? Number(listing.priceCents) : null,
      pickup: listing.pickup || "",
      photoData: photo,
      photoAlt: listing.photoAlt || "",
      displayName: listing.displayName || "A neighbor",
      status: listing.status || "open",
      sample: !!listing.sample,
      demoInbox: !!listing.demoInbox && !listing.ownerLocal,
      ownerLocal: !!listing.ownerLocal,
      contactOnFile: !!(listing.ownerLocal && listing.contactMethod && listing.contactValue),
      createdAt: listing.createdAt || Date.now(),
      deedKey: listing.deedKey || ""
    };
  }

  function allListings() {
    var state = loadState();
    var mine = state.listings.filter(function (item) { return item && item.id; });
    if (remoteRows) {
      var localIds = {};
      mine.forEach(function (item) { localIds[item.id] = true; });
      var remote = remoteRows.filter(function (item) { return !localIds[item.id]; });
      return remote.concat(mine);
    }
    return sampleListings().concat(mine);
  }

  function findAny(id) {
    var state = loadState();
    var owned = state.listings.filter(function (item) { return item.id === id; })[0];
    if (owned) return owned;
    return sampleListings().filter(function (item) { return item.id === id; })[0] || null;
  }

  function rank(status) {
    if (status === "open" || status === "matched") return 0;
    if (status === "fulfilled") return 1;
    return 2;
  }

  function boardListings() {
    var state = loadState();
    return allListings().filter(function (item) {
      if (!item || !item.id) return false;
      if (item.status === "removed") return false;
      if (state.hidden[item.id]) return false;
      return true;
    }).map(toPublic).sort(function (a, b) {
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
      return b.createdAt - a.createdAt;
    });
  }

  function findMatches(listings) {
    var open = listings.filter(function (item) { return item.status === "open"; });
    var pairs = [];
    open.forEach(function (offer) {
      if (offer.kind !== "offer") return;
      open.forEach(function (request) {
        if (request.kind !== "request") return;
        if (offer.category !== request.category) return;
        pairs.push({
          offerId: offer.id,
          requestId: request.id,
          category: offer.category,
          sameTown: offer.town === request.town,
          offerTitle: offer.title,
          requestTitle: request.title,
          offerTown: offer.town,
          requestTown: request.town
        });
      });
    });
    pairs.sort(function (a, b) { return Number(b.sameTown) - Number(a.sameTown); });
    return pairs;
  }

  function inboxFor(listingsById) {
    return loadState().contacts.filter(function (item) {
      var listing = listingsById[item.listingId];
      return listing && (listing.ownerLocal || listing.demoInbox);
    }).map(function (item) {
      var listing = listingsById[item.listingId];
      var view = {
        id: item.id,
        listingId: item.listingId,
        listingTitle: listing.title,
        message: item.message,
        requesterName: item.requesterName || "A neighbor",
        status: item.status,
        createdAt: item.createdAt,
        demo: !!listing.demoInbox && !listing.ownerLocal
      };
      if (item.status === "approved" && item.requesterValue) {
        view.revealed = (item.requesterMethod === "email" ? "Email" : "Phone") + ": " + item.requesterValue;
      }
      return view;
    }).sort(function (a, b) { return b.createdAt - a.createdAt; });
  }

  function outgoingFor(listingsById) {
    return loadState().contacts.map(function (item) {
      var listing = listingsById[item.listingId];
      var view = {
        id: item.id,
        listingId: item.listingId,
        listingTitle: listing ? listing.title : "A listing",
        message: item.message,
        status: item.status,
        createdAt: item.createdAt
      };
      if (item.status === "approved" && item.listerRevealed && item.listerRevealed.value) {
        view.revealed = (item.listerRevealed.method === "email" ? "Email" : "Phone") + ": " + item.listerRevealed.value;
      }
      return view;
    }).sort(function (a, b) { return b.createdAt - a.createdAt; });
  }

  function banner() {
    if (mode === "loading") return strings().loadingBanner || "Loading the board…";
    if (mode === "error") return remoteError || strings().syncBanner || "The shared board didn’t load.";
    if (mode === "remote") return strings().remoteBanner || "";
    return strings().sampleBanner || "";
  }

  function getSnapshot() {
    var state = loadState();
    var listings = boardListings();
    var byId = {};
    allListings().forEach(function (item) { byId[item.id] = item; });
    return {
      mode: mode,
      live: live,
      banner: banner(),
      flash: memoryFlash,
      listings: listings,
      matches: findMatches(listings).slice(0, 12),
      mine: state.listings.map(toPublic).sort(function (a, b) { return b.createdAt - a.createdAt; }),
      inbox: inboxFor(byId),
      outgoing: outgoingFor(byId),
      preferences: {
        town: state.preferences.town || rules().defaultTown || "Falmouth, MA",
        displayName: state.preferences.displayName || ""
      }
    };
  }

  function publicProblem(text) {
    if (piiProblem(text)) return strings().pii || "Leave contact details out of the description.";
    if (prohibitedHit(text)) return strings().prohibited || "That can’t be listed here.";
    if (isBlocked(text)) return "Please keep the wording kind. This is a family board.";
    if (isShouting(text)) return "Please don’t post in all caps.";
    return "";
  }

  function validateListing(input) {
    var kind = input.kind === "request" ? "request" : input.kind === "offer" ? "offer" : "";
    var title = trim(input.title);
    var category = trim(input.category);
    var condition = trim(input.condition);
    var town = trim(input.town);
    var pickup = trim(input.pickup);
    var displayName = trim(input.displayName) || "A neighbor";
    var photoAlt = trim(input.photoAlt || title).slice(0, 80);
    if (!kind) return { ok: false, error: "Choose an offer or a request." };
    if (title.length < 3 || title.length > 80) return { ok: false, error: "Add a title, from 3 to 80 characters." };
    if (!categoryOk(category)) return { ok: false, error: "Choose a category." };
    if (!conditionOk(kind, condition)) return { ok: false, error: "Choose a condition." };
    if (!townOk(town)) return { ok: false, error: "Choose a Cape Cod town." };
    if (pickup.length > 280) return { ok: false, error: "Please keep the pickup note to 280 characters." };
    if (displayName.length > 40) return { ok: false, error: "Please keep the name to 40 characters." };
    var problem = publicProblem([title, pickup, displayName, photoAlt].join("\n"));
    if (problem) return { ok: false, error: problem };
    var method = input.contactMethod === "email" ? "email" : "phone";
    var contact = validContact(method, input.contactValue);
    if (!contact) {
      return { ok: false, error: method === "email"
        ? "Add an email for the private contact. It stays off the board."
        : "Add a phone number for the private contact. It stays off the board." };
    }
    if (contactCopiedInto([title, pickup, displayName].join(" "), method, contact)) {
      return { ok: false, error: strings().pii || "Leave the phone or email out of the description." };
    }
    var priceCents = null;
    if (kind === "offer" && !input.free) {
      var dollars = Number(input.priceDollars);
      var max = Number(rules().maxPriceDollars) || 5000;
      if (!Number.isFinite(dollars) || Math.round(dollars) !== dollars || dollars < 1 || dollars > max) {
        return { ok: false, error: "Enter a whole-dollar price from $1 to $" + max + ", or choose Free." };
      }
      priceCents = dollars * 100;
    }
    var photo = safePhoto(input.photoData);
    if (input.photoData && !photo) return { ok: false, error: "That photo needs to be a smaller image." };
    return {
      ok: true,
      value: {
        kind: kind,
        title: title,
        category: category,
        condition: condition,
        town: town,
        priceCents: priceCents,
        pickup: pickup,
        photoData: photo,
        photoAlt: photo ? photoAlt : "",
        displayName: displayName,
        contactMethod: method,
        contactValue: contact
      }
    };
  }

  function todayCount(list) {
    var day = todayIso();
    return list.filter(function (item) { return item && item.loggedOn === day; }).length;
  }

  function remember(town, displayName) {
    var state = loadState();
    if (townOk(town)) state.preferences.town = town;
    if (displayName && displayName !== "A neighbor") state.preferences.displayName = displayName;
  }

  function listingArgs(value, key) {
    return {
      p_idempotency_key: key,
      p_device_token: deviceToken(),
      p_honeypot: "",
      p_kind: value.kind,
      p_title: value.title,
      p_category: value.category,
      p_condition: value.condition,
      p_town: value.town,
      p_price_cents: value.priceCents,
      p_pickup: value.pickup,
      p_photo_alt: value.photoAlt || null,
      p_display_name: value.displayName,
      p_contact_method: value.contactMethod,
      p_contact_value: value.contactValue
    };
  }

  function db() {
    return client.schema("gag");
  }

  function callRpc(name, args) {
    return db().rpc(name, args).then(function (result) {
      if (result.error) {
        var failed = new Error(result.error.message || "rpc");
        failed.payload = result.error;
        throw failed;
      }
      return result.data || { ok: false, error: "Empty response." };
    });
  }

  function enqueue(kind, args) {
    var state = loadState();
    state.queue.push({ kind: kind, args: args, at: Date.now() });
    saveState();
  }

  function flushQueue() {
    var state = loadState();
    if (!client || mode !== "remote" || !state.queue.length) return Promise.resolve();
    var pending = state.queue.slice();
    state.queue = [];
    saveState();
    var chain = Promise.resolve();
    pending.forEach(function (item) {
      chain = chain.then(function () {
        return callRpc(item.kind, item.args).catch(function () {
          loadState().queue.push(item);
          saveState();
        });
      });
    });
    return chain;
  }

  function saveListing(input) {
    if (trim(input && input.honeypot)) return Promise.resolve({ ok: true, ignored: true });
    var checked = validateListing(input || {});
    if (!checked.ok) return Promise.resolve(checked);
    var state = loadState();
    var cap = Number(rules().listingsPerDevicePerDay) || 8;
    if (todayCount(state.listings) >= cap) {
      return Promise.resolve({ ok: false, error: "That’s enough new listings from this device for today." });
    }
    var key = uid();
    var value = checked.value;
    var record = {
      id: key,
      kind: value.kind,
      title: value.title,
      category: value.category,
      condition: value.condition,
      town: value.town,
      priceCents: value.priceCents,
      pickup: value.pickup,
      photoData: value.photoData,
      photoAlt: value.photoAlt,
      displayName: value.displayName,
      contactMethod: value.contactMethod,
      contactValue: value.contactValue,
      status: "open",
      sample: false,
      ownerLocal: true,
      demoInbox: false,
      createdAt: Date.now(),
      loggedOn: todayIso(),
      deedKey: uid()
    };
    function finish(remoteFlag) {
      var current = loadState();
      if (!current.listings.some(function (item) { return item.id === key; })) current.listings.push(record);
      remember(value.town, value.displayName);
      saveState();
      memoryFlash = { text: "Posted on this device. Your phone or email is not on the card." };
      emit();
      var matches = findMatches(boardListings()).filter(function (pair) {
        return pair.offerId === key || pair.requestId === key;
      });
      return { ok: true, id: key, remote: remoteFlag, matches: matches };
    }
    var args = listingArgs(value, key);
    return Promise.resolve(bootPromise).then(function () {
      if (mode !== "remote" || !client) {
        if (mode === "error" && client) enqueue("submit_listing", args);
        return finish(mode === "error" ? "queued" : "skipped");
      }
      return callRpc("submit_listing", args).then(function (data) {
        if (data && data.ignored) return { ok: true, ignored: true };
        if (data && data.ok === false) return { ok: false, error: data.error || "Not saved." };
        if (data && data.id) record.id = data.id;
        return finish("saved");
      }).catch(function () {
        enqueue("submit_listing", args);
        return finish("queued");
      });
    });
  }

  function requestContact(input) {
    if (trim(input && input.honeypot)) return Promise.resolve({ ok: true, ignored: true });
    var listing = findAny(trim(input && input.listingId));
    if (!listing || listing.status === "removed") return Promise.resolve({ ok: false, error: "That listing is not on the board." });
    var message = trim(input.message);
    var name = trim(input.name) || "A neighbor";
    var method = input.contactMethod === "email" ? "email" : "phone";
    var contact = validContact(method, input.contactValue);
    if (message.length < 2 || message.length > 280) return Promise.resolve({ ok: false, error: "Add a short note, up to 280 characters." });
    if (name.length > 40) return Promise.resolve({ ok: false, error: "Please keep your name to 40 characters." });
    var problem = publicProblem([message, name].join("\n"));
    if (problem) return Promise.resolve({ ok: false, error: problem });
    if (!contact) {
      return Promise.resolve({ ok: false, error: "Add the phone or email they may use after they approve. It is not shown on the card." });
    }
    if (contactCopiedInto(message + " " + name, method, contact)) {
      return Promise.resolve({ ok: false, error: "Put your phone or email in the contact field only, not in the note." });
    }
    var state = loadState();
    var cap = Number(rules().contactsPerDevicePerDay) || 12;
    if (todayCount(state.contacts) >= cap) {
      return Promise.resolve({ ok: false, error: "That’s enough contact asks from this device for today." });
    }
    var existing = state.contacts.filter(function (item) {
      return item.listingId === listing.id && item.status === "pending";
    })[0];
    if (existing) return Promise.resolve({ ok: true, duplicate: true, id: existing.id, status: "pending" });
    var key = uid();
    var record = {
      id: key,
      listingId: listing.id,
      message: message,
      requesterName: name,
      requesterMethod: method,
      requesterValue: contact,
      status: "pending",
      createdAt: Date.now(),
      loggedOn: todayIso(),
      listerRevealed: null
    };
    function finish(remoteFlag) {
      var current = loadState();
      if (!current.contacts.some(function (item) { return item.id === key; })) current.contacts.push(record);
      saveState();
      emit();
      return { ok: true, id: key, status: "pending", remote: remoteFlag };
    }
    var args = {
      p_idempotency_key: key,
      p_device_token: deviceToken(),
      p_honeypot: "",
      p_listing_id: listing.id,
      p_message: message,
      p_name: name,
      p_contact_method: method,
      p_contact_value: contact
    };
    return Promise.resolve(bootPromise).then(function () {
      if (mode !== "remote" || !client || listing.sample) return finish("skipped");
      return callRpc("request_contact", args).then(function (data) {
        if (data && data.ok === false) return { ok: false, error: data.error || "Not sent." };
        if (data && data.id) record.id = data.id;
        return finish("saved");
      }).catch(function () {
        enqueue("request_contact", args);
        return finish("queued");
      });
    });
  }

  function listerContactFor(listing) {
    if (!listing) return null;
    if (listing.ownerLocal && listing.contactValue) {
      return { method: listing.contactMethod, value: listing.contactValue };
    }
    return SAMPLE_PRIVATE[listing.id] || null;
  }

  function decideContact(input) {
    if (trim(input && input.honeypot)) return Promise.resolve({ ok: true, ignored: true });
    var action = input && input.action === "decline" ? "decline" : input && input.action === "approve" ? "approve" : "";
    if (!action) return Promise.resolve({ ok: false, error: "Choose approve or decline." });
    var state = loadState();
    var record = state.contacts.filter(function (item) { return item.id === input.id; })[0];
    if (!record) return Promise.resolve({ ok: false, error: "That ask is not on this device." });
    var listing = findAny(record.listingId);
    if (!listing || (!listing.ownerLocal && !listing.demoInbox)) {
      return Promise.resolve({ ok: false, error: "Only the person who posted this can approve." });
    }
    if (record.status !== "pending") return Promise.resolve({ ok: true, status: record.status, id: record.id });
    record.status = action === "approve" ? "approved" : "declined";
    if (record.status === "approved") record.listerRevealed = listerContactFor(listing);
    saveState();
    memoryFlash = {
      text: record.status === "approved"
        ? "Approved. The contact is only in the private list below, not on the card."
        : "Declined. No contact was shared."
    };
    emit();
    if (mode === "remote" && client && listing.ownerLocal) {
      var args = {
        p_idempotency_key: uid(),
        p_device_token: deviceToken(),
        p_honeypot: "",
        p_request_id: record.id,
        p_action: action
      };
      callRpc("decide_contact", args).catch(function () { enqueue("decide_contact", args); });
    }
    return Promise.resolve({ ok: true, id: record.id, status: record.status });
  }

  function reportListing(id) {
    var listing = findAny(id);
    if (!listing) return Promise.resolve({ ok: false, error: "That listing is not on the board." });
    var state = loadState();
    state.reports[id] = true;
    state.hidden[id] = true;
    saveState();
    memoryFlash = {
      text: "Reported and hidden on this device. When the shared board is connected, 3 reports from different devices hide it for everyone until an admin looks.",
      undoId: id
    };
    emit();
    if (mode === "remote" && client && !listing.sample) {
      callRpc("report_listing", {
        p_listing_id: id,
        p_device_token: deviceToken(),
        p_honeypot: ""
      }).catch(function () { /* a local hide still stands */ });
    }
    return Promise.resolve({ ok: true, id: id });
  }

  function unhideListing(id) {
    var state = loadState();
    delete state.hidden[id];
    saveState();
    memoryFlash = null;
    emit();
    return Promise.resolve({ ok: true });
  }

  function setStatus(input) {
    var status = input && input.status;
    if (["open", "matched", "fulfilled", "removed"].indexOf(status) === -1) {
      return Promise.resolve({ ok: false, error: "That status isn’t available." });
    }
    var state = loadState();
    var listing = state.listings.filter(function (item) { return item.id === input.id; })[0];
    if (!listing || !listing.ownerLocal) return Promise.resolve({ ok: false, error: "You can update listings saved on this device." });
    listing.status = status;
    if (status === "matched" && input.matchedId) listing.matchedId = input.matchedId;
    saveState();
    memoryFlash = { text: status === "removed" ? "Taken down on this device." : "Updated on this device." };
    emit();
    if (mode === "remote" && client) {
      var args = {
        p_idempotency_key: uid(),
        p_device_token: deviceToken(),
        p_honeypot: "",
        p_listing_id: listing.id,
        p_status: status,
        p_matched_id: input.matchedId || null
      };
      callRpc("set_listing_status", args).catch(function () { enqueue("set_listing_status", args); });
    }
    return Promise.resolve({ ok: true, id: listing.id, status: status });
  }

  function deedHref(listing, type) {
    var base = String(rules().wdyhDeedUrl || "https://healthandwellnessmaps.com/who-did-you-help/");
    var parts = base.split("?");
    var root = parts[0];
    if (root.slice(-1) !== "/") root += "/";
    var params = new URLSearchParams();
    params.set("deed", type || rules().deedType || "gave-items");
    params.set("town", (listing && listing.town) || rules().defaultTown || "Falmouth, MA");
    if (listing && listing.deedKey) params.set("key", listing.deedKey);
    return root + "?" + params.toString();
  }

  function reset() {
    memory = emptyState();
    memoryFlash = null;
    remoteRows = null;
    try {
      global.localStorage.removeItem(STORAGE_KEY);
      global.localStorage.removeItem(DEVICE_KEY);
    } catch (error) { /* private mode */ }
    emit();
  }

  function mapRemote(row) {
    return {
      id: row.id,
      kind: row.kind,
      title: row.title,
      category: row.category,
      condition: row.condition,
      town: row.town,
      priceCents: row.price_cents == null ? null : Number(row.price_cents),
      pickup: row.pickup_notes || "",
      photoAlt: row.photo_alt || "",
      displayName: row.display_name || "A neighbor",
      status: row.status || "open",
      sample: false,
      ownerLocal: false,
      demoInbox: false,
      createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
      deedKey: ""
    };
  }

  function pullRemote() {
    return db().from("listings_public").select("id,created_at,kind,title,category,condition,town,price_cents,pickup_notes,photo_alt,display_name,status").order("created_at", { ascending: false }).limit(80).then(function (result) {
      if (result.error) throw result.error;
      remoteRows = (result.data || []).map(mapRemote);
      mode = "remote";
      remoteError = "";
    });
  }

  function loadScript() {
    if (global.supabase && global.supabase.createClient) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var script = global.document.createElement("script");
      script.src = SUPABASE_JS;
      script.async = true;
      script.onload = function () { resolve(); };
      script.onerror = function () { reject(new Error("script")); };
      global.document.head.appendChild(script);
    });
  }

  function init() {
    loadState();
    if (!hasRemoteConfig()) {
      mode = "local";
      live = "off";
      return Promise.resolve(getSnapshot());
    }
    mode = "loading";
    bootPromise = loadScript().then(function () {
      var c = cfg();
      client = global.supabase.createClient(c.url, c.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      return pullRemote();
    }).then(function () {
      live = "polling";
      var seconds = 30;
      pollTimer = global.setInterval(function () {
        pullRemote().then(flushQueue).then(emit).catch(function () { /* keep the last board */ });
      }, seconds * 1000);
      return flushQueue().then(getSnapshot, getSnapshot);
    }).catch(function () {
      mode = "error";
      live = "off";
      remoteRows = null;
      remoteError = strings().syncBanner || "The shared board didn’t load.";
      return getSnapshot();
    });
    return bootPromise;
  }

  global.GAGStore = {
    content: content,
    init: init,
    subscribe: function (fn) { listeners.push(fn); },
    getSnapshot: getSnapshot,
    saveListing: saveListing,
    requestContact: requestContact,
    decideContact: decideContact,
    reportListing: reportListing,
    unhideListing: unhideListing,
    setStatus: setStatus,
    deedHref: deedHref,
    reset: reset
  };
})(typeof window !== "undefined" ? window : global);
