// Bob's blog editor at /blog-admin. The password is checked by the worker on every request (secret BLOG_KEY).
// Every save is a DRAFT. A draft has a private preview link. Only "Approve and publish" puts it on the website,
// and the worker refuses if the fact checker finds a "stop" problem.
(() => {
  const $ = id => document.getElementById(id);
  let key = sessionStorage.getItem("ba-key") || "";
  let editing = ""; // slug of the post being changed, or "" for a new post
  const api = async (what, data) => {
    const r = await fetch("/api/blog/" + what, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, ...data }) });
    if (r.status === 401) throw new Error("That password is not right.");
    if (!r.ok) throw new Error((await r.text()) || "Something went wrong. Please try again.");
    return r.json();
  };
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const btn = (text, cls, fn) => { const b = el("button", text, "btn " + cls); b.type = "button"; b.onclick = fn; return b; };
  const previewUrl = p => "/post/" + p.slug + (p.status === "live" ? "" : "?preview=" + p.token);

  // what the fact checker found: stops in red, things to look at in amber
  const showChecks = checks => {
    const box = $("ba-check"); box.textContent = ""; box.hidden = false;
    if (!checks.length) { box.append(el("p", "Fact checker: nothing found. Still read every fact before you approve.", "ok")); return; }
    box.append(el("p", "Fact checker found:"));
    const ul = el("ul");
    for (const c of checks) ul.append(el("li", (c.level === "block" ? "STOP: " : "Check: ") + c.why + ' (found "' + c.found + '")', c.level === "block" ? "stop" : "look"));
    box.append(ul);
  };

  const list = async () => {
    const { posts } = await api("list", {});
    const ul = $("ba-list"); ul.textContent = "";
    if (!posts.length) ul.append(el("li", "No posts written here yet."));
    for (const p of posts) {
      const li = el("li", "", p.status === "live" ? "is-live" : "is-draft");
      li.append(el("span", p.status === "live" ? "LIVE" : "DRAFT", "ba-status"));
      const a = el("a", p.title); a.href = previewUrl(p); a.target = "_blank"; li.append(a, el("span", " " + p.date + " "));
      li.append(btn(p.status === "live" ? "Open" : "Preview", "btn-line", () => window.open(previewUrl(p), "_blank")));
      if (p.status !== "live") li.append(btn("Approve and publish", "btn-teal", async () => {
        if (!confirm('Have you read every fact in "' + p.title + '"? Press OK to put it on the website.')) return;
        try { await api("approve", { slug: p.slug }); $("ba-msg").textContent = "Published: " + p.title; list(); } catch (err) { $("ba-msg").textContent = err.message; }
      }));
      else li.append(btn("Take off website", "btn-line", async () => { await api("unpublish", { slug: p.slug }); list(); }));
      li.append(btn("Change", "btn-line", () => load(p.slug)));
      li.append(btn("Bin", "btn-line", async () => {
        if (!confirm('Bin "' + p.title + '"? This cannot be undone.')) return;
        await api("delete", { slug: p.slug }); if (editing === p.slug) reset(); list();
      }));
      ul.append(li);
    }
  };

  const reset = () => { editing = ""; $("ba-form").reset(); $("ba-editing").hidden = true; $("ba-new").hidden = true; $("ba-check").hidden = true; };
  const load = async slug => {
    try {
      const { post, checks } = await api("get", { slug });
      editing = post.slug;
      $("ba-origin").value = post.origin || ""; $("ba-title").value = post.title; $("ba-summary").value = post.summary;
      $("ba-body").value = post.body; $("ba-bob").value = post.bob || "";
      $("ba-editing").textContent = 'Changing "' + post.title + '". Saving makes it a draft again until you approve it.' + (post.photo ? " Leave Photo empty to keep the photo it has." : "");
      $("ba-editing").hidden = false; $("ba-new").hidden = false; $("ba-msg").textContent = "";
      showChecks(checks); $("ba-form").scrollIntoView({ behavior: "smooth" });
    } catch (err) { $("ba-msg").textContent = err.message; }
  };
  $("ba-new").onclick = reset;

  const open = async () => { await list(); $("ba-login").hidden = true; $("ba-editor").hidden = false; };
  $("ba-login").addEventListener("submit", async e => {
    e.preventDefault(); key = $("ba-key").value;
    try { await open(); sessionStorage.setItem("ba-key", key); } catch (err) { $("ba-login-msg").textContent = err.message; }
  });
  if (key) open().catch(() => sessionStorage.removeItem("ba-key"));

  // shrink the photo in the browser so it uploads fast (max 1600 px wide, JPEG)
  const shrink = file => new Promise((ok, bad) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, 1600 / img.width); const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.82)); };
    img.onerror = () => bad(new Error("That photo could not be read. Try a JPEG."));
    img.src = url;
  });
  $("ba-form").addEventListener("submit", async e => {
    e.preventDefault(); const msg = $("ba-msg"); const b = e.submitter; b.disabled = true; msg.textContent = "Saving...";
    try {
      if ($("ba-origin").value !== "self" && !$("ba-bob").value.trim()) throw new Error("Please add Bob's view: your own words, word for word.");
      const f = $("ba-photo").files[0];
      const photo = f ? await shrink(f) : "";
      const r = await api("save", { slug: editing, origin: $("ba-origin").value, title: $("ba-title").value, summary: $("ba-summary").value,
        body: $("ba-body").value, bob: $("ba-bob").value, photo });
      editing = r.slug; $("ba-new").hidden = false; $("ba-photo").value = "";
      msg.textContent = "Saved as a draft. It is not on the website yet. ";
      const a = el("a", "Open the preview"); a.href = "/post/" + r.slug + "?preview=" + r.token; a.target = "_blank"; msg.append(a);
      showChecks(r.checks); list();
    } catch (err) { msg.textContent = err.message; }
    b.disabled = false;
  });
})();
