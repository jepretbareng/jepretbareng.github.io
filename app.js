/* jepret.bareng — app logic */
(function () {
  "use strict";
  // File campur versi lama/baru (upload belum lengkap atau cache) → kasih tau, jangan diam-diam rusak.
  const VER = "10";
  if (document.documentElement.dataset.v !== VER || !window.JB || window.JB.v !== VER) {
    document.body.insertAdjacentHTML("afterbegin", '<p style="margin:0;padding:14px 16px;background:#e8462a;color:#fff;font:600 15px/1.4 sans-serif">File web-nya belum lengkap / masih versi lama. Upload ulang SEMUA file, terus refresh.</p>');
    return;
  }
  const { THEMES, STICKERS, FILTERS, drawSticker, rng, rr } = window.JB;
  const $ = (s) => document.querySelector(s);

  /* ---------- geometry ---------- */
  // Foto kotak (1:1) biar kamera laptop (16:9) dan HP (3:4) sama-sama nggak kepotong banyak.
  const PAD = 40, GAP = 16, HEAD = 64, FOOT = 176;
  const CAP_W = 640, CAP_H = 640;          // ukuran foto yang diambil
  const LINK_W = 280, LINK_H = 280;        // ukuran foto di dalam link

  // Tata letak: total foto 2/4/6/9, dibagi ke A (kamu) dan B (dia).
  const myCountA = () => (S.mode === "solo" ? S.total : S.split);
  function layout() {
    const T = S.total, solo = S.mode === "solo";
    let cols, rows;
    if (T === 9) { cols = 3; rows = 3; }
    else if (T === 6) { cols = 2; rows = 3; }
    else if (T === 4) { cols = solo ? 1 : 2; rows = solo ? 4 : 2; }
    else { cols = solo ? 1 : 2; rows = solo ? 2 : 1; }
    const cell = cols === 3 ? 300 : 380;
    const owners = new Array(T).fill("A");
    if (!solo) {
      const a = S.split;
      if (cols === 2 && a === rows) {
        for (let i = 0; i < T; i++) owners[i] = i % 2 === 0 ? "A" : "B";      // kiri kamu, kanan dia
      } else {
        const order = [];
        for (let i = 0; i < T; i++) { const r = Math.floor(i / cols), c = i % cols; if ((r + c) % 2 === 0) order.push(i); }
        for (let i = 0; i < T; i++) { const r = Math.floor(i / cols), c = i % cols; if ((r + c) % 2 === 1) order.push(i); }
        owners.fill("B"); order.slice(0, a).forEach((i) => (owners[i] = "A"));
      }
    }
    const W = PAD * 2 + cols * cell + (cols - 1) * GAP;
    const H = HEAD + rows * cell + (rows - 1) * GAP + FOOT;
    const cells = [], seen = { A: 0, B: 0 };
    for (let i = 0; i < T; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      cells.push({ x: PAD + c * (cell + GAP), y: HEAD + r * (cell + GAP), w: cell, h: cell, owner: owners[i], k: seen[owners[i]]++ });
    }
    return { cols, rows, cell, W, H, cells, fy: H - FOOT };
  }
  function splitOptions(T) {
    return { 2: [1], 4: [1, 2, 3], 6: [2, 3, 4], 9: [3, 4, 5, 6] }[T];
  }

  /* ---------- state ---------- */
  const today = new Date();
  const S = {
    role: "A", mode: "duo", total: 6, split: 3, theme: "kertas", zoom: 0.5, track: true, lite: false, n: 3, timer: 3, filter: "asli",
    nameA: "", nameB: "", caption: "",
    date: `${String(today.getDate()).padStart(2, "0")}.${String(today.getMonth() + 1).padStart(2, "0")}.${today.getFullYear()}`,
    ticket: String(Math.floor(Math.random() * 9000) + 1000),
    photosA: [], photosB: [],
    sticker: "none", seed: Math.floor(Math.random() * 1e6),
    mirrored: true, facing: "user", retake: -1, viewOnly: false
  };
  const theme = () => THEMES.find((t) => t.id === S.theme) || THEMES[0];
  const filter = () => FILTERS.find((f) => f.id === S.filter) || FILTERS[0];
  const myPhotos = () => (S.role === "A" ? S.photosA : S.photosB);
  const myCount = () => (S.role === "A" ? myCountA() : S.total - S.split);

  /* ---------- strip renderer ---------- */
  function placeholder(ctx, c, t, label) {
    ctx.save();
    rr(ctx, c.x, c.y, c.w, c.h, t.radius ?? 6);
    ctx.fillStyle = t.ink; ctx.globalAlpha = 0.08; ctx.fill(); ctx.globalAlpha = 1;
    ctx.setLineDash([8, 7]); ctx.lineWidth = 2; ctx.strokeStyle = t.ink; ctx.globalAlpha = 0.45; ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 0.6;
    ctx.fillStyle = t.ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = 'italic 64px "Instrument Serif", serif';
    ctx.fillText("?", c.x + c.w / 2, c.y + c.h / 2 - 14);
    ctx.font = '500 15px "DM Mono", monospace';
    ctx.fillText(label, c.x + c.w / 2, c.y + c.h / 2 + 34);
    ctx.restore();
  }

  function drawPhoto(ctx, img, c, t) {
    ctx.save();
    rr(ctx, c.x, c.y, c.w, c.h, t.radius ?? 6); ctx.clip();
    const iw = img.width, ih = img.height, s = Math.max(c.w / iw, c.h / ih);
    ctx.drawImage(img, c.x + (c.w - iw * s) / 2, c.y + (c.h - ih * s) / 2, iw * s, ih * s);
    ctx.restore();
  }

  function fitText(ctx, text, max, font, size) {
    let s = size;
    ctx.font = font.replace("{s}", s);
    while (ctx.measureText(text).width > max && s > 14) { s -= 2; ctx.font = font.replace("{s}", s); }
  }

  /** opts: {photosA, photosB, labelA, labelB, scale, demo} */
  function renderStrip(canvas, opts) {
    const t = theme(), scale = opts.scale || 1, L = layout();
    const W = L.W, H = L.H, solo = S.mode === "solo";
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = "high";
    if (opts.bgC) ctx.drawImage(opts.bgC, 0, 0, W, H); else t.bg(ctx, W, H, rng(S.seed % 97 + 11));
    if (opts.bgOnly) return canvas;

    const cells = L.cells;
    cells.forEach((c) => {
      const arr = c.owner === "A" ? opts.photosA : opts.photosB;
      const img = arr && arr[c.k];
      if (img) drawPhoto(ctx, t.photo ? t.photo(fx(img)) : fx(img), c, t);
      else placeholder(ctx, c, t, c.owner === "A" ? (opts.labelA || "kamu") : (opts.labelB || "slot buat dia"));
    });
    if (t.over) t.over(ctx, cells, rng(S.seed + 3));

    // names
    ctx.fillStyle = t.ink; ctx.textBaseline = "alphabetic";
    ctx.font = '500 15px "DM Mono", monospace';
    if (solo) {
      ctx.textAlign = "center";
      ctx.fillText((S.nameA || "jepret.bareng").toUpperCase(), W / 2, HEAD - 18);
    } else {
      ctx.textAlign = "left";
      ctx.fillText((S.nameA || (S.role === "B" ? "dia" : "kamu")).toUpperCase(), PAD + 2, HEAD - 18);
      ctx.textAlign = "right";
      ctx.fillText((S.nameB || (S.role === "B" ? "kamu" : "dia")).toUpperCase(), W - PAD - 2, HEAD - 18);
      ctx.textAlign = "center";
      ctx.font = 'italic 26px "Instrument Serif", serif';
      ctx.fillText("&", W / 2, HEAD - 16);
    }

    // footer
    const fy = L.fy;
    if (t.label) {
      ctx.fillStyle = t.label;
      const lp = solo ? 10 : 40;
      rr(ctx, PAD + lp, fy + 22, W - PAD * 2 - lp * 2, FOOT - 44, 10); ctx.fill();
    }
    ctx.fillStyle = t.ink; ctx.textAlign = "center";
    const cap = S.caption;   // opsional: kosong = tanpa tulisan
    if (cap) {
      fitText(ctx, cap, W - PAD * 2 - (solo ? 40 : 110), t.capFont || '600 {s}px "Caveat", cursive', t.capSize || 54);
      ctx.fillText(cap, W / 2, fy + 82);
    }
    ctx.fillStyle = t.sub;
    ctx.font = '500 14px "DM Mono", monospace';
    ctx.fillText(`${S.date}  ·  strip no. ${S.ticket}`, W / 2, fy + 116);
    ctx.font = '800 14px "Bricolage Grotesque", sans-serif';
    ctx.fillText("jepret.bareng", W / 2, fy + 140);

    // stickers
    if (S.sticker !== "none") {
      const r = rng(S.seed);
      const spots = [];
      cells.forEach((c) => {
        const side = r();
        if (side < 0.3) spots.push([c.x - 4 + r() * 14, c.y + 20 + r() * (c.h - 40)]);
        else if (side < 0.6) spots.push([c.x + c.w + 4 - r() * 14, c.y + 20 + r() * (c.h - 40)]);
        else spots.push([c.x + 20 + r() * (c.w - 40), c.y + c.h + 2 - r() * 10]);
        if (r() > 0.6) spots.push([c.x + c.w - 14 - r() * 40, c.y + 14 + r() * 30]);
      });
      spots.push([PAD + 30, fy + 40], [W - PAD - 30, fy + FOOT - 50]);
      spots.forEach(([x, y]) => drawSticker(ctx, S.sticker, x, y, 26 + r() * 20, t.stk[Math.floor(r() * t.stk.length)], r));
    }
    return canvas;
  }

  function hitCell(canvas, ev) {
    const rect = canvas.getBoundingClientRect(), L = layout();
    const x = (ev.clientX - rect.left) / rect.width * L.W;
    const y = (ev.clientY - rect.top) / rect.height * L.H;
    return L.cells.find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) || null;
  }

  /* ---------- demo photos (gambar ilustrasi buat beranda) ---------- */
  function demoPhoto(bg, skin, hair, pose) {
    const c = document.createElement("canvas"); c.width = 180; c.height = 240;
    const x = c.getContext("2d");
    x.fillStyle = bg; x.fillRect(0, 0, 180, 240);
    x.fillStyle = "#ffffff22"; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(30 * i, 40 + (i % 2) * 20, 18, 0, 7); x.fill(); }
    const hx = 90 + pose * 14, hy = 112;
    x.fillStyle = hair; x.beginPath(); x.ellipse(90, 250, 70, 64, 0, Math.PI, 0); x.fill();
    x.fillStyle = skin; x.beginPath(); x.arc(hx, hy, 38, 0, 7); x.fill();
    x.fillStyle = hair; x.beginPath(); x.arc(hx, hy - 8, 40, Math.PI * 1.02, Math.PI * 1.98); x.fill();
    x.fillStyle = "#1c1a17";
    x.beginPath(); x.arc(hx - 13, hy + 4, 3, 0, 7); x.arc(hx + 13, hy + 4, 3, 0, 7); x.fill();
    x.strokeStyle = "#1c1a17"; x.lineWidth = 3; x.lineCap = "round";
    x.beginPath(); x.arc(hx, hy + 14, 9, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
    x.fillStyle = "#ff8a8a88"; x.beginPath(); x.arc(hx - 22, hy + 14, 6, 0, 7); x.arc(hx + 22, hy + 14, 6, 0, 7); x.fill();
    if (pose === 1) { x.fillStyle = skin; x.beginPath(); x.ellipse(150, 150, 12, 26, 0.3, 0, 7); x.fill(); }
    return c;
  }

  /* ---------- screens & navigation ---------- */
  let current = "home";
  function show(name, push = true) {
    if (current === "booth" && name !== "booth") stopCamera();
    document.querySelectorAll(".screen").forEach((s) => (s.hidden = s.dataset.screen !== name));
    current = name;
    if (push) history.pushState({ screen: name }, "", location.href);
    window.scrollTo(0, 0);
    if (name === "setup") renderSetup();
    if (name === "booth") enterBooth();
    if (name === "review") renderReview();
    if (name === "result") renderResult();
    if (name === "invite") renderInvite();
  }
  window.addEventListener("popstate", (e) => {
    if (e.state && e.state.screen) show(e.state.screen, false);
  });

  document.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (!go) return;
    const target = go.dataset.go;
    if (go.dataset.mode) setMode(go.dataset.mode);
    if (target === "home") {
      e.preventDefault();
      if (location.hash) { location.href = location.pathname; return; }
      resetSession(); show("home");
      return;
    }
    if (target === "booth") {
      if (S.role === "A") { S.nameA = $("#nameA").value.trim(); S.caption = $("#caption").value.trim(); }
      else S.nameB = $("#nameB").value.trim();
      S.retake = -1;
    }
    show(target);
  });

  function resetSession() {
    S.role = "A"; S.photosA = []; S.photosB = []; S.viewOnly = false; S.retake = -1;
  }

  /* ---------- toast ---------- */
  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600);
  }

  /* ---------- pickers ---------- */
  function buildThemeRail(el, onPick) {
    el.innerHTML = "";
    THEMES.forEach((t) => {
      const b = document.createElement("button");
      b.className = "theme-swatch"; b.setAttribute("role", "radio"); b.dataset.id = t.id;
      b.setAttribute("aria-label", t.name);
      const c = document.createElement("canvas"); c.width = 60; c.height = 96;
      const x = c.getContext("2d");
      t.bg(x, 60, 96, rng(5));
      x.fillStyle = "#00000014";
      for (let i = 0; i < 3; i++) { x.fillStyle = t.ink; x.globalAlpha = 0.18; x.fillRect(8, 8 + i * 24, 20, 20); x.fillRect(32, 8 + i * 24, 20, 20); }
      x.globalAlpha = 1;
      const s = document.createElement("span"); s.textContent = t.name;
      b.append(c, s);
      if (t.tag) { const v = document.createElement("i"); v.className = "viral " + t.tag; v.textContent = t.tag.toUpperCase(); b.append(v); }
      b.addEventListener("click", () => { S.theme = t.id; syncRails(); onPick(); });
      el.append(b);
    });
  }
  function syncRails() {
    document.querySelectorAll("#themeRail .theme-swatch, #themeRail2 .theme-swatch").forEach((b) => b.setAttribute("aria-checked", b.dataset.id === S.theme));
    $("#themeName").textContent = theme().name;
  }

  function segInit(el, key) {
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", x === b));
      S[key] = Number(b.dataset.val);
      if (key === "total") { S.split = Math.ceil(S.total / 2); S.photosA = []; buildSplit(); renderSetup(); }
    });
  }

  function buildChips(el, items, getVal, setVal, swatch) {
    el.innerHTML = "";
    items.forEach((it) => {
      const b = document.createElement("button");
      b.className = "chip"; b.setAttribute("role", "radio"); b.dataset.id = it.id;
      if (swatch === "stk") { if (it.id !== "none") { const c = mk(44, 44); drawSticker(c.getContext("2d"), it.id, 22, 22, 15, "#ff8fb6", rng(7)); c.className = "stk"; b.append(c); } }
      else if (swatch) { const s = document.createElement("span"); s.className = "sw"; s.style.background = it.sw; b.append(s); }
      b.append(document.createTextNode(it.name));
      b.addEventListener("click", () => {
        setVal(it.id, getVal() === it.id);
        el.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-checked", c.dataset.id === getVal()));
      });
      el.append(b);
    });
    el.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-checked", c.dataset.id === getVal()));
  }

  /* ---------- setup ---------- */
  function setMode(m) {
    S.mode = m;
    document.querySelectorAll("#modeSeg button").forEach((b) => b.setAttribute("aria-checked", b.dataset.val === m));
    $("#setupTitle").textContent = m === "solo" ? "Atur strip kamu" : "Atur strip kalian";
    S.photosA = []; if ($("#splitSeg")) buildSplit();
  }
  function buildSplit() {
    const el = $("#splitSeg"), opts = splitOptions(S.total);
    if (!opts.includes(S.split)) S.split = Math.ceil(S.total / 2);
    el.innerHTML = "";
    opts.forEach((a) => {
      const b = document.createElement("button");
      b.setAttribute("role", "radio"); b.dataset.val = a; b.textContent = `${a} : ${S.total - a}`;
      b.setAttribute("aria-checked", a === S.split);
      el.append(b);
    });
    $("#splitNote").textContent = `kamu ${S.split}, dia ${S.total - S.split}`;
    $("#splitGroup").hidden = S.mode === "solo" || opts.length < 2;
  }
  function renderSetup() {
    renderStrip($("#setupStrip"), { labelA: "fotomu", labelB: "slot buat dia", scale: 0.75 });
  }

  /* ---------- camera ---------- */
  const video = $("#video");
  let stream = null, running = false;

  async function startCamera() {
    stopCamera();
    $("#camError").hidden = true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return camFail("Browser ini nggak bisa buka kamera. Coba Chrome/Safari terbaru, atau pakai foto dari galeri.");
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: S.facing, width: { ideal: 1280 } }, audio: false
      });
      video.srcObject = stream;
      await video.play().catch(() => {});
      const setZoom = () => {
        if (!video.videoWidth) return;
        S.zoom = 0.2;
        $("#zoom").value = Math.round(S.zoom * 100);
      };
      if (video.videoWidth) setZoom(); else video.addEventListener("loadedmetadata", setZoom, { once: true });
      try { // kamera HP yang bisa zoom optik: mulai dari yang paling lebar
        const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities ? tr.getCapabilities() : {};
        if (cap.zoom) tr.applyConstraints({ advanced: [{ zoom: cap.zoom.min }] }).catch(() => {});
      } catch (e) { /* nggak semua browser bisa */ }
      bgReady = false; view.ok = false; face = null;
      startBgLoop();
      if (S.track) loadFace().catch((e) => { console.warn(e); });
    } catch (err) {
      const msg = err && err.name === "NotAllowedError"
        ? "Akses kamera ditolak. Buka pengaturan situs di browser, izinkan kamera, lalu tekan Coba lagi."
        : err && err.name === "NotFoundError"
          ? "Kamera nggak ketemu di perangkat ini. Kamu tetap bisa pakai foto dari galeri."
          : "Kamera lagi dipakai aplikasi lain atau ada masalah. Tutup aplikasi lain, lalu coba lagi.";
      camFail(msg);
    }
  }
  function camFail(msg) { $("#camErrorMsg").textContent = msg; $("#camError").hidden = false; }
  function stopCamera() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; video.srcObject = null; bgReady = false; bgOut.hidden = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  }

  function enterBooth() {
    bgOut.style.filter = filter().css;
    updateThumbs();
    startCamera();
  }

  function nextSlots() {
    if (S.retake >= 0) return [S.retake];
    const arr = myPhotos(), out = [];
    for (let i = 0; i < myCount(); i++) if (!arr[i]) out.push(i);
    return out;
  }

  // Saran pose: foto ke-k kamu & dia dapet pose yang sama, biar kompak.
  const POSES = ["senyum lebar", "pura-pura kaget", "love pakai tangan", "dua jari", "ketawa lepas", "manyun", "lirik ke samping", "pose bebas", "dadah ke kamera"];
  // Strip mini di samping kamera: foto yang lagi diambil tampil live di kotaknya.
  const live = { base: document.createElement("canvas"), cell: null, k: 0.5 };
  function updateThumbs() {
    const slots = nextSlots(), N = myCount(), done = N - slots.length, who = S.role;
    renderStrip(live.base, { photosA: S.photosA, photosB: S.photosB, labelA: "kamu", labelB: S.role === "B" ? "kamu" : "dia", scale: live.k });
    live.cell = slots.length ? layout().cells.find((c) => c.owner === who && c.k === slots[0]) : null;
    const lc = $("#liveStrip"); lc.width = live.base.width; lc.height = live.base.height;
    paintLive();
    const pose = slots.length ? ` · ${POSES[slots[0] % POSES.length]}` : "";
    $("#shotCounter").textContent = (S.retake >= 0 ? `ulang foto ${S.retake + 1}` : `${Math.min(done + 1, N)} / ${N}`) + pose;
    $("#shutter .shutter-label").textContent = S.retake >= 0 ? "ULANG" : "JEPRET";
  }
  function paintLive() {
    const x = $("#liveStrip").getContext("2d"), c = live.cell, k = live.k;
    x.drawImage(live.base, 0, 0);
    if (!c || !bgReady) return;
    x.drawImage(bgOut, c.x * k, c.y * k, c.w * k, c.h * k);
    x.strokeStyle = "#e8462a"; x.lineWidth = 3; x.strokeRect(c.x * k, c.y * k, c.w * k, c.h * k);
  }

  // filter dipasang pas render (bukan pas jepret), jadi bisa diganti setelah foto. Hasilnya di-cache per foto.
  const fxCache = new WeakMap();
  function fx(img) {
    const f = filter(); if (!f.fn) return img;
    let m = fxCache.get(img); if (!m) fxCache.set(img, m = {});
    if (!m[f.id]) { const c = mk(img.width, img.height); c.getContext("2d").drawImage(img, 0, 0); m[f.id] = applyFilter(c); }
    return m[f.id];
  }
  function applyFilter(canvas) {
    const f = filter();
    if (!f.fn) return canvas;
    const x = canvas.getContext("2d");
    const img = x.getImageData(0, 0, canvas.width, canvas.height);
    f.fn(img.data); x.putImageData(img, 0, 0);
    return canvas;
  }

  function drawCrop(x, src, sw, sh, mirror, W, H) {
    const target = W / H;
    let cw = sw, ch = sw / target;
    if (ch > sh) { ch = sh; cw = sh * target; }
    const cx = (sw - cw) / 2, cy = (sh - ch) / 2;
    x.save();
    if (mirror) { x.translate(W, 0); x.scale(-1, 1); }
    x.drawImage(src, cx, cy, cw, ch, 0, 0, W, H);
    x.restore();
  }
  function cropToCanvas(src, sw, sh, mirror) {
    const c = document.createElement("canvas"); c.width = CAP_W; c.height = CAP_H;
    drawCrop(c.getContext("2d"), src, sw, sh, mirror, CAP_W, CAP_H);
    return c;
  }

  /* ---------- latar belakang virtual ---------- */
  // Pemisah orang vs latar pakai MediaPipe (jalan di browser, nggak ada yang dikirim ke server).
  const MP_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
  const MP_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
  let SEG = 224;   // resolusi pemisah latar (mode hemat: 144)
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const bgOut = $("#bgCanvas"); bgOut.width = CAP_W; bgOut.height = CAP_H;
  const frameC = mk(CAP_W, CAP_H), personC = mk(CAP_W, CAP_H), bgC = mk(CAP_W, CAP_H);
  const smallC = mk(SEG, SEG), maskC = mk(SEG, SEG), tinyC = mk(36, 36), midC = mk(72, 72), mid2C = mk(160, 160);
  let maskImg = maskC.getContext("2d").createImageData(SEG, SEG);
  function setSegSize(n) {
    SEG = n; smallC.width = smallC.height = maskC.width = maskC.height = n;
    maskImg = maskC.getContext("2d").createImageData(n, n);
  }
  let maskReady = false;
  let segmenter = null, segLoading = null, rafId = null, bgReady = false, customBg = null;

  const fromTheme = (id) => (ctx, w, h) => THEMES.find((t) => t.id === id).bg(ctx, w, h, rng(42));
  // Tirai ala bilik photobooth: lipatan kain + bayangan pinggir.
  function curtain(base, light, dark, extra) {
    return (c, w, h) => {
      const fold = Math.max(14, w / 14);
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      for (let x = -fold / 2, i = 0; x < w + fold; x += fold, i++) {
        const fw = fold * (0.85 + ((i * 37) % 7) / 20);
        const g = c.createLinearGradient(x, 0, x + fw, 0);
        g.addColorStop(0, dark); g.addColorStop(0.42, light); g.addColorStop(0.58, base); g.addColorStop(1, dark);
        c.fillStyle = g; c.fillRect(x, 0, fw + 1, h);
      }
      // rel tirai di atas
      const top = c.createLinearGradient(0, 0, 0, h * 0.06);
      top.addColorStop(0, "rgba(0,0,0,.45)"); top.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = top; c.fillRect(0, 0, w, h * 0.06);
      if (extra) extra(c, w, h);
      const v = c.createRadialGradient(w / 2, h * 0.45, h * 0.15, w / 2, h / 2, h * 0.8);
      v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.45)");
      c.fillStyle = v; c.fillRect(0, 0, w, h);
    };
  }
  function sequins(color) {
    return (c, w, h) => {
      const r = rng(9);
      for (let i = 0; i < (w * h) / 260; i++) {
        c.globalAlpha = 0.25 + r() * 0.75; c.fillStyle = r() > 0.85 ? "#fff" : color;
        c.beginPath(); c.arc(r() * w, r() * h, 0.6 + r() * (w / 300), 0, 7); c.fill();
      }
      c.globalAlpha = 1;
    };
  }
  function fairyLights(c, w, h) {
    const r = rng(4);
    for (let row = 0; row < 3; row++) {
      const y0 = h * (0.12 + row * 0.1), sag = h * 0.05;
      c.strokeStyle = "rgba(40,30,20,.6)"; c.lineWidth = Math.max(1, w / 400);
      c.beginPath();
      for (let x = 0; x <= w; x += w / 40) c.lineTo(x, y0 + Math.sin((x / w) * Math.PI * 2) * sag);
      c.stroke();
      for (let x = w / 24; x < w; x += w / 12) {
        const y = y0 + Math.sin((x / w) * Math.PI * 2) * sag + 4;
        const g = c.createRadialGradient(x, y, 0, x, y, w / 30);
        g.addColorStop(0, "rgba(255,232,170,1)"); g.addColorStop(0.3, "rgba(255,210,120,.6)"); g.addColorStop(1, "rgba(255,200,100,0)");
        c.fillStyle = g; c.beginPath(); c.arc(x, y, w / 30, 0, 7); c.fill();
      }
    }
    void r;
  }
  function boothWall(base, line) {
    return (c, w, h) => {
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      c.strokeStyle = line; c.lineWidth = Math.max(1, w / 320);
      const s = w / 9;
      for (let y = 0; y < h; y += s) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      for (let x = 0; x < w; x += s) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "rgba(255,255,255,.25)"); g.addColorStop(1, "rgba(0,0,0,.18)");
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    };
  }
  function seamless(top, bottom) {
    return (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, top); g.addColorStop(0.7, bottom); g.addColorStop(1, top);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h * 0.4, h * 0.1, w / 2, h * 0.45, h * 0.8);
      v.addColorStop(0, "rgba(255,255,255,.35)"); v.addColorStop(1, "rgba(0,0,0,.18)");
      c.fillStyle = v; c.fillRect(0, 0, w, h);
    };
  }
  const BGS = [
    { id: "none", name: "Asli" },
    { id: "blur", name: "Blur" },
    { id: "tirai", name: "Tirai Merah", draw: curtain("#a3171f", "#d23a3f", "#4d080c") },
    { id: "tirai-hitam", name: "Tirai Hitam", draw: curtain("#1d1b1c", "#3d393a", "#070606") },
    { id: "tirai-pink", name: "Tirai Pink", draw: curtain("#e98aa6", "#ffc2d3", "#a9496a") },
    { id: "tirai-krem", name: "Tirai Krem", draw: curtain("#d9c4a0", "#f3e6cc", "#9a8156") },
    { id: "tirai-hijau", name: "Tirai Botol", draw: curtain("#1f4a37", "#3a7a5c", "#0b2118") },
    { id: "tirai-navy", name: "Tirai Navy", draw: curtain("#1d2a4d", "#3a4f86", "#0a1022") },
    { id: "payet", name: "Tirai Payet", draw: curtain("#6b5523", "#c9a54b", "#2e230b", sequins("#ffe08a")) },
    { id: "lampu", name: "Tirai Lampu", draw: curtain("#2a1f1c", "#4a3a33", "#100b09", fairyLights) },
    { id: "dinding", name: "Dinding Booth", draw: boothWall("#f1ece2", "rgba(0,0,0,.08)") },
    { id: "dinding-pink", name: "Booth Pink", draw: boothWall("#f6cdd6", "rgba(120,30,60,.1)") },
    { id: "seamless", name: "Studio Putih", draw: seamless("#e9e6e0", "#ffffff") },
    { id: "studio", name: "Studio Krem", draw: seamless("#d9c7a6", "#fbf3e4") },
    { id: "pink", name: "Studio Pink", draw: seamless("#e7a3b5", "#ffe3ea") },
    { id: "biru", name: "Studio Biru", draw: seamless("#93b8dc", "#e4f1fb") },
    { id: "sore", name: "Langit Sore", draw: fromTheme("sore") },
    { id: "bintang", name: "Malam", draw: fromTheme("bintang") },
    { id: "stroberi", name: "Polkadot", draw: fromTheme("stroberi") },
    { id: "y2k", name: "Y2K", draw: fromTheme("y2k") },
    { id: "daisy", name: "Daisy", draw: fromTheme("daisy") },
    { id: "ceri", name: "Ceri", draw: fromTheme("ceri") },
    { id: "piknik", name: "Piknik", draw: fromTheme("piknik") },
    { id: "mint", name: "Mint Hati", draw: fromTheme("mint") },
    { id: "koran", name: "Koran", draw: fromTheme("koran") },
    { id: "custom", name: "Gambarmu" }
  ];
  S.bg = "none";

  function paintBg() {
    const x = bgC.getContext("2d");
    const b = BGS.find((v) => v.id === S.bg);
    if (b && b.draw) b.draw(x, CAP_W, CAP_H);
    else if (S.bg === "custom" && customBg) drawCrop(x, customBg, customBg.naturalWidth, customBg.naturalHeight, false, CAP_W, CAP_H);
  }

  let visionP = null;
  function loadVision() {
    if (!visionP) visionP = (async () => {
      const vision = await import(MP_BASE + "/vision_bundle.mjs");
      const files = await vision.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
      return { vision, files };
    })().catch((e) => { visionP = null; throw e; });
    return visionP;
  }
  async function loadSegmenter() {
    if (segmenter) return segmenter;
    if (!segLoading) segLoading = (async () => {
      const { vision, files } = await loadVision();
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: MP_MODEL, delegate },
        runningMode: "VIDEO", outputCategoryMask: false, outputConfidenceMasks: true
      });
      try { segmenter = await vision.ImageSegmenter.createFromOptions(files, opts("GPU")); }
      catch (e) { segmenter = await vision.ImageSegmenter.createFromOptions(files, opts("CPU")); }
      return segmenter;
    })().catch((e) => { segLoading = null; throw e; });
    return segLoading;
  }

  let lastTs = 0;
  // Jendela kamera (kotak) di koordinat video: pusat cx, cy dan ukuran cs.
  // zoom 1 = dekat, 0 = jauh. Kalau "ikutin muka" nyala, jendela ngikutin posisi muka.
  const view = { cx: 0, cy: 0, cs: 0, ok: false };
  let face = null, faceMissing = 0;
  function targetWindow(sw, sh) {
    // zoom 0 = paling jauh, 1 = paling dekat (sampai ±3x).
    // Kalau latar virtual nyala, "jauh" bisa lebih lebar dari kameranya (sisanya keisi latar).
    const lo = Math.min(sw, sh), hi = Math.max(sw, sh);
    const useBg = S.bg !== "none" && S.bg !== "blur" && segmenter;   // blur = latar asli, jadi tetap di dalam video
    const maxCs = useBg ? hi * 1.1 : lo, minCs = lo * 0.33;
    let cs = maxCs * Math.pow(minCs / maxCs, S.zoom), cx = sw / 2, cy = sh * 0.4;   // tanpa muka: zoom ke sepertiga atas (biasanya muka di situ)
    if (S.track && face) { cx = face.cx; cy = face.cy + cs * 0.1; }   // ukuran tetap dari slider, muka cuma jadi pusat
    // jendela tetap di dalam video; kalau lebih besar (cuma pas pakai latar), rapat ke bawah
    cx = cs <= sw ? Math.min(sw - cs / 2, Math.max(cs / 2, cx)) : sw / 2;
    cy = cs <= sh ? Math.min(sh - cs / 2, Math.max(cs / 2, cy)) : sh - cs / 2;
    return { cx, cy, cs };
  }
  function updateView(sw, sh) {
    const t = targetWindow(sw, sh);
    if (!view.ok) { Object.assign(view, t, { ok: true }); return; }
    const k = S.lite ? 0.25 : 0.14, kz = S.lite ? 0.6 : 0.35;   // zoom lebih cepat nyusul slider
    view.cx += (t.cx - view.cx) * k; view.cy += (t.cy - view.cy) * k; view.cs += (t.cs - view.cs) * kz;
  }
  function drawFramed(ctx, src, sw, sh, mirror, W, H, blurFill) {
    const k = W / view.cs;
    const dx = -(view.cx - view.cs / 2) * k, dy = -(view.cy - view.cs / 2) * k, dw = sw * k, dh = sh * k;
    if (dx > 0.5 || dy > 0.5 || dx + dw < W - 0.5 || dy + dh < H - 0.5) {
      if (blurFill) {
        drawCrop(tinyC.getContext("2d"), src, sw, sh, mirror, 36, 36);
        ctx.imageSmoothingQuality = "high"; ctx.drawImage(tinyC, 0, 0, W, H);
        ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(0, 0, W, H);
      } else ctx.clearRect(0, 0, W, H);
    }
    ctx.save();
    if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(src, dx, dy, dw, dh);
    ctx.restore();
  }

  // ---- deteksi muka (MediaPipe Face Detector) ----
  const MP_FACE = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite";
  let faceDet = null, faceLoading = null, faceTick = 0, lastFaceTs = 0;
  const faceC = mk(256, 256);
  async function loadFace() {
    if (faceDet) return faceDet;
    if (!faceLoading) faceLoading = (async () => {
      const { vision, files } = await loadVision();
      const opts = (delegate) => ({ baseOptions: { modelAssetPath: MP_FACE, delegate }, runningMode: "VIDEO", minDetectionConfidence: 0.5 });
      try { faceDet = await vision.FaceDetector.createFromOptions(files, opts("GPU")); }
      catch (e) { faceDet = await vision.FaceDetector.createFromOptions(files, opts("CPU")); }
      return faceDet;
    })().catch((e) => { faceLoading = null; throw e; });
    return faceLoading;
  }
  function detectFace(sw, sh) {
    if (!S.track || !faceDet || (faceTick++ % (S.lite ? 8 : 3))) return;
    // Deteksi di dalam jendela kamera yang lagi dipakai (kotak), biar muka kebaca lebih besar.
    const lo = Math.min(sw, sh);
    const cs = view.ok ? Math.min(view.cs, lo) : lo;
    const x0 = Math.max(0, Math.min(sw - cs, (view.ok ? view.cx : sw / 2) - cs / 2));
    const y0 = Math.max(0, Math.min(sh - cs, (view.ok ? view.cy : sh / 2) - cs / 2));
    faceC.getContext("2d").drawImage(video, x0, y0, cs, cs, 0, 0, 256, 256);
    let ts = performance.now(); if (ts <= lastFaceTs) ts = lastFaceTs + 1; lastFaceTs = ts;
    let r;
    try { r = faceDet.detectForVideo(faceC, ts); } catch (e) { return; }
    const d = r && r.detections && r.detections[0];
    if (d && d.boundingBox) {
      const bb = d.boundingBox, sc = cs / 256;
      face = { cx: x0 + (bb.originX + bb.width / 2) * sc, cy: y0 + (bb.originY + bb.height / 2) * sc, h: bb.height * sc * 1.25 };
      faceMissing = 0;
    } else if (++faceMissing > 20) face = null;   // muka hilang ~1 detik → balik ke tengah
  }

  // ---- mode hemat: nyala otomatis kalau HP-nya kewalahan ----
  let frameN = 0, perfSum = 0, perfN = 0, lastRaf = 0, rafGapSum = 0, autoLiteTried = false;
  function setLite(on, auto) {
    S.lite = on;
    setSegSize(on ? 144 : 224);
    $("#liteBtn").setAttribute("aria-pressed", on);
    if (auto) toast("Mode hemat nyala otomatis biar kamera nggak ngelag");
  }
  function measure(t0, now) {
    perfSum += performance.now() - t0; perfN++;
    if (lastRaf) rafGapSum += now - lastRaf;
    if (perfN >= 45) {
      const work = perfSum / perfN, gap = rafGapSum / perfN;
      if (!S.lite && !autoLiteTried && (work > 26 || gap > 55)) { autoLiteTried = true; setLite(true, true); }
      perfSum = perfN = rafGapSum = 0;
    }
  }

  function frameLoop(now) {
    rafId = requestAnimationFrame(frameLoop);
    if (!stream || !video.videoWidth || video.readyState < 2) return;
    frameN++;
    if (S.lite && frameN % 2) return;            // hemat: ±30 fps → ±15–30 fps
    const t0 = performance.now();
    detectFace(video.videoWidth, video.videoHeight);
    updateView(video.videoWidth, video.videoHeight);
    const useBg = S.bg !== "none" && segmenter && segFails < 30;
    const ox = bgOut.getContext("2d");
    if (!bgReady) { bgReady = true; bgOut.hidden = false; }   // juga pas pakai latar (dulu cuma tanpa latar → layar hitam)
    if (!useBg) {
      drawFramed(ox, video, video.videoWidth, video.videoHeight, S.mirrored, CAP_W, CAP_H, true);
      if (frameN % 2 === 0) paintLive();
      measure(t0, now); lastRaf = now;
      return;
    }
    const fx = frameC.getContext("2d");
    drawFramed(fx, video, video.videoWidth, video.videoHeight, S.mirrored, CAP_W, CAP_H, false);
    // hemat: pemisah latar cuma tiap 2 frame, sisanya pakai masker sebelumnya
    if (!S.lite || frameN % 4 === 0 || !maskReady) {
      const sx = smallC.getContext("2d");
      sx.fillStyle = "#000"; sx.fillRect(0, 0, SEG, SEG);
      sx.drawImage(frameC, 0, 0, SEG, SEG);
      let ts = performance.now(); if (ts <= lastTs) ts = lastTs + 1; lastTs = ts;
      let res, m;
      try { res = segmenter.segmentForVideo(smallC, ts); m = res.confidenceMasks && res.confidenceMasks[0]; } catch (e) { console.warn(e); }
      if (!m) {   // gagal: pakai masker lama kalau ada, kalau belum ada tampilkan kamera polos
        if (res && res.close) res.close(); segFail();
        if (!maskReady) { ox.drawImage(frameC, 0, 0); return; }
      } else {
      segFails = 0;
      const conf = m.getAsFloat32Array(), px = maskImg.data;
      if (conf.length * 4 === px.length) {
        for (let i = 0, j = 3; i < conf.length; i++, j += 4) {
          const a = (conf[i] - 0.25) / 0.5;
          px[j] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255;
        }
        maskC.getContext("2d").putImageData(maskImg, 0, 0);
        maskReady = true;
      }
      if (res.close) res.close();
      }
    }

    if (S.bg === "blur") {
      // blur dari frame yang sama (biar nyambung), dinaikin bertahap biar halus, nggak kotak-kotak di iPhone
      const m1 = mid2C.getContext("2d"), m2 = midC.getContext("2d");
      m1.drawImage(frameC, 0, 0, 160, 160); m2.drawImage(mid2C, 0, 0, 72, 72);      // turun bertahap
      tinyC.getContext("2d").drawImage(midC, 0, 0, 18, 18);
      m2.drawImage(tinyC, 0, 0, 18, 18, 0, 0, 72, 72); m1.drawImage(midC, 0, 0, 160, 160);   // naik bertahap
      ox.drawImage(mid2C, 0, 0, CAP_W, CAP_H);
    } else ox.drawImage(bgC, 0, 0);
    const px2 = personC.getContext("2d");
    px2.globalCompositeOperation = "copy"; px2.drawImage(frameC, 0, 0);
    px2.globalCompositeOperation = "destination-in"; px2.imageSmoothingQuality = "high";
    px2.drawImage(maskC, 0, 0, CAP_W, CAP_H);
    px2.globalCompositeOperation = "source-over";
    ox.drawImage(personC, 0, 0);
    if (frameN % 2 === 0) paintLive();
    measure(t0, now); lastRaf = now;
  }

  // Pemisah latar gagal terus (kadang di HP Android) → kamera tetap tampil polos, jangan hitam.
  let segFails = 0;
  function segFail() {
    if (++segFails === 30) { toast("Latar belakang nggak jalan di HP ini, kamera dipakai polos dulu"); S.bg = "none"; syncBgRail(); segFails = 0; }
  }
  function startBgLoop() {
    if (!rafId) frameLoop();
    if (S.bg === "none") { $("#bgStatus").textContent = ""; return; }
    $("#bgStatus").textContent = segmenter ? "" : "nyiapin…";
    loadSegmenter().then(() => { $("#bgStatus").textContent = ""; }).catch((e) => {
      console.error(e);
      $("#bgStatus").textContent = "";
      toast("Latar belakang gagal dimuat. Cek internet, lalu coba lagi");
      S.bg = "none"; syncBgRail();
    });
  }

  function syncBgRail() {
    document.querySelectorAll("#bgRail .theme-swatch").forEach((b) => b.setAttribute("aria-checked", b.dataset.id === S.bg));
  }
  function pickBg(id) {
    S.bg = id; syncBgRail(); paintBg(); startBgLoop();
  }
  function buildBgRail() {
    const el = $("#bgRail"); el.innerHTML = "";
    BGS.forEach((b) => {
      const btn = document.createElement("button");
      btn.className = "theme-swatch"; btn.setAttribute("role", "radio"); btn.dataset.id = b.id;
      btn.setAttribute("aria-label", b.name);
      if (b.draw || b.id === "none" || b.id === "blur") {
        const c = mk(60, 80), x = c.getContext("2d");
        if (b.draw) b.draw(x, 60, 80);
        else if (b.id === "none") { x.fillStyle = "#d8cdb6"; x.fillRect(0, 0, 60, 80); x.strokeStyle = "#857c6c"; x.lineWidth = 2; x.beginPath(); x.moveTo(8, 72); x.lineTo(52, 8); x.stroke(); }
        else { const g = x.createLinearGradient(0, 0, 60, 80); g.addColorStop(0, "#b9c4b0"); g.addColorStop(1, "#8a9a8f"); x.fillStyle = g; x.fillRect(0, 0, 60, 80); }
        if (b.id !== "none") { // siluet orang
          x.fillStyle = "#1c1a17cc";
          x.beginPath(); x.arc(30, 36, 11, 0, 7); x.fill();
          x.beginPath(); x.ellipse(30, 84, 22, 30, 0, Math.PI, 0); x.fill();
        }
        btn.append(c);
      } else {
        const d = document.createElement("div"); d.className = "plus"; d.textContent = "+"; btn.append(d);
      }
      const s = document.createElement("span"); s.textContent = b.name; btn.append(s);
      btn.addEventListener("click", () => {
        if (b.id === "custom") { $("#bgFile").click(); return; }
        pickBg(b.id);
      });
      el.append(btn);
    });
    syncBgRail();
  }
  $("#bgFile").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { customBg = await loadImage(URL.createObjectURL(f)); pickBg("custom"); }
    catch (err) { toast("Gambarnya nggak kebaca, coba gambar lain"); }
  });
  function captureFrame() {
    if (bgReady) {
      const c = mk(CAP_W, CAP_H); c.getContext("2d").drawImage(bgOut, 0, 0);
      return c;
    }
    return cropToCanvas(video, video.videoWidth, video.videoHeight, S.mirrored);
  }

  let audioCtx;
  function click(freq = 880, dur = 0.06, type = "sine", vol = 0.05) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol;
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) { /* tanpa suara juga nggak apa-apa */ }
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function countdown(sec) {
    const el = $("#countdown");
    for (let s = sec; s > 0; s--) {
      if (s === Math.min(3, sec)) clipStart();   // rekam 3 detik terakhir sampai jepret
      el.textContent = s; el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
      click(s === 1 ? 990 : 660);
      await wait(900);
    }
    el.textContent = "";
  }

  async function runSequence() {
    if (running) return;
    if (!stream || !video.videoWidth) { toast("Kamera belum siap, tunggu sebentar ya"); return; }
    running = true;
    $("#shutter").classList.add("busy");
    const slots = nextSlots().slice(0, 1);   // satu pencet = satu foto
    for (let k = 0; k < slots.length; k++) {
      await countdown(S.timer);
      if (!stream) break;
      const f = $("#flash"); f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
      click(220, 0.12, "square", 0.04);
      const ph = captureFrame(), fr = clipStop();
      if (fr) clips.set(ph, fr);
      myPhotos()[slots[k]] = ph;
      updateThumbs();
      await wait(450);
    }
    running = false;
    $("#shutter").classList.remove("busy");
    if (myPhotos().filter(Boolean).length >= myCount()) finishBooth();
  }

  /* ---------- video: rekaman pas hitung mundur ---------- */
  const CLIP_FPS = 10, clips = new WeakMap();   // foto → frame-frame rekamannya
  let rec = null;
  function clipStart() {
    clipStop();
    const sz = S.lite ? 160 : 240;
    rec = { f: [], t: setInterval(() => {
      if (!bgReady || rec.f.length >= 45) return;
      const c = mk(sz, sz); c.getContext("2d").drawImage(bgOut, 0, 0, sz, sz); rec.f.push(c);
    }, 1000 / CLIP_FPS) };
  }
  function clipStop() { if (!rec) return null; clearInterval(rec.t); const f = rec.f; rec = null; return f.length > 3 ? f : null; }
  const hasClips = () => [...S.photosA, ...S.photosB].some((p) => p && clips.has(p));
  const syncVidBtns = () => document.querySelectorAll(".vid-btn").forEach((b) => (b.hidden = !hasClips()));
  // frame ke-i dari rekaman foto p (habis rekaman: fotonya sendiri)
  const frameAt = (p, i) => { const f = p && clips.get(p); return f && i < f.length ? f[i] : p; };

  async function recordCanvas(c, n, draw, name) {
    const mime = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
    if (!mime || !c.captureStream) return toast("Browser ini belum bisa bikin video. Coba Chrome terbaru");
    const r = new MediaRecorder(c.captureStream(CLIP_FPS), { mimeType: mime, videoBitsPerSecond: 3e6 }), chunks = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise((res) => (r.onstop = res));
    draw(0); r.start();
    for (let i = 1; i < n; i++) { await wait(1000 / CLIP_FPS); draw(i); }
    await wait(300); r.stop(); await stopped;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(chunks, { type: mime.split(";")[0] }));
    a.download = `${name}.${mime.includes("mp4") ? "mp4" : "webm"}`; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
    toast("Video tersimpan. Cek folder download / galeri");
  }
  async function makeVideo(kind) {
    const A = S.photosA, B = S.photosB || [], all = [...A, ...B].filter(Boolean);
    const L = Math.max(...all.map((p) => (clips.get(p) || []).length));
    if (kind === "strip") {   // strip yang fotonya gerak: rekaman diputar 2x, terus diam di hasil akhir
      const c = document.createElement("canvas"), sc = Math.min(1, 720 / layout().W);   // lebar video ±720px
      const bg = renderStrip(document.createElement("canvas"), { photosA: [], photosB: [], scale: sc, bgOnly: true });
      return recordCanvas(c, L * 2 + 15, (i) => {
        const j = i < L * 2 ? i % L : 1e9;
        renderStrip(c, { photosA: A.map((p) => frameAt(p, j)), photosB: B.map((p) => frameAt(p, j)), scale: sc, bgC: bg });
      }, `jepret-bareng-${S.ticket}-strip`);
    }
    // rekaman aja: tiap foto diputar berurutan, ditutup kilatan + fotonya
    const seq = all.filter((p) => clips.has(p)), c = mk(480, 480), x = c.getContext("2d"), per = L + 6;
    return recordCanvas(c, seq.length * per, (i) => {
      const p = seq[Math.floor(i / per)], j = i % per;
      x.drawImage(fx(frameAt(p, j < L ? j : 1e9)), 0, 0, 480, 480);
      if (j === L || j === L + 1) { x.fillStyle = j === L ? "#fff" : "#ffffff80"; x.fillRect(0, 0, 480, 480); }
    }, `jepret-bareng-${S.ticket}-rekaman`);
  }
  document.querySelectorAll(".vid-btn").forEach((b) => b.addEventListener("click", async () => {
    if (b.disabled) return;
    const txt = b.textContent; b.disabled = true; b.textContent = "Lagi bikin video…";
    try { await makeVideo(b.dataset.kind); } catch (e) { console.error(e); toast("Gagal bikin video, coba lagi"); }
    b.disabled = false; b.textContent = txt;
  }));

  function finishBooth() {
    S.retake = -1;
    show(S.role === "A" ? "review" : "result");
  }

  $("#shutter").addEventListener("click", runSequence);
  $("#retryCam").addEventListener("click", startCamera);
  $("#flipCam").addEventListener("click", () => {
    S.facing = S.facing === "user" ? "environment" : "user";
    S.mirrored = S.facing === "user";
    $("#mirrorBtn").setAttribute("aria-pressed", S.mirrored);
    startCamera();
  });
  $("#mirrorBtn").addEventListener("click", () => {
    S.mirrored = !S.mirrored;
    $("#mirrorBtn").setAttribute("aria-pressed", S.mirrored);
  });
  $("#fileFallback").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    const slots = nextSlots();
    for (let k = 0; k < Math.min(files.length, slots.length); k++) {
      const img = await loadImage(URL.createObjectURL(files[k]));
      myPhotos()[slots[k]] = cropToCanvas(img, img.naturalWidth, img.naturalHeight, false);
    }
    e.target.value = "";
    updateThumbs();
    if (myPhotos().filter(Boolean).length >= myCount()) finishBooth();
    else toast(`Masih kurang ${nextSlots().length} foto`);
  });

  function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = rej; i.src = src; });
  }

  /* ---------- review (orang pertama) ---------- */
  function syncStickerChips() {
    document.querySelectorAll("#stickerChips .chip, #stickerChips2 .chip").forEach((c) => c.setAttribute("aria-checked", c.dataset.id === S.sticker));
  }
  function renderReview() {
    syncStickerChips(); syncRails(); syncVidBtns();
    if (document.activeElement !== $("#caption2")) $("#caption2").value = S.caption;
    const solo = S.mode === "solo";
    $("#primaryAction").innerHTML = solo ? "Download PNG" : 'Bikin link buat dia <span aria-hidden="true">→</span>';
    $("#downloadSolo").textContent = solo ? "Bagikan foto" : "Simpan versi sendiri";
    renderStrip($("#reviewStrip"), { photosA: S.photosA, labelB: "slot buat dia", scale: 1 });
  }
  $("#reviewStrip").addEventListener("click", (e) => {
    const h = hitCell(e.currentTarget, e);
    if (!h || h.owner !== "A") return;
    S.retake = h.k; show("booth");
  });
  $("#retakeAll").addEventListener("click", () => { S.photosA = []; S.retake = -1; show("booth"); });
  $("#downloadSolo").addEventListener("click", () => {
    const c = renderStrip(document.createElement("canvas"), { photosA: S.photosA, labelB: "nunggu dia", scale: 1.5 });
    if (S.mode === "solo") shareCanvas(c);
    else download(c, `jepret-bareng-${S.ticket}-solo.png`);
  });
  $("#primaryAction").addEventListener("click", async () => {
    if (S.mode === "solo") {
      download(renderStrip(document.createElement("canvas"), { photosA: S.photosA, scale: 1.5 }), `jepret-bareng-${S.ticket}.png`);
      return;
    }
    const btn = $("#primaryAction"); btn.disabled = true;
    try {
      // Link cuma bawa pengaturan (pendek, aman di WA). Foto diupload ke Supabase; kalau gagal, dikirim sebagai gambar.
      S.pack = await packPhotos(S.photosA);
      const u = await sbUpload(S.pack);
      const head = b64urlFromText(JSON.stringify({
        v: 2, g: 1, u, t: S.theme, n: S.total, p: S.split, a: S.nameA, c: S.caption, d: S.date, k: S.ticket, s: S.sticker, e: S.seed, f: S.filter
      }));
      const url = baseUrl() + "#ajak/" + head + "/";
      $("#shareLink").value = url; S.packInLink = !!u;
      $("#savePack").hidden = !!u;
      $("#linkNote").textContent = u ? "Fotomu udah ikut di link. Tinggal kirim link-nya ke dia." : "Kirim link + gambar fotomu ke dia. Tombol Bagikan ngirim dua-duanya sekaligus.";
      show("link");
    } catch (err) {
      console.error(err); toast("Gagal bikin link, coba lagi ya");
    }
    btn.disabled = false;
  });

  // Foto A digabung jadi satu gambar kotak-kotak (PACK px per foto), dipotong lagi di HP dia.
  // Supabase (gratis): isi 2 nilai ini dari Project Settings → API. Kosong = pakai kirim gambar manual.
  const SB_URL = "https://mdykxyegnbvjndpidvoc.supabase.co", SB_KEY = "sb_publishable_FqK3xp-PAWJW8WAc0Ksqbg_dSY8YAyh";
  const sbHead = () => (SB_KEY.startsWith("eyJ") ? { apikey: SB_KEY, Authorization: "Bearer " + SB_KEY } : { apikey: SB_KEY });
  async function sbUpload(file) {
    if (!SB_URL || !SB_KEY) return "";
    try {
      const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
      const r = await fetch(`${SB_URL}/storage/v1/object/strips/${id}.jpg`, { method: "POST", headers: { ...sbHead(), "content-type": "image/jpeg" }, body: file });
      if (!r.ok) throw new Error(r.status + " " + (await r.text()));
      return id;
    } catch (e) { console.warn("upload gagal", e); return ""; }
  }
  const PACK = 360;
  const packCols = (n) => Math.ceil(Math.sqrt(n));
  async function packPhotos(photos) {
    const n = photos.length, cols = packCols(n), c = mk(cols * PACK, Math.ceil(n / cols) * PACK), x = c.getContext("2d");
    photos.forEach((p, i) => p && x.drawImage(p, (i % cols) * PACK, Math.floor(i / cols) * PACK, PACK, PACK));
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
    return new File([blob], `jepret-bareng-${S.ticket}-foto.jpg`, { type: "image/jpeg" });
  }
  function unpackPhotos(img, n) {
    const cols = packCols(n), s = img.naturalWidth / cols;
    if (Math.abs(img.naturalHeight - Math.ceil(n / cols) * s) > 4) return null;   // bukan gambar dari jepret.bareng
    return Array.from({ length: n }, (_, i) => { const c = mk(PACK, PACK); c.getContext("2d").drawImage(img, (i % cols) * s, Math.floor(i / cols) * s, s, s, 0, 0, PACK, PACK); return c; });
  }

  /* ---------- link encoding ---------- */
  function baseUrl() { return location.origin + location.pathname; }
  function b64ToUrl(b) { return b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function urlToB64(u) { let b = u.replace(/-/g, "+").replace(/_/g, "/"); while (b.length % 4) b += "="; return b; }
  function b64urlFromText(s) {
    const bytes = new TextEncoder().encode(s); let bin = "";
    bytes.forEach((x) => (bin += String.fromCharCode(x)));
    return b64ToUrl(btoa(bin));
  }
  function textFromB64url(u) {
    const bin = atob(urlToB64(u)); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  let webpOK = null;
  function encodeOne(src, w, h, q) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
    x.drawImage(src, 0, 0, w, h);
    let d = c.toDataURL("image/webp", q);
    if (webpOK === null) webpOK = d.startsWith("data:image/webp");
    if (!webpOK) d = c.toDataURL("image/jpeg", q);
    return (webpOK ? "w" : "j") + b64ToUrl(d.slice(d.indexOf(",") + 1));
  }
  async function encodeSet(photos, budget) {
    const sizes = [[LINK_W, LINK_H], [210, 280], [180, 240]];
    for (const [w, h] of sizes) {
      for (let q = 0.66; q >= 0.3; q -= 0.08) {
        const out = photos.map((p) => p ? encodeOne(p, w, h, q) : "x");
        if (out.join(".").length <= budget) return out;
      }
    }
    return photos.map((p) => p ? encodeOne(p, 150, 200, 0.3) : "x");
  }
  async function decodeSet(str) {
    // Foto yang rusak (link kepotong) dilewati satu-satu, jangan bikin semuanya gagal.
    const parts = str.split(".").filter(Boolean);
    const out = await Promise.all(parts.map(async (p) => {
      if (p === "x") return null;   // slot kosong, bukan rusak
      const type = p[0] === "w" ? "image/webp" : "image/jpeg";
      const img = await loadImage(`data:${type};base64,${urlToB64(p.slice(1))}`);
      const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      return c;
    }).map((pr) => pr.catch(() => null)));
    decodeSet.broken += out.filter((c, i) => !c && parts[i] !== "x").length;
    return out;
  }

  async function readHash() {
    const h = location.hash;
    const m = h.match(/^#(ajak|hasil)\/([^/]+)\/([^/]*)(?:\/([^/]*))?$/);
    if (!m) return false;
    decodeSet.broken = 0;
    try {
      const meta = JSON.parse(textFromB64url(m[2]));
      S.theme = meta.t; S.mode = "duo";
      if (meta.v === 2) { S.total = [2, 4, 6, 9].includes(meta.n) ? meta.n : 6; S.split = meta.p | 0 || Math.ceil(S.total / 2); }
      else { const n = Math.max(2, Math.min(4, meta.n | 0)); S.total = n * 2; S.split = n; } S.nameA = meta.a || ""; S.caption = meta.c || "";
      S.date = meta.d || S.date; S.ticket = meta.k || S.ticket; S.sticker = meta.s || "none"; S.filter = meta.f || "asli"; S.seed = meta.e || S.seed;
      S.photosA = await decodeSet(m[3]); S.needPack = !!meta.g;
      if (meta.u && SB_URL) {   // foto pengirim ada di Supabase → langsung tampil
        try { S.photosA = unpackPhotos(await loadImage(`${SB_URL}/storage/v1/object/public/strips/${meta.u}.jpg`), S.split) || []; }
        catch (e) { toast("Foto dia nggak kebuka. Minta dia kirim gambarnya lewat WA ya"); }
      }
      S.role = "B";
      if (m[1] === "hasil") {
        S.nameB = meta.b || ""; S.photosB = await decodeSet(m[4] || ""); S.viewOnly = true;
        history.replaceState({ screen: "result" }, "", location.href);
        show("result", false);
      } else {
        history.replaceState({ screen: "invite" }, "", location.href);
        show("invite", false);
      }
      $("#ticketNo").textContent = S.ticket;
      if (decodeSet.broken) toast(`Link-nya kepotong, ${decodeSet.broken} foto nggak kebaca. Minta dia kirim ulang pakai tombol Bagikan ya`);
      return true;
    } catch (err) {
      console.error(err);
      S.role = "A"; S.photosA = []; S.photosB = []; S.total = 6; S.split = 3;
      toast("Link-nya kepotong atau rusak. Minta dikirim ulang ya");
      return false;
    }
  }

  /* ---------- link screen ---------- */
  $("#copyLink").addEventListener("click", async () => {
    const v = $("#shareLink").value;
    try { await navigator.clipboard.writeText(v); toast("Link disalin. Tempel di chat ke dia"); }
    catch (e) { $("#shareLink").select(); document.execCommand("copy"); toast("Link disalin"); }
  });
  $("#nativeShare").addEventListener("click", async () => {
    const url = $("#shareLink").value, text = `${S.nameA || "Aku"} udah foto, giliran kamu 📸 ` + (S.packInLink ? url : `Simpan gambarnya, terus buka: ${url}`);
    if (S.packInLink) {
      if (navigator.share) { try { await navigator.share({ text }); } catch (e) { /* dibatalin */ } } else $("#copyLink").click();
    } else if (navigator.canShare && navigator.canShare({ files: [S.pack] })) {
      try { await navigator.share({ files: [S.pack], text }); } catch (e) { /* dibatalin */ }
    } else { $("#savePack").click(); $("#copyLink").click(); toast("Gambar didownload & link disalin. Kirim dua-duanya ke dia"); }
  });
  $("#savePack").addEventListener("click", () => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(S.pack); a.download = S.pack.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });

  /* ---------- invite (orang kedua) ---------- */
  function renderInvite() {
    $("#inviteName").textContent = S.nameA || "Seseorang";
    $("#inviteCount").textContent = S.total - S.split;
    const need = S.needPack && !S.photosA.length, who = S.nameA || "dia";
    renderStrip($("#inviteStrip"), { photosA: S.photosA, labelA: need ? `ketuk: masukin foto ${who}` : who, labelB: "slot kamu", scale: 0.7 });
    $("#packPick").hidden = $("#packNote").hidden = !need;
    $("#packPickTxt").textContent = `1. Masukin foto dari ${who}`;
    $("#packNote").textContent = `Simpan dulu gambar yang ${who} kirim di WA, terus pilih di sini.`;
    $("#inviteGo").classList.toggle("ghost", need);
    $("#inviteGoTxt").textContent = need ? "2. Isi slot sebelahnya" : "Isi slot sebelahnya";
    $("#inviteStrip").style.cursor = need ? "pointer" : "";
  }
  $("#inviteStrip").addEventListener("click", () => { if (S.needPack && !S.photosA.length) $("#packFile").click(); });
  $("#packFile").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    const lbl = $("#packPickTxt"), old = lbl.textContent, u = URL.createObjectURL(f);
    lbl.textContent = "Lagi baca fotonya…";
    try {
      const out = unpackPhotos(await loadImage(u), S.split);
      if (!out) toast("Itu bukan gambar dari dia. Pilih gambar foto yang dikirim bareng link-nya");
      else { S.photosA = out; renderInvite(); toast("Foto dia udah nempel. Giliran kamu!"); }
    } catch (err) { toast("Gambarnya nggak kebaca, coba lagi"); }
    lbl.textContent = old; URL.revokeObjectURL(u);
  });

  /* ---------- result ---------- */
  function renderResult() {
    syncStickerChips(); syncVidBtns();
    if (document.activeElement !== $("#caption3")) $("#caption3").value = S.caption;
    $("#caption3").closest(".field").hidden = S.viewOnly;
    renderStrip($("#resultStrip"), { photosA: S.photosA, photosB: S.photosB, scale: 1 });
    if (!S.printed) { S.printed = true; $("#resultStrip").classList.add("print-in"); }
    const v = S.viewOnly;
    $("#resultTitle").textContent = v ? `Strip ${S.nameA || "kalian"} & ${S.nameB || "dia"}.` : "Strip kalian udah jadi.";
    $("#sendBack").hidden = v; $("#redoB").hidden = v; $("#sendBackNote").hidden = v;
    $("#sendBackName").textContent = S.nameA || "dia";
    $("#sendBackNote").textContent = "Strip jadinya langsung dikirim sebagai gambar, tinggal pilih WA.";
  }
  $("#downloadFinal").addEventListener("click", () => {
    const c = renderStrip(document.createElement("canvas"), { photosA: S.photosA, photosB: S.photosB, scale: 1.5 });
    download(c, `jepret-bareng-${S.ticket}.png`);
  });
  $("#shareFinal").addEventListener("click", () => {
    shareCanvas(renderStrip(document.createElement("canvas"), { photosA: S.photosA, photosB: S.photosB, scale: 1.5 }));
  });
  async function shareCanvas(c) {
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    const file = new File([blob], `jepret-bareng-${S.ticket}.png`, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "jepret.bareng" }); } catch (e) { /* dibatalin */ }
    } else { download(c, file.name); toast("Browser ini belum bisa share langsung, jadi fotonya didownload"); }
  }
  $("#sendBack").addEventListener("click", async () => {
    shareCanvas(renderStrip(document.createElement("canvas"), { photosA: S.photosA, photosB: S.photosB, scale: 1.5 }));
  });
  $("#redoB").addEventListener("click", () => { S.photosB = []; show("booth"); });
  $("#resultStrip").addEventListener("click", (e) => {
    if (S.viewOnly) return;
    const h = hitCell(e.currentTarget, e);
    if (h && h.owner === "B") { S.retake = h.k; show("booth"); }
  });

  function download(canvas, name) {
    canvas.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast("Tersimpan. Cek folder download / galeri");
    }, "image/png");
  }

  /* ---------- init ---------- */
  async function init() {
    $("#ticketNo").textContent = S.ticket;
    buildThemeRail($("#themeRail"), renderSetup);
    buildThemeRail($("#themeRail2"), renderReview);
    buildBgRail();
    syncRails();
    segInit($("#countSeg"), "total");
    $("#splitSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      S.split = Number(b.dataset.val); S.photosA = []; buildSplit(); renderSetup();
    });
    buildSplit();
    segInit($("#timerSeg"), "timer");
    $("#modeSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      setMode(b.dataset.val); renderSetup();
    });
    $("#zoom").addEventListener("input", (e) => { S.zoom = e.target.value / 100; });
    document.querySelectorAll(".zoom-step").forEach((b) => b.addEventListener("click", () => {
      const z = $("#zoom"); z.value = Math.max(0, Math.min(100, +z.value + +b.dataset.d)); S.zoom = z.value / 100;
    }));
    // HP dengan prosesor/memori kecil langsung mulai di mode hemat
    if ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3) setLite(true, false);
    $("#liteBtn").addEventListener("click", () => {
      autoLiteTried = true; setLite(!S.lite, false);
      toast(S.lite ? "Mode hemat nyala: lebih ringan, latar sedikit kurang halus" : "Mode hemat mati: kualitas penuh");
    });
    $("#trackBtn").addEventListener("click", () => {
      S.track = !S.track; $("#trackBtn").setAttribute("aria-pressed", S.track);
      if (S.track) loadFace().catch(() => toast("Fitur ikutin muka gagal dimuat")); else face = null;
      toast(S.track ? "Kamera ngikutin muka" : "Kamera diam di tengah");
    });
    ["#nameA", "#caption"].forEach((id) => $(id).addEventListener("input", () => {
      S.nameA = $("#nameA").value.trim(); S.caption = $("#caption").value.trim(); renderSetup();
    }));
    document.querySelectorAll(".cap-sync").forEach((el) => el.addEventListener("input", () => {
      S.caption = el.value.trim();
      document.querySelectorAll("#caption, .cap-sync").forEach((o) => { if (o !== el) o.value = el.value; });
      if (current === "review") renderReview(); else if (current === "result") renderResult();
    }));
    const filterSet = (id) => {
      S.filter = id; bgOut.style.filter = filter().css;
      document.querySelectorAll("#filterChips .chip, #filterChips2 .chip, #filterChips3 .chip").forEach((c) => c.setAttribute("aria-checked", c.dataset.id === id));
      if (current === "review") renderReview(); else if (current === "result") renderResult(); else if (current === "booth") updateThumbs();
    };
    const stickerSet = (id, again) => {
      if (again && id !== "none") S.seed = Math.floor(Math.random() * 1e6);
      S.sticker = id;
      if (current === "review") renderReview(); else renderResult();
    };
    buildChips($("#stickerChips"), STICKERS, () => S.sticker, stickerSet, "stk");
    buildChips($("#stickerChips2"), STICKERS, () => S.sticker, stickerSet, "stk");

    try {
      await Promise.all([
        '600 40px "Caveat"', '400 40px "Instrument Serif"', 'italic 400 40px "Instrument Serif"',
        '500 16px "DM Mono"', '800 16px "Bricolage Grotesque"'
      ].map((f) => document.fonts.load(f)));
    } catch (e) { /* pakai font cadangan */ }

    const routed = await readHash();
    ["#filterChips", "#filterChips2", "#filterChips3"].forEach((q) => buildChips($(q), FILTERS, () => S.filter, filterSet, true));   // setelah link kebaca
    if (!routed) {
      history.replaceState({ screen: "home" }, "", location.href);
      drawDemo();
    }
  }

  /* ---------- animasi beranda: mesin booth nge-print strip terus ---------- */
  const DEMO_SCENES = [
    { theme: "stroberi", total: 6, split: 3, mode: "duo", caption: "jakarta – jogja, satu strip", sticker: "sparkle", nameA: "raka", nameB: "dita" },
    { theme: "kiamat", total: 9, split: 5, mode: "duo", caption: "sebelum kiamat, foto dulu", sticker: "none", nameA: "bima", nameB: "sasa" },
    { theme: "struk", total: 4, split: 4, mode: "solo", caption: "total: 1 orang cakep", sticker: "none", nameA: "nadia" },
    { theme: "natal", total: 6, split: 3, mode: "duo", caption: "merry christmas dari jauh", sticker: "star", nameA: "kev", nameB: "lia" },
    { theme: "sore", total: 2, split: 1, mode: "duo", caption: "nanti ketemu ya", sticker: "heart", nameA: "ari", nameB: "tia" },
    { theme: "tahunbaru", total: 4, split: 4, mode: "solo", caption: "2027 lebih seru", sticker: "none", nameA: "dimas" },
    { theme: "leak70", total: 6, split: 3, mode: "duo", caption: "kayak foto mama papa dulu", sticker: "none", nameA: "yoga", nameB: "putri" },
    { theme: "tanggal", total: 4, split: 4, mode: "solo", caption: "", sticker: "none", nameA: "rani" }
  ];
  let demoA = null, demoB = null, demoIdx = 0, demoTimer = null;
  function demoPools() {
    const bgs = ["#9fc6e8", "#f5d36b", "#b9c99a", "#f2a7b6", "#ffb38a", "#c9ced6", "#e7d6f5", "#ffd9a8", "#a8e0d8"];
    demoA = bgs.map((c, i) => demoPhoto(c, "#e9b98f", "#3b2a1d", [0, 1, -1][i % 3]));
    demoB = bgs.slice().reverse().map((c, i) => demoPhoto(c, "#c98e66", "#1c1a17", [-1, 0, 1][i % 3]));
  }
  function paintDemo(target, scene) {
    const keys = ["total", "split", "mode", "nameA", "nameB", "caption", "theme", "sticker", "seed"];
    const saved = {}; keys.forEach((k) => (saved[k] = S[k]));
    Object.assign(S, { nameB: "", seed: 1234 + demoIdx * 77 }, scene);
    renderStrip(target, { photosA: demoA, photosB: demoB, scale: 0.6 });
    keys.forEach((k) => (S[k] = saved[k]));
  }
  function drawDemo() {
    if (!demoA) demoPools();
    paintDemo($("#demoStrip"), DEMO_SCENES[0]);
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || demoTimer) return;
    demoTimer = setInterval(nextDemo, 4200);
  }
  function nextDemo() {
    if (current !== "home" || document.hidden) return;
    const strip = $("#demoStrip"), pile = $("#demoPile"), slot = strip.parentElement;
    // strip lama jatuh ke tumpukan
    const old = document.createElement("canvas");
    old.width = strip.width; old.height = strip.height; old.getContext("2d").drawImage(strip, 0, 0); old.className = "pile-strip";
    const side = demoIdx % 2 ? 1 : -1;
    old.style.setProperty("--x", `${side * (38 + Math.random() * 22)}%`);
    old.style.setProperty("--r", `${side * (8 + Math.random() * 10)}deg`);
    pile.append(old);
    while (pile.children.length > 3) pile.firstElementChild.remove();
    // flash, lalu print strip baru
    slot.classList.remove("flashing"); void slot.offsetWidth; slot.classList.add("flashing");
    demoIdx = (demoIdx + 1) % DEMO_SCENES.length;
    setTimeout(() => {
      paintDemo(strip, DEMO_SCENES[demoIdx]);
      $(".slot-label").textContent = `nyetak · ${THEMES.find((t) => t.id === DEMO_SCENES[demoIdx].theme).name}`;
      strip.classList.remove("printing"); void strip.offsetWidth; strip.classList.add("printing");
    }, 260);
  }

  init();
})();
