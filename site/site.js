// Mitech Electric Gates: menu, visit counting (PostHog EU, no cookies, with opt-out) and the quote form.
(function () {
  // Menu on phones
  var btn = document.querySelector(".menu-btn"), nav = document.getElementById("site-nav");
  if (btn && nav) btn.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.textContent = open ? "Close" : "Menu";
  });

  // Visit counting. Only runs when a PostHog key is set in site.json. No cookies: a random id is kept for this tab
  // only (sessionStorage), so someone who opens three pages counts as one visit, not three.
  var keyMeta = document.querySelector('meta[name="ph-key"]');
  var OPT = "mitech-no-count", SEEN = "mitech-count-note-seen";
  var optedOut = false; try { optedOut = localStorage.getItem(OPT) === "1"; } catch (e) {}
  if (keyMeta && keyMeta.content && !optedOut && navigator.doNotTrack !== "1") {
    var s = document.createElement("script");
    s.src = "https://eu-assets.i.posthog.com/static/array.js"; s.async = true;
    s.onload = function () {
      if (!window.posthog) return;
      window.posthog.init(keyMeta.content, { api_host: "https://eu.i.posthog.com", persistence: "sessionStorage",
        autocapture: false, capture_pageview: true, disable_session_recording: true });
    };
    document.head.appendChild(s);
    var note = document.getElementById("count-note"), seen = false;
    try { seen = localStorage.getItem(SEEN) === "1"; } catch (e) {}
    if (note && !seen) {
      note.hidden = false;
      // a slim strip at the top of the page, so it never covers the headline or the quote button
      if (!document.body.classList.contains("lp")) document.body.insertBefore(note, document.body.firstChild);
      note.addEventListener("click", function (ev) {
        var t = ev.target;
        if (t.hasAttribute("data-optout")) { try { localStorage.setItem(OPT, "1"); } catch (e) {} if (window.posthog) window.posthog.opt_out_capturing(); }
        if (t.hasAttribute("data-optout") || t.hasAttribute("data-close")) { try { localStorage.setItem(SEEN, "1"); } catch (e) {} note.hidden = true; }
      });
    }
  }

  // Picture taps (Bob, 26 Dec 2026: "Picture taps"). Counts which picture was tapped and on which page, as
  // "Picture tapped" in PostHog. Buttons and links are not counted, unless the picture itself is the link.
  document.addEventListener("click", function (ev) {
    if (!window.posthog || !window.posthog.__loaded) return; // counter off, not loaded yet, or "Don't count me"
    var t = ev.target; if (!t.closest || !t.closest("main") || t.closest(".brands")) return;
    var tile = t.closest(".gt,.vs-item,.fb-flip,.ba"), pic = null;
    if (ev.clientX || ev.clientY) pic = document.elementsFromPoint(ev.clientX, ev.clientY).filter(function (x) { return x.tagName === "IMG" && x.closest("main"); })[0];
    if (tile && !(pic && tile.contains(pic))) pic = tile.querySelector("img"); // the words on a picture tile, or the keyboard
    if (!pic) return;
    var press = t.closest("a,button,input,select,textarea,label,summary");
    if (press && !press.contains(pic) && !press.classList.contains("ba-range")) return; // a button lying over a picture
    var words = function (el) { return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; };
    var ba = pic.closest(".ba-item"), film = pic.closest(".vs-item"), slot = pic.closest(".hp-slot"), fig = pic.closest(".quiz-photo"), name;
    var chips = function (box) { return box ? Array.prototype.map.call(box.querySelectorAll(".n,.chips span"), words).join(", ") : ""; };
    if (ba) name = "Before and after: " + words(ba.querySelector("h3"));
    else if (film) name = "Video: " + words(film.querySelector(".vs-title"));
    else if (slot) name = chips(slot.querySelector(".hp-cap"));
    else if (fig) name = chips(fig.querySelector(".capb"));
    var file = (pic.getAttribute("src") || "").split("?")[0];
    window.posthog.capture("Picture tapped", { picture: name || pic.alt || file, picture_file: file, page: location.pathname },
      { send_instantly: true, transport: "sendBeacon" }); // sent at once, as the tap may open another page
  }, true);

  // Social taps (Bob, 26 Dec 2026: "Socials on the website"). Counts taps through to Mitech's own YouTube,
  // Instagram, Facebook and TikTok, as "Social tapped" in PostHog. Review links are not counted.
  document.addEventListener("click", function (ev) {
    if (!window.posthog || !window.posthog.__loaded) return;
    var a = ev.target.closest && ev.target.closest("a[href]"); if (!a) return;
    var icon = Array.prototype.filter.call(document.querySelectorAll(".foot-soc-a"), function (x) { return x.href === a.href; })[0];
    if (!icon) return;
    var place = a.closest(".topbar") ? "top of page" : a.closest(".foot") ? "bottom of page" : a.closest(".follow") ? "Follow us, by the videos" : "link in the text";
    window.posthog.capture("Social tapped", { social: (icon.getAttribute("aria-label") || icon.href).replace("Mitech on ", ""), place: place, page: location.pathname },
      { send_instantly: true, transport: "sendBeacon" }); // sent at once, as the tap leaves the site
  }, true);

  // WhatsApp and phone taps (Bob, 26 Dec 2026: "Make it so"), as "Contact tapped" in PostHog. Counts the tap only:
  // it can't tell whether they went on to ring or send a message.
  document.addEventListener("click", function (ev) {
    if (!window.posthog || !window.posthog.__loaded) return;
    var a = ev.target.closest && ev.target.closest('a[href^="tel:"],a[href*="//wa.me/"]'); if (!a) return;
    var place = a.closest(".wa-float") ? "floating button" : a.closest(".topbar,.masthead") ? "top of page" : a.closest(".foot") ? "bottom of page" : "in the page";
    window.posthog.capture("Contact tapped", { way: /^tel:/.test(a.getAttribute("href")) ? "Phone" : "WhatsApp", place: place, page: location.pathname },
      { send_instantly: true, transport: "sendBeacon" });
  }, true);

  // Quote button taps on the adverts page, as "Quote button tapped" in PostHog. Sent quotes are counted apart, as "quote_sent".
  document.addEventListener("click", function (ev) {
    if (!window.posthog || !window.posthog.__loaded) return;
    var a = ev.target.closest && ev.target.closest('a[href="#lp-quote"]'); if (!a) return;
    window.posthog.capture("Quote button tapped", { place: a.closest(".lp-hero") ? "first screen" : "further down", page: location.pathname });
  }, true);

  // Where this visit started (first page, and the site that sent them), kept for this tab only, so a quote
  // request can say whether it came from Google, a map, an AI tool or an advert. No cookie, nothing shared.
  var first = { landing: location.pathname + location.search, ref: "" };
  try {
    var r = document.referrer ? new URL(document.referrer).hostname : "";
    first.ref = r && r !== location.hostname ? r : "";
    var kept = JSON.parse(sessionStorage.getItem("mt-first") || "null");
    if (kept) first = kept; else sessionStorage.setItem("mt-first", JSON.stringify(first));
  } catch (e) {}


  // Meta pixel (Bob, 22 Dec 2026). Nothing loads and nothing goes to Meta until the visitor presses Accept.
  // The choice is kept in this browser; "Cookie settings" in the footer reopens it.
  var pxMeta = document.querySelector('meta[name="fb-pixel"]'), CONSENT = "mitech-cookies";
  function pixelOn() {
    if (window.fbq || !pxMeta) return;
    var q = window.fbq = function () { q.callMethod ? q.callMethod.apply(q, arguments) : q.queue.push(arguments); };
    if (!window._fbq) window._fbq = q;
    q.push = q; q.loaded = true; q.version = "2.0"; q.queue = [];
    var t = document.createElement("script"); t.async = true; t.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(t);
    window.fbq("init", pxMeta.content);
    window.fbq("track", "PageView");
  }
  if (pxMeta) {
    var box = document.getElementById("consent"), choice = null;
    try { choice = localStorage.getItem(CONSENT); } catch (e) {}
    if (choice === "yes") pixelOn(); else if (choice !== "no" && box) {
      box.hidden = false;
      var cn = document.getElementById("count-note");
      if (cn && !cn.hidden) box.appendChild(cn); // one bar, not two boxes
    }
    document.addEventListener("click", function (ev) {
      var t = ev.target.closest ? ev.target.closest("[data-consent],[data-consent-open]") : null;
      if (!t) return;
      if (t.hasAttribute("data-consent-open")) { if (box) { box.hidden = false; window.scrollTo(0, 0); } return; }
      var yes = t.getAttribute("data-consent") === "yes", was = null;
      try { was = localStorage.getItem(CONSENT); localStorage.setItem(CONSENT, yes ? "yes" : "no"); } catch (e) {}
      if (box) box.hidden = true;
      if (yes) pixelOn();
      else if (was === "yes") { // changed their mind: clear Meta's cookies and reload without the pixel
        ["_fbp", "_fbc"].forEach(function (c) { document.cookie = c + "=; Max-Age=0; path=/; domain=" + location.hostname.replace(/^www\./, "."); document.cookie = c + "=; Max-Age=0; path=/"; });
        location.reload();
      }
    });
  }

  // Quote forms (the full one on /contact, and the short one at the top of the home page)
  Array.prototype.forEach.call(document.querySelectorAll("form.quote-form"), setup);

  function setup(form) {
  var started = Date.now(), photos = [];
  var fileInput = form.querySelector('input[type="file"]'), thumbs = form.querySelector(".thumbs");
  var msg = form.querySelector(".form-msg"), send = form.querySelector('button[type="submit"]'), label = send.textContent;
  var val = function (n) { var el = form.elements[n]; return el ? el.value : ""; };

  function say(text, ok) { msg.hidden = false; msg.textContent = text; msg.className = "form-msg " + (ok ? "ok" : "err"); msg.focus(); }

  function shrink(file) { // make each photo a small JPEG (longest side 1400px) so it sends fast on a phone
    return new Promise(function (resolve) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 1400, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var q = 0.8, out = c.toDataURL("image/jpeg", q);
        while (out.length > 650000 && q > 0.4) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
        resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  if (fileInput) fileInput.addEventListener("change", function () {
    var files = Array.prototype.slice.call(fileInput.files, 0, 4);
    photos = []; thumbs.innerHTML = "";
    Promise.all(files.map(shrink)).then(function (list) {
      list.forEach(function (d) { if (!d) return; photos.push(d); var i = new Image(); i.src = d; i.alt = "Your photo"; thumbs.appendChild(i); });
      if (fileInput.files.length > 4) say("We'll send your first 4 photos.", true);
    });
  });

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = form.elements;
    if (!val("name").trim()) { say("Please add your name."); f.name.focus(); return; }
    if (!val("phone").trim() && !val("email").trim()) { say("Please add a phone number or an email, so we can reply."); f.phone.focus(); return; }
    send.disabled = true; send.textContent = "Sending...";
    fetch("/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      name: val("name"), phone: val("phone"), email: val("email"), postcode: val("postcode"), want: val("want"),
      msg: val("msg"), website: val("website"), t: started, page: location.pathname, photos: photos,
      heard: val("heard"), landing: first.landing.slice(0, 200), ref: first.ref }) })
      .then(function (r) {
        if (!r.ok) throw new Error(r.status);
        form.reset(); photos = []; if (thumbs) thumbs.innerHTML = "";
        say("Thanks, your request is sent. We will be in touch soon.", true);
        if (window.posthog) window.posthog.capture("quote_sent");
        if (window.fbq) window.fbq("track", "Lead"); // only when the visitor accepted cookies
      })
      .catch(function () { say("That didn't send. Please try again, or call us on 01773 570577."); })
      .then(function () { send.disabled = false; send.textContent = label; });
  });
  }
})();

// before and after: the picture follows the mouse, a finger, or the arrow keys
document.querySelectorAll("[data-ba]").forEach(function (box) {
  var range = box.querySelector(".ba-range");
  function set(p) { p = Math.max(0, Math.min(100, p)); box.style.setProperty("--x", p + "%"); range.value = Math.round(p); }
  function fromEvent(e) { var r = box.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); }
  box.addEventListener("pointermove", fromEvent);
  box.addEventListener("pointerdown", fromEvent);
  range.addEventListener("input", function () { set(+range.value); });
  box.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") set(50); });
});

// before and after slideshow: one pair at a time, arrows and dots move between pairs
document.querySelectorAll("[data-ba-show]").forEach(function (show) {
  var track = show.querySelector(".ba-track");
  var slides = show.querySelectorAll(".ba-slide");
  var dots = show.querySelectorAll(".ba-dot");
  var prev = show.querySelector(".ba-prev"), next = show.querySelector(".ba-next");
  var at = 0;
  function go(i) {
    at = (i + slides.length) % slides.length;
    track.style.setProperty("--at", at);
    slides.forEach(function (s, k) {
      var on = k === at;
      s.setAttribute("aria-hidden", on ? "false" : "true");
      s.inert = !on;
    });
    dots.forEach(function (d, k) { d.setAttribute("aria-current", k === at ? "true" : "false"); });
  }
  if (prev) prev.addEventListener("click", function () { go(at - 1); });
  if (next) next.addEventListener("click", function () { go(at + 1); });
  dots.forEach(function (d, k) { d.addEventListener("click", function () { go(k); }); });
  go(0);
});

// Header (Bob, 22 Dec 2026): the header's space in the page never changes height. A dark spacer of the
// full header's height always sits under the top bar; the header itself is fixed over it, rides up with
// the page until it reaches the top, then slims down. Nothing opens or closes, so no light gap can show.
(function () {
  var head = document.querySelector(".masthead");
  if (!head) return;
  var spacer = document.createElement("div");
  spacer.className = "mast-spacer on";
  head.parentNode.insertBefore(spacer, head);
  var small = false, ticking = false, full = 0;
  function measure() {
    head.classList.remove("is-small"); head.classList.add("is-pinned");
    full = head.offsetHeight; spacer.style.height = full + "px";
    small = false; place();
  }
  function place() {
    ticking = false;
    var y = window.scrollY, top = spacer.offsetTop;
    head.style.top = Math.max(0, top - y) + "px";
    var want = y > top + full * 0.6;
    if (want !== small) { small = want; head.classList.toggle("is-small", small); }
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(place); } }, { passive: true });
  window.addEventListener("resize", function () { requestAnimationFrame(measure); });
  measure();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  window.addEventListener("load", measure);
  // the cookie strip going away moves the page up, so put the header back over its space at once
  document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest("[data-consent],[data-consent-open],[data-optout],[data-close]")) requestAnimationFrame(place); });
})();

// Option B photo label (Bob, 22 Dec 2026): name, then wood and finish as pills
function fillCap(capEl, n) {
  if (!capEl) return;
  capEl.innerHTML = ""; capEl.hidden = !n || !n[0];
  if (!n || !n[0]) return;
  var s = document.createElement("span"); s.className = "n"; s.textContent = n[0]; capEl.appendChild(s);
  if (n.length > 1) { var c = document.createElement("span"); c.className = "chips";
    n.slice(1).forEach(function (x) { var p = document.createElement("span"); p.textContent = x; c.appendChild(p); }); capEl.appendChild(c); }
}

// hero slideshow: each half of the hero fades through its own list of gate photos
(function () {
  var slots = document.querySelectorAll(".hp-slot[data-slides]");
  // phones fetch the smaller copies the build lists beside each photo; everything else keeps the originals
  var phone = window.matchMedia && window.matchMedia("(max-width: 600px)").matches, small = {};
  if (phone) Array.prototype.forEach.call(slots, function (s) {
    var c = (s.getAttribute("data-small") || "").split(";");
    s.getAttribute("data-slides").split(",").forEach(function (u, j) { small[u] = c[j] || ""; });
  });
  // phones and tablets show one photo at a time: the first slot fades through both lists, the second is hidden
  if (slots.length > 1 && window.matchMedia && window.matchMedia("(max-width: 980px)").matches) {
    var a = slots[0].getAttribute("data-slides").split(","), b = slots[1].getAttribute("data-slides").split(","), mix = [];
    // the two Morley Iroko photos (Bob, 22 Dec) lead, then the two lists take turns
    mix = b.slice(0, 2); b = b.slice(2);
    for (var k = 0; k < Math.max(a.length, b.length); k++) { if (a[k]) mix.push(a[k]); if (b[k]) mix.push(b[k]); }
    var capsOf = function (s) { var l = s.getAttribute("data-slides").split(","), c = (s.getAttribute("data-caps") || "").split(";"), m = {}; l.forEach(function (u, j) { m[u] = c[j] || ""; }); return m; };
    var cm = capsOf(slots[0]), cb = capsOf(slots[1]); for (var u in cb) cm[u] = cb[u];
    slots[0].setAttribute("data-slides", mix.join(","));
    slots[0].setAttribute("data-caps", mix.map(function (u) { return cm[u] || ""; }).join(";"));
    var first = slots[0].querySelector("img"); // its <picture> already shows mix[0] on these screens
    first.alt = slots[1].querySelector("img").alt;
    fillCap(slots[0].querySelector(".hp-cap"), (cm[mix[0]] || "").split("|"));
    slots = [slots[0]];
  }
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  Array.prototype.forEach.call(slots, function (slot) {
    var list = slot.getAttribute("data-slides").split(","), i = 0;
    var caps = (slot.getAttribute("data-caps") || "").split(";"), capEl = slot.querySelector(".hp-cap");
    var cur = slot.querySelector("img");
    function next() {
      if (document.hidden) return;
      i = (i + 1) % list.length;
      var j = i; // the caption goes with THIS photo, even if it loads late (Bob saw a1 with a2's caption, 22 Dec)
      var img = new Image();
      img.alt = ""; img.width = 1000; img.height = 680; img.decoding = "async";
      img.onload = function () {
        slot.appendChild(img);
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          img.classList.add("on"); fillCap(capEl, (caps[j] || "").split("|"));
          var old = cur; cur = img;
          setTimeout(function () { (old.closest("picture") || old).remove(); }, 1500); // the whole <picture>, or its photo loads again
        }); });
      };
      if (small[list[i]]) { img.sizes = "100vw"; img.srcset = small[list[i]]; }
      img.src = list[i];
    }
    setTimeout(function () { next(); setInterval(next, 7000); }, 7000 + Number(slot.getAttribute("data-delay") || 0));
  });
})();

// gate type groups: press a group button to show its gates
document.querySelectorAll("[data-tabs]").forEach(function (box) {
  var tabs = box.querySelectorAll("[role=tab]");
  box.classList.add("js");
  function show(t) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute("aria-selected", on ? "true" : "false");
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
    });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { show(t); });
    t.addEventListener("keydown", function (e) {
      var k = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (k) { var n = tabs[(i + k + tabs.length) % tabs.length]; n.focus(); show(n); }
    });
  });
  show(tabs[0]);
});

// Videos play right here in a pop-up (privacy-enhanced YouTube player, no account needed).
(() => {
  const box = document.querySelector(".vs-box");
  if (!box || typeof box.showModal !== "function") return;
  const frame = box.querySelector(".vs-frame");
  const close = () => { box.close(); };
  box.addEventListener("close", () => { frame.textContent = ""; });
  box.querySelector(".vs-close").addEventListener("click", close);
  box.addEventListener("click", e => { if (e.target === box) close(); });
  document.querySelectorAll("[data-yt]").forEach(a => a.addEventListener("click", e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const f = document.createElement("iframe");
    f.src = "https://www.youtube-nocookie.com/embed/" + a.dataset.yt + "?autoplay=1&rel=0&modestbranding=1&playsinline=1";
    f.title = a.querySelector(".vs-title")?.textContent || "Video";
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.allowFullscreen = true;
    frame.textContent = "";
    frame.appendChild(f);
    box.classList.toggle("tall", a.hasAttribute("data-tall"));
    box.showModal();
  }));
})();

// ---- Gate planner (Bob, 21 Dec 2026): one question at a time, the gate drawing builds up, Bob's tip and a job photo
// for each answer, then "your gate" and a quote request (name and number) to the same place as the quote form.
(function () {
  var box = document.querySelector("[data-quiz]"), dataEl = document.getElementById("quiz-data");
  if (!box || !dataEl) return;
  var D = JSON.parse(dataEl.textContent), Qs = D.questions;
  var stage = box.querySelector(".quiz-stage"), bar = box.querySelector(".quiz-bar span");
  var draw = box.querySelector(".quiz-draw"), tipEl = box.querySelector(".quiz-tip");
  var fig = box.querySelector(".quiz-photo"), photo = fig.querySelector("img");
  var qcap = fig.querySelector(".capb"), NAMES = D.names || {};
  var answers = {}, order = [], started = Date.now(), seen = {};
  var st = { type: "", leaves: "", w: "", g: "#c9d2d8", s: 0, p: -1, m: "", i: -1 };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function main() { return Qs.filter(function (q) { return !q.only_after || (answers[q.only_after] && answers[q.only_after].next === q.id); }); }

  // the drawing (Bob 21 Dec: "like you're almost drawing it yourself"): each new part is sketched in pen strokes,
  // then its colour, grain and texture fill in and it settles with a little bounce. At the end the gate opens.
  function part(k, svg) { var cls = seen[k] ? "qp" : "qp qp-new"; seen[k] = 1; return '<g class="' + cls + '">' + svg + "</g>"; }
  function R(x, y, w, h) { return "M" + x + " " + y + "h" + w + "v" + h + "h" + (-w) + "Z"; }
  function ink(d, w, c) { return '<path class="k" pathLength="1" d="' + d + '" fill="none" stroke="' + (c || "#eaf6f7") + '" stroke-width="' + (w || 3) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function fl(d, p, x) { x = x || ""; return "<path" + (/class=/.test(x) ? "" : ' class="f"') + ' d="' + d + '" fill="' + p + '"' + x + "/>"; }
  var GROUND = { "#3a3f44": "qGt", "#b9ab92": "qGg", "#a88a62": "qGr", "#9a6b55": "qGb", "#a9adb0": "qGc" };
  var DEFS = '<defs>' +
    '<linearGradient id="qSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#173843"/><stop offset="1" stop-color="#2b3033"/></linearGradient>' +
    '<pattern id="qIro" width="36" height="140" patternUnits="userSpaceOnUse"><rect width="36" height="140" fill="#b9733a"/><path d="M5 0q5 35 0 70t0 70M17 0q-5 45 1 80t-1 60M29 0q4 28-1 62t1 78" stroke="#7e4519" stroke-width="1.3" fill="none" opacity=".55"/><ellipse cx="22" cy="96" rx="2.2" ry="5" fill="#7e4519" opacity=".5"/></pattern>' +
    '<pattern id="qAcc" width="36" height="140" patternUnits="userSpaceOnUse"><rect width="36" height="140" fill="#8fa08d"/><path d="M8 0q3 40 0 70t0 70M24 0q-3 35 0 70t0 70" stroke="#fff" stroke-width="1" fill="none" opacity=".12"/></pattern>' +
    '<linearGradient id="qAlu" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#535b62"/><stop offset=".5" stop-color="#363b40"/><stop offset="1" stop-color="#4b5258"/></linearGradient>' +
    '<pattern id="qBrick" width="24" height="12" patternUnits="userSpaceOnUse"><rect width="24" height="12" fill="#a3563d"/><path d="M0 .5H24M0 6.5H24M12 0V6M0 6V12M24 6V12" stroke="#dccbb4" stroke-width="1"/></pattern>' +
    '<pattern id="qGt" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#3a3f44"/><circle cx="4" cy="5" r="1" fill="#5d646a"/><circle cx="14" cy="12" r=".9" fill="#2a2e31"/><circle cx="9" cy="17" r=".8" fill="#60676d"/></pattern>' +
    '<pattern id="qGg" width="18" height="14" patternUnits="userSpaceOnUse"><rect width="18" height="14" fill="#b9ab92"/><circle cx="3" cy="3" r="2" fill="#d9ccb2"/><circle cx="11" cy="6" r="1.8" fill="#8d7f66"/><circle cx="6" cy="11" r="1.6" fill="#a39479"/><circle cx="15" cy="12" r="1.9" fill="#e2d7c0"/></pattern>' +
    '<pattern id="qGr" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#a88a62"/><circle cx="2" cy="3" r=".9" fill="#d1b283"/><circle cx="8" cy="5" r=".8" fill="#7a5e3e"/><circle cx="5" cy="10" r=".8" fill="#c7a679"/></pattern>' +
    '<pattern id="qGb" width="40" height="20" patternUnits="userSpaceOnUse"><rect width="40" height="20" fill="#9a6b55"/><path d="M0 .5H40M0 10.5H40M20 0V10M0 10V20M40 10V20M10 10V20M30 10V20" stroke="#6f4a3a" stroke-width="1.2"/></pattern>' +
    '<pattern id="qGc" width="120" height="100" patternUnits="userSpaceOnUse"><rect width="120" height="100" fill="#a9adb0"/><path d="M0 .5H120M.5 0V100" stroke="#8b9094" stroke-width="1.2"/></pattern>' +
    "</defs>";
  function leafShape(kind, x0, x1, alu) {
    var top = 178, peak = 148;
    if (alu) return "M" + x0 + " 292V" + (top - 8) + "H" + x1 + "V292Z";
    if (kind === "L") return "M" + x0 + " 292V" + top + "Q" + (x0 + (x1 - x0) * 0.6) + " " + (top - 4) + " " + x1 + " " + peak + "V292Z";
    if (kind === "R") return "M" + x1 + " 292V" + top + "Q" + (x1 - (x1 - x0) * 0.6) + " " + (top - 4) + " " + x0 + " " + peak + "V292Z";
    return "M" + x0 + " 292V" + top + "Q" + ((x0 + x1) / 2) + " " + (peak - 30) + " " + x1 + " " + top + "V292Z";
  }
  function leaf(id, kind, x0, x1) {
    var alu = st.m === "alu", paint = { accoya: "url(#qAcc)", iroko: "url(#qIro)", alu: "url(#qAlu)" }[st.m] || "rgba(255,255,255,.07)";
    var d = leafShape(kind, x0, x1, alu), s = '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>' + fl(d, paint), lines = "";
    if (alu) { for (var y = 182; y < 290; y += 14) lines += "M" + x0 + " " + y + "H" + x1; }
    else { for (var x = x0 + 18; x < x1 - 4; x += 18) lines += "M" + x + " 120V292"; }
    s += '<g clip-path="url(#' + id + ')">' + ink(lines, alu ? 2 : 1.4, "rgba(0,0,0,.38)");
    if (!alu) {
      var a = kind === "R" ? x1 : x0, b = kind === "R" ? x0 : x1, dir = kind === "R" ? -1 : 1;
      s += fl(R(Math.min(x0, x1), 200, Math.abs(x1 - x0), 12) + R(Math.min(x0, x1), 262, Math.abs(x1 - x0), 12), "rgba(0,0,0,.16)");
      s += fl("M" + (a + 6 * dir) + " 262L" + (b - 20 * dir) + " 212L" + (b - 6 * dir) + " 212L" + (a + 22 * dir) + " 262Z", "rgba(0,0,0,.16)");
      s += ink("M" + x0 + " 200H" + x1 + "M" + x0 + " 212H" + x1 + "M" + x0 + " 262H" + x1 + "M" + x0 + " 274H" + x1 + "M" + (a + 6 * dir) + " 262L" + (b - 20 * dir) + " 212", 1.6, "rgba(0,0,0,.45)");
    }
    s += "</g>" + ink(d, 3.2, alu ? "#c9d6dc" : "#eaf6f7");
    if (st.type === "swing" && kind !== "S") {
      var h = kind === "R" ? x1 : x0, e = kind === "R" ? -1 : 1;
      s += fl(R(Math.min(h, h + 64 * e), 203, 64, 6) + R(Math.min(h, h + 64 * e), 265, 64, 6), "#1c1f22") + ink("M" + h + " 206H" + (h + 64 * e) + "M" + h + " 268H" + (h + 64 * e), 2, "#0f1112");
    }
    if (kind === "S") s += fl('M140 296a6 6 0 1 0 .1 0ZM496 296a6 6 0 1 0 .1 0Z', "#1c1f22") + ink("M134 296a6 6 0 1 1 12 0a6 6 0 1 1-12 0M490 296a6 6 0 1 1 12 0a6 6 0 1 1-12 0", 2);
    return s;
  }
  function gate() {
    var o = "", tilt = [0, -4, -9][st.s] || 0, pal = GROUND[st.g];
    o += '<rect width="640" height="400" fill="url(#qSky)"/>';
    o += part("house", fl("M210 150V92L320 40L430 92V150Z", "rgba(234,246,247,.06)") + ink("M196 98L320 36L444 98M210 92V150M430 92V150M250 108h30v24h-30ZM360 108h30v24h-30ZM304 104h32v46", 2, "rgba(234,246,247,.4)") +
      ink("M606 44a14 14 0 1 0 1 0", 2, "rgba(255,181,71,.6)"));
    o += part("ground" + st.g + st.s, fl("M10 300L630 " + (300 + tilt * 3) + "L630 400L10 400Z", pal ? "url(#" + pal + ")" : st.g, ' opacity=".95"') + ink("M10 300L630 " + (300 + tilt * 3), 3));
    if (st.type) {
      var mk = st.m + st.leaves + st.type;
      if (st.type === "slide") {
        o += part("track", ink("M30 304H610", 4, "#c9d2d8"));
        o += '<g class="qd-S">' + part("leaf-s" + mk, leaf("qcS", "S", 124, 516)) + "</g>";
      } else if (st.leaves === "single") {
        o += '<g class="qd-L">' + part("leaf-1" + mk, leaf("qc1", "single", 124, 516)) + "</g>";
      } else {
        o += '<g class="qd-L">' + part("leaf-l" + mk, leaf("qcL", "L", 124, 318)) + "</g>";
        o += '<g class="qd-R">' + part("leaf-r" + mk, leaf("qcR", "R", 322, 516)) + "</g>";
      }
      if (st.type === "swing" && st.leaves) o += part("arcs" + st.leaves, st.leaves !== "single" ? ink("M124 304Q150 350 216 360M516 304Q490 350 424 360", 2.5, "#ffb547") : ink("M124 304Q190 372 330 378", 2.5, "#ffb547"));
    }
    // hedges and brick piers sit in front, so a slider tucks away behind them
    o += part("piers", fl("M0 300V196q10-14 22-6q12-16 26-4q14-14 24 2q12-8 20 6V300Z", "#2f5a3a") + fl("M548 300V196q10-14 22-6q12-16 26-4q14-14 24 2q12-8 20 6V300Z", "#2f5a3a") +
      fl(R(92, 118, 32, 184) + R(516, 118, 32, 184), "url(#qBrick)") + fl(R(86, 108, 44, 12) + R(510, 108, 44, 12), "#d8d2c6") +
      ink(R(92, 118, 32, 184) + R(516, 118, 32, 184) + R(86, 108, 44, 12) + R(510, 108, 44, 12), 2.6) + ink("M0 196q10-14 22-6q12-16 26-4q14-14 24 2q12-8 20 6M548 196q10-14 22-6q12-16 26-4q14-14 24 2q12-8 20 6", 2, "#7fb58a"));
    if (st.w) o += part("w" + st.w, ink("M124 382H516M124 372V392M516 372V392M136 376l-12 6 12 6M504 376l12 6-12 6", 2, "#c9d2d8") + '<text x="320" y="372" text-anchor="middle" class="qd-t f">' + esc(st.w) + "</text>");
    if (st.p >= 0 && st.type) {
      var len = [0, 120, 260, 420][st.p], m = "";
      if (st.type === "slide") m = fl(R(128, 266, 44, 30), "#15838b") + ink(R(128, 266, 44, 30) + "M136 276h28", 2.4);
      else {
        // rams fold away with their leaf when the gate opens
        m = '<g class="qd-L">' + fl("M126 236l70-6v10l-70 6Z", "#15838b") + ink("M126 236l70-6v10l-70 6Z", 2) + "</g>";
        if (st.leaves !== "single") m += '<g class="qd-R">' + fl("M514 236l-70-6v10l70 6Z", "#15838b") + ink("M514 236l-70-6v10l70 6Z", 2) + "</g>";
      }
      m += fl("M532 108a10 10 0 0 1 0-20a10 10 0 0 1 0 20Z", "#ffb547", ' class="f qd-lamp"') + ink("M522 108a10 10 0 0 1 20 0", 2);
      m += st.p > 0 ? ink("M150 296V322H" + (150 + len) + "M" + (150 + len) + " 316v12", 3, "#ffb547") + '<text x="' + (150 + len / 2) + '" y="344" text-anchor="middle" class="qd-t qd-s f">power cable run</text>'
        : ink("M150 296V322", 3, "#ffb547") + '<text x="160" y="344" class="qd-t qd-s f">power here</text>';
      o += part("motor" + st.p + st.type + st.leaves, m);
    }
    if (st.i > 0) o += part("intercom" + st.i, fl(R(594, 214, 10, 88), "#59646b") + fl(R(584, 192, 30, 40), "#2b3033") + ink(R(584, 192, 30, 40) + "M599 232V302", 2.2, "#48b8c1") +
      (st.i === 1 ? fl("M599 206a5 5 0 1 0 .1 0Z", "#48b8c1", ' class="f qd-glow"') + ink("M591 220h16M591 225h16", 1.6, "#48b8c1")
        : ink("M591 202h.1M599 202h.1M607 202h.1M591 211h.1M599 211h.1M607 211h.1M591 220h.1M599 220h.1M607 220h.1", 4, "#48b8c1")));
    if (st.done) o += part("spark", '<g class="qd-spark">' + [[70, 60], [600, 150], [320, 22], [160, 120], [480, 60]].map(function (p, n) {
      return '<path style="animation-delay:' + (1.6 + n * 0.15) + 's" d="M' + p[0] + " " + (p[1] - 12) + "L" + (p[0] + 3) + " " + (p[1] - 3) + "L" + (p[0] + 12) + " " + p[1] + "L" + (p[0] + 3) + " " + (p[1] + 3) + "L" + p[0] + " " + (p[1] + 12) + "L" + (p[0] - 3) + " " + (p[1] + 3) + "L" + (p[0] - 12) + " " + p[1] + "L" + (p[0] - 3) + " " + (p[1] - 3) + 'Z" fill="#ffb547"/>';
    }).join("") + "</g>");
    draw.innerHTML = '<svg viewBox="0 0 640 400" role="presentation">' + DEFS + '<g transform="rotate(' + tilt + ' 320 300)">' + o + "</g></svg>";
    pencil();
  }
  // a little pencil (Bob's idea) rides along the main stroke of whatever is being drawn, then lifts away
  var penRaf = 0, calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var PENCIL = '<g transform="scale(1.35)"><ellipse cx="8" cy="3" rx="10" ry="3" fill="rgba(0,0,0,.25)"/>' +
    '<path d="M4 -12L36 -44L44 -36L12 -4Z" fill="#ffb547" stroke="#a86a00" stroke-width="1"/><path d="M8 -8L40 -40" stroke="#ffd48a" stroke-width="2"/>' +
    '<path d="M36 -44L40 -48L48 -40L44 -36Z" fill="#c9d2d8" stroke="#7d878d" stroke-width="1"/><path d="M40 -48l3-3a4.5 4.5 0 0 1 8 8l-3 3Z" fill="#ec8f8f"/>' +
    '<path d="M0 0L4 -12L12 -4Z" fill="#ecd2a6"/><path d="M0 0L1.7 -5L5 -1.7Z" fill="#2b3033"/></g>';
  function pencil() {
    if (calm) return;
    cancelAnimationFrame(penRaf);
    var svg = draw.querySelector("svg"), g = svg && svg.querySelector("svg > g"), best = null, bl = 0;
    Array.prototype.forEach.call(draw.querySelectorAll(".qp-new .k"), function (p) { var l = p.getTotalLength(); if (l > bl) { bl = l; best = p; } });
    if (!best || !g) return;
    var pen = document.createElementNS("http://www.w3.org/2000/svg", "g");
    pen.setAttribute("class", "qd-pencil"); pen.innerHTML = PENCIL; g.appendChild(pen);
    var t0 = 0, dur = 550;
    function step(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, pt = best.getPointAtLength(e * bl);
      pen.setAttribute("transform", "translate(" + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + ") rotate(" + (Math.sin(t / 60) * 4).toFixed(1) + ")");
      if (k < 1) penRaf = requestAnimationFrame(step); else pen.classList.add("off");
    }
    penRaf = requestAnimationFrame(step);
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function apply(opt) {
    var p = opt.part || "";
    if (p === "swing" || p === "slide") st.type = p;
    else if (p === "pair" || p === "single") st.leaves = p;
    else if (p.indexOf(":") > 0) { var k = p.split(":")[0], v = p.slice(2); if (k === "w") st.w = v; if (k === "g") st.g = v; if (k === "s") st.s = +v; if (k === "p") st.p = +v; if (k === "m") st.m = v; if (k === "i") st.i = +v; }
  }
  function showTip(opt) {
    var tip = opt.tip;
    if (/^\[TIP TO COME\]/.test(tip || "")) tip = ""; // Bob's tip not written yet: show nothing rather than a placeholder
    tipEl.hidden = !tip; tipEl.className = "quiz-tip" + (/^\[TIP TO COME\]/.test(tip) ? " is-placeholder" : "");
    tipEl.innerHTML = ""; if (tip) { tipEl.appendChild(el("b", "", "Bob's tip")); tipEl.appendChild(el("p", "", tip)); }
    if (opt.note && tip) tipEl.appendChild(el("p", "quiz-note", opt.note));
    if (opt.img) { fig.hidden = false; fig.classList.remove("in"); photo.onload = function () { fig.classList.add("in"); }; photo.src = opt.img; fillCap(qcap, NAMES[opt.img]); }
  }

  function ask(n) {
    var list = main(), q = list[n];
    bar.style.width = Math.round(n / (list.length + 1) * 100) + "%";
    if (!q) return finish();
    q.options.forEach(function (o) { if (o.img) (new Image()).src = o.img; }); // photos load before the tap
    var card = el("div", "quiz-card");
    card.appendChild(el("p", "quiz-count", "Question " + (n + 1) + " of " + list.length));
    card.appendChild(el("h3", "", q.q));
    if (q.sub) card.appendChild(el("p", "quiz-sub", q.sub));
    var opts = el("div", "quiz-opts");
    q.options.forEach(function (opt) {
      var b = el("button", "quiz-opt" + (answers[q.id] && answers[q.id].a === opt.a ? " is-on" : ""), opt.a); b.type = "button";
      b.addEventListener("click", function () {
        answers[q.id] = opt; apply(opt); gate(); showTip(opt);
        Array.prototype.forEach.call(opts.children, function (c) { c.classList.toggle("is-on", c === b); });
        card.classList.add("is-done");
        setTimeout(function () { go(n + 1); }, 150);
      });
      opts.appendChild(b);
    });
    card.appendChild(opts);
    if (n > 0) { var back = el("button", "quiz-back", "Back"); back.type = "button"; back.addEventListener("click", function () { go(n - 1); }); card.appendChild(back); }
    stage.innerHTML = ""; stage.appendChild(card);
    requestAnimationFrame(function () { card.classList.add("in"); });
  }
  function go(n) {
    if (window.matchMedia && window.matchMedia("(max-width: 900px)").matches) { var r = box.getBoundingClientRect(); if (r.top < 0) box.scrollIntoView({ behavior: "smooth", block: "start" }); }
    var c = stage.firstChild; if (c && c.classList) { c.classList.add("out"); setTimeout(function () { ask(n); }, 120); } else ask(n); }

  function finish() {
    bar.style.width = "100%";
    // the finale: the gate opens, the lamp flashes and a few sparkles pop
    st.done = 1; gate(); setTimeout(function () { draw.classList.add("is-open"); }, 400);
    var list = main(), card = el("div", "quiz-card quiz-end");
    card.appendChild(el("p", "quiz-count", "Your gate"));
    card.appendChild(el("h3", "", "Here's your gate so far"));
    var ul = el("ul", "quiz-sum");
    list.forEach(function (q) { if (answers[q.id]) { var li = el("li"); li.appendChild(el("span", "", q.q)); li.appendChild(el("b", "", answers[q.id].a)); ul.appendChild(li); } });
    card.appendChild(ul);
    var f = el("form", "quiz-form"); f.noValidate = true;
    f.innerHTML = '<p class="quiz-sub">Send it to Robert and he\'ll ring you back.</p>' +
      '<label>Your name<input name="name" autocomplete="name" required></label>' +
      '<label>Phone number<input name="phone" type="tel" autocomplete="tel" required></label>' +
      '<label>Postcode <small>(optional)</small><input name="postcode" autocomplete="postal-code"></label>' +
      '<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>' +
      '<button class="btn btn-teal btn-big" type="submit">Send my gate to Robert</button><p class="quiz-msg" role="status"></p>';
    var msg = f.querySelector(".quiz-msg");
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var v = function (k) { return (f.elements[k].value || "").trim(); };
      if (!v("name")) { msg.textContent = "Please add your name."; f.elements.name.focus(); return; }
      if (!v("phone")) { msg.textContent = "Please add a phone number, so Robert can ring you."; f.elements.phone.focus(); return; }
      var btn = f.querySelector("button"); btn.disabled = true; btn.textContent = "Sending...";
      var first = {}; try { first = JSON.parse(sessionStorage.getItem("mt-first") || "{}") || {}; } catch (e) {}
      var lines = list.filter(function (q) { return answers[q.id]; }).map(function (q) { return q.q + " " + answers[q.id].a; });
      fetch("/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        name: v("name"), phone: v("phone"), postcode: v("postcode"), website: v("website"), t: started, page: location.pathname + "#plan-your-gate",
        want: (answers["new"] && answers["new"].want) || "Not sure yet", msg: "Gate planner answers:\n" + lines.join("\n"),
        landing: String(first.landing || location.pathname).slice(0, 200), ref: first.ref || "" }) })
        .then(function (r) {
          if (!r.ok) throw new Error(r.status);
          var who = v("name"); f.innerHTML = ""; f.appendChild(el("p", "quiz-thanks", "Thanks, " + who + ". Your gate is with Robert. He'll ring you soon."));
          if (window.posthog) window.posthog.capture("quote_sent", { from: "gate planner" });
          if (window.fbq) window.fbq("track", "Lead"); // only when the visitor accepted cookies
        })
        .catch(function () { msg.textContent = "That didn't send. Please try again, or ring Robert on 01773 570577."; btn.disabled = false; btn.textContent = "Send my gate to Robert"; });
    });
    card.appendChild(f);
    var again = el("button", "quiz-back", "Start again"); again.type = "button";
    again.addEventListener("click", function () { answers = {}; seen = {}; st = { type: "", leaves: "", w: "", g: "#c9d2d8", s: 0, p: -1, m: "", i: -1 }; draw.classList.remove("is-open"); tipEl.hidden = true; fig.hidden = true; gate(); go(0); });
    card.appendChild(again);
    stage.innerHTML = ""; stage.appendChild(card);
    requestAnimationFrame(function () { card.classList.add("in"); });
  }

  gate(); ask(0);
})();

// ---- Desktop only, and never with reduced motion: buttons lean towards the pointer, and a soft teal spotlight follows it
(function () {
  if (!window.matchMedia || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var root = document.documentElement;
  root.classList.add("has-spot");
  var spot = document.createElement("div"); spot.className = "cursor-spot"; spot.setAttribute("aria-hidden", "true"); document.body.appendChild(spot);
  var raf = 0, mx = 0, my = 0;
  window.addEventListener("pointermove", function (e) {
    mx = e.clientX; my = e.clientY;
    if (!raf) raf = requestAnimationFrame(function () { raf = 0; spot.style.setProperty("--sx", mx + "px"); spot.style.setProperty("--sy", my + "px"); spot.classList.add("on"); });
  }, { passive: true });
  document.addEventListener("pointerleave", function () { spot.classList.remove("on"); });
  Array.prototype.forEach.call(document.querySelectorAll(".btn, .wa-float, .quiz-opt"), function (b) {
    b.classList.add("magnet");
    b.addEventListener("pointermove", function (e) {
      var r = b.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      b.style.setProperty("--mx", (dx * 0.18).toFixed(1) + "px"); b.style.setProperty("--my", (dy * 0.25).toFixed(1) + "px");
    });
    b.addEventListener("pointerleave", function () { b.style.setProperty("--mx", "0px"); b.style.setProperty("--my", "0px"); });
  });
})();

// Sliding gates: press a photo to turn it round and see the back (Bob, 21 Dec 2026)
(function () {
  document.querySelectorAll(".fb-card").forEach(function (card) {
    var b = card.querySelector(".fb-flip");
    b.addEventListener("click", function () {
      var on = card.classList.toggle("turned");
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  });
})();

// Find your style pictures tilt towards the mouse (desktop, motion allowed). Bob, 22 Dec 2026.
(function () {
  if (!window.matchMedia || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll(".gt-still").forEach(function (t) {
    t.addEventListener("pointermove", function (e) {
      var r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      t.style.setProperty("--ry", (x * 10).toFixed(2) + "deg"); t.style.setProperty("--rx", (-y * 8).toFixed(2) + "deg");
    });
    t.addEventListener("pointerleave", function () { t.style.setProperty("--ry", "0deg"); t.style.setProperty("--rx", "0deg"); });
  });
})();
