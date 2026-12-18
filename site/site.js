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
      msg: val("msg"), website: val("website"), t: started, page: location.pathname, photos: photos }) })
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

// slim header once the page is scrolled (gap between the two points stops it flickering)
(function () {
  var head = document.querySelector(".masthead");
  if (!head) return;
  var small = false;
  function check() {
    var y = window.scrollY;
    if (!small && y > 160) { small = true; head.classList.add("is-small"); }
    else if (small && y < 40) { small = false; head.classList.remove("is-small"); }
  }
  window.addEventListener("scroll", check, { passive: true });
  check();
})();
