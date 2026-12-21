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
