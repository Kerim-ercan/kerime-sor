(() => {
  const EN = !(navigator.language || "tr").toLowerCase().startsWith("tr");
  const T = EN ? {
    title: "Ask about Kerim",
    subtitle: "Ask anything about Kerim Ercan's background and work.",
    note: "Answers are AI-generated. Only questions about Kerim are answered.",
    placeholder: "Ask a question about Kerim…",
    hello: "Hi! I can tell you about Kerim's education, internships, projects and skills. What would you like to know?",
    chips: ["Who is Kerim?", "What projects has he built?", "Which internships has he done?", "What roles is he looking for?"],
    netError: "Connection problem. Please try again.",
    apiError: "The AI service is not responding right now. Please try again later.",
    rateError: "Too many questions in a short time. Please wait a minute.",
    send: "Send"
  } : {
    title: "Kerim'e Sor",
    subtitle: "Kerim Ercan hakkında merak ettiklerini sor.",
    note: "Cevaplar yapay zekâ ile üretilir, yalnız Kerim hakkındaki sorular cevaplanır.",
    placeholder: "Kerim hakkında bir soru yaz…",
    hello: "Merhaba! Kerim'in eğitimi, stajları, projeleri ve becerileri hakkında soru sorabilirsin. Ne öğrenmek istersin?",
    chips: ["Kerim kimdir?", "Hangi projeleri yaptı?", "Hangi stajları yaptı?", "Ne tür roller arıyor?"],
    netError: "Bağlantı sorunu oldu. Tekrar dener misin?",
    apiError: "Yapay zekâ servisi şu an cevap vermiyor. Biraz sonra tekrar dener misin?",
    rateError: "Kısa sürede çok soru geldi. Bir dakika bekleyip tekrar dener misin?",
    send: "Gönder"
  };

  document.documentElement.lang = EN ? "en" : "tr";
  document.title = T.title;
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = T[el.dataset.i18n]; });

  const log = document.getElementById("log");
  const scroller = document.getElementById("scroll");
  const form = document.getElementById("form");
  const input = document.getElementById("input");
  const send = document.getElementById("send");
  const count = document.getElementById("count");
  const chips = document.getElementById("chips");
  input.placeholder = T.placeholder;
  send.setAttribute("aria-label", T.send);

  const history = []; // {role, content, sig?}
  let busy = false;

  // Model çıktısını HTML olarak değil, DOM düğümleri olarak çizer (XSS yok).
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
        const raw = m[3].replace(/[.,;:!?]+$/, ""); // cümle sonu noktalaması linke girmesin
        const url = safeUrl(raw);
        el.append(url ? link(url, raw) : raw, m[3].slice(raw.length));
      }
    }
    el.append(text.slice(last));
  }

  function add(cls, text) {
    const div = document.createElement("div");
    div.className = "msg " + cls;
    if (cls === "bot") render(div, text); else div.textContent = text;
    log.appendChild(div);
    scroller.scrollTop = scroller.scrollHeight;
    return div;
  }

  function setBusy(v) {
    busy = v;
    send.disabled = v || !input.value.trim();
  }

  async function ask(q) {
    q = q.trim().slice(0, 500);
    if (!q || busy) return;
    chips.hidden = true;
    add("user", q);
    history.push({ role: "user", content: q });
    input.value = ""; resize(); updateCount();
    setBusy(true);
    const typing = document.createElement("div");
    typing.className = "msg bot typing";
    for (let i = 0; i < 3; i++) typing.appendChild(document.createElement("span"));
    log.appendChild(typing);
    scroller.scrollTop = scroller.scrollHeight;
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-6) })
      });
      const data = await r.json().catch(() => ({}));
      typing.remove();
      if (r.ok && data.reply) {
        add("bot", data.reply);
        history.push({ role: "assistant", content: data.reply, sig: data.sig });
      } else {
        history.pop();
        add("error", r.status === 429 ? T.rateError : T.apiError);
      }
    } catch {
      typing.remove();
      history.pop();
      add("error", T.netError);
    } finally {
      setBusy(false);
      input.focus();
    }
  }

  function resize() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 140) + "px"; }
  function updateCount() { count.textContent = input.value.length + "/500"; send.disabled = busy || !input.value.trim(); }

  T.chips.forEach(c => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = c;
    b.addEventListener("click", () => ask(c));
    chips.appendChild(b);
  });

  input.addEventListener("input", () => { resize(); updateCount(); });
  input.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); }
  });
  form.addEventListener("submit", e => { e.preventDefault(); ask(input.value); });

  add("bot", T.hello);
  updateCount();
  input.focus();
})();
