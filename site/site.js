// Mitech Electric Gates: menu, visit counting (PostHog EU, no cookies, with opt-out) and the quote form.
(function () {
  // Menu on phones
  var btn = document.querySelector(".menu-btn"), nav = document.getElementById("site-nav");
  if (btn && nav) btn.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.textContent = open ? "Close" : "Menu";
  });

  // Visit counting. Only runs when a PostHog key is set in site.json. Memory only: no cookies, no storage.
  var keyMeta = document.querySelector('meta[name="ph-key"]');
  var OPT = "mitech-no-count", SEEN = "mitech-count-note-seen";
  var optedOut = false; try { optedOut = localStorage.getItem(OPT) === "1"; } catch (e) {}
  if (keyMeta && keyMeta.content && !optedOut && navigator.doNotTrack !== "1") {
    var s = document.createElement("script");
    s.src = "https://eu-assets.i.posthog.com/static/array.js"; s.async = true;
    s.onload = function () {
      if (!window.posthog) return;
      window.posthog.init(keyMeta.content, { api_host: "https://eu.i.posthog.com", persistence: "memory",
        autocapture: false, capture_pageview: true, disable_session_recording: true });
    };
    document.head.appendChild(s);
    var note = document.getElementById("count-note"), seen = false;
    try { seen = localStorage.getItem(SEEN) === "1"; } catch (e) {}
    if (note && !seen) {
      note.hidden = false;
      note.addEventListener("click", function (ev) {
        var t = ev.target;
        if (t.hasAttribute("data-optout")) { try { localStorage.setItem(OPT, "1"); } catch (e) {} if (window.posthog) window.posthog.opt_out_capturing(); }
        if (t.hasAttribute("data-optout") || t.hasAttribute("data-close")) { try { localStorage.setItem(SEEN, "1"); } catch (e) {} note.hidden = true; }
      });
    }
  }

  // Where this visit started (first page, and the site that sent them), kept for this tab only, so a quote
  // request can say whether it came from Google, a map, an AI tool or an advert. No cookie, nothing shared.
  var first = { landing: location.pathname + location.search, ref: "" };
  try {
    var r = document.referrer ? new URL(document.referrer).hostname : "";
    first.ref = r && r !== location.hostname ? r : "";
    var kept = JSON.parse(sessionStorage.getItem("mt-first") || "null");
    if (kept) first = kept; else sessionStorage.setItem("mt-first", JSON.stringify(first));
  } catch (e) {}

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

// slim header once the page is scrolled. The slim bar is fixed and a spacer keeps the full header's
// height in the page, so nothing below moves (moving it made the header jump up and down).
(function () {
  var head = document.querySelector(".masthead");
  if (!head) return;
  var spacer = document.createElement("div");
  spacer.className = "mast-spacer";
  head.parentNode.insertBefore(spacer, head);
  var small = false, ticking = false;
  function check() {
    ticking = false;
    var y = window.scrollY;
    if (!small && y > spacer.offsetTop + head.offsetHeight) {
      spacer.style.height = head.offsetHeight + "px";
      spacer.classList.add("on"); head.classList.add("is-small"); small = true;
    } else if (small && y < spacer.offsetTop + 10) {
      head.classList.remove("is-small"); spacer.classList.remove("on"); small = false;
    }
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, { passive: true });
  check();
})();

// hero slideshow: each half of the hero fades through its own list of gate photos
(function () {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var slots = document.querySelectorAll(".hp-slot[data-slides]");
  // phones and tablets show one photo at a time: the first slot fades through both lists, the second is hidden
  if (slots.length > 1 && window.matchMedia && window.matchMedia("(max-width: 980px)").matches) {
    var a = slots[0].getAttribute("data-slides").split(","), b = slots[1].getAttribute("data-slides").split(","), mix = [];
    for (var k = 0; k < Math.max(a.length, b.length); k++) { if (a[k]) mix.push(a[k]); if (b[k]) mix.push(b[k]); }
    slots[0].setAttribute("data-slides", mix.join(","));
    slots = [slots[0]];
  }
  Array.prototype.forEach.call(slots, function (slot) {
    var list = slot.getAttribute("data-slides").split(","), i = 0;
    var cur = slot.querySelector("img");
    function next() {
      if (document.hidden) return;
      i = (i + 1) % list.length;
      var img = new Image();
      img.alt = ""; img.width = 1000; img.height = 680; img.decoding = "async";
      img.onload = function () {
        slot.appendChild(img);
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          img.classList.add("on");
          var old = cur; cur = img;
          setTimeout(function () { old.remove(); }, 1500);
        }); });
      };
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
  var answers = {}, order = [], started = Date.now(), seen = {};
  var st = { type: "", leaves: "", w: "", g: "#c9d2d8", s: 0, p: -1, m: "", i: -1 };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function main() { return Qs.filter(function (q) { return !q.only_after || (answers[q.only_after] && answers[q.only_after].next === q.id); }); }

  // the drawing: each part fades in the first time it appears
  function part(k, svg) { var cls = seen[k] ? "qp" : "qp qp-new"; seen[k] = 1; return '<g class="' + cls + '">' + svg + "</g>"; }
  function gate() {
    var o = "", tilt = [0, -4, -9][st.s] || 0, fill = { accoya: "#e9eef1", iroko: "#b86f32", alu: "#3b4045" }[st.m] || "none";
    var stroke = st.m === "alu" ? "#9fb0b8" : "#48b8c1";
    o += part("ground" + st.g + st.s, '<path d="M10 ' + (300) + 'L630 ' + (300 + tilt * 3) + 'L630 360L10 360Z" fill="' + st.g + '" opacity=".85"/>');
    o += part("posts", '<rect x="96" y="120" width="26" height="182" rx="3" fill="#59646b"/><rect x="518" y="120" width="26" height="' + (182 + tilt * 3) + '" rx="3" fill="#59646b"/>');
    if (st.type) {
      var bot = 292, w = 396, x0 = 122;
      if (st.type === "slide") {
        o += part("track", '<path d="M40 304H600" stroke="#c9d2d8" stroke-width="4" stroke-dasharray="10 6"/>');
        o += part("leaf-s" + st.m, '<rect x="' + x0 + '" y="160" width="' + w + '" height="' + (bot - 160) + '" rx="4" fill="' + fill + '" fill-opacity=".9" stroke="' + stroke + '" stroke-width="4"/>' + slats(x0, w, bot));
        o += part("arrow-s", '<path d="M210 140H430M420 132l12 8-12 8" stroke="#ffb547" stroke-width="3" fill="none"/>');
      } else {
        var pair = st.leaves !== "single";
        if (pair) {
          o += part("leaf-l" + st.m + st.leaves, leaf(x0, w / 2 - 3, bot, fill, stroke));
          o += part("leaf-r" + st.m + st.leaves, leaf(x0 + w / 2 + 3, w / 2 - 3, bot, fill, stroke));
        } else {
          o += part("leaf-1" + st.m + st.leaves, leaf(x0, w, bot, fill, stroke));
        }
        if (st.leaves) o += part("arcs" + st.leaves, pair ? '<path d="M122 300Q150 360 210 372M518 300Q490 360 430 372" stroke="#ffb547" stroke-width="2.5" stroke-dasharray="6 6" fill="none"/>'
          : '<path d="M122 300Q200 380 330 380" stroke="#ffb547" stroke-width="2.5" stroke-dasharray="6 6" fill="none"/>');
      }
    }
    if (st.w) o += part("w" + st.w, '<path d="M122 96H518M122 88V104M518 88V104" stroke="#c9d2d8" stroke-width="2"/><text x="320" y="82" text-anchor="middle" class="qd-t">' + esc(st.w) + "</text>");
    if (st.p >= 0) {
      var len = [0, 120, 260, 420][st.p];
      o += part("motor" + st.p, '<rect x="126" y="250" width="34" height="18" rx="4" fill="#15838b"/>' + (st.p > 0 ?
        '<path d="M143 268V318H' + (143 + len) + '" stroke="#ffb547" stroke-width="3" fill="none" stroke-dasharray="5 4"/><text x="' + (150 + len / 2) + '" y="342" text-anchor="middle" class="qd-t qd-s">power cable run</text>' :
        '<path d="M143 268V318" stroke="#ffb547" stroke-width="3"/><text x="150" y="342" class="qd-t qd-s">power here</text>'));
    }
    if (st.i > 0) o += part("intercom" + st.i, '<rect x="574" y="214" width="10" height="88" fill="#59646b"/><rect x="566" y="196" width="26" height="34" rx="4" fill="#2b3033" stroke="#48b8c1" stroke-width="2"/>' +
      (st.i === 1 ? '<circle cx="579" cy="207" r="4" fill="#48b8c1"/>' : '<path d="M572 206h14M572 213h14M572 220h14" stroke="#48b8c1" stroke-width="2"/>'));
    draw.innerHTML = '<svg viewBox="0 0 640 400" role="presentation"><g transform="rotate(' + tilt + ' 320 300)">' + o + "</g></svg>";
  }
  function slats(x, w, bot) { var s = ""; for (var k = 1; k < 6; k++) s += '<path d="M' + (x + 6) + " " + (160 + k * (bot - 160) / 6) + "H" + (x + w - 6) + '" stroke="rgba(0,0,0,.18)" stroke-width="2"/>'; return s; }
  function leaf(x, w, bot, fill, stroke) {
    var top = 170, s = '<rect x="' + x + '" y="' + top + '" width="' + w + '" height="' + (bot - top) + '" rx="3" fill="' + fill + '" fill-opacity=".9" stroke="' + stroke + '" stroke-width="4"/>';
    for (var k = 1; k < 7; k++) s += '<path d="M' + (x + k * w / 7) + " " + (top + 4) + "V" + (bot - 4) + '" stroke="rgba(0,0,0,.16)" stroke-width="2"/>';
    return s;
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function apply(opt) {
    var p = opt.part || "";
    if (p === "swing" || p === "slide") st.type = p;
    else if (p === "pair" || p === "single") st.leaves = p;
    else if (p.indexOf(":") > 0) { var k = p.split(":")[0], v = p.slice(2); if (k === "w") st.w = v; if (k === "g") st.g = v; if (k === "s") st.s = +v; if (k === "p") st.p = +v; if (k === "m") st.m = v; if (k === "i") st.i = +v; }
  }
  function showTip(opt) {
    var tip = opt.tip || D.tip_placeholder;
    tipEl.hidden = false; tipEl.className = "quiz-tip" + (/^\[TIP TO COME\]/.test(tip) ? " is-placeholder" : "");
    tipEl.innerHTML = ""; tipEl.appendChild(el("b", "", "Bob's tip")); tipEl.appendChild(el("p", "", tip));
    if (opt.note) tipEl.appendChild(el("p", "quiz-note", opt.note));
    if (opt.img) { fig.hidden = false; fig.classList.remove("in"); photo.onload = function () { fig.classList.add("in"); }; photo.src = opt.img; }
  }

  function ask(n) {
    var list = main(), q = list[n];
    bar.style.width = Math.round(n / (list.length + 1) * 100) + "%";
    if (!q) return finish();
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
        setTimeout(function () { go(n + 1); }, 650);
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
    var c = stage.firstChild; if (c && c.classList) { c.classList.add("out"); setTimeout(function () { ask(n); }, 220); } else ask(n); }

  function finish() {
    bar.style.width = "100%";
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
        })
        .catch(function () { msg.textContent = "That didn't send. Please try again, or ring Robert on 01773 570577."; btn.disabled = false; btn.textContent = "Send my gate to Robert"; });
    });
    card.appendChild(f);
    var again = el("button", "quiz-back", "Start again"); again.type = "button";
    again.addEventListener("click", function () { answers = {}; seen = {}; st = { type: "", leaves: "", w: "", g: "#c9d2d8", s: 0, p: -1, m: "", i: -1 }; tipEl.hidden = true; fig.hidden = true; gate(); go(0); });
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
