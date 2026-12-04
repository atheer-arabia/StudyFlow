/* ATHEER screens: each section becomes one full screen, shown one at a time.
   Hash links (#about, #contact, ...) switch screens; swipe moves to the next or previous screen on touch devices.
   Every section stays in the page, so nothing is removed and links keep working. */
(function () {
  var groups = [
    { name: "home", ids: ["home"], extra: [".signature-strip"] },
    { name: "about", ids: ["about"] },
    { name: "capabilities", ids: ["capabilities"] },
    { name: "product", ids: ["product"] },
    { name: "ecosystem", ids: ["ecosystem"] },
    { name: "process", ids: ["process"] },
    { name: "vision", ids: ["vision"] },
    { name: "playground", ids: ["playground"] },
    { name: "developers", ids: ["developers"] },
    { name: "project-estimator", ids: ["project-estimator"] },
    { name: "live-metrics", ids: ["live-metrics"] },
    { name: "newsroom", ids: ["newsroom"] },
    { name: "faq", ids: ["faq"] },
    { name: "contact", ids: ["contact"], extra: [".aurevon-closing-cta", "footer"] }
  ];
  var order = [];
  var byName = {};
  groups.forEach(function (g) {
    order.push(g.name);
    var nodes = [];
    g.ids.forEach(function (id) { var el = document.getElementById(id); if (el) nodes.push(el); });
    (g.extra || []).forEach(function (sel) { var el = document.querySelector(sel); if (el) nodes.push(el); });
    byName[g.name] = nodes;
    nodes.forEach(function (el) { el.setAttribute("data-screen", g.name); });
  });
  if (!order.some(function (n) { return byName[n].length; })) return;
  document.documentElement.classList.add("app-mode");

  var current = "home";
  function nameFromHash() {
    var h = (location.hash || "").replace(/^#/, "");
    if (h === "" || h === "main") return "home";
    if (byName[h]) return h;
    var owner = document.getElementById(h);
    if (owner) { var s = owner.getAttribute("data-screen"); if (s) return s; }
    return null;
  }
  function show(name, opts) {
    if (!byName[name]) name = "home";
    current = name;
    order.forEach(function (n) {
      byName[n].forEach(function (el) { el.classList.toggle("is-active", n === name); });
    });
    document.querySelectorAll(".app-mode a[href^='#']").forEach(function (a) {
      var target = (a.getAttribute("href") || "").slice(1);
      var mapped = byName[target] ? target : (document.getElementById(target) && document.getElementById(target).getAttribute("data-screen"));
      a.classList.toggle("is-current-screen", mapped === name);
    });
    window.scrollTo({ top: 0, behavior: "auto" });
    if (!(opts && opts.silent) && location.hash.replace(/^#/, "") !== name) {
      history.replaceState(null, "", name === "home" ? "#home" : "#" + name);
    }
    document.dispatchEvent(new CustomEvent("atheer:screen", { detail: { name: name } }));
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href^='#']");
    if (!a) return;
    var target = a.getAttribute("href").slice(1);
    var name = byName[target] ? target : (document.getElementById(target) && document.getElementById(target).getAttribute("data-screen"));
    if (!name) return;
    e.preventDefault();
    show(name);
  });
  window.addEventListener("hashchange", function () {
    var name = nameFromHash();
    if (name) show(name, { silent: true });
  });

  var startName = nameFromHash() || "home";
  show(startName, { silent: true });

  var sx = null, sy = null;
  document.addEventListener("touchstart", function (e) {
    if (e.touches.length !== 1) { sx = sy = null; return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener("touchend", function (e) {
    if (sx === null) return;
    var t = e.changedTouches[0];
    var dx = t.clientX - sx, dy = t.clientY - sy;
    sx = sy = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable], .hero-console, pre, code")) return;
    var i = order.indexOf(current);
    var next = dx < 0 ? i + 1 : i - 1;
    while (next >= 0 && next < order.length && !byName[order[next]].length) next += dx < 0 ? 1 : -1;
    if (next >= 0 && next < order.length) show(order[next]);
  }, { passive: true });
})();
