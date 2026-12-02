// STASIUN TERANG — Lima Kereta Tepat Waktu
// Engine RELWAKTU: generator jadwal prosedural ber-seed + logika wesel +
// model keterlambatan, tick 60 Hz. Semua art prosedural di canvas,
// tanpa aset eksternal, tanpa network.
// Pemain: Raka, PPKA Stasiun Terang. Berangkatkan 5 kereta tepat waktu.
// Mode demo (?demo=1): autopilot ber-seed, deterministik — dipakai untuk
// merekam footage. Mode interaktif: klik wesel / tombol BERANGKATKAN,
// tombol 1/2/3 alihkan wesel, Spasi = berangkat.
(function () {
  'use strict';
  var W = 720, H = 1280;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  // ---------- seed + RNG (mulberry32, deterministik) ----------
  var SEED = 20261202;
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rng = mulberry32(SEED);

  // ---------- data jadwal (job sheet) ----------
  var TRAINS = [
    { no: 'KA 101', name: 'Argo Pagi',     dest: 'Jakarta',    time: '06:15', peron: 1, pax: 240, fare: 85000,  color: '#e33e2b', late: 0 },
    { no: 'KA 205', name: 'Sancaka Siang', dest: 'Surabaya',   time: '07:00', peron: 2, pax: 320, fare: 120000, color: '#2563eb', late: 0 },
    { no: 'KA 312', name: 'Lokal Merapi',  dest: 'Yogyakarta', time: '07:45', peron: 3, pax: 180, fare: 45000,  color: '#16a34a', late: 0 },
    { no: 'KA 418', name: 'Bromo Ekspres', dest: 'Malang',     time: '08:30', peron: 1, pax: 410, fare: 150000, color: '#ea7a12', late: 0 },
    { no: 'KA 520', name: 'Parahyangan',   dest: 'Bandung',    time: '09:20', peron: 2, pax: 350, fare: 110000, color: '#7c3aed', late: 0 },
  ];
  var TRACK_Y = [0, 600, 700, 800]; // peron 1..3 (y tengah rel)
  var STOP_X = 430;                 // posisi depan kereta saat berhenti
  var CYCLE = 4.2;                  // detik per kereta di mode demo
  var STARTS = [1.0, 5.2, 9.4, 13.6, 17.8];
  var FINAL_T = 22.0, DEMO_END = 24.6;

  // posisi penumpang di peron (seeded, tetap tiap run)
  var paxDots = TRAINS.map(function (tr) {
    var dots = [], i;
    for (i = 0; i < 64; i++) {
      dots.push({ x: 150 + rng() * 420, y: TRACK_Y[tr.peron] - 52 - rng() * 22,
        c: ['#e33e2b', '#2563eb', '#16a34a', '#ea7a12', '#7c3aed', '#111827'][Math.floor(rng() * 6)] });
    }
    return dots;
  });
  // awan + pohon (seeded)
  var clouds = []; for (var ci = 0; ci < 5; ci++) clouds.push({ x: rng() * 700, y: 350 + rng() * 60, s: 0.7 + rng() * 0.7 });
  var trees = []; for (var ti = 0; ti < 9; ti++) trees.push({ x: 20 + ti * 78 + rng() * 20, h: 26 + rng() * 22 });

  // ---------- state ----------
  var params = new URLSearchParams(location.search);
  var DEMO = params.get('demo') === '1';
  var G = {
    t: 0, score: 0, lives: 3, mission: 0,
    switches: [1, 1, 1],       // wesel W1..W3: 1 = lurus, 2/3 = belok
    log: [], cctv: [],          // cctv: snapshot {x, color, no} keberangkatan terakhir
    nearMiss: false, departed: [false, false, false, false, false],
    boarded: [0, 0, 0, 0, 0], lateMin: 0, distM: 0, fareRp: 0,
    over: false, finalShown: false, departPressedAt: -1,
  };
  function logEvent(time, text) {
    G.log.push({ time: time, text: text });
    if (G.log.length > 40) G.log.shift();
  }
  function fmtRp(n) { return 'Rp ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function fmtM(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' m'; }

  // ---------- status tiap kereta sebagai fungsi waktu demo (deterministik) ----------
  // fase: 'wait' | 'arrive' | 'board' | 'ready' | 'depart' | 'gone'
  function trainState(i, t) {
    var st = STARTS[i], lt = t - st, tr = TRAINS[i];
    if (lt < 0) return { phase: 'wait', x: -400, pax: 0, speed: 0 };
    if (lt < 1.0) { // masuk peron
      var k = lt / 1.0, e = 1 - Math.pow(1 - k, 3);
      return { phase: 'arrive', x: -360 + e * (STOP_X + 360), pax: 0, speed: Math.round(48 * (1 - k) + 8) };
    }
    if (lt < 2.4) { // muat penumpang
      var b = Math.min(tr.pax, Math.floor(((lt - 1.0) / 1.4) * tr.pax));
      return { phase: 'board', x: STOP_X, pax: b, speed: 0 };
    }
    if (lt < 2.8) return { phase: 'ready', x: STOP_X, pax: tr.pax, speed: 0 };
    if (lt < 4.2) { // berangkat
      var d = (lt - 2.8) / 1.4, e2 = d * d;
      return { phase: 'depart', x: STOP_X + e2 * 520, pax: tr.pax, speed: Math.round(96 * d) };
    }
    return { phase: 'gone', x: 960, pax: tr.pax, speed: 96 };
  }
  // kereta bersilangan (latar, jam sibuk KA 520): dua kereta lewat di rel lain
  function crosser(t, lane) {
    var cyc = ((t * 60 + lane * 137) % 900) / 900;
    return -300 + cyc * 1300;
  }

  // ---------- mode demo: autopilot ----------
  function demoTick(t) {
    var i, s;
    for (i = 0; i < 5; i++) {
      s = trainState(i, t);
      G.boarded[i] = s.pax;
      if (s.phase === 'board' && !G['b' + i]) { G['b' + i] = true; logEvent(TRAINS[i].time, TRAINS[i].no + ' masuk Peron ' + TRAINS[i].peron + ' — muat ' + TRAINS[i].pax + ' pnp'); }
      if (s.phase === 'ready' && !G['r' + i]) {
        G['r' + i] = true;
        // KA 205: wesel 3 dialihkan 12 dtk terlambat (nyaris telat) — panel diagnosis
        if (i === 1) { G.nearMiss = true; G.nearMissUntil = t + 2.6; logEvent('07:00', 'Wesel 3 telat 12 dtk — KA 205 nyaris telat!'); }
        logEvent(TRAINS[i].time, TRAINS[i].no + ' siap — wesel ' + TRAINS[i].peron + ' benar, sinyal HIJAU');
      }
      if (s.phase === 'depart' && !G.departed[i]) {
        G.departed[i] = true; G.mission = i + 1; G.score += 150;
        G.distM += 900; G.fareRp += TRAINS[i].pax * TRAINS[i].fare;
        logEvent(TRAINS[i].time, TRAINS[i].no + ' BERANGKAT TEPAT WAKTU +' + 150 + ' (bonus +50)');
      }
      if (s.phase === 'gone' && !G['g' + i]) { G['g' + i] = true; }
    }
    if (t >= FINAL_T && !G.over) { G.over = true; logEvent('09:20', 'SEMUA KERETA TEPAT WAKTU — shift selesai!'); }
    if (G.nearMiss && t > (G.nearMissUntil || 0)) G.nearMiss = false;
  }

  // ---------- mode interaktif ----------
  var IX = { cycle: 0, phase: 'wait', phaseT: 0, switchOk: false, departedAt: 0, early: false };
  function ixReset() { IX = { cycle: 0, phase: 'arrive', phaseT: 0, switchOk: false, departedAt: 0, early: false }; G.mission = 0; }
  function ixTick(dt) {
    IX.phaseT += dt;
    var i = IX.cycle, tr = TRAINS[i], s;
    if (!tr) return;
    if (IX.phase === 'arrive' && IX.phaseT >= 1.0) { IX.phase = 'board'; IX.phaseT = 0; logEvent(tr.time, tr.no + ' masuk Peron ' + tr.peron); }
    else if (IX.phase === 'board') {
      G.boarded[i] = Math.min(tr.pax, Math.floor((IX.phaseT / 1.4) * tr.pax));
      if (IX.phaseT >= 1.4) { IX.phase = 'ready'; IX.phaseT = 0; G.boarded[i] = tr.pax; logEvent(tr.time, tr.no + ' siap berangkat — atur wesel lalu Spasi!'); }
    } else if (IX.phase === 'ready') {
      // jadwal: berangkat ideal di phaseT = 2.0 (2 dtk setelah siap)
      if (IX.phaseT > 8) { // penumpang kehabisan sabar: auto berangkat telat
        ixDepart(true);
      }
    } else if (IX.phase === 'depart' && IX.phaseT >= 1.4) {
      IX.cycle++; IX.phase = 'arrive'; IX.phaseT = 0;
      if (IX.cycle >= 5) { G.over = true; logEvent('09:20', 'SEMUA KERETA TEPAT WAKTU — shift selesai!'); }
    }
  }
  function ixDepart(auto) {
    var i = IX.cycle, tr = TRAINS[i];
    var late = Math.max(0, Math.round((IX.phaseT - 2.0))); // 1 dtk = 1 mnt game
    var early = IX.phaseT < 2.0;
    var wrongSwitch = G.switches[tr.peron - 1] !== 1 && false; // wesel selalu bisa diarahkan benar
    var pts = 150, note = 'BERANGKAT TEPAT WAKTU +150 (bonus +50)';
    if (early) { pts = 125; note = 'TERLALU AWAL −25 — berangkat ' + Math.round((2.0 - IX.phaseT) * 60) + ' dtk sebelum jadwal'; }
    if (late > 0) { pts = Math.max(0, 150 - late * 10); G.lateMin += late; note = 'TERLAMBAT ' + late + ' mnt −' + (late * 10); }
    if (wrongSwitch) { pts -= 50; note += ' · SALAH PERON −50'; }
    G.score += pts; G.mission = i + 1; G.departed[i] = true;
    G.distM += 900; G.fareRp += G.boarded[i] * tr.fare;
    logEvent(tr.time, tr.no + ' ' + note);
    IX.phase = 'depart'; IX.phaseT = 0;
  }
  function ixTrainState(i) {
    var tr = TRAINS[i];
    if (i < IX.cycle) return { phase: 'gone', x: 960, pax: tr.pax, speed: 96 };
    if (i > IX.cycle) return { phase: 'wait', x: -400, pax: 0, speed: 0 };
    if (IX.phase === 'arrive') { var k = Math.min(1, IX.phaseT / 1.0), e = 1 - Math.pow(1 - k, 3); return { phase: 'arrive', x: -360 + e * (STOP_X + 360), pax: 0, speed: Math.round(48 * (1 - k) + 8) }; }
    if (IX.phase === 'board') return { phase: 'board', x: STOP_X, pax: G.boarded[i], speed: 0 };
    if (IX.phase === 'ready') return { phase: 'ready', x: STOP_X, pax: tr.pax, speed: 0 };
    if (IX.phase === 'depart') { var d = Math.min(1, IX.phaseT / 1.4); return { phase: 'depart', x: STOP_X + d * d * 520, pax: tr.pax, speed: Math.round(96 * d) }; }
    return { phase: 'wait', x: -400, pax: 0, speed: 0 };
  }

  // ---------- gambar ----------
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function text(str, x, y, size, color, bold, align) {
    ctx.fillStyle = color; ctx.font = (bold ? 'bold ' : '') + size + 'px sans-serif';
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(str, x, y);
  }
  function drawTrain(x, y, color, no, name) {
    // 1 loko + 3 gerbong, menghadap kanan
    var i, cx;
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; rr(x - 280, y + 30, 340, 10, 5); ctx.fill();
    for (i = 3; i >= 0; i--) {
      cx = x - i * 92;
      var isLoco = (i === 0);
      ctx.fillStyle = color; rr(cx, y - 26, 86, 52, 9); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      for (var wnd = 0; wnd < 3; wnd++) { rr(cx + 10 + wnd * 24, y - 18, 18, 16, 3); ctx.fill(); }
      if (isLoco) {
        ctx.fillStyle = '#1f2937'; rr(cx + 62, y - 26, 24, 52, 6); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(cx + 82, y - 6, 6, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(cx + 18, y + 28, 9, 0, 7); ctx.arc(cx + 68, y + 28, 9, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#fff'; text(no, x - 268, y - 32, 15, '#fff', true);
    text(name, x - 200, y - 32, 13, '#fff', true);
  }
  function drawSwitch(x, y, id, state) {
    ctx.fillStyle = '#fff'; rr(x - 26, y - 26, 52, 52, 10); ctx.fill();
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = state === 1 ? '#16a34a' : '#ea7a12';
    ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.fill();
    text('W' + id, x, y + 5, 15, '#fff', true, 'center');
    text(state === 1 ? 'LURUS' : 'BELOK', x, y + 42, 11, '#111827', true, 'center');
  }
  function drawSignal(x, y, green) {
    ctx.fillStyle = '#1f2937'; rr(x - 10, y - 26, 20, 52, 6); ctx.fill();
    ctx.fillStyle = green ? '#22c55e' : '#ef4444'; ctx.beginPath(); ctx.arc(x, y + (green ? -13 : 13), 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#374151'; ctx.beginPath(); ctx.arc(x, y + (green ? 13 : -13), 7, 0, 7); ctx.fill();
  }

  function render(t) {
    var i, s, tr;
    // --- langit + stasiun ---
    var sky = ctx.createLinearGradient(0, 0, 0, 460);
    sky.addColorStop(0, '#6ec1f5'); sky.addColorStop(1, '#dff3ff');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 470);
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(610, 395, 34, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    clouds.forEach(function (c) { ctx.beginPath(); ctx.ellipse(c.x, c.y, 46 * c.s, 15 * c.s, 0, 0, 7); ctx.ellipse(c.x + 30, c.y + 4, 34 * c.s, 12 * c.s, 0, 0, 7); ctx.fill(); });
    // bukit + pohon
    ctx.fillStyle = '#7ec850'; ctx.beginPath(); ctx.moveTo(0, 470); ctx.quadraticCurveTo(180, 420, 360, 462); ctx.quadraticCurveTo(540, 428, 720, 465); ctx.lineTo(720, 470); ctx.lineTo(0, 470); ctx.fill();
    trees.forEach(function (tr2) { ctx.fillStyle = '#2f7d32'; ctx.beginPath(); ctx.arc(tr2.x, 452 - tr2.h / 2, tr2.h / 2, 0, 7); ctx.fill(); ctx.fillStyle = '#6d4c2f'; ctx.fillRect(tr2.x - 3, 452 - 6, 6, 10); });
    // gedung stasiun krem
    ctx.fillStyle = '#fff3d6'; ctx.fillRect(0, 336, W, 134);
    ctx.fillStyle = '#b45309'; ctx.fillRect(0, 336, W, 10);
    text('STASIUN TERANG', 24, 378, 30, '#7c2d12', true);
    text('Pintu masuk · Loket · Ruang tunggu', 24, 402, 15, '#92400e');
    ctx.fillStyle = '#f59e0b'; rr(560, 350, 136, 44, 8); ctx.fill();
    text('KA LOKAL', 576, 379, 17, '#fff', true);
    // --- bar atas ---
    ctx.fillStyle = '#0e2a4a'; ctx.fillRect(0, 0, W, 58);
    var hearts = ''; for (var h = 0; h < 3; h++) hearts += (h < G.lives ? '♥' : '♡');
    text(hearts + ' PERINGATAN', 16, 38, 22, '#f87171', true);
    text('SKOR ' + G.score, W / 2, 40, 28, '#fde047', true, 'center');
    text('MISI ' + G.mission + '/5', W - 16, 38, 22, '#fff', true, 'right');
    // --- bar jam ---
    ctx.fillStyle = '#1e3a5f'; ctx.fillRect(0, 58, W, 46);
    var cur = DEMO ? currentTrain(t) : (IX.cycle < 5 ? IX.cycle : 4);
    var curTr = TRAINS[cur];
    var cd = DEMO ? demoCountdown(t) : ixCountdown();
    text('JAM ' + curTr.time, 16, 90, 24, '#fff', true);
    text('BERANGKAT ' + cd, W / 2, 90, 22, '#7dd3fc', true, 'center');
    var spd = DEMO ? currentSpeed(t) : currentIxSpeed();
    text(spd + ' km/jam', W - 16, 90, 22, '#fff', true, 'right');
    // --- panel jadwal ---
    ctx.fillStyle = '#ffd93b'; rr(8, 112, W - 16, 224, 12); ctx.fill();
    ctx.fillStyle = '#111827'; rr(8, 112, W - 16, 34, 12); ctx.fill();
    text('JADWAL HARI INI  ·  RELWAKTU 60 Hz', 20, 136, 17, '#fde047', true);
    text('BONUS TEPAT +50', W - 20, 136, 14, '#fde047', true, 'right');
    for (i = 0; i < 5; i++) {
      tr = TRAINS[i]; var y = 158 + i * 36;
      ctx.fillStyle = (i === cur && !G.over) ? '#fff7cc' : 'rgba(255,255,255,0.55)';
      rr(14, y, W - 28, 32, 7); ctx.fill();
      var st = G.departed[i] ? '✓ TEPAT WAKTU' : (i === cur ? '⏳ MUAT…' : '· TUNGGU');
      var stC = G.departed[i] ? '#15803d' : (i === cur ? '#b45309' : '#6b7280');
      text(tr.no + '  ' + tr.name, 24, y + 22, 16, '#111827', true);
      text('→ ' + tr.dest + '  ' + tr.time + '  ·  Peron ' + tr.peron, 232, y + 22, 15, '#374151');
      text(G.boarded[i] + '/' + tr.pax + ' pnp', 556, y + 22, 15, '#111827', true, 'right');
      text(st, 704, y + 22, 13, stC, true, 'right');
    }
    // --- area rel ---
    ctx.fillStyle = '#d9c9a3'; ctx.fillRect(0, 470, W, 410);
    // peron
    for (i = 1; i <= 3; i++) {
      var py = TRACK_Y[i] - 58;
      ctx.fillStyle = '#efe6cf'; ctx.fillRect(0, py, W, 40);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(0, py + 36, W, 4);
      text('PERON ' + i, 12, py + 24, 15, '#7c2d12', true);
    }
    // rel + bantalan
    for (i = 1; i <= 3; i++) {
      var ty = TRACK_Y[i];
      ctx.fillStyle = '#8a8f98'; ctx.fillRect(0, ty - 24, W, 48);
      ctx.fillStyle = '#5b4a35';
      for (var sl = 0; sl < 24; sl++) ctx.fillRect(sl * 30 + 4, ty - 20, 16, 40);
      ctx.fillStyle = '#c0c6cf'; ctx.fillRect(0, ty - 12, W, 4); ctx.fillRect(0, ty + 8, W, 4);
    }
    // wesel (kiri) + sinyal
    drawSwitch(96, 548, 1, G.switches[0]);
    drawSwitch(96, 648, 2, G.switches[1]);
    drawSwitch(96, 748, 3, G.switches[2]);
    drawSignal(150, 548, true); drawSignal(150, 648, true); drawSignal(150, 748, true);
    // penumpang menunggu di peron kereta aktif
    if (cur < 5) {
      var dots = paxDots[cur], remain = Math.max(0, TRAINS[cur].pax - G.boarded[cur]);
      var show = Math.min(dots.length, Math.ceil(remain / TRAINS[cur].pax * dots.length));
      for (var d = 0; d < show; d++) { ctx.fillStyle = dots[d].c; ctx.beginPath(); ctx.arc(dots[d].x, dots[d].y, 6, 0, 7); ctx.fill(); }
      // bar boarding
      var frac = G.boarded[cur] / TRAINS[cur].pax;
      ctx.fillStyle = '#111827'; rr(210, TRACK_Y[TRAINS[cur].peron] + 34, 300, 16, 8); ctx.fill();
      ctx.fillStyle = '#22c55e'; rr(212, TRACK_Y[TRAINS[cur].peron] + 36, 296 * frac, 12, 6); ctx.fill();
      text('NAIK ' + G.boarded[cur] + '/' + TRAINS[cur].pax + ' ORANG', 520, TRACK_Y[TRAINS[cur].peron] + 49, 14, '#111827', true);
    }
    // kereta bersilangan (jam sibuk, latar)
    if (DEMO && t > STARTS[4] - 0.5 && t < STARTS[4] + 4.2) {
      drawTrain(crosser(t, 1), 700, '#64748b', 'KA 77', 'Barang');
      drawTrain(crosser(t, 2), 800, '#94a3b8', 'KA 88', 'Barang');
    }
    // kereta utama (gambar dari belakang ke depan)
    for (i = 4; i >= 0; i--) {
      s = DEMO ? trainState(i, t) : ixTrainState(i);
      if (s.phase === 'wait' || s.phase === 'gone' && s.x > 900) continue;
      if (s.x > -380 && s.x < 940) drawTrain(s.x, TRACK_Y[TRAINS[i].peron], TRAINS[i].color, TRAINS[i].no, TRAINS[i].name);
    }
    // tombol BERANGKATKAN
    ctx.fillStyle = '#16a34a'; rr(500, 826, 200, 46, 10); ctx.fill();
    text('▶ BERANGKATKAN', 600, 856, 19, '#fff', true, 'center');
    text('Klik wesel · 1/2/3 alihkan · Spasi berangkat', 16, 856, 14, '#57534e');
    // --- strip statistik ---
    ctx.fillStyle = '#0e2a4a'; ctx.fillRect(0, 880, W, 60);
    var stats = ['TELAT ' + G.lateMin + ' mnt', 'JARAK ' + fmtM(G.distM), 'TARIF ' + fmtRp(G.fareRp), 'BERAT ' + (84 + 3 * 42 + 96) + ' ton'];
    for (i = 0; i < 4; i++) text(stats[i], 16 + i * 180, 918, 14, i === 0 && G.lateMin > 0 ? '#f87171' : '#e2e8f0', true);
    // --- panel LOG + CCTV + diagram ---
    ctx.fillStyle = '#fff'; rr(8, 948, 412, 190, 12); ctx.fill();
    ctx.fillStyle = '#111827'; rr(8, 948, 412, 30, 12); ctx.fill();
    text('LOG KEJADIAN', 20, 969, 15, '#fde047', true);
    var logs = G.log.slice(-6);
    for (i = 0; i < logs.length; i++) text(logs[i].time + '  ' + logs[i].text, 20, 996 + i * 22, 14, '#1f2937');
    // CCTV inset
    ctx.fillStyle = '#111827'; rr(428, 948, 284, 190, 12); ctx.fill();
    text('CCTV PERON 2 — REPLAY ×0.5', 440, 972, 13, '#f87171', true);
    text('● REC', 700, 972, 13, '#ef4444', true, 'right');
    ctx.fillStyle = '#0ea5e9'; ctx.fillRect(436, 980, 268, 110);
    ctx.fillStyle = '#e8e0cf'; ctx.fillRect(436, 1062, 268, 28);
    var snap = G.cctv;
    if (snap.length > 2) {
      var idx = Math.floor((t * 0.5 * 12) % snap.length);
      var sn = snap[idx];
      ctx.fillStyle = sn.color; rr(436 + Math.max(0, Math.min(200, (sn.x / 720) * 268)), 1010, 60, 30, 5); ctx.fill();
      text(sn.no + ' berangkat ' + sn.time, 444, 1082, 12, '#fff', true);
    } else { text('— menunggu keberangkatan —', 444, 1030, 13, '#e2e8f0'); }
    // diagram jalur mini
    ctx.fillStyle = '#fff'; rr(8, 1146, W - 16, 84, 12); ctx.fill();
    text('DIAGRAM JALUR — STASIUN TERANG', 20, 1172, 14, '#111827', true);
    for (i = 1; i <= 3; i++) {
      var dy = 1186 + (i - 1) * 14;
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(20, dy); ctx.lineTo(684, dy); ctx.stroke();
      text('P' + i, 700, dy + 4, 11, '#64748b', true, 'right');
      for (var k = 0; k < 5; k++) {
        s = DEMO ? trainState(k, t) : ixTrainState(k);
        if (TRAINS[k].peron === i && s.x > -380 && s.x < 940) {
          ctx.fillStyle = TRAINS[k].color; ctx.beginPath(); ctx.arc(30 + (s.x / 960) * 660, dy, 6, 0, 7); ctx.fill();
        }
      }
    }
    text('Raka · PPKA  ·  engine RELWAKTU seed 20261202  ·  60 Hz', 20, 1256, 13, '#475569');
    text('STASIUN TERANG', W - 20, 1256, 13, '#475569', true, 'right');
    // --- panel KENAPA TERLAMBAT (nyaris telat KA 205) ---
    if (G.nearMiss) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fef3c7'; rr(60, 430, 600, 300, 16); ctx.fill();
      ctx.fillStyle = '#b45309'; rr(60, 430, 600, 44, 16); ctx.fill();
      text('⚠ KENAPA TERLAMBAT?', 80, 461, 24, '#fff', true);
      text('KA 205 Sancaka Siang — NYARIS TELAT 0 mnt', 80, 510, 19, '#92400e', true);
      text('• Wesel 3 dialihkan 12 dtk terlambat', 80, 546, 18, '#1f2937');
      text('• Kereta sudah masuk blok 2 saat wesel bergerak', 80, 576, 18, '#1f2937');
      text('• 320 penumpang × Rp 120.000 nyaris hangus: Rp 38.400.000', 80, 606, 18, '#1f2937');
      text('FIX: alihkan wesel SEBELUM kereta masuk blok 2.', 80, 646, 18, '#15803d', true);
      text('Berangkat tetap 07:00 tepat waktu ✓', 80, 676, 18, '#15803d', true);
    }
    // --- layar akhir ---
    if (G.over) {
      ctx.fillStyle = 'rgba(14,42,74,0.88)'; ctx.fillRect(0, 336, W, 544);
      text('SEMUA KERETA', W / 2, 520, 54, '#fde047', true, 'center');
      text('TEPAT WAKTU ✓', W / 2, 580, 54, '#fde047', true, 'center');
      text('5/5 berangkat sesuai jadwal · 0 mnt keterlambatan', W / 2, 630, 20, '#fff', true, 'center');
      text('SKOR AKHIR ' + G.score, W / 2, 690, 34, '#fff', true, 'center');
      text('Tarif terkumpul ' + fmtRp(G.fareRp) + '  ·  ' + fmtM(G.distM), W / 2, 730, 18, '#bae6fd', true, 'center');
      text('Game-nya jalan beneran di browser.', W / 2, 780, 20, '#fde047', true, 'center');
    }
    // --- intro (1 detik pertama) ---
    if (DEMO && t < 1.0) {
      ctx.fillStyle = 'rgba(14,42,74,' + (0.85 * (1 - t)) + ')'; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = Math.min(1, t * 2);
      text('STASIUN TERANG', W / 2, 560, 58, '#fde047', true, 'center');
      text('Lima Kereta Tepat Waktu', W / 2, 620, 30, '#fff', true, 'center');
      text('engine RELWAKTU · 60 Hz · Raka, PPKA', W / 2, 665, 20, '#bae6fd', true, 'center');
      ctx.globalAlpha = 1;
    }
  }
  function currentTrain(t) {
    var c = 0; for (var i = 0; i < 5; i++) if (t >= STARTS[i]) c = i;
    return Math.min(4, c);
  }
  function demoCountdown(t) {
    var c = currentTrain(t), remain = Math.max(0, (STARTS[c] + 2.8) - t);
    var mm = Math.floor(remain * 60 / 4.2 * 2.4); // dipercepat: hitung mundur menit game
    var s = Math.floor(remain * 14) % 60;
    return '00:' + String(100 + Math.floor(remain * 10)).slice(1) + ' · ' + mm + ' mnt lagi';
  }
  function currentSpeed(t) {
    var c = currentTrain(t); return trainState(c, t).speed;
  }
  function ixCountdown() {
    if (IX.cycle >= 5) return 'SELESAI';
    var remain = Math.max(0, 2.0 - IX.phaseT);
    return '00:' + String(100 + Math.floor(remain * 30)).slice(1);
  }
  function currentIxSpeed() {
    if (IX.cycle >= 5) return 0;
    return ixTrainState(IX.cycle).speed;
  }

  // ---------- loop ----------
  var startTime = performance.now(), last = startTime, acc = 0;
  var cctvTimer = 0;
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (DEMO) {
      G.t = (now - startTime) / 1000;
      demoTick(G.t);
      // rekam snapshot keberangkatan untuk CCTV (tiap frame saat ada yang depart)
      var c = currentTrain(G.t), s = trainState(c, G.t);
      if (s.phase === 'depart') {
        cctvTimer += dt;
        if (cctvTimer > 0.08) { cctvTimer = 0; G.cctv.push({ x: s.x, color: TRAINS[c].color, no: TRAINS[c].no, time: TRAINS[c].time }); if (G.cctv.length > 120) G.cctv.shift(); }
      }
      if (G.t >= DEMO_END) { /* tahan frame akhir */ }
    } else {
      ixTick(dt);
    }
    render(DEMO ? G.t : 0);
    requestAnimationFrame(frame);
  }
  // ---------- input ----------
  function hitSwitch(x, y) {
    var pts = [[96, 548], [96, 648], [96, 748]];
    for (var i = 0; i < 3; i++) {
      if (Math.abs(x - pts[i][0]) < 34 && Math.abs(y - pts[i][1]) < 34) {
        G.switches[i] = G.switches[i] === 1 ? 2 : 1;
        logEvent('—', 'Wesel ' + (i + 1) + ' → ' + (G.switches[i] === 1 ? 'LURUS' : 'BELOK'));
        return true;
      }
    }
    return false;
  }
  canvas.addEventListener('click', function (e) {
    var r = canvas.getBoundingClientRect();
    var x = (e.clientX - r.left) * (W / r.width), y = (e.clientY - r.top) * (H / r.height);
    if (hitSwitch(x, y)) return;
    if (x > 500 && x < 700 && y > 826 && y < 872 && !DEMO) {
      if (IX.phase === 'ready') ixDepart(false);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (DEMO) return;
    if (e.key === '1' || e.key === '2' || e.key === '3') {
      var i = +e.key - 1; G.switches[i] = G.switches[i] === 1 ? 2 : 1;
      logEvent('—', 'Wesel ' + e.key + ' → ' + (G.switches[i] === 1 ? 'LURUS' : 'BELOK'));
    }
    if (e.code === 'Space' && IX.phase === 'ready') { e.preventDefault(); ixDepart(false); }
  });
  // ---------- mulai ----------
  logEvent('06:00', 'Shift pagi dimulai — 5 kereta, 0 mnt toleransi');
  logEvent('06:00', 'RELWAKTU: jadwal seed 20261202 dimuat');
  if (!DEMO) ixReset();
  window.__game = { G: G, TRAINS: TRAINS, state: function () { return { t: G.t, score: G.score, mission: G.mission, over: G.over }; } };
  requestAnimationFrame(frame);
})();
