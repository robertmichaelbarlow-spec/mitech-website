// Bob's blog editor at /blog-admin. The password is checked by the worker on every request (secret BLOG_KEY).
(() => {
  const $ = id => document.getElementById(id);
  let key = sessionStorage.getItem("ba-key") || "";
  const api = async (what, data) => {
    const r = await fetch("/api/blog/" + what, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, ...data }) });
    if (r.status === 401) throw new Error("That password is not right.");
    if (!r.ok) throw new Error((await r.text()) || "Something went wrong. Please try again.");
    return r.json();
  };
  const list = async () => {
    const { posts } = await api("list", {});
    const ul = $("ba-list"); ul.textContent = "";
    if (!posts.length) { const li = document.createElement("li"); li.textContent = "No posts written here yet."; ul.append(li); }
    for (const p of posts) {
      const li = document.createElement("li");
      const a = document.createElement("a"); a.href = "/post/" + p.slug; a.textContent = p.title; a.target = "_blank";
      const d = document.createElement("span"); d.textContent = " " + p.date + " ";
      const del = document.createElement("button"); del.type = "button"; del.className = "btn btn-line"; del.textContent = "Delete";
      del.onclick = async () => { if (!confirm("Delete \"" + p.title + "\"? This cannot be undone.")) return; await api("delete", { slug: p.slug }); list(); };
      li.append(a, d, del); ul.append(li);
    }
  };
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
    e.preventDefault(); const msg = $("ba-msg"); const btn = e.submitter; btn.disabled = true; msg.textContent = "Publishing...";
    try {
      const f = $("ba-photo").files[0];
      const photo = f ? await shrink(f) : "";
      const r = await api("save", { title: $("ba-title").value, summary: $("ba-summary").value, body: $("ba-body").value, photo });
      msg.textContent = "Published. ";
      const a = document.createElement("a"); a.href = "/post/" + r.slug; a.target = "_blank"; a.textContent = "See your post"; msg.append(a);
      e.target.reset(); list();
    } catch (err) { msg.textContent = err.message; }
    btn.disabled = false;
  });
})();
