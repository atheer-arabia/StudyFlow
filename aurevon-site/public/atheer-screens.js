/* ATHEER screens: each section becomes one full screen, shown one at a time.
   Hash links (#about, #contact, ...) switch screens. Extras: a side rail on desktop, a counter,
   a progress line, arrow/page keys, swipe on touch devices, and focus moved to each screen's heading.
   Every section stays in the page, so nothing is removed and links keep working. */
(function () {
  var groups = [
    { name: "home", label: "الرئيسية", ids: ["home"], extra: [".signature-strip"] },
    { name: "about", label: "عن أثير", ids: ["about"] },
    { name: "capabilities", label: "مجالاتنا", ids: ["capabilities"] },
    { name: "product", label: "المنتج الرئيسي", ids: ["product"] },
    { name: "ecosystem", label: "تطبيقاتنا", ids: ["ecosystem"] },
    { name: "process", label: "كيف نعمل", ids: ["process"] },
    { name: "vision", label: "الرؤية", ids: ["vision"] },
    { name: "playground", label: "جرّب MASAR", ids: ["playground"] },
    { name: "developers", label: "المطورون", ids: ["developers"] },
    { name: "project-estimator", label: "مقدّر المشروع", ids: ["project-estimator"] },
    { name: "live-metrics", label: "المؤشرات", ids: ["live-metrics"] },
    { name: "newsroom", label: "التحديثات", ids: ["newsroom"] },
    { name: "faq", label: "أسئلة شائعة", ids: ["faq"] },
    { name: "contact", label: "تواصل معنا", ids: ["contact"], extra: [".aurevon-closing-cta", "footer"] }
  ];
  var order = [];
  var byName = {};
  var labels = {};
  groups.forEach(function (g) {
    order.push(g.name);
    labels[g.name] = g.label;
    var nodes = [];
    g.ids.forEach(function (id) { var el = document.getElementById(id); if (el) nodes.push(el); });
    (g.extra || []).forEach(function (sel) { var el = document.querySelector(sel); if (el) nodes.push(el); });
    // Sections the page already hides (display:none) are not screens, so they stay hidden and get no screen.
    nodes = nodes.filter(function (el) { return getComputedStyle(el).display !== "none"; });
    byName[g.name] = nodes;
    nodes.forEach(function (el) { el.setAttribute("data-screen", g.name); });
  });
  var live = order.filter(function (n) { return byName[n].length; });
  if (!live.length) return;
  document.documentElement.classList.add("app-mode");

  // Chrome: side rail (desktop), counter, and progress line.
  var rail = document.createElement("nav");
  rail.className = "screen-rail";
  rail.setAttribute("aria-label", "التنقل بين الشاشات");
  var counter = document.createElement("div");
  counter.className = "screen-counter";
  counter.setAttribute("aria-live", "polite");
  var progress = document.createElement("div");
  progress.className = "screen-progress";
  progress.setAttribute("aria-hidden", "true");
  progress.innerHTML = "<span></span>";
  var railButtons = {};
  live.forEach(function (n) {
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("data-target", n);
    b.setAttribute("aria-label", labels[n]);
    b.innerHTML = "<span>" + labels[n] + "</span>";
    railButtons[n] = b;
    rail.appendChild(b);
  });
  rail.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-target]");
    if (b) show(b.getAttribute("data-target"));
  });
  document.body.appendChild(rail);
  document.body.appendChild(counter);
  document.body.appendChild(progress);

  // Theme: black and gold by default. The button switches to ivory and gold and remembers the choice.
  var themeBtn = document.createElement("button");
  themeBtn.type = "button";
  themeBtn.className = "screen-theme";
  function applyTheme(mode) {
    var ivory = mode === "ivory";
    document.documentElement.classList.toggle("ivory", ivory);
    themeBtn.textContent = ivory ? "أسود وذهبي" : "عاجي وذهبي";
    themeBtn.setAttribute("aria-pressed", ivory ? "true" : "false");
    themeBtn.setAttribute("aria-label", ivory ? "التبديل إلى الأسود والذهبي" : "التبديل إلى العاجي والذهبي");
  }
  themeBtn.addEventListener("click", function () {
    var next = document.documentElement.classList.contains("ivory") ? "black" : "ivory";
    applyTheme(next);
    try { localStorage.setItem("atheer-theme", next); } catch (err) {}
  });
  document.body.appendChild(themeBtn);
  var storedTheme = null;
  try { storedTheme = localStorage.getItem("atheer-theme"); } catch (err) {}
  applyTheme(storedTheme === "ivory" ? "ivory" : "black");

  var current = "home";
  function nameFromHash() {
    var h = (location.hash || "").replace(/^#/, "");
    if (h === "" || h === "main") return "home";
    if (byName[h] && byName[h].length) return h;
    var owner = document.getElementById(h);
    if (owner) { var s = owner.getAttribute("data-screen"); if (s) return s; }
    return null;
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function updateChrome(name) {
    var idx = live.indexOf(name);
    live.forEach(function (n) {
      if (railButtons[n]) {
        var on = n === name;
        railButtons[n].setAttribute("aria-current", on ? "true" : "false");
      }
    });
    counter.innerHTML = "<b>" + pad(idx + 1) + "</b><span> / " + pad(live.length) + "</span><em>" + labels[name] + "</em>";
    progress.firstChild.style.width = ((idx + 1) / live.length * 100) + "%";
  }
  function show(name, opts) {
    if (!byName[name] || !byName[name].length) name = "home";
    current = name;
    order.forEach(function (n) {
      byName[n].forEach(function (el) { el.classList.toggle("is-active", n === name); });
    });
    document.querySelectorAll(".app-mode a[href^='#']").forEach(function (a) {
      var target = (a.getAttribute("href") || "").slice(1);
      var mapped = byName[target] ? target : (document.getElementById(target) && document.getElementById(target).getAttribute("data-screen"));
      a.classList.toggle("is-current-screen", mapped === name);
    });
    updateChrome(name);
    window.scrollTo({ top: 0, behavior: "auto" });
    if (!(opts && opts.silent) && location.hash.replace(/^#/, "") !== name) {
      history.replaceState(null, "", name === "home" ? "#home" : "#" + name);
    }
    if (!(opts && opts.silent)) {
      var first = byName[name][0];
      var heading = first && first.querySelector("h1, h2");
      if (heading) {
        heading.setAttribute("tabindex", "-1");
        try { heading.focus({ preventScroll: true }); } catch (err) {}
      }
    }
    document.dispatchEvent(new CustomEvent("atheer:screen", { detail: { name: name } }));
  }
  function step(dir) {
    var i = live.indexOf(current);
    var next = i + dir;
    if (next >= 0 && next < live.length) show(live[next]);
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href^='#']");
    if (!a) return;
    var target = a.getAttribute("href").slice(1);
    var name = (byName[target] && byName[target].length) ? target : (document.getElementById(target) && document.getElementById(target).getAttribute("data-screen"));
    if (!name) return;
    e.preventDefault();
    show(name);
  });
  window.addEventListener("hashchange", function () {
    var name = nameFromHash();
    if (name) show(name, { silent: true });
  });

  // Keys: Page Down / Arrow Down go forward, Page Up / Arrow Up go back. Ignored while typing.
  document.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    if (t && t.closest && t.closest("input, textarea, select, [contenteditable], .hero-console, pre")) return;
    if (e.key === "PageDown" || e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "PageUp" || e.key === "ArrowUp") { e.preventDefault(); step(-1); }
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
    step(dx < 0 ? 1 : -1);
  }, { passive: true });
})();
