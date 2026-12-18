(() => {
  // ---------- Metinler ----------
  const TEXT = {
    tr: {
      eyebrow: "Bilgisayar Mühendisliği · MEF Üniversitesi",
      tagline: "Bilgisayarlı Görü · Makine Öğrenmesi · Paralel Hesaplama",
      open: "Staja açık",
      meta: "2027 mezunu · İstanbul",
      intro: "Bu asistan Kerim'in eğitimi, stajları, projeleri ve becerileri hakkındaki sorularını cevaplar. Diğer konulara girmez.",
      source: "Kaynak kodu",
      title: "Kerim'e Sor",
      model: "EVREN · gemma-4-31b",
      reset: "Yeni sohbet",
      note: "Cevaplar yapay zekâ ile üretilir, yalnız Kerim hakkındaki sorular cevaplanır.",
      placeholder: "Kerim hakkında bir soru yaz…",
      send: "Gönder",
      hello: "Merhaba! Ben Kerim'in portföy asistanıyım. Eğitimi, stajları, projeleri ve becerileri hakkında ne merak ediyorsan sorabilirsin.",
      netError: "Bağlantı sorunu oldu. Tekrar dener misin?",
      apiError: "Yapay zekâ servisi şu an cevap vermiyor. Biraz sonra tekrar dener misin?",
      rateError: "Kısa sürede çok soru geldi. Bir dakika bekleyip tekrar dener misin?",
      langLabel: "Switch to English",
      questions: [
        "Kerim kimdir?", "Hangi projeleri yaptı?", "Hangi stajları yaptı?", "Ne tür roller arıyor?",
        "Hangi programlama dillerini biliyor?", "Bitirme projesi ne hakkında?", "Hangi sertifikaları var?",
        "Hangi kulüplerde görev aldı?", "Kerim'le nasıl iletişime geçebilirim?"
      ]
    },
    en: {
      eyebrow: "Computer Engineering · MEF University",
      tagline: "Computer Vision · Machine Learning · Parallel Computing",
      open: "Open to internships",
      meta: "Class of 2027 · Istanbul",
      intro: "This assistant answers questions about Kerim's education, internships, projects and skills. It doesn't cover other topics.",
      source: "Source code",
      title: "Ask about Kerim",
      model: "EVREN · gemma-4-31b",
      reset: "New chat",
      note: "Answers are AI-generated. Only questions about Kerim are answered.",
      placeholder: "Ask a question about Kerim…",
      send: "Send",
      hello: "Hi! I'm Kerim's portfolio assistant. Ask me anything about his education, internships, projects or skills.",
      netError: "Connection problem. Please try again.",
      apiError: "The AI service is not responding right now. Please try again later.",
      rateError: "Too many questions in a short time. Please wait a minute.",
      langLabel: "Türkçeye geç",
      questions: [
        "Who is Kerim?", "What projects has he built?", "Which internships has he done?", "What roles is he looking for?",
        "Which programming languages does he know?", "What is his graduation project about?", "Which certificates does he have?",
        "Which student clubs was he part of?", "How can I contact Kerim?"
      ]
    }
  };

  const $ = id => document.getElementById(id);
  const log = $("log"), form = $("form"), input = $("input"), send = $("send"),
        count = $("count"), chips = $("chips"), langBtn = $("lang"), resetBtn = $("reset");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* gizli pencere vb. */ } }
  };
  let lang = store.get("kerime-sor-lang") ||
    ((navigator.language || "tr").toLowerCase().startsWith("tr") ? "tr" : "en");
  let T = TEXT[lang];

  let history = [];        // {role, content, sig?}
  let asked = new Set();   // önerilerden sorulmuş olanların sırası (indeks)
  let busy = false;

  // ---------- Model çıktısını güvenli çizme (HTML değil, DOM düğümleri) ----------
  // Desteklenen: [metin](https://...), çıplak https:// linkleri, **kalın**, "- " maddeleri.
  const TOKEN = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()"'`]+)|\*\*([^*\n]{1,200})\*\*/g;
  function safeUrl(u) {
    try {
      const x = new URL(u);
      return x.protocol === "https:" || x.protocol === "http:" ? x.href : null;
    } catch { return null; }
  }
  function link(url, label) {
    const a = document.createElement("a");
    a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.textContent = label;
    return a;
  }
  function render(el, text) {
    text = text.replace(/^[ \t]*[-*] /gm, "• ");
    let last = 0;
    for (const m of text.matchAll(TOKEN)) {
      el.append(text.slice(last, m.index));
      last = m.index + m[0].length;
      if (m[4]) {
        const b = document.createElement("strong");
        b.textContent = m[4];
        el.append(b);
      } else if (m[1]) {
        const url = safeUrl(m[2]);
        el.append(url ? link(url, m[1]) : m[0]);
      } else {
        const raw = m[3].replace(/[.,;:!?]+$/, "");
        const url = safeUrl(raw);
        el.append(url ? link(url, raw) : raw, m[3].slice(raw.length));
      }
    }
    el.append(text.slice(last));
  }

  // Kelime kelime belirme: metin düğümlerini kelime span'lerine böler (yalnız textContent kullanır).
  function reveal(el) {
    if (reduceMotion) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let i = 0;
    const total = el.textContent.split(/\s+/).length;
    const step = Math.min(28, 1100 / Math.max(total, 1)); // uzun cevap da ~1 sn'de tamamlanır
    for (const node of nodes) {
      const frag = document.createDocumentFragment();
      for (const part of node.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.append(part); continue; }
        const s = document.createElement("span");
        s.className = "w";
        s.textContent = part;
        s.style.animationDelay = (i++ * step) + "ms";
        frag.append(s);
      }
      node.replaceWith(frag);
    }
  }

  function mark(size) {
    const m = document.createElement("div");
    m.className = "bot-mark"; m.setAttribute("aria-hidden", "true");
    m.textContent = "</>";
    return m;
  }

  function add(kind, text, animate) {
    const row = document.createElement("div");
    row.className = "row " + kind;
    const msg = document.createElement("div");
    msg.className = "msg";
    if (kind === "bot") { render(msg, text); if (animate) reveal(msg); }
    else msg.textContent = text;
    if (kind !== "user") row.append(mark());
    row.append(msg);
    log.append(row);
    log.scrollTop = log.scrollHeight;
    return row;
  }

  function typing() {
    const row = document.createElement("div");
    row.className = "row bot";
    const msg = document.createElement("div");
    msg.className = "msg typing";
    for (let i = 0; i < 3; i++) msg.append(document.createElement("span"));
    row.append(mark(), msg);
    log.append(row);
    log.scrollTop = log.scrollHeight;
    return row;
  }

  // ---------- Soru önerileri ----------
  function showChips(n) {
    chips.replaceChildren();
    const next = T.questions.map((q, i) => [q, i]).filter(([, i]) => !asked.has(i)).slice(0, n);
    for (const [q, i] of next) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = q;
      b.addEventListener("click", () => { asked.add(i); ask(q); });
      chips.append(b);
    }
    chips.hidden = next.length === 0;
  }

  // ---------- Dil ----------
  function applyLang() {
    T = TEXT[lang];
    document.documentElement.lang = lang;
    document.title = lang === "tr" ? "Kerim'e Sor" : "Ask about Kerim";
    document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = T[el.dataset.i18n]; });
    input.placeholder = T.placeholder;
    send.setAttribute("aria-label", T.send);
    langBtn.replaceChildren();
    const tr = document.createElement(lang === "tr" ? "b" : "span"); tr.textContent = "TR";
    const en = document.createElement(lang === "en" ? "b" : "span"); en.textContent = "EN";
    langBtn.append(tr, " / ", en);
    langBtn.title = T.langLabel;
  }

  // Dokunmatik cihazlarda kendiliğinden odaklanma klavyeyi açıp sayfayı kaydırır; orada yapma.
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  function focusInput() { if (finePointer) input.focus(); }

  function resetChat() {
    history = []; asked = new Set();
    log.replaceChildren();
    add("bot", T.hello, true);
    showChips(4);
    focusInput();
  }

  // ---------- Gönderme ----------
  function setBusy(v) {
    busy = v;
    send.disabled = v || !input.value.trim();
    chips.querySelectorAll("button").forEach(b => { b.disabled = v; });
  }

  async function ask(q) {
    q = q.trim().slice(0, 500);
    if (!q || busy) return;
    const qi = T.questions.indexOf(q);
    if (qi >= 0) asked.add(qi);
    chips.hidden = true;
    add("user", q);
    history.push({ role: "user", content: q });
    input.value = ""; resize(); updateCount();
    setBusy(true);
    const wait = typing();
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-6) })
      });
      const data = await r.json().catch(() => ({}));
      wait.remove();
      if (r.ok && data.reply) {
        add("bot", data.reply, true);
        history.push({ role: "assistant", content: data.reply, sig: data.sig });
      } else {
        history.pop();
        add("error", r.status === 429 ? T.rateError : T.apiError);
      }
    } catch {
      wait.remove();
      history.pop();
      add("error", T.netError);
    } finally {
      setBusy(false);
      showChips(3);
      focusInput();
    }
  }

  function resize() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 140) + "px"; }
  function updateCount() { count.textContent = input.value.length + "/500"; send.disabled = busy || !input.value.trim(); }

  input.addEventListener("input", () => { resize(); updateCount(); });
  input.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); }
  });
  form.addEventListener("submit", e => { e.preventDefault(); ask(input.value); });
  langBtn.addEventListener("click", () => {
    lang = lang === "tr" ? "en" : "tr";
    store.set("kerime-sor-lang", lang);
    applyLang();
    if (history.length === 0) resetChat(); else showChips(3);
  });
  resetBtn.addEventListener("click", () => { if (!busy) resetChat(); });

  applyLang();
  resetChat();
  updateCount();
})();
