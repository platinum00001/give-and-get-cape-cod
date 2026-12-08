(function () {
  "use strict";

  var store = window.GAGStore;
  var content = store.content();
  var strings = content.strings || {};
  var rules = content.config || {};
  var filter = { q: "", kind: "all", category: "", town: "" };
  var pendingPhoto = "";
  var lastContactButton = null;

  function $(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function categoryLabel(id) {
    var found = (content.categories || []).filter(function (item) { return item.id === id; })[0];
    return found ? found.label : id;
  }

  function conditionLabel(id) {
    var found = (content.conditions || []).filter(function (item) { return item.id === id; })[0];
    return found ? found.label : id;
  }

  function townRecord(id) {
    return (content.towns || []).filter(function (item) { return item.id === id; })[0] || null;
  }

  function townLabel(id) {
    var found = townRecord(id);
    return found ? found.label : id;
  }

  function announce(message) {
    var node = $("announce");
    if (!node) return;
    node.textContent = "";
    window.setTimeout(function () { node.textContent = message; }, 30);
  }

  function show(id, message, kind) {
    var node = $(id);
    if (!node) return;
    node.replaceChildren();
    if (!message) {
      node.hidden = true;
      return;
    }
    node.hidden = false;
    node.className = kind || "alert";
    if (typeof message === "string") node.textContent = message;
    else node.append(message);
  }

  function priceLabel(item) {
    if (item.kind === "request") return "I need this";
    if (item.priceCents == null) return "Free";
    return "$" + Math.round(item.priceCents / 100);
  }

  function priceClass(item) {
    if (item.kind === "request") return "pill need";
    if (item.priceCents == null) return "pill free";
    return "pill sale";
  }

  function haystack(item) {
    var town = townRecord(item.town);
    var parts = [item.title, item.pickup, item.displayName, item.town, categoryLabel(item.category), conditionLabel(item.condition), priceLabel(item)];
    if (town) {
      parts.push(town.label);
      (town.aliases || []).forEach(function (alias) { parts.push(alias); });
    }
    if (item.kind === "request") parts.push("request need");
    if (item.kind === "offer") parts.push("offer");
    return parts.join(" ").toLowerCase();
  }

  function passes(item) {
    if (filter.kind !== "all" && item.kind !== filter.kind) return false;
    if (filter.category && item.category !== filter.category) return false;
    if (filter.town && item.town !== filter.town) return false;
    if (filter.q && haystack(item).indexOf(filter.q.toLowerCase()) === -1) return false;
    return true;
  }

  function when(ts) {
    var days = Math.floor((Date.now() - Number(ts || Date.now())) / 86400000);
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    return days + " days ago";
  }

  function statusTag(status) {
    if (status === "fulfilled") return "Found a home";
    if (status === "matched") return "Matched";
    if (status === "removed") return "Taken down";
    return "";
  }

  function fillSelect(select, items, placeholder) {
    select.replaceChildren();
    if (placeholder) select.append(new Option(placeholder, ""));
    items.forEach(function (item) {
      select.append(new Option(item.label, item.id));
    });
  }

  function setPressed(container, attr, value) {
    container.querySelectorAll("[" + attr + "]").forEach(function (button) {
      button.setAttribute("aria-pressed", button.getAttribute(attr) === value ? "true" : "false");
    });
  }

  function syncKindFields() {
    var request = selectedKind() === "request";
    $("price-wrap").hidden = request;
    $("post-submit").textContent = request ? "Post a request" : "Post an offer";
    var current = $("post-condition").value;
    var options = (content.conditions || []).filter(function (item) {
      return request ? item.requests : item.offers;
    });
    fillSelect($("post-condition"), options, "Choose");
    if (options.some(function (item) { return item.id === current; })) $("post-condition").value = current;
    var saleButton = document.querySelector("#price-mode [data-price='sale']");
    var sale = !request && saleButton && saleButton.getAttribute("aria-pressed") === "true";
    $("post-price").hidden = request || !sale;
    var label = $("post-price-label");
    if (label) label.hidden = request || !sale;
  }

  function selectedKind() {
    var pressed = document.querySelector("#post-kind [aria-pressed='true']");
    return pressed ? pressed.getAttribute("data-kind") : "offer";
  }

  function selectedPriceMode() {
    var pressed = document.querySelector("#price-mode [aria-pressed='true']");
    return pressed ? pressed.getAttribute("data-price") : "free";
  }

  function syncUrl() {
    var params = new URLSearchParams();
    if (filter.q) params.set("q", filter.q);
    if (filter.kind && filter.kind !== "all") params.set("type", filter.kind);
    if (filter.category) params.set("category", filter.category);
    if (filter.town) params.set("town", filter.town);
    var query = params.toString();
    var next = (query ? "?" + query : window.location.pathname) + window.location.hash;
    if (window.history && window.history.replaceState) window.history.replaceState(null, "", next);
  }

  function renderFlash(flash) {
    var node = $("flash");
    node.replaceChildren();
    if (!flash || !flash.text) {
      node.hidden = true;
      return;
    }
    node.hidden = false;
    node.className = "success";
    node.append(document.createTextNode(flash.text + " "));
    if (flash.undoId) {
      var undo = el("button", "text-button", "Undo");
      undo.type = "button";
      undo.setAttribute("data-action", "unhide");
      undo.setAttribute("data-id", flash.undoId);
      node.append(undo);
    }
  }

  function renderMatches(pairs, visibleIds) {
    var node = $("matches");
    node.replaceChildren();
    var shown = pairs.filter(function (pair) {
      return visibleIds[pair.offerId] && visibleIds[pair.requestId];
    }).slice(0, 3);
    if (!shown.length) {
      node.hidden = true;
      return;
    }
    node.hidden = false;
    node.append(el("p", "eyebrow", "Might go together"));
    var list = el("div", "match-list");
    shown.forEach(function (pair) {
      var row = el("div", "match-pair");
      var left = el("a", "", pair.offerTitle);
      left.href = "#listing-" + pair.offerId;
      var mid = el("span", "meta", pair.sameTown ? "same town" : "same kind of thing");
      var right = el("a", "", pair.requestTitle);
      right.href = "#listing-" + pair.requestId;
      row.append(left, mid, right);
      list.append(row);
    });
    node.append(list);
  }

  function renderCard(item, matches) {
    var card = el("article", "listing kind-" + item.kind);
    card.id = "listing-" + item.id;
    card.setAttribute("data-public-card", "true");
    card.setAttribute("data-kind", item.kind);
    card.setAttribute("data-id", item.id);

    var pills = el("div", "pills");
    pills.append(el("span", priceClass(item), priceLabel(item)));
    pills.append(el("span", "pill", categoryLabel(item.category)));
    if (item.sample) pills.append(el("span", "tag sample", "Sample"));
    var status = statusTag(item.status);
    if (status) pills.append(el("span", "tag ok", status));
    card.append(pills);

    card.append(el("h3", "", item.title));
    var meta = el("p", "meta", conditionLabel(item.condition) + " · " + townLabel(item.town) + " · " + when(item.createdAt));
    card.append(meta);
    if (item.displayName) card.append(el("p", "fine", "Posted by " + item.displayName));
    if (item.pickup) card.append(el("p", "", item.pickup));

    if (item.photoData) {
      var img = el("img", "photo");
      img.src = item.photoData;
      img.alt = item.photoAlt || item.title;
      card.append(img);
    } else {
      var hold = el("div", "placeholder", categoryLabel(item.category));
      hold.setAttribute("aria-hidden", "true");
      card.append(hold);
    }

    var pair = matches.filter(function (itemPair) {
      return itemPair.offerId === item.id || itemPair.requestId === item.id;
    })[0];
    if (pair && item.status === "open") {
      var otherId = pair.offerId === item.id ? pair.requestId : pair.offerId;
      var otherTitle = pair.offerId === item.id ? pair.requestTitle : pair.offerTitle;
      var line = el("p", "fine");
      line.append(document.createTextNode("Might match: "));
      var link = el("a", "", otherTitle);
      link.href = "#listing-" + otherId;
      line.append(link);
      card.append(line);
    }

    if (/golf/i.test(item.title)) {
      var clubs = el("p", "fine");
      clubs.append(document.createTextNode("Donated clubs can go through "));
      var clubsLink = el("a", "", "Clubs for Love");
      clubsLink.href = rules.clubsUrl || "https://clubsforlove.com/";
      clubsLink.rel = "noopener noreferrer";
      clubsLink.target = "_blank";
      clubs.append(clubsLink, document.createTextNode("."));
      card.append(clubs);
    }

    var actions = el("div", "row-actions");
    if (item.status !== "removed") {
      var ask = el("button", "button", "Ask to contact");
      ask.type = "button";
      ask.setAttribute("data-action", "contact");
      ask.setAttribute("data-id", item.id);
      actions.append(ask);
    }
    var deed = el("a", "button secondary", "Log this as a deed");
    deed.href = store.deedHref(item);
    deed.target = "_blank";
    deed.rel = "noopener noreferrer";
    actions.append(deed);
    if (/golf/i.test(item.title)) {
      var golf = el("a", "text-button", "Or count it as golf clubs");
      golf.href = store.deedHref(item, rules.golfDeedType || "golf-clubs");
      golf.target = "_blank";
      golf.rel = "noopener noreferrer";
      actions.append(golf);
    }
    var report = el("button", "text-button", "Report");
    report.type = "button";
    report.setAttribute("data-action", "report");
    report.setAttribute("data-id", item.id);
    actions.append(report);
    if (item.ownerLocal && item.status !== "removed") {
      var done = el("button", "button secondary", item.kind === "request" ? "Mark as filled" : "Mark as given");
      done.type = "button";
      done.setAttribute("data-action", "fulfill");
      done.setAttribute("data-id", item.id);
      actions.append(done);
      var down = el("button", "text-button", "Take down");
      down.type = "button";
      down.setAttribute("data-action", "remove");
      down.setAttribute("data-id", item.id);
      actions.append(down);
    }
    card.append(actions);
    if (item.demoInbox) {
      card.append(el("p", "fine", "Sample lister: an ask about this one can be approved on this device, below."));
    }
    return card;
  }

  function renderListings(listings, matches) {
    var visible = listings.filter(passes);
    var node = $("listings");
    node.replaceChildren();
    var ids = {};
    visible.forEach(function (item) { ids[item.id] = true; });
    renderMatches(matches, ids);
    var count = $("result-count");
    var noun = visible.length === 1 ? "listing" : "listings";
    count.textContent = visible.length + " " + noun;
    if (!visible.length) {
      node.append(el("p", "callout", strings.emptyBoard || "Nothing on the board matches."));
      return;
    }
    visible.forEach(function (item) { node.append(renderCard(item, matches)); });
  }

  function renderPrivate(snap) {
    var mine = $("mine-listings");
    mine.replaceChildren();
    if (!snap.mine.length) {
      mine.append(el("p", "fine", "Listings you post on this device show up here."));
    }
    snap.mine.forEach(function (item) {
      var row = el("div", "private-item");
      row.append(el("h3", "", item.title));
      var bits = priceLabel(item) + " · " + townLabel(item.town);
      if (item.contactOnFile) bits += " · a private contact is saved";
      row.append(el("p", "meta", bits));
      var status = statusTag(item.status);
      if (status) row.append(el("p", "fine", status));
      mine.append(row);
    });

    var inbox = $("inbox");
    inbox.replaceChildren();
    if (!snap.inbox.length) {
      inbox.append(el("p", "fine", "When someone asks about a listing you posted, it shows up here. The oak side table sample can be approved on this device."));
    }
    snap.inbox.forEach(function (item) { inbox.append(renderAsk(item, true)); });

    var outgoing = $("outgoing");
    outgoing.replaceChildren();
    if (!snap.outgoing.length) {
      outgoing.append(el("p", "fine", "Asks you send show up here. A phone or email appears only after the lister approves."));
    }
    snap.outgoing.forEach(function (item) { outgoing.append(renderAsk(item, false)); });
  }

  function renderAsk(item, incoming) {
    var row = el("article", "private-item");
    row.setAttribute("data-private", incoming ? "inbox" : "outgoing");
    row.append(el("h3", "", item.listingTitle));
    var who = incoming ? (item.requesterName || "A neighbor") + " asked" : "You asked";
    if (item.demo) who += " · sample lister";
    row.append(el("p", "meta", who + " · " + (item.status || "pending")));
    if (item.message) row.append(el("p", "", item.message));
    if (item.revealed) row.append(el("p", "success", "Shared after approval: " + item.revealed));
    else row.append(el("p", "fine", strings.contactWaiting || "Waiting for approval. No contact is on the public card."));
    if (incoming && item.status === "pending") {
      var actions = el("div", "row-actions");
      var yes = el("button", "button", "Approve");
      yes.type = "button";
      yes.setAttribute("data-action", "approve");
      yes.setAttribute("data-id", item.id);
      var no = el("button", "button secondary", "Decline");
      no.type = "button";
      no.setAttribute("data-action", "decline");
      no.setAttribute("data-id", item.id);
      actions.append(yes, no);
      row.append(actions);
    }
    return row;
  }

  function render(snap) {
    var banner = $("board-banner");
    if (banner) banner.textContent = snap.banner || "";
    renderFlash(snap.flash);
    renderListings(snap.listings, snap.matches);
    renderPrivate(snap);
  }

  function openContact(id, button) {
    var snap = store.getSnapshot();
    var item = snap.listings.concat(snap.mine).filter(function (listing) { return listing.id === id; })[0];
    if (!item) return;
    lastContactButton = button || null;
    $("contact-listing-id").value = id;
    $("contact-heading-title").textContent = item.title;
    show("contact-error", "");
    show("contact-success", "");
    $("contact-form").hidden = false;
    var dialog = $("contact-dialog");
    if (dialog.showModal) dialog.showModal();
    else dialog.hidden = false;
    $("contact-message").focus();
  }

  function closeContact() {
    var dialog = $("contact-dialog");
    if (dialog.close) dialog.close();
    else dialog.hidden = true;
    if (lastContactButton && lastContactButton.focus) lastContactButton.focus();
  }

  function fromTarget(event, selector) {
    var node = event.target;
    if (!node) return null;
    if (node.nodeType !== 1) node = node.parentElement;
    if (!node || !node.closest) return null;
    return node.closest(selector);
  }

  function onAction(event) {
    var button = fromTarget(event, "[data-action]");
    if (!button) return;
    var action = button.getAttribute("data-action");
    var id = button.getAttribute("data-id");
    if (action === "contact") openContact(id, button);
    if (action === "report") {
      store.reportListing(id).then(function () { announce("Listing reported and hidden on this device."); });
    }
    if (action === "unhide") store.unhideListing(id);
    if (action === "fulfill") store.setStatus({ id: id, status: "fulfilled" });
    if (action === "remove") store.setStatus({ id: id, status: "removed" });
    if (action === "approve" || action === "decline") {
      store.decideContact({ id: id, action: action }).then(function (result) {
        if (!result.ok) show("flash", result.error, "alert");
        else announce(action === "approve" ? "Contact approved in the private list." : "Ask declined.");
      });
    }
  }

  function readFiltersFromUrl() {
    var params = new URLSearchParams(window.location.search);
    filter.q = params.get("q") || "";
    var type = params.get("type");
    filter.kind = type === "offer" || type === "request" ? type : "all";
    var category = params.get("category") || "";
    filter.category = (content.categories || []).some(function (item) { return item.id === category; }) ? category : "";
    var town = params.get("town") || "";
    filter.town = (content.towns || []).some(function (item) { return item.id === town; }) ? town : "";
  }

  function applyFilterControls() {
    $("q").value = filter.q;
    $("filter-category").value = filter.category;
    $("filter-town").value = filter.town;
    setPressed($("kind-filters"), "data-kind", filter.kind);
  }

  function bind() {
    $("listings").addEventListener("click", onAction);
    $("flash").addEventListener("click", onAction);
    $("inbox").addEventListener("click", onAction);
    $("mine-listings").addEventListener("click", onAction);

    $("q").addEventListener("input", function (event) {
      filter.q = event.target.value.trim();
      syncUrl();
      render(store.getSnapshot());
      announce($("result-count").textContent);
    });
    $("kind-filters").addEventListener("click", function (event) {
      var button = fromTarget(event, "[data-kind]");
      if (!button) return;
      filter.kind = button.getAttribute("data-kind");
      setPressed($("kind-filters"), "data-kind", filter.kind);
      syncUrl();
      render(store.getSnapshot());
      announce($("result-count").textContent);
    });
    $("filter-category").addEventListener("change", function (event) {
      filter.category = event.target.value;
      syncUrl();
      render(store.getSnapshot());
    });
    $("filter-town").addEventListener("change", function (event) {
      filter.town = event.target.value;
      syncUrl();
      render(store.getSnapshot());
    });

    $("post-kind").addEventListener("click", function (event) {
      var button = fromTarget(event, "[data-kind]");
      if (!button) return;
      setPressed($("post-kind"), "data-kind", button.getAttribute("data-kind"));
      syncKindFields();
    });
    $("price-mode").addEventListener("click", function (event) {
      var button = fromTarget(event, "[data-price]");
      if (!button) return;
      setPressed($("price-mode"), "data-price", button.getAttribute("data-price"));
      syncKindFields();
    });

    $("post-photo").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      pendingPhoto = "";
      $("photo-preview").hidden = true;
      show("post-error", "");
      if (!file) return;
      shrinkPhoto(file).then(function (result) {
        if (result.error) {
          show("post-error", result.error, "alert");
          event.target.value = "";
          return;
        }
        pendingPhoto = result.data;
        $("photo-preview").src = result.data;
        $("photo-preview").alt = "Preview of the photo you chose";
        $("photo-preview").hidden = false;
      });
    });

    $("post-form").addEventListener("submit", function (event) {
      event.preventDefault();
      show("post-error", "");
      show("post-success", "");
      var button = $("post-submit");
      button.disabled = true;
      store.saveListing({
        honeypot: $("post-hp").value,
        kind: selectedKind(),
        title: $("post-title").value,
        category: $("post-category").value,
        condition: $("post-condition").value,
        town: $("post-town").value,
        free: selectedKind() === "request" || selectedPriceMode() !== "sale",
        priceDollars: $("post-price").value,
        pickup: $("post-pickup").value,
        displayName: $("post-name").value,
        contactMethod: $("post-method").value,
        contactValue: $("post-contact").value,
        photoData: pendingPhoto
      }).then(function (result) {
        button.disabled = false;
        if (result.ignored) return;
        if (!result.ok) {
          show("post-error", result.error, "alert");
          $("post-error").focus();
          return;
        }
        $("post-form").reset();
        pendingPhoto = "";
        $("photo-preview").hidden = true;
        setPressed($("post-kind"), "data-kind", "offer");
        setPressed($("price-mode"), "data-price", "free");
        syncKindFields();
        var snap = store.getSnapshot();
        if (snap.preferences.town) $("post-town").value = snap.preferences.town;
        show("post-success", "Posted. It’s on the board. Your phone or email is not on the card.", "success");
        announce("Listing posted.");
        var card = document.getElementById("listing-" + result.id);
        if (card && card.scrollIntoView) card.scrollIntoView({ block: "center" });
      });
    });

    $("contact-form").addEventListener("submit", function (event) {
      event.preventDefault();
      show("contact-error", "");
      show("contact-success", "");
      var button = $("contact-submit");
      button.disabled = true;
      store.requestContact({
        honeypot: $("contact-hp").value,
        listingId: $("contact-listing-id").value,
        message: $("contact-message").value,
        name: $("contact-name").value,
        contactMethod: $("contact-method").value,
        contactValue: $("contact-value").value
      }).then(function (result) {
        button.disabled = false;
        if (result.ignored) return;
        if (!result.ok) {
          show("contact-error", result.error, "alert");
          return;
        }
        $("contact-message").value = "";
        $("contact-name").value = "";
        $("contact-value").value = "";
        var text = result.duplicate
          ? "You already asked about this. It’s still waiting for approval, and the card still has no phone or email."
          : (strings.contactSaved || "Your ask was saved.");
        show("contact-success", text, "success");
        announce("Contact ask saved. No phone or email is on the card.");
      });
    });
    $("contact-cancel").addEventListener("click", closeContact);
    $("contact-dialog").addEventListener("close", function () { lastContactButton = lastContactButton; });

    $("theme-select").addEventListener("change", function (event) {
      var theme = event.target.value;
      document.documentElement.setAttribute("data-theme", theme);
      try { localStorage.setItem("gag.theme", theme); } catch (error) { /* ignore */ }
    });
    $("reset-demo").addEventListener("click", function () {
      var ok = window.confirm("Clear listings and messages saved in this browser?");
      if (ok) store.reset();
    });
  }

  function shrinkPhoto(file) {
    return new Promise(function (resolve) {
      if (!file || !/^image\//.test(file.type)) {
        resolve({ error: "Choose an image." });
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        resolve({ error: "That photo is too large." });
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () { resolve({ error: "That photo could not be read." }); };
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var max = 900;
          var scale = Math.min(1, max / Math.max(img.width, img.height));
          var canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          var ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fffdf8";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve({ data: canvas.toDataURL("image/jpeg", 0.72) });
        };
        img.onerror = function () { resolve({ error: "That photo could not be read." }); };
        img.src = String(reader.result || "");
      };
      reader.readAsDataURL(file);
    });
  }

  function init() {
    fillSelect($("filter-category"), content.categories || [], "All categories");
    fillSelect($("filter-town"), content.towns || [], "All towns");
    fillSelect($("post-category"), content.categories || [], "Choose");
    fillSelect($("post-town"), content.towns || [], "Choose");
    syncKindFields();
    readFiltersFromUrl();
    applyFilterControls();
    var theme = document.documentElement.getAttribute("data-theme") || "rtr";
    $("theme-select").value = theme;
    bind();
    store.subscribe(render);
    store.init().then(function (snap) {
      if (snap.preferences && snap.preferences.town) $("post-town").value = snap.preferences.town;
      if (snap.preferences && snap.preferences.displayName) $("post-name").value = snap.preferences.displayName;
      render(snap);
      if (window.location.hash) {
        var target = document.getElementById(window.location.hash.slice(1));
        if (target && target.scrollIntoView) target.scrollIntoView();
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
