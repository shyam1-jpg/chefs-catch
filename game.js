/* Chef's Catch - original HTML5 arcade game. All art drawn in code, all sound made with WebAudio. */
(function () {
  "use strict";

  // ---------------------------------------------------------------- setup
  var W = 1600, H = 900;
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var DPR = 1, FIT = 1;

  function resize() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var s = Math.min(vw / W, vh / H);
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.style.width = Math.round(W * s) + "px";
    canvas.style.height = Math.round(H * s) + "px";
    canvas.width = Math.round(W * s * DPR);
    canvas.height = Math.round(H * s * DPR);
    FIT = s * DPR;
  }
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", resize);
  resize();

  var FONT = '"Fredoka", "Trebuchet MS", sans-serif';
  var TITLE = '"Lilita One", "Fredoka", sans-serif';

  // ---------------------------------------------------------------- storage
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var highScore = parseInt(store.get("chefscatch_high", "0"), 10) || 0;
  var muted = store.get("chefscatch_muted", "0") === "1";

  // ---------------------------------------------------------------- audio
  var AC = null, master = null, musicGain = null, sfxGain = null, noiseBuf = null;
  function audioInit() {
    if (AC) { if (AC.state !== "running") { try { AC.resume(); } catch (e) {} } return; }
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      AC = new C();
      master = AC.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(AC.destination);
      sfxGain = AC.createGain(); sfxGain.gain.value = 0.55; sfxGain.connect(master);
      musicGain = AC.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
      var len = AC.sampleRate * 1;
      noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (AC.state !== "running") AC.resume();
    } catch (e) { AC = null; }
  }
  function setMuted(m) {
    muted = m; store.set("chefscatch_muted", m ? "1" : "0");
    if (master) master.gain.setTargetAtTime(m ? 0 : 1, AC.currentTime, 0.02);
  }
  function tone(freq, dur, type, vol, slideTo, delay, dest) {
    if (!AC) return;
    var t = AC.currentTime + (delay || 0);
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxGain);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, freq, delay) {
    if (!AC) return;
    var t = AC.currentTime + (delay || 0);
    var s = AC.createBufferSource(); s.buffer = noiseBuf;
    var f = AC.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(freq || 1200, t);
    f.frequency.exponentialRampToValueAtTime(120, t + dur);
    var g = AC.createGain();
    g.gain.setValueAtTime(vol || 0.4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxGain);
    s.start(t); s.stop(t + dur + 0.05);
  }
  var SFX = {
    click: function () { tone(660, 0.08, "triangle", 0.25, 880); },
    catch: function (combo) {
      var base = 520 * Math.pow(2, Math.min(combo, 12) / 24);
      tone(base, 0.09, "sine", 0.35, base * 1.5);
      tone(base * 2, 0.06, "triangle", 0.12, null, 0.03);
    },
    bonus: function () { [784, 988, 1319, 1568].forEach(function (f, i) { tone(f, 0.14, "triangle", 0.25, null, i * 0.05); }); },
    heart: function () { tone(440, 0.12, "sine", 0.3, 660); tone(660, 0.2, "sine", 0.3, 880, 0.1); },
    bad: function () { noise(0.28, 0.5, 900); tone(180, 0.3, "sawtooth", 0.18, 70); },
    miss: function () { tone(400, 0.22, "sine", 0.22, 200); },
    tick: function () { tone(1000, 0.05, "square", 0.08); },
    order: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.22, "triangle", 0.28, null, i * 0.08); }); },
    level: function () { [392, 523, 659, 784].forEach(function (f, i) { tone(f, 0.18, "square", 0.08, null, i * 0.07); }); },
    over: function () { [523, 440, 349, 262].forEach(function (f, i) { tone(f, 0.35, "triangle", 0.3, null, i * 0.2); }); },
    start: function () { [392, 523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.16, "sine", 0.25, null, i * 0.06); }); }
  };

  // gentle background loop: marimba-like notes
  var music = { on: false, next: 0, step: 0, timer: null };
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  var MELODY = [0, 2, 4, 2, 3, 5, 4, 2, 1, 3, 4, 3, 2, 4, 1, 0, 2, 4, 5, 4, 3, 2, 1, 2];
  var BASS = [130.81, 130.81, 174.61, 196.0];
  function musicTick() {
    if (!AC || !music.on) return;
    var now = AC.currentTime;
    if (music.next < now) music.next = now + 0.05;
    var tempo = state === "play" ? Math.max(0.17, 0.24 - level * 0.006) : 0.26;
    while (music.next < now + 0.25) {
      var n = MELODY[music.step % MELODY.length];
      if (music.step % 3 !== 2 || Math.random() < 0.6) {
        tone(SCALE[n], 0.22, "triangle", 0.35, null, music.next - now, musicGain);
      }
      if (music.step % 4 === 0) tone(BASS[(music.step / 4) % 4 | 0], 0.4, "sine", 0.5, null, music.next - now, musicGain);
      music.step++;
      music.next += tempo;
    }
  }
  function musicStart() {
    if (music.on) return;
    music.on = true;
    music.next = 0;
    music.timer = setInterval(musicTick, 90);
  }

  // ---------------------------------------------------------------- helpers
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.closePath(); }
  function ellipse(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); c.closePath(); }
  function text(c, str, x, y, size, color, align, font, stroke, strokeW) {
    c.font = (font === TITLE ? "" : "600 ") + size + "px " + (font || FONT);
    c.textAlign = align || "center";
    c.textBaseline = "middle";
    if (stroke) { c.lineJoin = "round"; c.lineWidth = strokeW || size * 0.16; c.strokeStyle = stroke; c.strokeText(str, x, y); }
    c.fillStyle = color;
    c.fillText(str, x, y);
  }

  // ---------------------------------------------------------------- ingredients (all vegetarian, no onion/garlic, no eggs)
  var ING = {
    tomato:     { name: "Tomato",      draw: drawTomato },
    potato:     { name: "Potato",      draw: drawPotato },
    carrot:     { name: "Carrot",      draw: drawCarrot },
    broccoli:   { name: "Broccoli",    draw: drawBroccoli },
    pepper:     { name: "Pepper",      draw: drawPepper },
    corn:       { name: "Sweetcorn",   draw: drawCorn },
    peas:       { name: "Peas",        draw: drawPeas },
    mushroom:   { name: "Mushroom",    draw: drawMushroom },
    aubergine:  { name: "Aubergine",   draw: drawAubergine },
    lemon:      { name: "Lemon",       draw: drawLemon },
    chilli:     { name: "Green chilli",draw: drawChilli },
    ginger:     { name: "Ginger",      draw: drawGinger },
    paneer:     { name: "Paneer",      draw: drawPaneer },
    cauliflower:{ name: "Cauliflower", draw: drawCauliflower },
    spinach:    { name: "Spinach",     draw: drawSpinach },
    pumpkin:    { name: "Pumpkin",     draw: drawPumpkin }
  };
  var ING_KEYS = Object.keys(ING);
  var HAZ = {
    chilliBomb: { name: "Chilli bomb", draw: drawChilliBomb },
    soap:       { name: "Soap",        draw: drawSoap },
    coal:       { name: "Burnt coal",  draw: drawCoal }
  };
  var HAZ_KEYS = Object.keys(HAZ);

  var OL = "#3b2416"; // outline colour
  function outline(c, w) { c.lineWidth = w || 3.2; c.strokeStyle = OL; c.lineJoin = "round"; c.stroke(); }

  function drawTomato(c) {
    var g = c.createRadialGradient(-10, -12, 4, 0, 0, 36);
    g.addColorStop(0, "#ff7a5c"); g.addColorStop(1, "#d8321f");
    circle(c, 0, 3, 31); c.fillStyle = g; c.fill(); outline(c);
    c.fillStyle = "#3f9b3a";
    for (var i = 0; i < 5; i++) {
      c.save(); c.rotate(-Math.PI / 2 + (i - 2) * 0.62);
      ellipse(c, 17, 0, 13, 5, 0); c.fill(); c.lineWidth = 2; c.strokeStyle = "#225c22"; c.stroke();
      c.restore();
    }
    c.save(); c.translate(0, -27); rr(c, -3.5, -12, 7, 14, 3); c.fillStyle = "#4f8f2f"; c.fill(); c.lineWidth = 2; c.strokeStyle = "#225c22"; c.stroke(); c.restore();
    ellipse(c, -12, -8, 7, 4, -0.6); c.fillStyle = "rgba(255,255,255,0.55)"; c.fill();
  }
  function drawPotato(c) {
    c.save(); c.rotate(-0.3);
    ellipse(c, 0, 0, 34, 25, 0);
    var g = c.createLinearGradient(0, -25, 0, 25); g.addColorStop(0, "#d9a866"); g.addColorStop(1, "#a9753a");
    c.fillStyle = g; c.fill(); outline(c);
    c.fillStyle = "#7d5324";
    [[-14, -6], [6, 8], [16, -8], [-4, -12], [-18, 8]].forEach(function (p) { ellipse(c, p[0], p[1], 3, 2.2, 0.3); c.fill(); });
    ellipse(c, -10, -12, 9, 4, -0.3); c.fillStyle = "rgba(255,255,255,0.3)"; c.fill();
    c.restore();
  }
  function drawCarrot(c) {
    c.save(); c.rotate(0.55);
    c.beginPath(); c.moveTo(-11, -22); c.quadraticCurveTo(0, -27, 11, -22); c.quadraticCurveTo(8, 14, 0, 38); c.quadraticCurveTo(-8, 14, -11, -22); c.closePath();
    var g = c.createLinearGradient(-11, 0, 11, 0); g.addColorStop(0, "#ff9a3c"); g.addColorStop(0.5, "#f47b1e"); g.addColorStop(1, "#d35f0c");
    c.fillStyle = g; c.fill(); outline(c);
    c.strokeStyle = "rgba(150,70,10,0.55)"; c.lineWidth = 2.2;
    [[-6, -8, 6], [-4, 4, 5], [-3, 16, 3]].forEach(function (l) { c.beginPath(); c.moveTo(l[0], l[1]); c.lineTo(l[0] + l[2] * 2, l[1] + 2); c.stroke(); });
    c.fillStyle = "#3f9b3a"; c.strokeStyle = "#225c22"; c.lineWidth = 2;
    [[-0.5, 22], [0, 28], [0.5, 22]].forEach(function (l) {
      c.save(); c.translate(0, -23); c.rotate(l[0]); ellipse(c, 0, -l[1] / 2, 5.5, l[1] / 2, 0); c.fill(); c.stroke(); c.restore();
    });
    c.restore();
  }
  function floret(c, x, y, r, col) { circle(c, x, y, r); c.fillStyle = col; c.fill(); c.lineWidth = 2.4; c.strokeStyle = "#1f5a24"; c.stroke(); }
  function drawBroccoli(c) {
    c.beginPath(); c.moveTo(-8, 8); c.lineTo(8, 8); c.lineTo(6, 36); c.quadraticCurveTo(0, 40, -6, 36); c.closePath();
    c.fillStyle = "#a9cf6a"; c.fill(); outline(c, 2.8);
    floret(c, -18, -4, 15, "#3f8f3a");
    floret(c, 18, -4, 15, "#3f8f3a");
    floret(c, -9, -18, 16, "#4aa344");
    floret(c, 10, -18, 16, "#4aa344");
    floret(c, 0, -6, 17, "#55b04c");
    c.fillStyle = "rgba(255,255,255,0.25)";
    circle(c, -6, -22, 4); c.fill();
  }
  function drawPepper(c) {
    c.beginPath();
    c.moveTo(-22, -16);
    c.bezierCurveTo(-34, -4, -30, 30, -16, 32);
    c.bezierCurveTo(-10, 33, -6, 26, 0, 27);
    c.bezierCurveTo(6, 26, 10, 33, 16, 32);
    c.bezierCurveTo(30, 30, 34, -4, 22, -16);
    c.bezierCurveTo(14, -23, 6, -20, 0, -19);
    c.bezierCurveTo(-6, -20, -14, -23, -22, -16);
    c.closePath();
    var g = c.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, "#ffd23f"); g.addColorStop(0.5, "#f7b500"); g.addColorStop(1, "#e09a00");
    c.fillStyle = g; c.fill(); outline(c);
    c.strokeStyle = "rgba(160,100,0,0.35)"; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(-11, -12); c.quadraticCurveTo(-14, 8, -10, 26); c.stroke();
    c.beginPath(); c.moveTo(11, -12); c.quadraticCurveTo(14, 8, 10, 26); c.stroke();
    rr(c, -4, -36, 8, 20, 3); c.fillStyle = "#4f8f2f"; c.fill(); c.lineWidth = 2.4; c.strokeStyle = OL; c.stroke();
    ellipse(c, -16, -6, 4, 9, 0.3); c.fillStyle = "rgba(255,255,255,0.45)"; c.fill();
  }
  function drawCorn(c) {
    c.save(); c.rotate(0.2);
    ellipse(c, 0, -2, 17, 36, 0);
    c.fillStyle = "#ffd23a"; c.fill(); outline(c);
    c.strokeStyle = "rgba(190,130,0,0.55)"; c.lineWidth = 1.8;
    for (var y = -30; y <= 28; y += 9) { c.beginPath(); c.moveTo(-16, y); c.quadraticCurveTo(0, y + 4, 16, y); c.stroke(); }
    for (var x = -10; x <= 10; x += 7) { c.beginPath(); c.moveTo(x, -36); c.quadraticCurveTo(x * 1.2, 0, x, 33); c.stroke(); }
    c.fillStyle = "#6db33f"; c.strokeStyle = "#2f6b22"; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-16, 34); c.quadraticCurveTo(-26, 4, -12, -16); c.quadraticCurveTo(-10, 12, -4, 34); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(16, 34); c.quadraticCurveTo(26, 4, 12, -16); c.quadraticCurveTo(10, 12, 4, 34); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
  function drawPeas(c) {
    c.save(); c.rotate(-0.5);
    c.beginPath(); c.moveTo(-36, 2); c.quadraticCurveTo(-20, -22, 30, -12); c.quadraticCurveTo(40, -6, 34, 4);
    c.quadraticCurveTo(10, 22, -30, 14); c.quadraticCurveTo(-40, 10, -36, 2); c.closePath();
    c.fillStyle = "#7cc24a"; c.fill(); outline(c);
    [[-20, 0], [-6, -3], [8, -4], [21, -3]].forEach(function (p) {
      var g = c.createRadialGradient(p[0] - 2, p[1] - 2, 1, p[0], p[1], 7);
      g.addColorStop(0, "#d4f58a"); g.addColorStop(1, "#5aa832");
      circle(c, p[0], p[1], 6.5); c.fillStyle = g; c.fill(); c.lineWidth = 1.8; c.strokeStyle = "#2f6b22"; c.stroke();
    });
    c.restore();
  }
  function drawMushroom(c) {
    rr(c, -10, 2, 20, 32, 8); c.fillStyle = "#f3e4c8"; c.fill(); outline(c, 2.8);
    c.beginPath(); c.moveTo(-32, 6); c.bezierCurveTo(-32, -30, 32, -30, 32, 6); c.quadraticCurveTo(0, 14, -32, 6); c.closePath();
    var g = c.createLinearGradient(0, -28, 0, 8); g.addColorStop(0, "#c98a55"); g.addColorStop(1, "#9a5c33");
    c.fillStyle = g; c.fill(); outline(c);
    ellipse(c, -10, -12, 7, 4, -0.4); c.fillStyle = "rgba(255,255,255,0.35)"; c.fill();
  }
  function drawAubergine(c) {
    c.save(); c.rotate(0.35);
    c.beginPath(); c.moveTo(-8, -24); c.bezierCurveTo(-26, -10, -24, 30, 0, 36); c.bezierCurveTo(24, 30, 26, -10, 8, -24); c.closePath();
    var g = c.createLinearGradient(-22, 0, 22, 0); g.addColorStop(0, "#8a4fc0"); g.addColorStop(0.5, "#6a2fa0"); g.addColorStop(1, "#451a72");
    c.fillStyle = g; c.fill(); outline(c);
    c.fillStyle = "#4f9a36"; c.strokeStyle = "#225c22"; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(-14, -20); c.lineTo(-4, -26); c.lineTo(0, -20); c.lineTo(5, -26); c.lineTo(14, -20); c.quadraticCurveTo(0, -14, -14, -20); c.closePath(); c.fill(); c.stroke();
    rr(c, -3, -40, 6, 16, 3); c.fillStyle = "#4f8f2f"; c.fill(); c.stroke();
    ellipse(c, -10, 0, 4, 12, 0.15); c.fillStyle = "rgba(255,255,255,0.35)"; c.fill();
    c.restore();
  }
  function drawLemon(c) {
    c.save(); c.rotate(-0.4);
    c.beginPath(); c.moveTo(-36, 0); c.quadraticCurveTo(-30, -4, -28, -8); c.bezierCurveTo(-16, -26, 16, -26, 28, -8);
    c.quadraticCurveTo(30, -4, 36, 0); c.quadraticCurveTo(30, 4, 28, 8); c.bezierCurveTo(16, 26, -16, 26, -28, 8); c.quadraticCurveTo(-30, 4, -36, 0); c.closePath();
    var g = c.createRadialGradient(-8, -8, 4, 0, 0, 36); g.addColorStop(0, "#fff07a"); g.addColorStop(1, "#f2c411");
    c.fillStyle = g; c.fill(); outline(c);
    c.fillStyle = "rgba(200,150,0,0.35)";
    [[-10, 6], [4, -4], [12, 8], [-2, 12], [16, -2]].forEach(function (p) { circle(c, p[0], p[1], 1.6); c.fill(); });
    ellipse(c, -12, -10, 8, 3.5, -0.4); c.fillStyle = "rgba(255,255,255,0.55)"; c.fill();
    c.restore();
  }
  function drawChilli(c) {
    c.save(); c.rotate(0.3);
    c.beginPath(); c.moveTo(-6, -26); c.bezierCurveTo(12, -26, 16, -8, 12, 8); c.bezierCurveTo(8, 24, -2, 36, -12, 40);
    c.bezierCurveTo(-4, 28, 0, 16, -2, 4); c.bezierCurveTo(-4, -8, -16, -10, -18, -20); c.bezierCurveTo(-16, -26, -10, -27, -6, -26); c.closePath();
    var g = c.createLinearGradient(-18, 0, 14, 0); g.addColorStop(0, "#6ccf4a"); g.addColorStop(1, "#2f8f2a");
    c.fillStyle = g; c.fill(); outline(c);
    rr(c, -14, -38, 6, 14, 3); c.fillStyle = "#4f8f2f"; c.fill(); c.lineWidth = 2.2; c.strokeStyle = OL; c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.45)"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-2, -16); c.quadraticCurveTo(6, -2, 2, 14); c.stroke();
    c.restore();
  }
  function drawGinger(c) {
    c.beginPath();
    c.moveTo(-30, 6); c.quadraticCurveTo(-36, -6, -24, -10); c.quadraticCurveTo(-22, -24, -10, -18);
    c.quadraticCurveTo(-4, -14, 2, -12); c.quadraticCurveTo(6, -30, 18, -26); c.quadraticCurveTo(22, -16, 18, -8);
    c.quadraticCurveTo(36, -8, 32, 6); c.quadraticCurveTo(30, 16, 18, 14); c.quadraticCurveTo(12, 26, 2, 18);
    c.quadraticCurveTo(-8, 24, -14, 14); c.quadraticCurveTo(-26, 18, -30, 6); c.closePath();
    var g = c.createLinearGradient(0, -26, 0, 22); g.addColorStop(0, "#e8c58a"); g.addColorStop(1, "#c39a5a");
    c.fillStyle = g; c.fill(); outline(c);
    c.strokeStyle = "rgba(130,90,40,0.45)"; c.lineWidth = 2;
    [[-18, -2, -12, 8], [0, -4, 4, 10], [18, -2, 22, 8]].forEach(function (l) { c.beginPath(); c.moveTo(l[0], l[1]); c.quadraticCurveTo(l[0] + 3, (l[1] + l[3]) / 2, l[2], l[3]); c.stroke(); });
  }
  function drawPaneer(c) {
    c.save(); c.rotate(-0.15);
    c.beginPath(); c.moveTo(-28, -10); c.lineTo(0, -24); c.lineTo(28, -10); c.lineTo(0, 4); c.closePath();
    c.fillStyle = "#fffdf4"; c.fill(); outline(c, 2.8);
    c.beginPath(); c.moveTo(-28, -10); c.lineTo(0, 4); c.lineTo(0, 30); c.lineTo(-28, 16); c.closePath();
    c.fillStyle = "#f1e9d2"; c.fill(); outline(c, 2.8);
    c.beginPath(); c.moveTo(28, -10); c.lineTo(0, 4); c.lineTo(0, 30); c.lineTo(28, 16); c.closePath();
    c.fillStyle = "#e2d6b6"; c.fill(); outline(c, 2.8);
    c.restore();
  }
  function drawCauliflower(c) {
    c.fillStyle = "#7fb84a"; c.strokeStyle = "#2f6b22"; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-26, 10); c.quadraticCurveTo(-34, 34, -6, 36); c.lineTo(-4, 18); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(26, 10); c.quadraticCurveTo(34, 34, 6, 36); c.lineTo(4, 18); c.closePath(); c.fill(); c.stroke();
    var bumps = [[-18, 0, 13], [18, 0, 13], [-10, -16, 14], [10, -16, 14], [0, -2, 16], [-8, 10, 12], [9, 10, 12]];
    bumps.forEach(function (b) { circle(c, b[0], b[1], b[2]); c.fillStyle = "#fbf6e6"; c.fill(); c.lineWidth = 2.4; c.strokeStyle = "#b9ad8a"; c.stroke(); });
    c.fillStyle = "rgba(220,205,170,0.6)";
    [[-12, -14], [6, -18], [0, -4], [14, 2]].forEach(function (p) { circle(c, p[0], p[1], 2.2); c.fill(); });
  }
  function leaf(c, x, y, len, w, rot, col) {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(w, -len * 0.5, 0, -len); c.quadraticCurveTo(-w, -len * 0.5, 0, 0); c.closePath();
    c.fillStyle = col; c.fill(); c.lineWidth = 2.4; c.strokeStyle = "#1f5a24"; c.stroke();
    c.beginPath(); c.moveTo(0, -2); c.lineTo(0, -len + 4); c.lineWidth = 1.6; c.strokeStyle = "rgba(255,255,255,0.35)"; c.stroke();
    c.restore();
  }
  function drawSpinach(c) {
    leaf(c, 0, 30, 52, 20, -0.55, "#3f9a45");
    leaf(c, 0, 30, 56, 21, 0.5, "#49a84c");
    leaf(c, 0, 32, 60, 22, 0, "#57b657");
    c.strokeStyle = "#3d7a2a"; c.lineWidth = 5; c.lineCap = "round";
    c.beginPath(); c.moveTo(0, 30); c.lineTo(0, 40); c.stroke();
  }
  function drawPumpkin(c) {
    var g = c.createLinearGradient(0, -26, 0, 30); g.addColorStop(0, "#ff9d3b"); g.addColorStop(1, "#e26a12");
    [[-16, 20], [16, 20], [0, 30]].forEach(function (p) { ellipse(c, p[0], 2, p[1], 28, 0); c.fillStyle = p[0] === 0 ? "#f58a25" : "#e8741a"; c.fill(); outline(c, 2.8); });
    ellipse(c, 0, 2, 15, 29, 0); c.fillStyle = g; c.fill();
    rr(c, -4, -38, 8, 14, 3); c.fillStyle = "#6b8f2f"; c.fill(); c.lineWidth = 2.4; c.strokeStyle = OL; c.stroke();
    c.beginPath(); c.moveTo(4, -32); c.quadraticCurveTo(16, -38, 20, -28); c.lineWidth = 3; c.strokeStyle = "#4f7a22"; c.stroke();
  }

  // hazards
  function drawChilliBomb(c) {
    circle(c, 0, 6, 28);
    var g = c.createRadialGradient(-8, -4, 3, 0, 6, 30); g.addColorStop(0, "#5a5a66"); g.addColorStop(1, "#1d1d24");
    c.fillStyle = g; c.fill(); outline(c);
    rr(c, -7, -28, 14, 10, 3); c.fillStyle = "#777"; c.fill(); outline(c, 2.4);
    c.beginPath(); c.moveTo(0, -28); c.quadraticCurveTo(6, -40, 18, -36); c.lineWidth = 3.5; c.strokeStyle = "#8a5a2a"; c.stroke();
    c.save(); c.translate(19, -37);
    c.fillStyle = "#ffd23a"; c.strokeStyle = "#ff7a1a"; c.lineWidth = 2;
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5; var r = i % 2 ? 4 : 10; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.fill(); c.stroke();
    c.restore();
    c.fillStyle = "#fff"; circle(c, -10, 2, 5.5); c.fill(); circle(c, 10, 2, 5.5); c.fill();
    c.fillStyle = "#e0301e"; circle(c, -9, 3, 3); c.fill(); circle(c, 9, 3, 3); c.fill();
    c.strokeStyle = "#fff"; c.lineWidth = 3; c.lineCap = "round";
    c.beginPath(); c.moveTo(-16, -7); c.lineTo(-5, -3); c.stroke();
    c.beginPath(); c.moveTo(16, -7); c.lineTo(5, -3); c.stroke();
    c.beginPath(); c.moveTo(-8, 19); c.quadraticCurveTo(0, 13, 8, 19); c.stroke();
    ellipse(c, -12, -8, 6, 3, -0.6); c.fillStyle = "rgba(255,255,255,0.25)"; c.fill();
  }
  function drawSoap(c) {
    rr(c, -32, -16, 64, 38, 14);
    var g = c.createLinearGradient(0, -16, 0, 22); g.addColorStop(0, "#f6b8e4"); g.addColorStop(1, "#d77fc0");
    c.fillStyle = g; c.fill(); outline(c);
    rr(c, -20, -8, 40, 10, 5); c.fillStyle = "rgba(255,255,255,0.45)"; c.fill();
    [[24, -26, 9], [8, -34, 6], [-18, -28, 7]].forEach(function (b) {
      circle(c, b[0], b[1], b[2]); c.fillStyle = "rgba(200,240,255,0.55)"; c.fill(); c.lineWidth = 2; c.strokeStyle = "#7fc8e8"; c.stroke();
      circle(c, b[0] - b[2] * 0.3, b[1] - b[2] * 0.3, b[2] * 0.25); c.fillStyle = "#fff"; c.fill();
    });
  }
  function drawCoal(c) {
    c.beginPath(); c.moveTo(-28, 4); c.lineTo(-20, -18); c.lineTo(-2, -26); c.lineTo(20, -18); c.lineTo(30, 2); c.lineTo(18, 24); c.lineTo(-12, 26); c.closePath();
    c.fillStyle = "#2a2624"; c.fill(); outline(c);
    c.strokeStyle = "#ff6a1a"; c.lineWidth = 3; c.lineCap = "round";
    c.beginPath(); c.moveTo(-14, -6); c.lineTo(-4, 2); c.lineTo(-10, 12); c.stroke();
    c.beginPath(); c.moveTo(8, -12); c.lineTo(4, 0); c.lineTo(14, 8); c.stroke();
    c.strokeStyle = "#ffc04a"; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(-14, -6); c.lineTo(-4, 2); c.lineTo(-10, 12); c.stroke();
    c.fillStyle = "rgba(120,120,120,0.45)";
    circle(c, -6, -34, 6); c.fill(); circle(c, 4, -42, 5); c.fill();
  }

  // bonuses
  function drawGolden(c) {
    c.save();
    var glow = c.createRadialGradient(0, 0, 10, 0, 0, 52);
    glow.addColorStop(0, "rgba(255,220,80,0.75)"); glow.addColorStop(1, "rgba(255,220,80,0)");
    circle(c, 0, 0, 52); c.fillStyle = glow; c.fill();
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5; var r = i % 2 ? 15 : 34; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath();
    var g = c.createLinearGradient(0, -34, 0, 34); g.addColorStop(0, "#fff3a0"); g.addColorStop(1, "#f0a500");
    c.fillStyle = g; c.fill(); c.lineWidth = 3.2; c.strokeStyle = "#9a6200"; c.lineJoin = "round"; c.stroke();
    c.restore();
  }
  function drawHeartBonus(c) {
    c.save();
    c.beginPath(); c.moveTo(0, 28);
    c.bezierCurveTo(-40, 2, -30, -30, 0, -12);
    c.bezierCurveTo(30, -30, 40, 2, 0, 28); c.closePath();
    var g = c.createLinearGradient(0, -24, 0, 28); g.addColorStop(0, "#ff7a9a"); g.addColorStop(1, "#e0244f");
    c.fillStyle = g; c.fill(); outline(c);
    ellipse(c, -13, -8, 6, 3.5, -0.6); c.fillStyle = "rgba(255,255,255,0.6)"; c.fill();
    c.restore();
  }

  function drawItemIcon(c, key, x, y, scale) {
    c.save(); c.translate(x, y); c.scale(scale, scale);
    if (ING[key]) ING[key].draw(c);
    else if (HAZ[key]) HAZ[key].draw(c);
    else if (key === "golden") drawGolden(c);
    else if (key === "heart") drawHeartBonus(c);
    c.restore();
  }

  // ---------------------------------------------------------------- dishes / orders
  var DISHES = [
    { name: "Tomato Soup",        items: ["tomato", "carrot", "potato"] },
    { name: "Veggie Curry",       items: ["potato", "cauliflower", "peas", "tomato"] },
    { name: "Saag Paneer",        items: ["spinach", "paneer", "ginger", "chilli"] },
    { name: "Garden Stir-fry",    items: ["broccoli", "pepper", "carrot", "corn"] },
    { name: "Mushroom Masala",    items: ["mushroom", "tomato", "ginger"] },
    { name: "Lemon Rice",         items: ["lemon", "peas", "chilli"] },
    { name: "Aubergine Bake",     items: ["aubergine", "tomato", "pepper"] },
    { name: "Pumpkin Soup",       items: ["pumpkin", "ginger", "carrot"] },
    { name: "Paneer Tikka",       items: ["paneer", "pepper", "lemon", "chilli"] },
    { name: "Sweetcorn Curry",    items: ["corn", "potato", "tomato", "ginger"] },
    { name: "Garden Salad",       items: ["spinach", "tomato", "lemon", "carrot"] },
    { name: "Cauliflower Roast",  items: ["cauliflower", "pepper", "chilli"] }
  ];


  // ---------------------------------------------------------------- game state
  var state = "menu"; // menu | play | paused | over
  var score = 0, lives = 3, level = 1, combo = 0, bestCombo = 0, ordersDone = 0;
  var items = [], particles = [], floats = [], buttons = [];
  var order = null, orderBanner = 0, lastDish = -1;
  var spawnTimer = 0, time = 0, shake = 0, flash = 0, hurtFlash = 0;
  var newHigh = false, overTimer = 0;
  var chef = { x: 800, tx: 800, vx: 0, tilt: 0, bounce: 0, happy: 0, sad: 0, blink: 0 };
  var keys = { left: false, right: false };
  var pointerActive = false;
  var menuT = 0;
  var COUNTER_Y = 800;
  var CATCH_Y = 690; // rim height of the bowl
  var BOWL_HALF = 118;

  function multiplier() { return Math.min(5, 1 + Math.floor(combo / 5)); }

  function newOrder() {
    var idx;
    do { idx = randInt(0, DISHES.length - 1); } while (idx === lastDish);
    lastDish = idx;
    var d = DISHES[idx];
    var n = Math.min(d.items.length, level < 3 ? 3 : (Math.random() < 0.5 ? 3 : 4));
    var pool = d.items.slice();
    var list = [];
    for (var i = 0; i < n; i++) {
      var k = pool.splice(randInt(0, pool.length - 1), 1)[0];
      var need = level < 2 ? randInt(1, 2) : randInt(1, 3);
      list.push({ key: k, need: need, got: 0 });
    }
    var total = list.reduce(function (s, it) { return s + it.need; }, 0);
    order = { name: d.name, list: list, time: 22 + total * 4.5 - Math.min(10, level), maxTime: 0 };
    order.maxTime = order.time;
    orderBanner = 1.8;
  }

  function resetGame() {
    score = 0; lives = 3; level = 1; combo = 0; bestCombo = 0; ordersDone = 0;
    items = []; particles = []; floats = [];
    spawnTimer = 0.6; shake = 0; flash = 0; hurtFlash = 0; newHigh = false; overTimer = 0;
    chef.x = 800; chef.tx = 800; chef.happy = 0; chef.sad = 0;
    lastDish = -1;
    newOrder();
  }

  function startGame() {
    audioInit(); musicStart();
    SFX.start();
    resetGame();
    state = "play";
  }

  function neededKeys() {
    return order.list.filter(function (it) { return it.got < it.need; }).map(function (it) { return it.key; });
  }

  function spawnItem() {
    var roll = Math.random();
    var kind, key;
    var hazChance = Math.min(0.24, 0.07 + level * 0.018);
    var bonusChance = 0.05;
    if (roll < hazChance) { kind = "hazard"; key = pick(HAZ_KEYS); }
    else if (roll < hazChance + bonusChance) {
      if (lives < 3 && Math.random() < 0.45) { kind = "heart"; key = "heart"; }
      else { kind = "golden"; key = "golden"; }
    } else {
      var need = neededKeys();
      var wantChance = Math.max(0.42, 0.62 - level * 0.015);
      if (need.length && Math.random() < wantChance) { key = pick(need); }
      else {
        var others = ING_KEYS.filter(function (k) { return order.list.every(function (it) { return it.key !== k; }); });
        key = pick(others);
      }
      kind = "ingredient";
    }
    var x = rand(90, W - 90);
    var speed = 230 + level * 26 + rand(-20, 40);
    items.push({
      kind: kind, key: key, x: x, y: -70,
      vy: speed, vx: rand(-40, 40) * Math.min(1, level / 4),
      rot: rand(-0.5, 0.5), vr: rand(-1.6, 1.6),
      sway: rand(0, Math.PI * 2), swayAmp: level >= 4 ? rand(0, 30 + level * 6) : 0,
      r: 40, caught: false
    });
  }

  function addFloat(str, x, y, color, size) {
    floats.push({ str: str, x: x, y: y, color: color, size: size || 40, t: 0, life: 1.0 });
  }
  function burst(x, y, colors, n, power) {
    for (var i = 0; i < n; i++) {
      var a = rand(0, Math.PI * 2), s = rand(80, power || 380);
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: rand(0.4, 0.9), t: 0, color: pick(colors), size: rand(5, 12), rot: rand(0, 6), vr: rand(-8, 8), shape: Math.random() < 0.3 ? "star" : "circle" });
    }
  }

  function loseLife(reason, x, y) {
    lives--;
    combo = 0;
    shake = 18; hurtFlash = 0.5;
    chef.sad = 0.8; chef.happy = 0;
    SFX.bad();
    addFloat(reason, x, y, "#ff5a4a", 44);
    if (lives <= 0) gameOver();
  }

  function gameOver() {
    state = "over";
    overTimer = 0;
    if (score > highScore) { highScore = score; newHigh = true; store.set("chefscatch_high", String(highScore)); }
    SFX.over();
  }

  function completeOrder() {
    var bonus = 100 * level + Math.max(0, Math.floor(order.time)) * 5;
    score += bonus;
    ordersDone++;
    SFX.order();
    flash = 0.35;
    chef.happy = 1.5;
    addFloat("ORDER UP!  +" + bonus, W / 2, 380, "#ffe066", 72);
    burst(W / 2, 420, ["#ffe066", "#ff9f43", "#ffffff", "#7ed957"], 40, 520);
    if (ordersDone % 2 === 0) {
      level++;
      addFloat("LEVEL " + level, W / 2, 470, "#ffffff", 52);
    }
    if (ordersDone % 5 === 0 && lives < 3) { lives++; addFloat("+1 LIFE", W / 2, 530, "#ff7a9a", 44); }
    newOrder();
  }

  function catchItem(it) {
    var bx = chef.x, by = CATCH_Y - 20;
    chef.bounce = 1;
    if (it.kind === "golden") {
      var g = 50 * multiplier();
      score += g; SFX.bonus();
      addFloat("+" + g, bx, by - 225, "#ffd23a", 46);
      burst(bx, by, ["#ffe066", "#fff3a0", "#f0a500"], 22);
      return;
    }
    if (it.kind === "heart") {
      if (lives < 3) { lives++; addFloat("+1 LIFE", bx, by - 225, "#ff7a9a", 44); }
      else { score += 50; addFloat("+50", bx, by - 225, "#ff7a9a", 44); }
      SFX.heart();
      burst(bx, by, ["#ff7a9a", "#ffd1dc", "#ffffff"], 18);
      return;
    }
    if (it.kind === "hazard") {
      burst(bx, by, ["#444", "#ff6a1a", "#888"], 24);
      loseLife(HAZ[it.key].name + "!  -1 life", bx, by - 235);
      return;
    }
    var slot = null;
    for (var i = 0; i < order.list.length; i++) if (order.list[i].key === it.key) slot = order.list[i];
    if (slot && slot.got < slot.need) {
      slot.got++;
      combo++; bestCombo = Math.max(bestCombo, combo);
      var pts = 10 * multiplier();
      score += pts;
      SFX.catch(combo);
      chef.happy = Math.max(chef.happy, 0.5);
      addFloat("+" + pts, bx + rand(-30, 30), by - 225, "#ffffff", 40);
      if (combo > 0 && combo % 5 === 0) addFloat("COMBO x" + multiplier() + "!", bx, by - 285, "#ffe066", 50);
      burst(bx, by, ["#ffffff", "#ffe066", "#9be36b"], 12, 300);
      if (order.list.every(function (s) { return s.got >= s.need; })) completeOrder();
    } else if (slot) {
      // already collected enough of this one: harmless, small points
      score += 2;
      addFloat("+2", bx, by - 225, "#dddddd", 32);
      SFX.catch(0);
    } else {
      burst(bx, by, ["#9aa0a6", "#cfd3d6"], 14);
      loseLife("Wrong one!  -1 life", bx, by - 235);
    }
  }

  function update(dt) {
    time += dt;
    menuT += dt;
    chef.blink += dt;
    if (state !== "play") {
      if (state === "over") overTimer += dt;
      updateFx(dt);
      return;
    }
    // chef movement
    if (keys.left) chef.tx -= 900 * dt;
    if (keys.right) chef.tx += 900 * dt;
    chef.tx = clamp(chef.tx, BOWL_HALF + 10, W - BOWL_HALF - 10);
    var prev = chef.x;
    chef.x = lerp(chef.x, chef.tx, 1 - Math.pow(0.0005, dt));
    chef.vx = (chef.x - prev) / Math.max(dt, 0.001);
    chef.tilt = lerp(chef.tilt, clamp(chef.vx / 1800, -0.18, 0.18), 1 - Math.pow(0.001, dt));
    chef.bounce = Math.max(0, chef.bounce - dt * 5);
    chef.happy = Math.max(0, chef.happy - dt);
    chef.sad = Math.max(0, chef.sad - dt);

    if (orderBanner > 0) orderBanner -= dt;

    // order timer
    order.time -= dt;
    if (order.time <= 5 && order.time + dt > Math.ceil(order.time) && order.time > 0) SFX.tick();
    if (order.time <= 0) {
      loseLife("Time's up!  -1 life", W / 2, 330);
      if (state === "play") { order.time = order.maxTime; }
    }

    // spawning
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnItem();
      var interval = Math.max(0.36, 1.05 - level * 0.06);
      spawnTimer = interval * rand(0.75, 1.25);
      if (level >= 5 && Math.random() < 0.2) spawnTimer *= 0.35;
    }

    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      it.y += it.vy * dt;
      it.sway += dt * 2.2;
      it.x += (it.vx + Math.cos(it.sway) * it.swayAmp) * dt;
      if (it.x < 60) { it.x = 60; it.vx = Math.abs(it.vx); }
      if (it.x > W - 60) { it.x = W - 60; it.vx = -Math.abs(it.vx); }
      it.rot += it.vr * dt;
      // catch check: item crosses the bowl rim
      if (it.y + it.r * 0.5 >= CATCH_Y && it.y < CATCH_Y + 70 && Math.abs(it.x - chef.x) < BOWL_HALF - 4) {
        items.splice(i, 1);
        catchItem(it);
        if (state !== "play") break;
        continue;
      }
      if (it.y > COUNTER_Y + 10) {
        items.splice(i, 1);
        burst(it.x, COUNTER_Y - 10, ["#d9c3a5", "#bfa27f"], 6, 160);
        if (it.kind === "ingredient") {
          var slot = null;
          for (var j = 0; j < order.list.length; j++) if (order.list[j].key === it.key) slot = order.list[j];
          if (slot && slot.got < slot.need) {
            combo = 0;
            SFX.miss();
            addFloat("Missed!", it.x, COUNTER_Y - 60, "#ffd1c4", 34);
          }
        }
      }
    }
    updateFx(dt);
  }

  function updateFx(dt) {
    shake = Math.max(0, shake - dt * 50);
    flash = Math.max(0, flash - dt);
    hurtFlash = Math.max(0, hurtFlash - dt);
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.rot += p.vr * dt;
      if (p.t >= p.life) particles.splice(i, 1);
    }
    for (var k = floats.length - 1; k >= 0; k--) {
      var f = floats[k];
      f.t += dt; f.y -= 60 * dt;
      if (f.t >= f.life) floats.splice(k, 1);
    }
  }


  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  // ---------------------------------------------------------------- background
  var bg = document.createElement("canvas");
  bg.width = W; bg.height = H;
  (function paintBg() {
    var c = bg.getContext("2d");
    // wall
    var wall = c.createLinearGradient(0, 0, 0, COUNTER_Y);
    wall.addColorStop(0, "#fbe3bf"); wall.addColorStop(1, "#f3c995");
    c.fillStyle = wall; c.fillRect(0, 0, W, H);
    // tiles
    var tw = 100, th = 100;
    for (var y = 0; y < COUNTER_Y; y += th) {
      for (var x = 0; x < W; x += tw) {
        var alt = ((x / tw) + (y / th)) % 2 === 0;
        c.fillStyle = alt ? "rgba(255,255,255,0.20)" : "rgba(214,150,90,0.10)";
        rr(c, x + 4, y + 4, tw - 8, th - 8, 10); c.fill();
      }
    }
    // window
    c.save();
    rr(c, 1090, 150, 360, 300, 18); c.fillStyle = "#8a5a34"; c.fill();
    rr(c, 1106, 166, 328, 268, 12);
    var sky = c.createLinearGradient(0, 166, 0, 434); sky.addColorStop(0, "#8fd3f4"); sky.addColorStop(1, "#d8f1fb");
    c.fillStyle = sky; c.fill();
    c.clip();
    c.fillStyle = "#9fd18b"; c.beginPath(); c.ellipse(1180, 440, 150, 70, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#86bf74"; c.beginPath(); c.ellipse(1380, 450, 160, 80, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#fff6c2"; circle(c, 1360, 220, 34); c.fill();
    c.fillStyle = "rgba(255,255,255,0.9)";
    [[1170, 230, 1], [1260, 300, 0.7]].forEach(function (p) {
      c.beginPath(); c.arc(p[0], p[1], 22 * p[2], 0, Math.PI * 2); c.arc(p[0] + 26 * p[2], p[1] - 8 * p[2], 28 * p[2], 0, Math.PI * 2); c.arc(p[0] + 54 * p[2], p[1], 20 * p[2], 0, Math.PI * 2); c.fill();
    });
    c.restore();
    c.fillStyle = "#8a5a34"; c.fillRect(1264, 166, 12, 268); c.fillRect(1106, 294, 328, 12);
    // shelf with jars
    c.fillStyle = "#9a6338"; rr(c, 80, 330, 520, 22, 6); c.fill();
    c.fillStyle = "#7a4a26"; c.fillRect(120, 352, 16, 40); c.fillRect(540, 352, 16, 40);
    var jars = [["#e8b04a", 120], ["#c8543a", 220], ["#7aa84a", 320], ["#d98a3a", 420], ["#b5651d", 510]];
    jars.forEach(function (j) {
      var x = j[1];
      rr(c, x, 246, 66, 84, 12); c.fillStyle = "rgba(255,255,255,0.55)"; c.fill(); c.lineWidth = 3; c.strokeStyle = "#8a6a4a"; c.stroke();
      c.save(); rr(c, x, 246, 66, 84, 12); c.clip(); c.fillStyle = j[0]; c.fillRect(x, 276, 66, 60); c.restore();
      rr(c, x - 4, 232, 74, 20, 6); c.fillStyle = "#c9a06a"; c.fill(); c.lineWidth = 3; c.strokeStyle = "#7a5a3a"; c.stroke();
    });
    // hanging utensils
    c.strokeStyle = "#6b4a30"; c.lineWidth = 6;
    c.beginPath(); c.moveTo(700, 0); c.lineTo(700, 120); c.stroke();
    c.beginPath(); c.moveTo(980, 0); c.lineTo(980, 120); c.stroke();
    c.lineWidth = 5; c.beginPath(); c.moveTo(700, 120); c.lineTo(980, 120); c.stroke();
    // ladle
    c.strokeStyle = "#9aa3ad"; c.lineWidth = 7; c.beginPath(); c.moveTo(760, 120); c.lineTo(760, 210); c.stroke();
    c.fillStyle = "#b8c0c8"; c.strokeStyle = "#6c757e"; c.lineWidth = 3;
    c.beginPath(); c.arc(760, 232, 26, 0, Math.PI); c.closePath(); c.fill(); c.stroke();
    // pan
    c.strokeStyle = "#3a3a3a"; c.lineWidth = 10; c.beginPath(); c.moveTo(880, 120); c.lineTo(880, 170); c.stroke();
    c.fillStyle = "#3f3f46"; c.strokeStyle = "#222"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(830, 176); c.lineTo(930, 176); c.lineTo(918, 236); c.quadraticCurveTo(880, 250, 842, 236); c.closePath(); c.fill(); c.stroke();
    // spatula
    c.strokeStyle = "#b07a45"; c.lineWidth = 8; c.beginPath(); c.moveTo(940, 120); c.lineTo(940, 180); c.stroke();
    rr(c, 922, 178, 36, 60, 8); c.fillStyle = "#c98d55"; c.fill(); c.lineWidth = 3; c.strokeStyle = "#7a4a26"; c.stroke();

    // counter
    var top = c.createLinearGradient(0, COUNTER_Y - 26, 0, COUNTER_Y + 10);
    top.addColorStop(0, "#d8a36a"); top.addColorStop(1, "#b97f48");
    c.fillStyle = top; c.fillRect(0, COUNTER_Y - 26, W, 36);
    c.fillStyle = "#8a552e"; c.fillRect(0, COUNTER_Y + 10, W, H - COUNTER_Y - 10);
    c.strokeStyle = "rgba(90,50,20,0.25)"; c.lineWidth = 3;
    for (var gx = 0; gx < W; gx += 200) { c.beginPath(); c.moveTo(gx, COUNTER_Y + 10); c.lineTo(gx + 30, H); c.stroke(); }
    // counter front panels
    c.strokeStyle = "rgba(60,30,10,0.35)"; c.lineWidth = 4;
    for (var px = 40; px < W; px += 260) { rr(c, px, COUNTER_Y + 26, 220, 60, 8); c.stroke(); }
  })();

  function drawSteam(c) {
    c.save();
    c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = 6; c.lineCap = "round";
    for (var i = 0; i < 3; i++) {
      var baseX = 120 + i * 46;
      c.beginPath();
      for (var y = COUNTER_Y - 60; y > COUNTER_Y - 200; y -= 8) {
        var xx = baseX + Math.sin((y * 0.04) + time * 2 + i) * 10;
        if (y === COUNTER_Y - 60) c.moveTo(xx, y); else c.lineTo(xx, y);
      }
      c.globalAlpha = 0.35 + 0.15 * Math.sin(time * 1.5 + i);
      c.stroke();
    }
    c.restore();
    // pot on the counter, left side
    c.fillStyle = "#c0c7cf"; c.strokeStyle = "#5d666f"; c.lineWidth = 3;
    rr(c, 80, COUNTER_Y - 62, 180, 50, 10); c.fill(); c.stroke();
    rr(c, 70, COUNTER_Y - 72, 200, 16, 8); c.fillStyle = "#aab2bb"; c.fill(); c.stroke();
    circle(c, 170, COUNTER_Y - 80, 8); c.fillStyle = "#5d666f"; c.fill();
  }

  // ---------------------------------------------------------------- chef with bowl
  function drawChef(c, cx) {
    var bob = Math.sin(time * 6) * 2;
    c.save();
    c.translate(cx === undefined ? chef.x : cx, 0);
    c.rotate(chef.tilt);
    c.translate(0, bob);

    // legs / lower coat behind the counter
    c.beginPath(); c.moveTo(-58, 690); c.lineTo(58, 690); c.lineTo(62, 812); c.lineTo(-62, 812); c.closePath();
    c.fillStyle = "#ffffff"; c.fill(); c.lineWidth = 4; c.strokeStyle = OL; c.stroke();
    // apron
    c.beginPath(); c.moveTo(-40, 716); c.lineTo(40, 716); c.lineTo(48, 812); c.lineTo(-48, 812); c.closePath();
    c.fillStyle = "#e8563a"; c.fill(); c.lineWidth = 3; c.stroke();

    // head
    var hy = 622;
    c.save(); c.translate(0, hy);
    c.fillStyle = "#f1c39a"; c.lineWidth = 3.5; c.strokeStyle = OL;
    circle(c, -58, 6, 12); c.fill(); c.stroke(); circle(c, 58, 6, 12); c.fill(); c.stroke();
    circle(c, 0, 0, 60); c.fillStyle = "#f6cfa6"; c.fill(); c.stroke();
    c.fillStyle = "rgba(240,120,100,0.35)";
    ellipse(c, -36, 18, 11, 7, 0); c.fill(); ellipse(c, 36, 18, 11, 7, 0); c.fill();
    var blink = (chef.blink % 3.4) < 0.12;
    if (chef.happy > 0) {
      c.strokeStyle = OL; c.lineWidth = 5; c.lineCap = "round";
      c.beginPath(); c.arc(-22, 0, 10, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
      c.beginPath(); c.arc(22, 0, 10, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    } else if (blink) {
      c.strokeStyle = OL; c.lineWidth = 4;
      c.beginPath(); c.moveTo(-32, 0); c.lineTo(-12, 0); c.stroke();
      c.beginPath(); c.moveTo(12, 0); c.lineTo(32, 0); c.stroke();
    } else {
      c.fillStyle = "#ffffff"; ellipse(c, -22, -2, 12, 14, 0); c.fill(); ellipse(c, 22, -2, 12, 14, 0); c.fill();
      var look = clamp(chef.vx / 400, -4, 4);
      c.fillStyle = "#2b1a12"; circle(c, -22 + look, 0, 6.5); c.fill(); circle(c, 22 + look, 0, 6.5); c.fill();
      c.fillStyle = "#fff"; circle(c, -20 + look, -3, 2.2); c.fill(); circle(c, 24 + look, -3, 2.2); c.fill();
      if (chef.sad > 0) {
        c.strokeStyle = OL; c.lineWidth = 4;
        c.beginPath(); c.moveTo(-36, -20); c.lineTo(-12, -14); c.stroke();
        c.beginPath(); c.moveTo(36, -20); c.lineTo(12, -14); c.stroke();
      }
    }
    // moustache
    c.fillStyle = "#4a2e1c";
    c.beginPath(); c.moveTo(0, 20); c.quadraticCurveTo(-14, 12, -34, 20); c.quadraticCurveTo(-20, 32, 0, 24); c.quadraticCurveTo(20, 32, 34, 20); c.quadraticCurveTo(14, 12, 0, 20); c.fill();
    c.strokeStyle = OL; c.lineWidth = 4; c.lineCap = "round";
    if (chef.sad > 0) { c.beginPath(); c.arc(0, 48, 12, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); }
    else { c.beginPath(); c.arc(0, 32, 14, Math.PI * 0.2, Math.PI * 0.8); c.stroke(); }
    // hat
    c.fillStyle = "#ffffff"; c.lineWidth = 4; c.strokeStyle = OL;
    circle(c, -34, -60, 30); c.fill(); c.stroke();
    circle(c, 34, -60, 30); c.fill(); c.stroke();
    circle(c, 0, -80, 38); c.fill(); c.stroke();
    c.fillStyle = "#ffffff";
    circle(c, -34, -60, 27); c.fill();
    circle(c, 34, -60, 27); c.fill();
    circle(c, 0, -80, 35); c.fill();
    c.fillRect(-40, -62, 80, 22);
    rr(c, -50, -60, 100, 30, 8); c.fillStyle = "#ffffff"; c.fill(); c.stroke();
    c.fillStyle = "#e8563a"; c.fillRect(-47, -40, 94, 8);
    c.restore();

    // neckerchief
    c.beginPath(); c.moveTo(-34, 680); c.lineTo(34, 680); c.lineTo(0, 712); c.closePath();
    c.fillStyle = "#e8563a"; c.fill(); c.lineWidth = 3; c.strokeStyle = OL; c.stroke();
    c.fillStyle = "#3b2416"; circle(c, -24, 700, 4); c.fill(); circle(c, 24, 700, 4); c.fill();

    // arms holding bowl
    var by = CATCH_Y + chef.bounce * -6;
    c.lineCap = "round";
    [[-1, "#ffffff"], [1, "#ffffff"]].forEach(function (a) {
      var s = a[0];
      c.strokeStyle = OL; c.lineWidth = 32;
      c.beginPath(); c.moveTo(s * 56, 704); c.quadraticCurveTo(s * 112, 700, s * 122, by + 22); c.stroke();
      c.strokeStyle = "#ffffff"; c.lineWidth = 25;
      c.beginPath(); c.moveTo(s * 56, 704); c.quadraticCurveTo(s * 112, 700, s * 122, by + 22); c.stroke();
    });

    // bowl
    c.save(); c.translate(0, by);
    ellipse(c, 0, 0, BOWL_HALF + 8, 26, 0);
    c.fillStyle = "#5b3a8e"; c.fill(); c.lineWidth = 4; c.strokeStyle = OL; c.stroke();
    ellipse(c, 0, 0, BOWL_HALF - 10, 17, 0); c.fillStyle = "#3f2668"; c.fill();
    c.beginPath(); c.moveTo(-BOWL_HALF - 8, 0); c.bezierCurveTo(-BOWL_HALF, 70, BOWL_HALF, 70, BOWL_HALF + 8, 0); c.closePath();
    var bg2 = c.createLinearGradient(0, 0, 0, 70); bg2.addColorStop(0, "#ff8a4c"); bg2.addColorStop(1, "#d9532b");
    c.fillStyle = bg2; c.fill(); c.lineWidth = 4; c.strokeStyle = OL; c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.5)"; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-BOWL_HALF + 6, 16); c.quadraticCurveTo(0, 34, BOWL_HALF - 6, 16); c.stroke();
    c.restore();

    // hands on the bowl rim
    c.fillStyle = "#f6cfa6"; c.lineWidth = 3; c.strokeStyle = OL;
    circle(c, -122, by + 14, 15); c.fill(); c.stroke();
    circle(c, 122, by + 14, 15); c.fill(); c.stroke();
    c.restore();
  }
  // ---------------------------------------------------------------- HUD & UI
  function heart(c, x, y, s, filled) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.beginPath(); c.moveTo(0, 10);
    c.bezierCurveTo(-14, 0, -11, -12, 0, -5);
    c.bezierCurveTo(11, -12, 14, 0, 0, 10); c.closePath();
    c.fillStyle = filled ? "#ef3b5a" : "rgba(60,30,20,0.25)"; c.fill();
    c.lineWidth = 2.5; c.strokeStyle = filled ? "#8e1a33" : "rgba(60,30,20,0.4)"; c.stroke();
    c.restore();
  }

  function panel(c, x, y, w, h, r, fill, stroke) {
    c.save();
    c.shadowColor = "rgba(60,30,10,0.25)"; c.shadowBlur = 18; c.shadowOffsetY = 6;
    rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill();
    c.restore();
    if (stroke) { rr(c, x, y, w, h, r); c.lineWidth = 4; c.strokeStyle = stroke; c.stroke(); }
  }

  function button(id, x, y, w, h, label, color, fontSize) {
    buttons.push({ id: id, x: x, y: y, w: w, h: h });
    var hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    var pressed = pressedBtn === id;
    var dy = pressed ? 4 : 0;
    ctx.save();
    rr(ctx, x, y + 8, w, h, 22); ctx.fillStyle = shade(color, -60); ctx.fill();
    rr(ctx, x, y + dy, w, h, 22); ctx.fillStyle = hover ? shade(color, 18) : color; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(60,30,10,0.55)"; ctx.stroke();
    rr(ctx, x + 12, y + dy + 8, w - 24, h * 0.32, 12); ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fill();
    text(ctx, label, x + w / 2, y + dy + h / 2 + 2, fontSize || 44, "#ffffff", "center", TITLE, "rgba(60,30,10,0.45)", 6);
    ctx.restore();
  }

  function iconButton(id, cx, cy, r) {
    buttons.push({ id: id, x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
    ctx.save();
    circle(ctx, cx, cy + 5, r); ctx.fillStyle = "#9c6a3a"; ctx.fill();
    circle(ctx, cx, cy, r); ctx.fillStyle = pressedBtn === id ? "#f3dcb8" : "#fff6e6"; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = "#7a4a26"; ctx.stroke();
    ctx.fillStyle = "#6b3f1d"; ctx.strokeStyle = "#6b3f1d";
    if (id === "pause") {
      if (state === "paused") { ctx.beginPath(); ctx.moveTo(cx - 10, cy - 16); ctx.lineTo(cx + 16, cy); ctx.lineTo(cx - 10, cy + 16); ctx.closePath(); ctx.fill(); }
      else { rr(ctx, cx - 13, cy - 15, 9, 30, 3); ctx.fill(); rr(ctx, cx + 4, cy - 15, 9, 30, 3); ctx.fill(); }
    } else if (id === "mute") {
      ctx.beginPath(); ctx.moveTo(cx - 16, cy - 7); ctx.lineTo(cx - 8, cy - 7); ctx.lineTo(cx + 2, cy - 17); ctx.lineTo(cx + 2, cy + 17); ctx.lineTo(cx - 8, cy + 7); ctx.lineTo(cx - 16, cy + 7); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 4; ctx.lineCap = "round";
      if (muted) {
        ctx.strokeStyle = "#d8342a";
        ctx.beginPath(); ctx.moveTo(cx + 9, cy - 9); ctx.lineTo(cx + 23, cy + 9); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + 23, cy - 9); ctx.lineTo(cx + 9, cy + 9); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(cx + 4, cy, 12, -0.9, 0.9); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx + 4, cy, 20, -0.9, 0.9); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawHUD(c) {
    // score panel
    panel(c, 24, 20, 300, 104, 22, "#fff6e6", "#c9955a");
    text(c, "SCORE", 174, 48, 26, "#a0673a", "center", FONT);
    text(c, String(score), 174, 90, 52, "#5a3316", "center", TITLE);
    text(c, "BEST " + Math.max(highScore, score), 44, 146, 26, "#7a4a26", "left", FONT);

    // lives + level
    panel(c, W - 324, 20, 300, 104, 22, "#fff6e6", "#c9955a");
    for (var i = 0; i < 3; i++) heart(c, W - 280 + i * 52, 62, 2.0, i < lives);
    text(c, "LEVEL " + level, W - 174, 102, 26, "#a0673a", "center", FONT);

    // order ticket
    var tw = 640, tx = W / 2 - tw / 2, ty = 18;
    panel(c, tx, ty, tw, 150, 18, "#fffdf5", "#c9955a");
    // ticket holes
    c.fillStyle = "#e8c89a";
    for (var hx = tx + 30; hx < tx + tw - 10; hx += 40) { circle(c, hx, ty + 2, 5); c.fill(); }
    text(c, "ORDER: " + order.name.toUpperCase(), tx + 26, ty + 36, 30, "#c2452d", "left", TITLE);
    // timer
    var frac = clamp(order.time / order.maxTime, 0, 1);
    var bx = tx + tw - 190, bw = 164;
    rr(c, bx, ty + 24, bw, 22, 11); c.fillStyle = "#ead9c0"; c.fill();
    rr(c, bx, ty + 24, Math.max(22 * frac, bw * frac), 22, 11);
    c.fillStyle = frac > 0.4 ? "#5cb85c" : frac > 0.2 ? "#f0ad2e" : "#e04a3a"; c.fill();
    if (frac <= 0.2 && Math.floor(time * 4) % 2 === 0) { rr(c, bx - 3, ty + 21, bw + 6, 28, 13); c.lineWidth = 3; c.strokeStyle = "#e04a3a"; c.stroke(); }

    var n = order.list.length;
    var slotW = (tw - 40) / n;
    for (var s = 0; s < n; s++) {
      var it = order.list[s];
      var cx = tx + 20 + slotW * s + slotW / 2;
      var done = it.got >= it.need;
      c.save();
      if (done) c.globalAlpha = 0.55;
      drawItemIcon(c, it.key, cx - 34, ty + 98, 0.82);
      c.restore();
      text(c, it.got + "/" + it.need, cx + 26, ty + 100, 40, done ? "#3f9b3a" : "#5a3316", "center", TITLE);
      if (done) {
        circle(c, cx - 8, ty + 74, 15); c.fillStyle = "#3f9b3a"; c.fill(); c.lineWidth = 3; c.strokeStyle = "#ffffff"; c.stroke();
        c.strokeStyle = "#ffffff"; c.lineWidth = 4.5; c.lineCap = "round"; c.lineJoin = "round";
        c.beginPath(); c.moveTo(cx - 15, ty + 74); c.lineTo(cx - 10, ty + 80); c.lineTo(cx - 1, ty + 68); c.stroke();
      }
    }

    // combo
    if (combo >= 2 && state === "play") {
      var m = multiplier();
      c.save();
      c.translate(170, 230);
      var pop = 1 + 0.06 * Math.sin(time * 10);
      c.scale(pop, pop);
      text(c, "COMBO " + combo, 0, 0, 44, "#ffffff", "center", TITLE, "#c2452d", 10);
      if (m > 1) text(c, "x" + m + " points", 0, 44, 30, "#ffe066", "center", TITLE, "#7a3a10", 7);
      c.restore();
    }

    iconButton("pause", W - 58, 168, 34);
    iconButton("mute", W - 140, 168, 34);
  }

  function drawItems(c) {
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      c.save();
      c.translate(it.x, it.y);
      c.rotate(it.kind === "golden" ? it.rot * 0.3 : it.rot * 0.35);
      // needed highlight ring
      if (it.kind === "ingredient" && level <= 2) {
        var need = neededKeys();
        if (need.indexOf(it.key) !== -1) {
          c.strokeStyle = "rgba(90,200,90,0.55)"; c.lineWidth = 5;
          circle(c, 0, 0, 50); c.stroke();
        }
      }
      drawItemIcon(c, it.key, 0, 0, 1.12);
      c.restore();
    }
  }

  function star(c, x, y, r) {
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5; var rr2 = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
    c.closePath();
  }

  function drawFx(c) {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      c.save();
      c.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
      c.translate(p.x, p.y); c.rotate(p.rot);
      c.fillStyle = p.color;
      if (p.shape === "star") { star(c, 0, 0, p.size); c.fill(); }
      else { circle(c, 0, 0, p.size / 2); c.fill(); }
      c.restore();
    }
    for (var k = 0; k < floats.length; k++) {
      var f = floats[k];
      var a = clamp(1 - (f.t / f.life) * (f.t / f.life), 0, 1);
      c.save(); c.globalAlpha = a;
      var x = clamp(f.x, 160, W - 160);
      text(c, f.str, x, f.y, f.size, f.color, "center", TITLE, "rgba(50,25,10,0.7)", f.size * 0.18);
      c.restore();
    }
  }

  function dim(c, a) { c.fillStyle = "rgba(40,20,10," + a + ")"; c.fillRect(0, 0, W, H); }

  function drawMenu(c) {
    dim(c, 0.28);
    // title
    var bobT = Math.sin(menuT * 2) * 6;
    c.save();
    c.translate(W / 2, 150 + bobT);
    c.rotate(-0.02);
    text(c, "CHEF'S CATCH", 0, 0, 150, "#ffcf3f", "center", TITLE, "#7a2e12", 26);
    text(c, "CHEF'S CATCH", 0, -6, 150, "#ffe27a", "center", TITLE);
    c.restore();
    text(c, "Catch the order. Dodge the disasters!", W / 2, 262, 38, "#ffffff", "center", FONT, "rgba(80,40,15,0.7)", 8);

    // how to play card
    panel(c, 330, 310, 940, 300, 30, "rgba(255,250,240,0.96)", "#c9955a");
    text(c, "HOW TO PLAY", W / 2, 350, 38, "#c2452d", "center", TITLE);
    var rows = [
      ["tomato", "Catch the ingredients on the order ticket"],
      ["chilliBomb", "Avoid bombs, soap and burnt coal"],
      ["broccoli", "Other vegetables are fine to dodge, not to catch"],
      ["golden", "Golden stars give bonus points, hearts give a life"]
    ];
    rows.forEach(function (r, i) {
      var y = 410 + i * 50;
      drawItemIcon(c, r[0], 420, y, 0.55);
      text(c, r[1], 470, y, 32, "#5a3316", "left", FONT);
    });

    button("play", W / 2 - 190, 640, 380, 110, "PLAY", "#4caf50", 64);
    text(c, "Move: mouse, finger, or arrow keys / A D      Pause: P      Sound: M", W / 2, 790, 28, "#ffffff", "center", FONT, "rgba(80,40,15,0.7)", 7);
    text(c, "HIGH SCORE  " + highScore, W / 2, 845, 36, "#ffe066", "center", TITLE, "rgba(80,40,15,0.7)", 8);
    iconButton("mute", W - 70, 64, 38);
  }

  function drawPause(c) {
    dim(c, 0.55);
    panel(c, W / 2 - 330, 200, 660, 500, 34, "#fffaf0", "#c9955a");
    text(c, "PAUSED", W / 2, 280, 80, "#c2452d", "center", TITLE);
    text(c, "Score  " + score, W / 2, 360, 40, "#5a3316", "center", FONT);
    button("resume", W / 2 - 220, 410, 440, 100, "RESUME", "#4caf50", 52);
    button("restart", W / 2 - 220, 530, 210, 90, "RESTART", "#f0a030", 36);
    button("menu", W / 2 + 10, 530, 210, 90, "MENU", "#c0703a", 36);
    iconButton("mute", W / 2 + 260, 270, 34);
  }

  function drawOver(c) {
    dim(c, 0.55);
    var t = clamp(overTimer / 0.35, 0, 1);
    var sc = 0.7 + 0.3 * (1 - Math.pow(1 - t, 3));
    c.save();
    c.translate(W / 2, 450); c.scale(sc, sc); c.translate(-W / 2, -450);
    panel(c, W / 2 - 360, 170, 720, 560, 34, "#fffaf0", "#c9955a");
    text(c, "KITCHEN CLOSED!", W / 2, 250, 76, "#c2452d", "center", TITLE);
    text(c, "YOUR SCORE", W / 2, 330, 30, "#a0673a", "center", FONT);
    text(c, String(score), W / 2, 392, 90, "#5a3316", "center", TITLE);
    if (newHigh) {
      c.save(); c.translate(W / 2, 470); c.rotate(-0.04 + Math.sin(time * 5) * 0.02);
      rr(c, -170, -28, 340, 56, 16); c.fillStyle = "#ffcf3f"; c.fill(); c.lineWidth = 4; c.strokeStyle = "#a06a00"; c.stroke();
      text(c, "NEW HIGH SCORE!", 0, 2, 36, "#7a3a10", "center", TITLE);
      c.restore();
    } else {
      text(c, "HIGH SCORE  " + highScore, W / 2, 470, 36, "#a0673a", "center", TITLE);
    }
    text(c, "Orders served: " + ordersDone + "      Best combo: " + bestCombo, W / 2, 525, 28, "#7a4a26", "center", FONT);
    if (overTimer > 0.6) {
      button("restart", W / 2 - 300, 570, 290, 110, "PLAY AGAIN", "#4caf50", 44);
      button("menu", W / 2 + 10, 570, 290, 110, "MENU", "#c0703a", 44);
    }
    c.restore();
  }

  function drawOrderBanner(c) {
    if (orderBanner <= 0 || state !== "play") return;
    var a = clamp(orderBanner / 0.4, 0, 1);
    c.save(); c.globalAlpha = a;
    var slide = (1 - clamp((1.8 - orderBanner) / 0.25, 0, 1)) * -400;
    c.translate(slide, 0);
    panel(c, W / 2 - 330, 330, 660, 130, 28, "rgba(255,250,240,0.97)", "#c9955a");
    text(c, "NEW ORDER", W / 2, 370, 32, "#a0673a", "center", FONT);
    text(c, order.name.toUpperCase(), W / 2, 420, 58, "#c2452d", "center", TITLE);
    c.restore();
  }

  // falling ingredients behind menu for a lively backdrop
  var bgItems = [];
  function updateBgItems(dt) {
    if (bgItems.length < 9 && Math.random() < dt * 3) {
      bgItems.push({ key: pick(ING_KEYS), x: rand(60, W - 60), y: -60, vy: rand(120, 220), rot: rand(0, 6), vr: rand(-1, 1) });
    }
    for (var i = bgItems.length - 1; i >= 0; i--) {
      var b = bgItems[i]; b.y += b.vy * dt; b.rot += b.vr * dt;
      if (b.y > H + 80) bgItems.splice(i, 1);
    }
  }

  function render() {
    buttons = [];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#2b1a12";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(FIT, 0, 0, FIT, 0, 0);
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    ctx.drawImage(bg, 0, 0);
    drawSteam(ctx);

    if (state === "menu") {
      for (var i = 0; i < bgItems.length; i++) {
        var b = bgItems[i];
        ctx.save(); ctx.globalAlpha = 0.85; ctx.translate(b.x, b.y); ctx.rotate(b.rot * 0.3); drawItemIcon(ctx, b.key, 0, 0, 1.1); ctx.restore();
      }
      drawChef(ctx, 190);
      drawMenu(ctx);
    } else {
      drawItems(ctx);
      drawChef(ctx);
      drawFx(ctx);
      drawHUD(ctx);
      drawOrderBanner(ctx);
      if (state === "paused") drawPause(ctx);
      if (state === "over") drawOver(ctx);
    }
    if (hurtFlash > 0) { ctx.fillStyle = "rgba(220,40,30," + (hurtFlash * 0.45) + ")"; ctx.fillRect(-20, -20, W + 40, H + 40); }
    if (flash > 0) { ctx.fillStyle = "rgba(255,240,180," + (flash * 0.8) + ")"; ctx.fillRect(-20, -20, W + 40, H + 40); }
    ctx.restore();
  }


  // ---------------------------------------------------------------- input
  var mouse = { x: -100, y: -100 };
  var pressedBtn = null;
  var activePointer = null;

  function toGame(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width * W, y: (e.clientY - rect.top) / rect.height * H };
  }
  function hitButton(p) {
    for (var i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      var pad = 8;
      if (p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad) return b.id;
    }
    return null;
  }
  function pauseGame() { if (state === "play") { state = "paused"; SFX.click(); } }
  function resumeGame() { if (state === "paused") { state = "play"; SFX.click(); } }

  function doAction(id) {
    audioInit(); musicStart();
    switch (id) {
      case "play": startGame(); break;
      case "pause": if (state === "play") pauseGame(); else if (state === "paused") resumeGame(); break;
      case "resume": resumeGame(); break;
      case "restart": startGame(); break;
      case "menu": SFX.click(); state = "menu"; break;
      case "mute": setMuted(!muted); SFX.click(); break;
    }
  }

  canvas.addEventListener("pointermove", function (e) {
    var p = toGame(e);
    mouse.x = p.x; mouse.y = p.y;
    if (state === "play" && (e.pointerType !== "touch" || activePointer === e.pointerId)) {
      chef.tx = p.x;
    }
  });
  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    audioInit(); musicStart();
    var p = toGame(e);
    mouse.x = p.x; mouse.y = p.y;
    var id = hitButton(p);
    if (id) { pressedBtn = id; activePointer = e.pointerId; return; }
    if (state === "play") { chef.tx = p.x; activePointer = e.pointerId; }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  function pointerUp(e) {
    var p = toGame(e);
    if (pressedBtn) {
      var id = hitButton(p);
      if (id === pressedBtn) doAction(id);
      pressedBtn = null;
    }
    if (activePointer === e.pointerId) activePointer = null;
  }
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", function () { pressedBtn = null; activePointer = null; });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  canvas.addEventListener("pointerleave", function () { mouse.x = -100; mouse.y = -100; });

  window.addEventListener("keydown", function (e) {
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") { keys.left = true; e.preventDefault(); }
    else if (k === "ArrowRight" || k === "d" || k === "D") { keys.right = true; e.preventDefault(); }
    else if (k === "p" || k === "P") { if (state === "play") pauseGame(); else if (state === "paused") resumeGame(); }
    else if (k === "m" || k === "M") { audioInit(); setMuted(!muted); }
    else if (k === " " || k === "Enter") {
      e.preventDefault();
      if (state === "menu") doAction("play");
      else if (state === "paused") resumeGame();
      else if (state === "over" && overTimer > 0.6) doAction("restart");
    }
  });
  window.addEventListener("keyup", function (e) {
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") keys.left = false;
    else if (k === "ArrowRight" || k === "d" || k === "D") keys.right = false;
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { pauseGame(); if (AC && AC.state === "running") AC.suspend(); }
    else if (AC && AC.state === "suspended") AC.resume();
  });
  window.addEventListener("blur", function () { pauseGame(); });
  // iOS: revive audio on user gesture
  ["touchend", "pointerup", "click"].forEach(function (ev) {
    document.addEventListener(ev, function () { if (AC && AC.state !== "running") { try { AC.resume(); } catch (e) {} } }, { passive: true });
  });
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });

  // ---------------------------------------------------------------- loop
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === "menu") updateBgItems(dt);
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // wait for fonts so text is drawn in the right face from the start
  var started = false;
  function begin() { if (started) return; started = true; last = performance.now(); requestAnimationFrame(frame); }
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('40px "Fredoka"'), document.fonts.load('40px "Lilita One"')]).then(begin, begin);
    setTimeout(begin, 1500);
  } else begin();

  // debug/testing hook (read-only snapshot)
  window.ChefsCatch = {
    snapshot: function () {
      return {
        state: state, score: score, lives: lives, level: level, combo: combo, ordersDone: ordersDone,
        highScore: highScore, muted: muted, chefX: chef.x, items: items.map(function (it) { return { kind: it.kind, key: it.key, x: it.x, y: it.y }; }),
        order: order ? { name: order.name, time: order.time, list: order.list.map(function (s) { return { key: s.key, need: s.need, got: s.got }; }) } : null,
        buttons: buttons.map(function (b) { return { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h }; })
      };
    }
  };
})();

