/* jepret.bareng — frames, stickers, filters. Semua digambar pakai canvas, tanpa file gambar. */
(function () {
  "use strict";

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function speckle(ctx, w, h, r, color, count, size) {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const s = r() * size + 0.4;
      ctx.globalAlpha = 0.25 + r() * 0.5;
      ctx.fillRect(r() * w, r() * h, s, s);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- small drawings ---------- */
  function heart(ctx, x, y, s, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 20, s / 20);
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.bezierCurveTo(-12, -2, -9, -13, 0, -7);
    ctx.bezierCurveTo(9, -13, 12, -2, 0, 6);
    ctx.fillStyle = color; ctx.fill(); ctx.restore();
  }
  function sparkle(ctx, x, y, s, color) {
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath();
    const k = s * 0.16;
    ctx.moveTo(0, -s); ctx.quadraticCurveTo(k, -k, s, 0); ctx.quadraticCurveTo(k, k, 0, s);
    ctx.quadraticCurveTo(-k, k, -s, 0); ctx.quadraticCurveTo(-k, -k, 0, -s);
    ctx.fillStyle = color; ctx.fill(); ctx.restore();
  }
  function star(ctx, x, y, s, color, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? s * 0.45 : s;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.restore();
  }
  function daisy(ctx, x, y, s, petal, mid, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.fillStyle = petal;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath(); ctx.ellipse(0, -s * 0.55, s * 0.22, s * 0.48, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2); ctx.fillStyle = mid; ctx.fill();
    ctx.restore();
  }
  function cherry(ctx, x, y, s, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.strokeStyle = "#4d6b2a"; ctx.lineWidth = s * 0.09; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-s * 0.35, s * 0.2); ctx.quadraticCurveTo(-s * 0.2, -s * 0.5, s * 0.1, -s * 0.75);
    ctx.moveTo(s * 0.35, s * 0.25); ctx.quadraticCurveTo(s * 0.25, -s * 0.4, s * 0.1, -s * 0.75); ctx.stroke();
    ctx.fillStyle = "#5f8a34";
    ctx.beginPath(); ctx.ellipse(s * 0.32, -s * 0.78, s * 0.24, s * 0.1, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d4232f";
    ctx.beginPath(); ctx.arc(-s * 0.35, s * 0.38, s * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.35, s * 0.42, s * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff99";
    ctx.beginPath(); ctx.arc(-s * 0.45, s * 0.3, s * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.25, s * 0.34, s * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function cloud(ctx, x, y, s) {
    ctx.fillStyle = "#fffdf8";
    ctx.beginPath();
    ctx.arc(x, y, s * 0.5, 0, Math.PI * 2);
    ctx.arc(x + s * 0.55, y - s * 0.25, s * 0.6, 0, Math.PI * 2);
    ctx.arc(x + s * 1.15, y, s * 0.45, 0, Math.PI * 2);
    ctx.rect(x, y - s * 0.1, s * 1.15, s * 0.55);
    ctx.fill();
  }
  function tape(ctx, x, y, w, h, rot, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2);
    for (let i = 0; i <= 6; i++) ctx.lineTo(-w / 2 + (w / 6) * i, -h / 2 + (i % 2 ? 2 : -1));
    ctx.lineTo(w / 2, h / 2);
    for (let i = 6; i >= 0; i--) ctx.lineTo(-w / 2 + (w / 6) * i, h / 2 + (i % 2 ? -2 : 1));
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ---------- themes ---------- */
  /* ---------- efek foto: struk thermal ---------- */
  const thermalCache = new WeakMap();
  function thermal(img) {
    if (thermalCache.has(img)) return thermalCache.get(img);
    const w = 200, h = Math.round(200 * img.height / img.width);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), p = d.data;
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      const i = (y * w + xx) * 4;
      let l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
      l = (l - 128) * 1.15 + 150;
      const t = (bayer[(y % 4) * 4 + (xx % 4)] + 0.5) * 16;
      const v = l > t ? 246 : 38;
      p[i] = v; p[i + 1] = v - 4; p[i + 2] = v - 10;
    }
    x.putImageData(d, 0, 0);
    const out = document.createElement("canvas"); out.width = img.width; out.height = img.height;
    const o = out.getContext("2d"); o.imageSmoothingEnabled = false; o.drawImage(c, 0, 0, out.width, out.height);
    thermalCache.set(img, out);
    return out;
  }

  function burst(ctx, x, y, s, color, r) {
    ctx.strokeStyle = color; ctx.lineCap = "round"; ctx.lineWidth = Math.max(1.5, s / 18);
    const n = 14 + Math.floor(r() * 6);
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + r() * 0.2, r1 = s * (0.25 + r() * 0.15), r2 = s * (0.75 + r() * 0.25);
      ctx.globalAlpha = 0.6 + r() * 0.4;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); ctx.stroke();
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r2 * 1.08, y + Math.sin(a) * r2 * 1.08, ctx.lineWidth * 0.9, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- efek foto: vintage (pudar + butiran + vignet) ---------- */
  function vintageFx(opt) {
    const cache = new WeakMap();
    return function (img) {
      if (cache.has(img)) return cache.get(img);
      const w = img.width, h = img.height;
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, w, h), p = d.data, r = rng(w * 7 + h);
      const [tr, tg, tb] = opt.tint, fade = opt.fade, sep = opt.sepia, grain = opt.grain;
      for (let i = 0; i < p.length; i += 4) {
        let R = p[i], G = p[i + 1], B = p[i + 2];
        if (sep) {
          const sr = R * 0.393 + G * 0.769 + B * 0.189, sg = R * 0.349 + G * 0.686 + B * 0.168, sb = R * 0.272 + G * 0.534 + B * 0.131;
          R = R + (sr - R) * sep; G = G + (sg - G) * sep; B = B + (sb - B) * sep;
        }
        const n = (r() - 0.5) * grain;
        R = fade + R * (1 - fade / 255) * tr + n; G = fade + G * (1 - fade / 255) * tg + n; B = fade + B * (1 - fade / 255) * tb + n;
        p[i] = R < 0 ? 0 : R > 255 ? 255 : R; p[i + 1] = G < 0 ? 0 : G > 255 ? 255 : G; p[i + 2] = B < 0 ? 0 : B > 255 ? 255 : B;
      }
      x.putImageData(d, 0, 0);
      const v = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
      v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, `rgba(40,20,0,${opt.vignette})`);
      x.fillStyle = v; x.fillRect(0, 0, w, h);
      if (opt.leak) {
        x.globalCompositeOperation = "screen";
        const lx = r() > 0.5 ? 0 : w, ly = r() * h;
        const g = x.createRadialGradient(lx, ly, 0, lx, ly, w * 0.75);
        g.addColorStop(0, "rgba(255,120,40,.75)"); g.addColorStop(0.4, "rgba(255,60,60,.3)"); g.addColorStop(1, "rgba(255,60,60,0)");
        x.fillStyle = g; x.fillRect(0, 0, w, h);
        x.globalCompositeOperation = "source-over";
      }
      cache.set(img, c);
      return c;
    };
  }
  // stempel tanggal oranye ala kamera saku
  function dateStamp(ctx, cells) {
    const now = new Date();
    const txt = `'${String(now.getFullYear()).slice(2)}  ${String(now.getMonth() + 1).padStart(2, "0")}  ${String(now.getDate()).padStart(2, "0")}`;
    ctx.save();
    ctx.font = `500 ${Math.round(cells[0].w * 0.065)}px "DM Mono", monospace`;
    ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(255,110,20,.9)"; ctx.shadowBlur = 6; ctx.fillStyle = "#ff9a3c";
    cells.forEach((c) => ctx.fillText(txt, c.x + c.w - c.w * 0.06, c.y + c.h - c.h * 0.06));
    ctx.restore();
  }

  const THEMES = [
    /* ===== lagi viral ===== */
    {
      // terinspirasi suasana film "kiamat" akhir 2026: logam gelap, retakan menyala hijau. Tanpa logo/karakter.
      id: "kiamat", name: "Hari Kiamat", tag: "viral", ink: "#d7ffe4", sub: "#43f08a", swatch: "#121614", radius: 2,
      capFont: '400 {s}px "Instrument Serif", serif', capSize: 48,
      stk: ["#43f08a", "#d7ffe4", "#b8c2bd"],
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#111513"; ctx.fillRect(0, 0, w, h);
        const ps = Math.max(40, w / 6);
        for (let y = 0; y < h; y += ps) for (let x = 0; x < w; x += ps) {
          const g = ctx.createLinearGradient(x, y, x + ps, y + ps);
          g.addColorStop(0, "#2a302d"); g.addColorStop(1, "#151917");
          ctx.fillStyle = g; ctx.fillRect(x + 1, y + 1, ps - 2, ps - 2);
          ctx.fillStyle = "#4a524e";
          [[5, 5], [ps - 7, 5], [5, ps - 7], [ps - 7, ps - 7]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.arc(x + dx, y + dy, Math.max(1.2, ps / 45), 0, 7); ctx.fill(); });
        }
        ctx.save();
        ctx.shadowColor = "#43f08a"; ctx.shadowBlur = Math.max(6, w / 60);
        ctx.strokeStyle = "#5dff9c"; ctx.lineWidth = Math.max(1.2, w / 400);
        for (let k = 0; k < 4; k++) {
          let x = r() * w, y = k % 2 ? 0 : h, dir = k % 2 ? 1 : -1;
          ctx.beginPath(); ctx.moveTo(x, y);
          for (let i = 0; i < 14; i++) { x += (r() - 0.5) * w * 0.12; y += dir * h * (0.02 + r() * 0.04); ctx.lineTo(x, y); }
          ctx.stroke();
        }
        ctx.restore();
        const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
        v.addColorStop(0, "rgba(67,240,138,0)"); v.addColorStop(1, "rgba(0,0,0,.55)");
        ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
      },
      over(ctx, cells) {
        ctx.save(); ctx.strokeStyle = "#43f08a"; ctx.lineWidth = 2; ctx.shadowColor = "#43f08a"; ctx.shadowBlur = 10;
        cells.forEach((c) => {
          const L = 22;
          [[c.x, c.y, 1, 1], [c.x + c.w, c.y, -1, 1], [c.x, c.y + c.h, 1, -1], [c.x + c.w, c.y + c.h, -1, -1]].forEach(([x, y, sx, sy]) => {
            ctx.beginPath(); ctx.moveTo(x + sx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * L); ctx.stroke();
          });
        });
        ctx.restore();
      }
    },
    {
      id: "struk", name: "Struk", tag: "viral", ink: "#1f1d1a", sub: "#55514a", swatch: "#f7f5ef", radius: 0,
      capFont: '500 {s}px "DM Mono", monospace', capSize: 30,
      stk: ["#1f1d1a", "#55514a", "#e8462a"],
      photo: thermal,
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#f7f5ef"; ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, "#8a857a", w * h / 2500, 1.2);
        // pinggir sobekan zigzag atas-bawah
        ctx.fillStyle = "#e7e1d3";
        for (let x = 0; x < w; x += 12) {
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 6, 7); ctx.lineTo(x + 12, 0); ctx.fill();
          ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 6, h - 7); ctx.lineTo(x + 12, h); ctx.fill();
        }
        // barcode kecil di pojok bawah
        ctx.fillStyle = "#1f1d1a";
        let bx = w - 150;
        for (let i = 0; i < 40 && bx < w - 30; i++) { const bw = 1 + Math.floor(r() * 3); if (r() > 0.35) ctx.fillRect(bx, h - 44, bw, 26); bx += bw + 1; }
      }
    },
    {
      id: "natal", name: "Sweater Natal", tag: "viral", ink: "#fff8ee", sub: "#ffd9a0", swatch: "#b3202a",
      stk: ["#ffffff", "#2f7a46", "#ffd166"],
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#b3202a"; ctx.fillRect(0, 0, w, h);
        const k = 8;
        // pola rajut: deret zigzag + kepingan salju
        for (let y = 0; y < h; y += k * 9) {
          ctx.fillStyle = "#f6efe2";
          for (let x = 0; x < w; x += k) { const yy = y + ((x / k) % 2) * k; ctx.fillRect(x, yy, k - 1, k - 1); }
          ctx.fillStyle = "#2f7a46";
          for (let x = 0; x < w; x += k * 2) ctx.fillRect(x, y + k * 3, k - 1, k - 1);
          for (let x = k * 3; x < w; x += k * 8) {
            const cy = y + k * 6;
            ctx.fillStyle = "#f6efe2";
            [[0, -1], [0, 1], [-1, 0], [1, 0], [0, 0], [-1, -1], [1, 1], [1, -1], [-1, 1]].forEach(([dx, dy], i) => {
              if (i < 5 || r() > 0.2) ctx.fillRect(x + dx * k, cy + dy * k, k - 1, k - 1);
            });
          }
        }
      }
    },
    {
      id: "tahunbaru", name: "Tahun Baru 2027", tag: "viral", ink: "#f8dc8a", sub: "#e7d5ad", swatch: "#0e1022",
      capFont: 'italic 400 {s}px "Instrument Serif", serif', capSize: 50,
      stk: ["#f8dc8a", "#ff8fb6", "#9fd8ff"],
      bg(ctx, w, h, r) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "#0b0c1c"); g.addColorStop(1, "#1d1636");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const cols = ["#f8dc8a", "#ff8fb6", "#9fd8ff", "#ffffff"];
        for (let i = 0; i < Math.max(3, (w * h) / 60000); i++) burst(ctx, r() * w, r() * h, 24 + r() * Math.min(w, h) * 0.12, cols[i % 4], r);
        for (let i = 0; i < (w * h) / 900; i++) {
          ctx.fillStyle = cols[Math.floor(r() * 4)]; ctx.globalAlpha = 0.5 + r() * 0.5;
          ctx.save(); ctx.translate(r() * w, r() * h); ctx.rotate(r() * 3); ctx.fillRect(-2, -1, 4, 2); ctx.restore();
        }
        ctx.globalAlpha = 1;
      }
    },
    /* ===== vintage ===== */
    {
      id: "kertastua", name: "Kertas Tua", tag: "vintage", ink: "#4a3418", sub: "#7a5a30", swatch: "#e2cf9f", radius: 1,
      capFont: 'italic 400 {s}px "Instrument Serif", serif', capSize: 50,
      stk: ["#7a3b16", "#4a3418", "#b5832e"],
      photo: vintageFx({ tint: [1.02, 0.98, 0.86], fade: 26, sepia: 0.55, grain: 26, vignette: 0.45 }),
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#e6d3a3"; ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 9; i++) {   // noda
          const x = r() * w, y = r() * h, rad = 30 + r() * w * 0.25;
          const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
          g.addColorStop(0, "rgba(150,100,40,.16)"); g.addColorStop(0.8, "rgba(150,100,40,.05)"); g.addColorStop(1, "rgba(150,100,40,0)");
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        }
        speckle(ctx, w, h, r, "#6b4a22", w * h / 700, 1.6);
        const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7);
        v.addColorStop(0, "rgba(90,50,10,0)"); v.addColorStop(1, "rgba(90,50,10,.45)");
        ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
      }
    },
    {
      id: "leak70", name: "Light Leak 70an", tag: "vintage", ink: "#fff3df", sub: "#ffcf8a", swatch: "#7a3a1e",
      capFont: 'italic 400 {s}px "Instrument Serif", serif', capSize: 50,
      stk: ["#ffcf8a", "#ff7a45", "#fff3df"],
      photo: vintageFx({ tint: [1.06, 0.98, 0.84], fade: 34, sepia: 0.15, grain: 18, vignette: 0.35, leak: true }),
      bg(ctx, w, h, r) {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#8a3f1c"); g.addColorStop(0.5, "#5e2a16"); g.addColorStop(1, "#3a1a10");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "screen";
        [[0, h * 0.2], [w, h * 0.7]].forEach(([x, y]) => {
          const l = ctx.createRadialGradient(x, y, 0, x, y, w * 0.8);
          l.addColorStop(0, "rgba(255,140,50,.55)"); l.addColorStop(1, "rgba(255,140,50,0)");
          ctx.fillStyle = l; ctx.fillRect(0, 0, w, h);
        });
        ctx.globalCompositeOperation = "source-over";
        speckle(ctx, w, h, r, "#ffe2b8", w * h / 1800, 1.3);
      }
    },
    {
      id: "film35", name: "Film 35mm", tag: "vintage", ink: "#ffcf8a", sub: "#ff9a3c", swatch: "#6b3417", radius: 3,
      stk: ["#ffcf8a", "#ff9a3c", "#fff3df"],
      photo: vintageFx({ tint: [1.04, 1.0, 0.9], fade: 18, sepia: 0.1, grain: 22, vignette: 0.3 }),
      bg(ctx, w, h) {
        ctx.fillStyle = "#6b3417"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#2a1408";
        for (let y = 12; y < h - 20; y += 30) { rr(ctx, 9, y, 15, 19, 3); ctx.fill(); rr(ctx, w - 24, y, 15, 19, 3); ctx.fill(); }
        ctx.save(); ctx.fillStyle = "#ff9a3c"; ctx.font = '500 10px "DM Mono", monospace';
        ctx.translate(31, 0); ctx.rotate(Math.PI / 2);
        for (let y = 60, k = 1; y < h - 40; y += 150, k++) ctx.fillText(`▸ ${k}A   ${k}   EKSPOSUR 400`, y, 0);
        ctx.restore();
      }
    },
    {
      id: "garis70", name: "Garis Retro", tag: "vintage", ink: "#3b2410", sub: "#8a4a1c", swatch: "#f2e2bf", label: "#f6ead0",
      capFont: '800 {s}px "Bricolage Grotesque", sans-serif', capSize: 40,
      stk: ["#e0512b", "#f0a030", "#3b2410"],
      photo: vintageFx({ tint: [1.05, 0.99, 0.88], fade: 22, sepia: 0.2, grain: 14, vignette: 0.25 }),
      bg(ctx, w, h) {
        ctx.fillStyle = "#f2e2bf"; ctx.fillRect(0, 0, w, h);
        const cols = ["#7a3b16", "#c0441f", "#e8742a", "#f2b23a"], sw = Math.max(10, w / 40);
        cols.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(i * sw, 0, sw, h); ctx.fillRect(w - (i + 1) * sw, 0, sw, h); });
      }
    },
    {
      id: "tanggal", name: "Tanggal Jadul", tag: "vintage", ink: "#1f3b3a", sub: "#4f6f6c", swatch: "#cfe0d8",
      stk: ["#ff9a3c", "#1f3b3a", "#ffffff"],
      photo: vintageFx({ tint: [1.0, 1.02, 0.96], fade: 20, sepia: 0, grain: 20, vignette: 0.28 }),
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#d3e2da"; ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, "#2b4a47", w * h / 1500, 1.2);
      },
      over: dateStamp
    },
    /* ===== klasik ===== */
    {
      id: "kertas", name: "Kertas Susu", ink: "#1c1a17", sub: "#7a705f", swatch: "#f4ecdc",
      stk: ["#e8462a", "#1c1a17", "#f5b83d"],
      bg(ctx, w, h, r) { ctx.fillStyle = "#f4ecdc"; ctx.fillRect(0, 0, w, h); speckle(ctx, w, h, r, "#5a4a32", w * h / 900, 1.6); }
    },
    {
      id: "film", name: "Film Hitam", ink: "#f2ebdd", sub: "#ff9a3c", swatch: "#141210", radius: 2,
      stk: ["#ff9a3c", "#f2ebdd", "#ff5b7f"],
      bg(ctx, w, h) {
        ctx.fillStyle = "#141210"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#e9e1cf";
        for (let y = 14; y < h - 20; y += 34) { rr(ctx, 10, y, 14, 20, 3); ctx.fill(); rr(ctx, w - 24, y, 14, 20, 3); ctx.fill(); }
      }
    },
    {
      id: "stroberi", name: "Stroberi Susu", ink: "#8a2338", sub: "#b8566b", swatch: "#f7c6cf",
      stk: ["#ffffff", "#d93a5b", "#8a2338"],
      bg(ctx, w, h) {
        ctx.fillStyle = "#f7c6cf"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#fff6f7";
        let row = 0;
        for (let y = 10; y < h; y += 30, row++) for (let x = row % 2 ? 25 : 10; x < w; x += 30) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
      }
    },
    {
      id: "piknik", name: "Kotak Piknik", ink: "#a8231b", sub: "#a8231b", swatch: "#e86a5f", label: "#fffaf3",
      stk: ["#a8231b", "#ffffff", "#2f6b3a"],
      bg(ctx, w, h) {
        ctx.fillStyle = "#fffaf3"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "rgba(214,48,39,.45)";
        for (let x = 0; x < w; x += 48) ctx.fillRect(x, 0, 24, h);
        for (let y = 0; y < h; y += 48) ctx.fillRect(0, y, w, 24);
      }
    },
    {
      id: "matcha", name: "Matcha Latte", ink: "#2f3b1f", sub: "#5c6b45", swatch: "#b9c99a",
      stk: ["#fffbe9", "#2f3b1f", "#e8a53d"],
      bg(ctx, w, h) {
        ctx.fillStyle = "#b9c99a"; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#e9eed9"; ctx.lineWidth = 3;
        for (let y = 20; y < h; y += 36) {
          ctx.beginPath();
          for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y + Math.sin(x / 22) * 5);
          ctx.stroke();
        }
      }
    },
    {
      id: "sore", name: "Langit Sore", ink: "#5a2d1a", sub: "#8a4d33", swatch: "#ffbf94",
      stk: ["#ffffff", "#ff7b54", "#5a2d1a"],
      bg(ctx, w, h, r) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "#8ec5ea"); g.addColorStop(0.55, "#ffd2a6"); g.addColorStop(1, "#ffab85");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < h / 160; i++) cloud(ctx, r() * w - 40, 40 + r() * (h - 80), 30 + r() * 30);
      }
    },
    {
      id: "y2k", name: "Krom Y2K", ink: "#1f2a44", sub: "#4b5876", swatch: "#c9ced6", label: "#eef1f5",
      stk: ["#ffffff", "#7fd3ff", "#ff86c8"],
      bg(ctx, w, h, r) {
        const s = 28;
        for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
          ctx.fillStyle = ((x + y) / s) % 2 ? "#b8bfca" : "#dde1e7"; ctx.fillRect(x, y, s, s);
        }
        for (let i = 0; i < h / 70; i++) sparkle(ctx, r() * w, r() * h, 6 + r() * 12, "#ffffff");
      }
    },
    {
      id: "koran", name: "Koran Pagi", ink: "#111111", sub: "#555555", swatch: "#e8e2d4",
      stk: ["#111111", "#e8462a", "#ffffff"],
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#e8e2d4"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#11111122";
        for (let y = 8; y < h; y += 9) {
          let x = 6;
          while (x < w - 6) { const len = 8 + r() * 34; ctx.fillRect(x, y, Math.min(len, w - 6 - x), 3); x += len + 5; }
        }
      }
    },
    {
      id: "denim", name: "Denim", ink: "#f3ead6", sub: "#e8b04a", swatch: "#3a5a8c",
      stk: ["#e8b04a", "#f3ead6", "#e8462a"],
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#38578a"; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#ffffff12"; ctx.lineWidth = 1;
        for (let i = -h; i < w; i += 4) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke(); }
        speckle(ctx, w, h, r, "#cfe0ff", w * h / 1400, 1.4);
        ctx.setLineDash([10, 7]); ctx.strokeStyle = "#e8b04a"; ctx.lineWidth = 2.5;
        rr(ctx, 13, 13, w - 26, h - 26, 10); ctx.stroke(); ctx.setLineDash([]);
      }
    },
    {
      id: "ceri", name: "Ceri", ink: "#9e1b1b", sub: "#b4554a", swatch: "#fff1e0", label: "#fff1e0",
      stk: ["#d4232f", "#5f8a34", "#9e1b1b"],
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#fff1e0"; ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < w * h / 9000; i++) cherry(ctx, r() * w, r() * h, 14 + r() * 8, (r() - 0.5) * 1.2);
      }
    },
    {
      id: "bintang", name: "Malam Bintang", ink: "#f5d36b", sub: "#aab4d6", swatch: "#16213e",
      stk: ["#f5d36b", "#ffffff", "#ff9ec4"],
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#16213e"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#ffffff";
        for (let i = 0; i < w * h / 600; i++) { ctx.globalAlpha = 0.3 + r() * 0.7; ctx.fillRect(r() * w, r() * h, r() * 2 + 0.5, r() * 2 + 0.5); }
        ctx.globalAlpha = 1;
        for (let i = 0; i < h / 140; i++) sparkle(ctx, r() * w, r() * h, 5 + r() * 7, "#f5d36b");
        ctx.fillStyle = "#f5d36b"; ctx.beginPath(); ctx.arc(w - 46, 34, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#16213e"; ctx.beginPath(); ctx.arc(w - 39, 29, 14, 0, Math.PI * 2); ctx.fill();
      }
    },
    {
      id: "telur", name: "Kuning Telur", ink: "#1c1a17", sub: "#6b5a1e", swatch: "#f5d36b",
      stk: ["#1c1a17", "#ffffff", "#e8462a"],
      bg(ctx, w, h) {
        ctx.fillStyle = "#f5d36b"; ctx.fillRect(0, 0, w, h);
        const s = 10;
        for (let x = 0; x < w; x += s) for (let k = 0; k < 2; k++) {
          ctx.fillStyle = ((x / s + k) % 2) ? "#1c1a17" : "#fffaf0";
          ctx.fillRect(x, k * s, s, s); ctx.fillRect(x, h - (k + 1) * s, s, s);
        }
        for (let y = 0; y < h; y += s) for (let k = 0; k < 2; k++) {
          ctx.fillStyle = ((y / s + k) % 2) ? "#1c1a17" : "#fffaf0";
          ctx.fillRect(k * s, y, s, s); ctx.fillRect(w - (k + 1) * s, y, s, s);
        }
      }
    },
    {
      id: "daisy", name: "Daisy", ink: "#2d3a2a", sub: "#556650", swatch: "#cdd8c0", label: "#eef2e6",
      stk: ["#ffffff", "#f5c542", "#2d3a2a"],
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#cdd8c0"; ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < w * h / 7000; i++) daisy(ctx, r() * w, r() * h, 10 + r() * 10, "#fffdf6", "#f5c542", r() * 3);
      }
    },
    {
      id: "kartupos", name: "Kartu Pos", ink: "#1f3a8a", sub: "#c0392b", swatch: "#fbf6ec",
      stk: ["#c0392b", "#1f3a8a", "#f5b83d"],
      bg(ctx, w, h) {
        ctx.fillStyle = "#fbf6ec"; ctx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(14, 14, w - 28, h - 28); ctx.clip("evenodd");
        for (let i = -h, k = 0; i < w + h; i += 18, k++) {
          ctx.fillStyle = ["#c0392b", "#fbf6ec", "#1f3a8a", "#fbf6ec"][k % 4];
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 18, 0); ctx.lineTo(i + 18 - h, h); ctx.lineTo(i - h, h); ctx.fill();
        }
        ctx.restore();
      }
    },
    {
      id: "mint", name: "Mint Hati", ink: "#b0174f", sub: "#3c7d73", swatch: "#a8e0d8", label: "#effaf7",
      stk: ["#ff6fa3", "#ffffff", "#b0174f"],
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#a8e0d8"; ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < w * h / 5000; i++) heart(ctx, r() * w, r() * h, 10 + r() * 12, r() > 0.5 ? "#ff8fb6" : "#ffffffcc");
      }
    },
    {
      id: "kraft", name: "Kraft & Lakban", ink: "#3b2a18", sub: "#6e5232", swatch: "#c9a67a",
      stk: ["#3b2a18", "#fff5e6", "#e8462a"],
      bg(ctx, w, h, r) {
        ctx.fillStyle = "#c9a67a"; ctx.fillRect(0, 0, w, h);
        speckle(ctx, w, h, r, "#5a3d1f", w * h / 500, 2);
        speckle(ctx, w, h, r, "#f0dcbc", w * h / 1600, 1.5);
      },
      over(ctx, cells, r) {
        const cols = ["#f6c9c9d9", "#cfe6c8d9", "#f8e3a3d9", "#c9dcf2d9"];
        cells.forEach((c, i) => {
          tape(ctx, c.x + 18, c.y + 8, 64, 20, -0.6 + r() * 0.2, cols[i % 4]);
          tape(ctx, c.x + c.w - 18, c.y + c.h - 8, 64, 20, -0.6 + r() * 0.2, cols[(i + 2) % 4]);
        });
      }
    }
  ];

  /* ---------- stickers ---------- */
  const STICKERS = [
    { id: "none", name: "Tanpa" },
    { id: "heart", name: "Hati" },
    { id: "sparkle", name: "Kilau" },
    { id: "star", name: "Bintang" },
    { id: "flower", name: "Bunga" },
    { id: "mix", name: "Campur" }
  ];
  function drawSticker(ctx, kind, x, y, s, color, r) {
    const k = kind === "mix" ? ["heart", "sparkle", "star", "flower"][Math.floor(r() * 4)] : kind;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.18)"; ctx.shadowOffsetY = 2; ctx.shadowBlur = 3;
    if (k === "heart") heart(ctx, x, y, s * 1.3, color);
    else if (k === "sparkle") sparkle(ctx, x, y, s * 0.8, color);
    else if (k === "star") star(ctx, x, y, s * 0.75, color, r() * 1.2);
    else if (k === "flower") daisy(ctx, x, y, s * 0.7, color, "#f5c542", r() * 3);
    ctx.restore();
  }

  /* ---------- filters ---------- */
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  const FILTERS = [
    { id: "asli", name: "Asli", css: "none", sw: "#e9e0cd", fn: null },
    { id: "bw", name: "Hitam Putih", css: "grayscale(1) contrast(1.2)", sw: "#777",
      fn(d) { for (let i = 0; i < d.length; i += 4) { let l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; l = clamp((l - 128) * 1.2 + 128); d[i] = d[i + 1] = d[i + 2] = l; } } },
    { id: "hangat", name: "Film Hangat", css: "sepia(.25) saturate(1.2) brightness(1.04)", sw: "#e7a65b",
      fn(d) { for (let i = 0; i < d.length; i += 4) { d[i] = clamp(d[i] * 1.06 + 14); d[i + 1] = clamp(d[i + 1] * 1.0 + 6); d[i + 2] = clamp(d[i + 2] * 0.86 + 4); } } },
    { id: "sejuk", name: "Sejuk", css: "saturate(.9) hue-rotate(-8deg) brightness(1.03)", sw: "#8fb4d9",
      fn(d) { for (let i = 0; i < d.length; i += 4) { d[i] = clamp(d[i] * 0.92); d[i + 1] = clamp(d[i + 1] * 1.0 + 4); d[i + 2] = clamp(d[i + 2] * 1.06 + 12); } } },
    { id: "pudar", name: "Pudar", css: "contrast(.82) brightness(1.08) saturate(.8)", sw: "#cfc6b4",
      fn(d) { for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; for (let c = 0; c < 3; c++) { const v = d[i + c] * 0.8 + l * 0.2; d[i + c] = clamp(34 + v * 0.8); } } } },
    { id: "blush", name: "Pink Blush", css: "sepia(.15) saturate(1.2) hue-rotate(-12deg) brightness(1.05)", sw: "#f2a7b6",
      fn(d) { for (let i = 0; i < d.length; i += 4) { d[i] = clamp(d[i] * 1.02 + 18); d[i + 1] = clamp(d[i + 1] * 0.97 + 4); d[i + 2] = clamp(d[i + 2] * 1.0 + 12); } } },
    { id: "jadul", name: "Jadul", css: "sepia(.7) contrast(1.05)", sw: "#a68a64",
      fn(d) { for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; d[i] = clamp(r * 0.39 + g * 0.77 + b * 0.19); d[i + 1] = clamp(r * 0.35 + g * 0.69 + b * 0.17); d[i + 2] = clamp(r * 0.27 + g * 0.53 + b * 0.13); } } }
  ];

  window.JB = { THEMES, STICKERS, FILTERS, drawSticker, rng, rr };
})();
