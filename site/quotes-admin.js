// Quote requests page for Bob (/quotes-admin, 22 Dec 2026): newest first, tap to call, photos on demand,
// a "dealt with" tick. The password is the blog editor's, kept for this tab only.
(function () {
  var KEY = "mt-quotes-key", key = "";
  try { key = sessionStorage.getItem(KEY) || ""; } catch (e) {}
  var login = document.getElementById("qa-login"), list = document.getElementById("qa-list"), items = document.getElementById("qa-items");
  var msg = document.getElementById("qa-login-msg"), hide = document.getElementById("qa-hide"), count = document.getElementById("qa-count");
  var all = [];
  function api(what, body) {
    body = body || {}; body.key = key;
    return fetch("/api/quotes/" + what, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { if (r.status === 401) throw new Error("Wrong password."); if (!r.ok) return r.text().then(function (t) { throw new Error(t || "Something went wrong."); }); return r.json(); });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function when(iso) { try { return new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (e) { return iso; } }
  function draw() {
    items.innerHTML = "";
    var shown = all.filter(function (q) { return !(hide.checked && q.status === "done"); });
    var fresh = all.filter(function (q) { return q.status !== "done"; }).length;
    count.textContent = all.length + " requests, " + fresh + " not dealt with yet.";
    shown.forEach(function (q) {
      var card = el("article", "qa-card" + (q.status === "done" ? " qa-done" : ""));
      var head = el("div", "qa-head");
      head.appendChild(el("h2", null, q.name || "(no name)"));
      head.appendChild(el("p", "qa-when", when(q.at)));
      card.appendChild(head);
      var links = el("p", "qa-links");
      if (q.phone) { var a = el("a", "btn btn-teal", "Call " + q.phone); a.href = "tel:" + q.phone.replace(/[^0-9+]/g, ""); links.appendChild(a); }
      if (q.email) { var m = el("a", "btn btn-line", "Email"); m.href = "mailto:" + q.email; links.appendChild(m); }
      card.appendChild(links);
      var dl = el("dl", "qa-facts");
      [["Wants", q.want], ["Postcode", q.postcode], ["Email", q.email], ["Came from", (q.source || "-") + (q.page ? ", sent from " + q.page : "")], ["Said they found us", q.heard]].forEach(function (r) {
        if (!r[1]) return; dl.appendChild(el("dt", null, r[0])); dl.appendChild(el("dd", null, r[1]));
      });
      card.appendChild(dl);
      if (q.msg) card.appendChild(el("p", "qa-msg", q.msg));
      if (q.photos) {
        var pb = el("button", "btn btn-line", "Show " + q.photos + " photo" + (q.photos > 1 ? "s" : "")), ph = el("div", "qa-photos");
        pb.type = "button";
        pb.addEventListener("click", function () {
          pb.disabled = true; pb.textContent = "Loading...";
          api("photos", { id: q.id }).then(function (r) { pb.remove(); r.photos.forEach(function (src) { var i = new Image(); i.src = src; i.alt = "Photo from " + (q.name || "customer"); ph.appendChild(i); }); })
            .catch(function (e) { pb.disabled = false; pb.textContent = e.message; });
        });
        card.appendChild(pb); card.appendChild(ph);
      }
      var tick = el("label", "qa-tick"), box = el("input"); box.type = "checkbox"; box.checked = q.status === "done";
      tick.appendChild(box); tick.appendChild(document.createTextNode(" Dealt with"));
      box.addEventListener("change", function () {
        api("status", { id: q.id, status: box.checked ? "done" : "new" }).then(function (r) { q.status = r.status; draw(); })
          .catch(function (e) { box.checked = !box.checked; alertLine(card, e.message); });
      });
      card.appendChild(tick);
      items.appendChild(card);
    });
    if (!shown.length) items.appendChild(el("p", null, "No quote requests to show."));
  }
  function alertLine(card, t) { var p = el("p", "admin-msg", t); card.appendChild(p); }
  function load() {
    return api("list").then(function (r) { all = r.quotes || []; login.hidden = true; list.hidden = false; draw(); });
  }
  login.addEventListener("submit", function (ev) {
    ev.preventDefault(); key = document.getElementById("qa-key").value; msg.textContent = "Opening...";
    load().then(function () { try { sessionStorage.setItem(KEY, key); } catch (e) {} msg.textContent = ""; })
      .catch(function (e) { msg.textContent = e.message; });
  });
  hide.addEventListener("change", draw);
  document.getElementById("qa-refresh").addEventListener("click", function () { load().catch(function (e) { count.textContent = e.message; }); });
  if (key) load().catch(function () { key = ""; });
})();
