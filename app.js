(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const KEY = "haqqak_muse_requests_v1";
  const LKEY = "haqqak_muse_lang";
  const state = { lang: "ar", who: "resident", route: null, style: "formal", view: "home", guide: "work", current: null };

  const extra = (k) => (HK.i18nExtra[state.lang] && HK.i18nExtra[state.lang][k]) || (HK.i18nExtra.ar && HK.i18nExtra.ar[k]);
  const t = (k) => (HK.i18n[state.lang] && HK.i18n[state.lang][k]) || extra(k) || HK.i18n.ar[k] || k;
  const rname = (id) => (HK.routeNames[id] && (HK.routeNames[id][state.lang] || HK.routeNames[id].ar)) || id;
  const routeById = (id) => HK.routes.find(r => r.id === id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const guideChrome = (id) => (HK.guideText[state.lang] && HK.guideText[state.lang][id]) || {};
  const guideBodyTranslated = (id) => {
    if (state.lang === "ar") return true;
    const g = guideChrome(id);
    return Array.isArray(g.evidence) && Array.isArray(g.steps);
  };

  function store() { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } }
  function saveStore(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} }

  let toastTimer;
  function toast(msg) { const el = $("#toast"); el.textContent = msg; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, 1800); }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast(t("copied")); return; } catch {}
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); toast(t("copied")); } catch {}
    ta.remove();
  }

  /* ---------- sensitive data detection ---------- */
  const SENSITIVE = [
    /(?<!\d)[12]\d{9}(?!\d)/,                       // national ID / iqama
    /\bSA\s?\d{2}(?:\s?[A-Z0-9]{2}){10}\b/i,        // Saudi IBAN
    /(?<!\d)(?:\d[ -]?){15,24}(?!\d)/,              // long card/account numbers
    /(رمز\s*(التحقق|التفعيل)|كلمة\s*(المرور|السر)|\botp\b|password|verification code)/i
  ];
  function hasSensitive(...vals) { const s = vals.join(" "); return SENSITIVE.some(re => re.test(s)); }

  /* ---------- the letter's facts must be in Arabic ---------- */
  // Product names, company names and links are normal in an Arabic complaint. Two of these words mean a sentence in English or Filipino.
  const FOREIGN_SENTENCE = /^(i|my|me|we|he|she|they|is|was|are|were|not|did|has|have|had|ang|ng|mga|hindi|ko|ako|sa|ay)$/i;
  // Urdu shares the script. Arabic never uses the first set; dialect spelling and other keyboards can put the second in Arabic text, so only a high share counts.
  const URDU_ONLY = "ٹڈڑںےۓ", URDU_LIKELY = "ہۂۃھکگیپچژ";
  function needsArabicFacts(text) {
    const words = text.split(/\s+/).filter(w => /\p{L}/u.test(w));
    const foreign = words.filter(w => !/\p{Script=Arabic}/u.test(w));
    if ((words.length - foreign.length) * 4 < words.length) return true;
    if (foreign.filter(w => FOREIGN_SENTENCE.test(w.replace(/[^\p{L}]/gu, ""))).length > 1) return true;
    const letters = text.match(/(?=\p{L})\p{Script=Arabic}/gu) || [];
    return letters.some(c => URDU_ONLY.includes(c)) || letters.filter(c => URDU_LIKELY.includes(c)).length > letters.length * 0.3;
  }

  /* ---------- route detection ---------- */
  function detectRoute(text) {
    const s = text.toLowerCase();
    let best = null, score = 0;
    for (const r of HK.routes) {
      let sc = 0;
      for (const k of r.kw) if (s.includes(k.toLowerCase())) sc += k.length > 4 ? 2 : 1;
      if (sc > score) { score = sc; best = r.id; }
    }
    return best || "other";
  }

  /* ---------- letter generation (Arabic) ---------- */
  const WHO_AR = { resident: "مقيماً في المملكة العربية السعودية", visitor: "زائراً للمملكة العربية السعودية", citizen: "مواطناً سعودياً" };
  function fmtDate(d = new Date()) {
    try { return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric" }).format(d) + " الموافق " + new Intl.DateTimeFormat("ar", { day: "numeric", month: "long", year: "numeric" }).format(d); }
    catch { return d.toLocaleDateString("ar"); }
  }
  function cleanDesc(s) { return s.trim().replace(/\s+/g, " ").replace(/[.،,]+$/, ""); }

  function buildLetter(r, inp) {
    const desc = cleanDesc(inp.problem) || HK.routeNames[r.id].ar;
    const name = inp.name.trim(), ref = inp.ref.trim(), city = inp.city.trim();
    const date = fmtDate();
    const refLine = ref ? "\nالإشارة: الطلب رقم (" + ref + ")" : "";
    const sign = "مقدم الطلب: " + (name || "........................") + (city ? "\nالمدينة: " + city : "") + "\nالتاريخ: " + date + "\nالتوقيع: ........................";
    if (inp.style === "brief") {
      return [
        "التاريخ: " + date,
        "",
        r.to + "،",
        "الموضوع: " + r.subject + refLine.replace("\n", " — "),
        "",
        "السلام عليكم ورحمة الله وبركاته،",
        "",
        "أتقدم إليكم بصفتي " + WHO_AR[inp.who] + " بخصوص ما يلي: " + desc + ".",
        "",
        r.askBrief,
        "",
        "وتقبلوا تحياتي،",
        "",
        sign
      ].join("\n");
    }
    return [
      "التاريخ: " + date,
      "",
      r.to + "،" + refLine,
      "",
      "الموضوع: " + r.subject,
      "",
      "السلام عليكم ورحمة الله وبركاته، وبعد:",
      "",
      "أتقدم إلى سعادتكم بصفتي " + WHO_AR[inp.who] + " بهذا الخطاب، راجياً التكرم بالاطلاع على الموضوع التالي:",
      "",
      "أولاً — الوقائع:",
      desc + ".",
      "",
      "ثانياً — الطلب:",
      r.ask,
      "",
      "ثالثاً — المرفقات:",
      ...r.attach.map((a, i) => (i + 1) + ". " + a),
      "",
      "آمل أن يحظى طلبي بعنايتكم واهتمامكم، وأتطلع إلى ردكم بما ترونه مناسباً.",
      "",
      "وتفضلوا بقبول فائق الاحترام والتقدير،",
      "",
      sign
    ].join("\n");
  }

  function buildSummary(r, inp) {
    const desc = cleanDesc(inp.problem) || HK.routeNames[r.id].ar;
    const parts = ["نوع الطلب: " + HK.routeNames[r.id].ar, "صفة مقدم الطلب: " + WHO_AR[inp.who], "الموضوع: " + desc + "."];
    if (inp.ref.trim()) parts.push("رقم المرجع: " + inp.ref.trim());
    if (inp.city.trim()) parts.push("المدينة: " + inp.city.trim());
    parts.push("المطلوب: " + r.askBrief);
    return parts.join("\n");
  }

  function fullText(item) {
    const r = routeById(item.route);
    return [item.letter, "", "— ملخص لنموذج الجهة —", item.summary, "", "— المرفقات —", ...r.attach.map((a, i) => (i + 1) + ". " + a), "", "— مهلة التصعيد —", r.deadline, "", "— القناة الرسمية —", channelText(r)].join("\n");
  }
  function channelText(r) {
    const c = r.channel; let s = c.name;
    if (c.url) s += "\n" + c.url;
    if (c.phone) s += "\n" + c.phoneLabel + ": " + c.phone;
    if (c.extra) s += "\n" + c.extra.label + ": " + c.extra.phone + " — " + c.extra.url;
    return s;
  }

  /* ---------- one H1 per view, and the skip link follows it ---------- */
  const VIEW_HEADING = { home: "#t-hero", rights: "#rights-heading", requests: "#t-req-title" };
  function setHeading(el, tag) {
    if (el.tagName === tag) return;
    const next = document.createElement(tag);
    for (const attr of el.attributes) next.setAttribute(attr.name, attr.value);
    next.append(...el.childNodes);
    el.replaceWith(next);
  }
  function syncView() {
    for (const [view, sel] of Object.entries(VIEW_HEADING)) setHeading($(sel), view === state.view ? "H1" : "H2");
    const skip = $("#t-skip");
    skip.setAttribute("href", VIEW_HEADING[state.view]);
    skip.textContent = t(state.view === "home" ? "skip" : "skip_" + state.view);
  }

  // Marks the Arabic inside a translated label such as "Resident · مقيم" so screen readers switch voice.
  const markArabic = (s) => state.lang === "ar" || state.lang === "ur" ? esc(s) : esc(s).replace(/[\u0600-\u06FF]+/g, '<span lang="ar">$&</span>');

  /* ---------- rendering ---------- */
  function applyLang() {
    const L = HK.langs.find(l => l.code === state.lang) || HK.langs[0];
    document.documentElement.lang = L.code; document.documentElement.dir = L.dir;
    document.title = t("title");
    const map = { "t-tag": "tag", "t-rights": "rights", "t-requests": "requests", "t-who": "who",
      "t-hero": "hero", "t-lead": "lead", "t-notgov": "notgov", "t-about": "about", "t-routes": "routes", "t-routes-hint": "routes_hint", "t-problem-label": "problem_label", "t-privacy-note": "privacy_note",
      "t-style": "style", "style-formal": "formal", "style-brief": "brief", "t-name": "name", "t-ref": "ref", "t-city": "city", "t-generate": "generate",
      "t-rights-title": "rights_title", "t-rights-lead": "rights_lead", "t-req-title": "req_title", "t-req-lead": "req_lead", "t-foot1": "foot1", "t-foot2": "foot2", "t-terms": "terms", "t-privacy": "privacy",
      "t-privacy-page": "privacy_page", "t-downloads": "downloads" };
    for (const [id, k] of Object.entries(map)) { const el = document.getElementById(id); if (el) el.textContent = t(k); }
    for (const who of ["resident", "visitor", "citizen"]) $("#who-" + who).innerHTML = markArabic(t(who));
    $("#problem").placeholder = t("placeholder");
    $("#who-note").textContent = t("note_" + state.who);
    $(".tabs").setAttribute("aria-label", t("nav"));
    $("#guide-tabs").setAttribute("aria-label", t("guide_tabs"));
    $("#modal-close").setAttribute("aria-label", t("close"));
    renderRoutes(); renderGuides(); renderRequests();
    if (state.current) renderResult(state.current);
    syncView();
  }

  // The cards are in index.html in Arabic. Only their text and selected state change here.
  function renderRoutes() {
    $$("#routes [data-route]").forEach(el => {
      const id = el.dataset.route, on = state.route === id;
      el.classList.toggle("active", on); el.setAttribute("aria-pressed", on);
      $("b", el).textContent = rname(id);
      if (id === "other") { $("small", el).textContent = t("auto_hint"); return; }
      if (el.classList.contains("big")) return;
      $("small", el)?.remove();
      if (state.lang !== "ar") $("b", el).insertAdjacentHTML("afterend", '<small lang="ar">' + esc(HK.routeNames[id].ar) + '</small>');
    });
  }

  function channelHtml(r) {
    const c = r.channel;
    let h = '<div class="v">' + esc(c.name) + '</div>';
    if (c.url) h += '<div><a href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(c.url.replace(/^https?:\/\//, "")) + '</a></div>';
    if (c.phone) h += '<div>' + esc(c.phoneLabel) + ': <a href="tel:' + esc(c.phone) + '" dir="ltr">' + esc(c.phone) + '</a></div>';
    if (c.extra) h += '<div>' + esc(c.extra.label) + ': <a href="tel:' + esc(c.extra.phone) + '" dir="ltr">' + esc(c.extra.phone) + '</a> · <a href="' + esc(c.extra.url) + '" target="_blank" rel="noopener">' + esc(c.extra.url.replace(/^https?:\/\//, "")) + '</a></div>';
    return h;
  }

  function renderResult(item) {
    const r = routeById(item.route);
    const box = $("#result");
    const note = state.lang !== "ar" ? '<p class="privacy-note">' + esc(t("letter_note")) + '</p>' : "";
    box.innerHTML =
      '<div class="detected">' + esc(item.auto ? t("detected") : t("chosen")) + ' <b lang="ar">' + esc(HK.routeNames[r.id].ar) + '</b>' + (state.lang !== "ar" ? ' · ' + esc(rname(r.id)) : "") + '</div>' + note +
      '<div class="block"><h3><span class="n">1</span>' + esc(t("letter")) + '<button class="mini" data-copy="letter">' + esc(t("copy")) + '</button></h3><div class="letter" id="out-letter" lang="ar" dir="rtl">' + esc(item.letter) + '</div></div>' +
      '<div class="block"><h3><span class="n">2</span>' + esc(t("summary")) + '<button class="mini" data-copy="summary">' + esc(t("copy")) + '</button></h3><div class="summary" id="out-summary" lang="ar" dir="rtl">' + esc(item.summary) + '</div></div>' +
      '<div class="block"><h3><span class="n">3</span>' + esc(t("attach")) + '</h3><ul class="checks" lang="ar">' + r.attach.map(a => '<li><label><input type="checkbox"><span>' + esc(a) + '</span></label></li>').join("") + '</ul></div>' +
      '<div class="block"><h3><span class="n">4</span>' + esc(t("deadline")) + '</h3><div class="meta"><div class="v" style="font-weight:400" lang="ar">' + esc(r.deadline) + '</div></div>' +
        '<h3 style="margin-top:14px"><span class="n">5</span>' + esc(t("channel")) + '</h3><div class="meta" lang="ar">' + channelHtml(r) + '</div>' +
        '<h3 style="margin-top:14px">' + esc(t("steps")) + '</h3><ol class="checks" lang="ar" style="padding-inline-start:20px;list-style:decimal">' + r.steps.map(s => '<li style="display:list-item">' + esc(s) + '</li>').join("") + '</ol></div>' +
      '<div class="actions"><button class="btn primary" data-copy="all">' + esc(t("copyall")) + '</button><button class="btn" id="btn-print">' + esc(t("print")) + '</button><button class="btn" id="btn-save">' + esc(t("save")) + '</button></div>';
    box.hidden = false;
  }

  function renderGuides() {
    // Updated in place: replacing the buttons would drop keyboard focus mid-navigation.
    $$("#guide-tabs [data-guide]").forEach(el => {
      const on = el.dataset.guide === state.guide;
      el.classList.toggle("active", on); el.setAttribute("aria-selected", on); el.tabIndex = on ? 0 : -1;
      el.textContent = guideChrome(el.dataset.guide).name;
    });
    const fallback = $("#guide-fallback");
    const panel = $("#guide");
    const translated = guideBodyTranslated(state.guide);
    panel.setAttribute("aria-labelledby", "gtab-" + state.guide);
    panel.hidden = !translated;
    fallback.hidden = translated;
    if (!translated) { fallback.textContent = t("guides_ar_only"); return; }
    const g = { ...HK.guides.find(x => x.id === state.guide), ...guideChrome(state.guide) };
    panel.innerHTML = '<h2>' + esc(g.name) + '</h2><p class="sub">' + esc(g.sub) + '</p>' +
      '<h3>' + esc(t("evidence")) + '</h3><ul>' + g.evidence.map(e => '<li>' + esc(e) + '</li>').join("") + '</ul>' +
      '<h3>' + esc(t("gsteps")) + '</h3><ol>' + g.steps.map(s => '<li><span>' + esc(s) + '</span></li>').join("") + '</ol>' +
      '<div class="note">' + esc(g.note) + '</div>' +
      '<div class="channel">' + esc(g.channel) + '</div>' +
      '<div class="channel-actions"><a class="btn" href="' + esc(g.url) + '" target="_blank" rel="noopener">' + esc(t("open_channel")) + '</a><a class="btn" href="tel:' + esc(g.phone) + '" dir="ltr">📞 ' + esc(g.phone) + '</a></div>';
  }

  function renderRequests() {
    const list = store();
    const badge = $("#req-count"); badge.hidden = !list.length; badge.textContent = list.length;
    const box = $("#req-list");
    if (!list.length) {
      box.innerHTML = '<div class="empty"><div class="folder">🗀</div><p>' + esc(t("empty")) + '</p><button class="cta inline" data-view="home">' + esc(t("first")) + '</button></div>';
      return;
    }
    box.innerHTML = list.map(it => {
      const d = new Date(it.created);
      return '<div class="req" data-id="' + esc(it.id) + '"><div class="req-head"><b><span lang="ar">' + esc(HK.routeNames[it.route].ar) + '</span>' + (state.lang !== "ar" ? ' · ' + esc(rname(it.route)) : "") + '</b><time>' + esc(d.toLocaleString(state.lang === "ar" ? "ar-SA" : state.lang)) + '</time></div>' +
        '<div class="req-desc"' + (needsArabicFacts(it.problem) ? "" : ' lang="ar"') + '>' + esc(it.problem) + '</div>' +
        '<div class="actions"><button class="btn" data-req="open">' + esc(t("open")) + '</button><button class="btn" data-req="copy">' + esc(t("copy")) + '</button><button class="btn" data-req="print">' + esc(t("print")) + '</button><button class="btn danger" data-req="del">' + esc(t("del")) + '</button></div>' +
        '<div class="letter" lang="ar" hidden>' + esc(it.letter) + '</div></div>';
    }).join("");
  }

  function showView(v) {
    state.view = v;
    $("#view-home").hidden = v !== "home";
    $("#view-rights").hidden = v !== "rights";
    $("#view-requests").hidden = v !== "requests";
    $("#tab-rights").classList.toggle("active", v === "rights");
    $("#tab-requests").classList.toggle("active", v === "requests");
    $("#tab-rights").setAttribute("aria-pressed", v === "rights" ? "true" : "false");
    $("#tab-requests").setAttribute("aria-pressed", v === "requests" ? "true" : "false");
    if (v === "requests") renderRequests();
    syncView();
    window.scrollTo({ top: 0 });
  }

  function generate() {
    const problem = $("#problem").value;
    const err = $("#form-err"); err.hidden = true;
    const arabicWarn = $("#arabic-warn"); arabicWarn.hidden = true;
    if (!problem.trim() && !state.route) { err.textContent = t("need_problem"); err.hidden = false; $("#problem").focus(); return; }
    const fields = [problem, $("#f-name").value, $("#f-ref").value, $("#f-city").value];
    const warn = $("#sensitive-warn");
    if (hasSensitive(...fields)) { warn.textContent = t("sensitive"); warn.hidden = false; warn.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    warn.hidden = true;
    if (needsArabicFacts(problem)) {
      arabicWarn.textContent = t("need_arabic"); arabicWarn.hidden = false;
      $("#problem").focus({ preventScroll: true });
      arabicWarn.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    let route = state.route, auto = false;
    if (!route || route === "other") { const d = detectRoute(problem); if (d !== "other" || !route) { route = d; auto = true; } }
    const r = routeById(route);
    const inp = { problem, name: $("#f-name").value, ref: $("#f-ref").value, city: $("#f-city").value, style: state.style, who: state.who };
    state.current = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), route, auto, problem: cleanDesc(problem), letter: buildLetter(r, inp), summary: buildSummary(r, inp), created: new Date().toISOString() };
    renderResult(state.current);
    $("#result").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function saveCurrent(item) {
    const list = store();
    if (list.some(x => x.letter === item.letter)) { toast(t("already")); return; }
    list.unshift({ id: item.id, route: item.route, problem: item.problem, letter: item.letter, summary: item.summary, created: item.created });
    saveStore(list); renderRequests(); toast(t("saved"));
  }

  function printItem(item) {
    if (item !== state.current) { state.current = item; }
    showView("home"); renderResult(state.current);
    setTimeout(() => window.print(), 50);
  }

  /* ---------- radio groups: roving tabindex + arrows (RTL-aware) ---------- */
  function selectRadio(group, el) { group.forEach(b => { const a = b === el; b.classList.toggle("active", a); b.setAttribute("aria-checked", a); b.tabIndex = a ? 0 : -1; }); }
  document.addEventListener("keydown", (e) => {
    const tab = e.target.closest && e.target.closest('[role="tab"]');
    if (tab) {
      const tabs = [...tab.closest('[role="tablist"]').querySelectorAll('[role="tab"]')];
      const rtl = document.documentElement.dir === "rtl";
      let i = tabs.indexOf(tab), n = null;
      if (e.key === "ArrowRight") n = (i + (rtl ? -1 : 1) + tabs.length) % tabs.length;
      else if (e.key === "ArrowLeft") n = (i + (rtl ? 1 : -1) + tabs.length) % tabs.length;
      else if (e.key === "Home") n = 0;
      else if (e.key === "End") n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); tabs[n].focus(); tabs[n].click(); }
      return;
    }
    const el = e.target.closest && e.target.closest('[role="radio"]'); if (!el) return;
    const group = [...el.closest('[role="radiogroup"]').querySelectorAll('[role="radio"]')];
    const rtl = document.documentElement.dir === "rtl";
    let i = group.indexOf(el), n = null;
    if (e.key === "ArrowDown") n = (i + 1) % group.length;
    else if (e.key === "ArrowUp") n = (i - 1 + group.length) % group.length;
    else if (e.key === "ArrowRight") n = (i + (rtl ? -1 : 1) + group.length) % group.length;
    else if (e.key === "ArrowLeft") n = (i + (rtl ? 1 : -1) + group.length) % group.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = group.length - 1;
    if (n === null) return;
    e.preventDefault(); group[n].focus(); group[n].click();
  });

  /* ---------- modal focus trap ---------- */
  let modalReturn = null;
  function openModal(kind, opener) {
    modalReturn = opener || document.activeElement;
    $("#modal-title").textContent = t(kind); $("#modal-body").innerHTML = t(kind + "_body");
    $("#modal").hidden = false; $("#modal-close").focus();
  }
  function closeModal() { $("#modal").hidden = true; if (modalReturn && modalReturn.focus) modalReturn.focus(); modalReturn = null; }
  document.addEventListener("keydown", (e) => {
    if ($("#modal").hidden) return;
    if (e.key === "Escape") { e.preventDefault(); closeModal(); return; }
    if (e.key !== "Tab") return;
    const f = [...$("#modal").querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x => !x.hidden && x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---------- events ---------- */
  document.addEventListener("click", (e) => {
    const el = e.target.closest("button, .brand");
    if (!el) { if (e.target.id === "modal") closeModal(); return; }
    if (el.classList.contains("brand")) return showView("home");
    if (el.dataset.view) return showView(el.dataset.view);
    if (el.classList.contains("tab")) return showView(state.view === el.dataset.view ? "home" : el.dataset.view);
    if (el.dataset.who) { selectRadio($$(".pill"), el); state.who = el.dataset.who; $("#who-note").textContent = t("note_" + state.who); return; }
    if (el.dataset.route) { state.route = state.route === el.dataset.route ? null : el.dataset.route; renderRoutes(); if (state.route) $("#problem").focus({ preventScroll: true }); return; }
    if (el.dataset.style) { selectRadio($$(".seg-btn"), el); state.style = el.dataset.style; return; }
    if (el.id === "generate") return generate();
    if (el.dataset.copy && state.current) { const k = el.dataset.copy; return copyText(k === "all" ? fullText(state.current) : state.current[k]); }
    if (el.id === "btn-print") return printItem(state.current);
    if (el.id === "btn-save" && state.current) return saveCurrent(state.current);
    if (el.dataset.guide) { state.guide = el.dataset.guide; return renderGuides(); }
    if (el.dataset.req) {
      const id = el.closest(".req").dataset.id; const list = store(); const it = list.find(x => x.id === id); if (!it) return;
      if (el.dataset.req === "open") { const l = el.closest(".req").querySelector(".letter"); l.hidden = !l.hidden; return; }
      if (el.dataset.req === "copy") return copyText(fullText(it));
      if (el.dataset.req === "print") return printItem({ ...it, auto: false });
      if (el.dataset.req === "del") { if (confirm(t("confirm_del"))) { saveStore(list.filter(x => x.id !== id)); renderRequests(); } return; }
    }
    if (el.dataset.modal) { openModal(el.dataset.modal, el); return; }
    if (el.id === "modal-close") { closeModal(); return; }
  });
  $("#lang").addEventListener("change", (e) => { state.lang = e.target.value; try { localStorage.setItem(LKEY, state.lang); } catch {} applyLang(); });
  $("#problem").addEventListener("input", () => { $("#sensitive-warn").hidden = true; $("#arabic-warn").hidden = true; });

  /* ---------- init ---------- */
  $("#lang").innerHTML = HK.langs.map(l => '<option value="' + l.code + '" lang="' + l.code + '">' + l.name + '</option>').join("");
  try { const s = localStorage.getItem(LKEY); if (s && HK.i18n[s]) state.lang = s; } catch {}
  $("#lang").value = state.lang;
  applyLang();
  window.HKTest = { detectRoute, buildLetter, needsArabicFacts };
})();
