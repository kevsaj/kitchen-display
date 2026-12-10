/* Kitchen Display — main app logic */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function pad(n) { return ("0" + n).slice(-2); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ================= Settings ================= */
  var DEFAULTS = {
    lat: 43.589, lon: -79.644, place: "Mississauga, Ontario",
    idle: 60, interval: 15, infoEvery: 1, liturgy: "both", captions: 1, clock24: 0, units: "c", anim: 1, showVerse: 1, showFeast: 1,
    nightMode: "clock", nightStart: 22, nightEnd: 6,
    binDay: -1, binRef: "", binGarbage: 2, binRecycle: "1", binGreen: 1,
    birthdays: "", apiUrl: "", apiKey: ""
  };
  var S = Object.assign({}, DEFAULTS, lsGet("kitchenSettings", {}));
  if (S.nightDim === 0 && !lsGet("kdMigrated", 0)) { S.nightMode = "off"; lsSet("kdMigrated", 1); }
  function save() { lsSet("kitchenSettings", S); }
  // Peel Region (Mississauga) schedule: Thursday pickup; garbage and recycling alternate weeks; organics weekly.
  // Applied once, only if no garbage schedule has been set yet.
  if (!lsGet("kdBinPreset1", 0)) {
    if (+S.binDay < 0 && !S.binRef) { S.binDay = 4; S.binRef = "2026-12-10"; S.binGarbage = 2; S.binRecycle = "alt"; S.binGreen = 1; save(); }
    lsSet("kdBinPreset1", 1);
  }

  /* ================= Date helpers ================= */
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function fmtTime(d, amSmall) {
    var h = d.getHours(), m = pad(d.getMinutes());
    if (+S.clock24) return pad(h) + ":" + m;
    var ap = h < 12 ? "AM" : "PM"; h = h % 12 || 12;
    return h + ":" + m + (amSmall === true ? "<small>" + ap + "</small>" : amSmall === "plain" ? " " + ap : "");
  }
  function dayStart(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function mmdd(d) { return pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function dayLabel(d) {
    var t = dayStart(new Date());
    if (sameDay(d, t)) return "Today";
    if (sameDay(d, addDays(t, 1))) return "Tomorrow";
    return DAYS[d.getDay()] + ", " + MONTHS[d.getMonth()].slice(0, 3) + " " + d.getDate();
  }
  function parseLocalDate(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }

  /* ================= Verse & feast ================= */
  var LIT = window.KD_LIT;
  function feastFor(d) {
    var r = LIT.roman(d), s = LIT.syro(d);
    if (S.liturgy === "syro") return s.special || (r.name && !/Sunday (of|in) /.test(r.name) ? r.name : "");
    return r.name || s.special || "";
  }
  function seasonHtml(d) {
    var r = LIT.roman(d), s = LIT.syro(d), dot = '<span class="ldot" style="background:' + r.hex + '"></span>';
    if (S.liturgy === "roman") return dot + esc(r.seasonLabel);
    if (S.liturgy === "syro") return esc(s.seasonLabel);
    return dot + esc(r.seasonLabel) + '<span class="sep">·</span>' + esc(s.season);
  }
  function verseFor(d) {
    var V = window.KD_DATA.verses, doy = Math.round((dayStart(d) - new Date(d.getFullYear(), 0, 1)) / 864e5);
    return V[(doy + d.getFullYear()) % V.length];
  }
  function birthdayList() {
    var out = [];
    String(S.birthdays || "").split(/\n/).forEach(function (line) {
      var m = line.trim().match(/^(\d{1,2})[-\/](\d{1,2})\s+(.+)$/);
      if (m) out.push({ m: +m[1], d: +m[2], name: m[3] });
    });
    return out;
  }
  function countdownText() {
    var t = dayStart(new Date()), y = t.getFullYear(), best = null;
    function cand(date, text, today, emoji) {
      var n = Math.round((dayStart(date) - t) / 864e5);
      if (n < 0 || n > 60) return;
      if (!best || n < best.n) best = { n: n, text: text, today: today, e: emoji };
    }
    [y, y + 1].forEach(function (yy) {
      cand(new Date(yy, 11, 25), "to Christmas", "Merry Christmas!", "🎄");
      cand(LIT.easter(yy), "to Easter", "Happy Easter!", "🐣");
      birthdayList().forEach(function (b) { cand(new Date(yy, b.m - 1, b.d), "to " + b.name, "Today: " + b.name + " 🎉", "🎂"); });
    });
    if (!best) return "";
    if (best.n === 0) return best.e + " " + best.today;
    return best.e + " " + best.n + (best.n === 1 ? " day " : " days ") + best.text;
  }
  function nextUpChip() {
    var t = dayStart(new Date());
    for (var i = 1; i <= 7; i++) {
      var d = addDays(t, i), r = LIT.roman(d), s = LIT.syro(d), name = feastFor(d);
      var notable = S.liturgy === "syro" ? (s.special || d.getDay() === 0) : (r.sunday || r.solemn || r.holyDay);
      if (!notable) continue;
      if (!name && d.getDay() === 0) name = S.liturgy === "syro" ? s.seasonLabel : "Sunday";
      var holy = r.holyDay && !r.sunday && S.liturgy !== "syro" ? " · holy day of obligation" : "";
      return { p: 6, cls: "", e: "⛪", t: (i === 1 ? "Tomorrow" : DAYS[d.getDay()]) + ": " + name + holy };
    }
    return null;
  }
  function renderDaily() {
    var d = new Date(), f = feastFor(d), v = verseFor(d);
    $("feast").innerHTML = +S.showFeast ? (f ? '<div class="f">✝ ' + esc(f) + "</div>" : "") + '<div class="season">' + seasonHtml(d) + "</div>" : "";
    $("countdown").textContent = countdownText();
    $("verseLine").innerHTML = +S.showVerse ? "“" + esc(v[0]) + "” <span>" + esc(v[1]) + "</span>" : "";
    $("saverVerse").innerHTML = +S.showVerse ? "“" + esc(v[0]) + "”<b>" + esc(v[1]) + "</b>" : "";
    $("calVerse").innerHTML = "“" + esc(v[0]) + "”<b>" + esc(v[1]) + " (WEB)</b>";
    var r = LIT.roman(d), s = LIT.syro(d), cards = "";
    if (S.liturgy !== "syro") cards += '<div class="scard"><small>Roman Catholic</small><span class="ldot" style="background:' + r.hex + '"></span>' + esc(r.seasonLabel) + (r.name ? "<em>" + esc(r.name) + "</em>" : "") + "</div>";
    if (S.liturgy !== "roman") cards += '<div class="scard"><small>Syro-Malabar</small>' + esc(s.seasonLabel) + (s.special ? "<em>" + esc(s.special) + "</em>" : "") + "</div>";
    $("calFeast").innerHTML = cards;
  }

  /* ================= Clock, night & time-of-day ================= */
  var lastDay = "", W = null;
  function isNight(h) { var s = +S.nightStart, e = +S.nightEnd; return h >= s || h < e; }
  function phase(now) {
    if (W && W.daily && W.daily.sunrise) {
      var rise = new Date(W.daily.sunrise[0]), set = new Date(W.daily.sunset[0]), t = now.getTime(), q = 45 * 6e4;
      if (sameDay(rise, now)) {
        if (Math.abs(t - rise) <= q) return "dawn";
        if (Math.abs(t - set) <= q) return "dusk";
        return t > rise && t < set ? "day" : "night";
      }
    }
    var h = now.getHours();
    return h >= 7 && h < 17 ? "day" : h >= 17 && h < 19 ? "dusk" : h >= 5 && h < 7 ? "dawn" : "night";
  }
  function tick() {
    var d = new Date();
    $("time").innerHTML = fmtTime(d, true);
    $("saverTime").textContent = fmtTime(d);
    $("ncTime").textContent = fmtTime(d);
    $("date").textContent = DAYS[d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate();
    var night = isNight(d.getHours());
    body.classList.toggle("night", night);
    body.classList.toggle("dimmed", S.nightMode === "dim");
    var nc = night && S.nightMode === "clock";
    if (nc !== body.classList.contains("nightclock")) { body.classList.toggle("nightclock", nc); FX.refresh(); }
    body.setAttribute("data-phase", phase(d));
    var key = d.toDateString();
    if (key !== lastDay) { lastDay = key; renderDaily(); }
    timersTick();
    if (d.getSeconds() === 0) renderChips();
    // Reload once a night to clear memory and pick up app updates (common practice for always-on kiosks)
    if (d.getHours() === 3 && d.getMinutes() === 30 && d.getSeconds() === 0 && !TIMERS.length && !$("alarm").classList.contains("open")) location.reload();
  }

  /* ================= Weather ================= */
  var WMO = {
    0: ["Clear", "☀️", "🌙"], 1: ["Mostly clear", "🌤️", "🌙"], 2: ["Partly cloudy", "⛅", "☁️"], 3: ["Cloudy", "☁️", "☁️"],
    45: ["Fog", "🌫️"], 48: ["Freezing fog", "🌫️"], 51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Heavy drizzle", "🌧️"],
    56: ["Freezing drizzle", "🌧️"], 57: ["Freezing drizzle", "🌧️"], 61: ["Light rain", "🌦️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
    66: ["Freezing rain", "🌧️"], 67: ["Freezing rain", "🌧️"], 71: ["Light snow", "🌨️"], 73: ["Snow", "🌨️"], 75: ["Heavy snow", "❄️"],
    77: ["Snow grains", "🌨️"], 80: ["Showers", "🌦️"], 81: ["Showers", "🌧️"], 82: ["Heavy showers", "⛈️"],
    85: ["Snow showers", "🌨️"], 86: ["Snow showers", "❄️"], 95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm, hail", "⛈️"], 99: ["Thunderstorm, hail", "⛈️"]
  };
  var MOON = ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"],
      MOON_N = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
  function moon(date) {
    var syn = 29.530588853, age = ((date - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % syn; if (age < 0) age += syn;
    var i = Math.floor(age / syn * 8 + 0.5) % 8; return { e: MOON[i], name: MOON_N[i] };
  }
  function wx(code, isDay, date) {
    var w = WMO[code] || ["—", "🌡️"], icon = (isDay === 0 && w[2]) ? w[2] : w[1];
    if (isDay === 0 && (code === 0 || code === 1)) icon = moon(date || new Date()).e;
    return { desc: w[0], icon: icon };
  }
  function parseLocalDT(s) { var p = s.split(/[-T:]/); return new Date(+p[0], +p[1] - 1, +p[2], +p[3] || 0, +p[4] || 0); }
  function deg(v) { return Math.round(v) + "°"; }
  function toC(v) { return S.units === "f" ? (v - 32) * 5 / 9 : v; }

  function loadWeather() {
    var unit = S.units === "f" ? "&temperature_unit=fahrenheit&wind_speed_unit=mph" : "";
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + S.lat + "&longitude=" + S.lon +
      "&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,relative_humidity_2m" +
      "&hourly=temperature_2m,weather_code,precipitation_probability,is_day" +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,snowfall_sum,uv_index_max,wind_gusts_10m_max" +
      "&timezone=auto&forecast_days=4" + unit;
    fetch(url).then(function (r) { return r.json(); }).then(function (d) { W = d; renderWeather(); renderChips(); })
      .catch(function () { $("nowMeta").textContent = "Weather unavailable, retrying soon"; });
  }
  function nextHourIndex() {
    var H = W.hourly, nowISO = W.current.time.slice(0, 13);
    for (var i = 0; i < H.time.length; i++) if (H.time[i].slice(0, 13) > nowISO) return i;
    return 0;
  }
  function renderWeather() {
    var c = W.current, now = wx(c.weather_code, c.is_day), wu = S.units === "f" ? " mph" : " km/h";
    $("nowIcon").textContent = now.icon;
    $("nowTemp").textContent = deg(c.temperature_2m);
    $("nowDesc").textContent = now.desc;
    $("feels").textContent = "Feels like " + deg(c.apparent_temperature);
    $("nowMeta").textContent = "Wind " + Math.round(c.wind_speed_10m) + wu + "  ·  Humidity " + c.relative_humidity_2m + "%";
    var D = W.daily;
    var mo = moon(new Date());
    if (D.sunrise) $("sun").textContent = "🌅 " + fmtTime(new Date(D.sunrise[0]), "plain") + "   🌇 " + fmtTime(new Date(D.sunset[0]), "plain") + "   " + mo.e + " " + mo.name;
    $("saverWx").textContent = now.icon + " " + deg(c.temperature_2m) + " · feels " + deg(c.apparent_temperature);
    $("ncWx").textContent = deg(c.temperature_2m) + " · feels " + deg(c.apparent_temperature);

    var H = W.hourly, start = nextHourIndex(), hh = "";
    for (var j = start; j < start + 6 && j < H.time.length; j++) {
      var hr = +H.time[j].slice(11, 13), w = wx(H.weather_code[j], H.is_day[j], parseLocalDT(H.time[j])), p = H.precipitation_probability[j];
      var label = +S.clock24 ? pad(hr) + ":00" : ((hr % 12) || 12) + (hr < 12 ? " AM" : " PM");
      hh += '<div class="h"><div class="t">' + label + '</div><div class="i">' + w.icon + '</div><div class="v">' + deg(H.temperature_2m[j]) +
        '</div><div class="p">' + (p >= 20 ? "💧" + p + "%" : "") + "</div></div>";
    }
    $("hourly").innerHTML = hh;
    // temperature line under the hourly numbers
    var temps = H.temperature_2m.slice(start, start + 6), mx = Math.max.apply(null, temps), mn = Math.min.apply(null, temps), rng = (mx - mn) || 1;
    var pts = temps.map(function (v, i) { return ((i + 0.5) * 100) + "," + (6 + (mx - v) / rng * 22).toFixed(1); }).join(" ");
    $("tline").innerHTML = '<polyline points="' + pts + '" fill="none" stroke="#ffd27a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
    var dd = "";
    for (var k = 0; k < D.time.length; k++) {
      var day = parseLocalDate(D.time[k]), pk = D.precipitation_probability_max[k];
      dd += '<div class="d"><span class="n">' + (k === 0 ? "Today" : DAYS[day.getDay()].slice(0, 3)) + '</span><span class="i">' +
        wx(D.weather_code[k], 1).icon + '</span><span class="p">' + (pk >= 20 ? pk + "%" : "") + '</span><span class="r">' +
        deg(D.temperature_2m_max[k]) + " <span>/ " + deg(D.temperature_2m_min[k]) + "</span></span></div>";
    }
    $("daily").innerHTML = dd;
    FX.set(c.weather_code);
    tick();
  }
  function weatherChips() {
    if (!W) return [];
    var out = [], H = W.hourly, D = W.daily, c = W.current, s = nextHourIndex();
    var codes = [c.weather_code], maxP = 0;
    for (var i = s; i < s + 12 && i < H.time.length; i++) { codes.push(H.weather_code[i]); maxP = Math.max(maxP, H.precipitation_probability[i] || 0); }
    function any(list) { return codes.some(function (x) { return list.indexOf(x) >= 0; }); }
    if (any([56, 57, 66, 67])) out.push({ p: 1, cls: "bad", e: "⚠️", t: "Freezing rain expected — icy roads and sidewalks" });
    if (any([95, 96, 99])) out.push({ p: 2, cls: "warn", e: "⛈️", t: "Thunderstorms possible later" });
    var snow = D.snowfall_sum ? D.snowfall_sum[0] : 0;
    if (snow >= 10) out.push({ p: 1, cls: "bad", e: "❄️", t: "Heavy snow today — about " + Math.round(snow) + " cm" });
    else if (snow >= 2) out.push({ p: 3, cls: "warn", e: "🌨️", t: "Snow today — about " + Math.round(snow) + " cm" });
    if (maxP >= 50 && any([51, 53, 55, 61, 63, 65, 80, 81, 82]) && !any([56, 57, 66, 67]))
      out.push({ p: 3, cls: "info", e: "☔", t: "Bring an umbrella — " + maxP + "% chance of rain" });
    var feels = toC(c.apparent_temperature);
    if (feels <= -20) out.push({ p: 1, cls: "bad", e: "🥶", t: "Extreme cold — feels like " + deg(c.apparent_temperature) + ". Cover skin" });
    else if (feels <= -10) out.push({ p: 3, cls: "warn", e: "🧣", t: "Bundle up — feels like " + deg(c.apparent_temperature) });
    else if (feels >= 32) out.push({ p: 3, cls: "warn", e: "🥵", t: "Very hot — drink plenty of water" });
    var gust = D.wind_gusts_10m_max ? D.wind_gusts_10m_max[0] * (S.units === "f" ? 1.609 : 1) : 0;
    if (gust >= 60) out.push({ p: 3, cls: "warn", e: "💨", t: "Strong wind gusts today, up to " + Math.round(D.wind_gusts_10m_max[0]) + (S.units === "f" ? " mph" : " km/h") });
    if (D.uv_index_max && D.uv_index_max[0] >= 7) out.push({ p: 5, cls: "info", e: "🧴", t: "High UV today — wear sunscreen" });
    return out;
  }

  /* ================= Garbage day ================= */
  function binChip() {
    var now = new Date(), today = dayStart(now), target = null, when = "";
    // Prefer the official Peel calendar feed (includes holiday changes) when the backend provides it
    var fromFeed = feedBins(now, today);
    if (fromFeed !== undefined) return fromFeed;
    if (+S.binDay < 0 || !S.binRef) return null;
    if (today.getDay() === +S.binDay && now.getHours() < 12) { target = today; when = "Today"; }
    else if (addDays(today, 1).getDay() === +S.binDay && now.getHours() >= 16) { target = addDays(today, 1); when = "Tonight"; }
    if (!target) return null;
    var weeks = Math.round((target - dayStart(parseLocalDate(S.binRef))) / (7 * 864e5)), even = ((weeks % 2) + 2) % 2 === 0;
    var items = [];
    if (+S.binGarbage === 1 || even) items.push("Garbage");
    if (S.binRecycle === "1" || (S.binRecycle === "same" && even) || (S.binRecycle === "alt" && !even)) items.push("Recycling");
    if (+S.binGreen === 1) items.push("Organics");
    if (!items.length) return null;
    var list = items.length > 1 ? items.slice(0, -1).join(", ") + " & " + items[items.length - 1] : items[0];
    return { p: 2, cls: "info", e: "🗑️", t: when === "Tonight" ? "Tonight: put out " + list : "Pickup today: " + list };
  }

  function niceList(items) { return items.length > 1 ? items.slice(0, -1).join(", ") + " & " + items[items.length - 1] : items[0]; }
  function feedBins(now, today) {
    if (!BINS || !BINS.length) return undefined;
    var iso = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
    var pick = function (d) {
      var seen = {};
      return BINS.filter(function (b) { return b.date === iso(d); }).map(function (b) { return b.what; })
        .filter(function (w) { return !seen[w] && (seen[w] = 1); });
    };
    var list = null, when = "";
    if (now.getHours() < 12 && pick(today).length) { list = pick(today); when = "today"; }
    else if (now.getHours() >= 16 && pick(addDays(today, 1)).length) { list = pick(addDays(today, 1)); when = "tonight"; }
    if (!list) return null;
    return { p: 2, cls: "info", e: "🗑️", t: when === "tonight" ? "Tonight: put out " + niceList(list) : "Pickup today: " + niceList(list) };
  }

  /* ================= Birthdays & calendar events ================= */
  function birthdaysOn(d) {
    return birthdayList().filter(function (b) { return b.m === d.getMonth() + 1 && b.d === d.getDate(); }).map(function (b) { return b.name; });
  }
  var EVENTS = lsGet("kdEvents", []), ITEMS = lsGet("kdItems", []), BINS = lsGet("kdBins", []);
  function eventsOn(d) {
    return EVENTS.filter(function (e) {
      var s = new Date(e.start), en = new Date(e.end);
      if (e.allDay) { var ds = dayStart(d); return s <= ds && en > ds; }
      return sameDay(s, d);
    });
  }
  function eventChips() {
    var out = [], t = new Date(), tm = addDays(t, 1);
    birthdaysOn(t).forEach(function (n) { out.push({ p: 2, cls: "fun", e: "🎂", t: "Today: " + n }); });
    birthdaysOn(tm).forEach(function (n) { out.push({ p: 4, cls: "fun", e: "🎁", t: "Tomorrow: " + n }); });
    var ev = eventsOn(t).filter(function (e) { return e.allDay || new Date(e.end) > t; });
    if (ev.length) {
      var e0 = ev[0], when = e0.allDay ? "" : " at " + fmtTime(new Date(e0.start), "plain");
      out.push({ p: 4, cls: "", e: "📅", t: "Today: " + e0.title + when + (ev.length > 1 ? "  (+" + (ev.length - 1) + " more)" : "") });
    }
    return out;
  }
  function renderCalendar() {
    var html = "", t = dayStart(new Date());
    for (var i = 0; i < 14; i++) {
      var d = addDays(t, i), rows = "", r = LIT.roman(d), s = LIT.syro(d), f = feastFor(d);
      if (f) rows += '<div class="ev lit' + (r.solemn ? " big" : "") + '"><span class="when"><span class="ldot" style="background:' + r.hex + '"></span></span><span>' + esc(f) +
        (r.holyDay && !r.sunday && S.liturgy !== "syro" ? ' <span class="tag">Holy day of obligation</span>' : "") + "</span></div>";
      if (s.special && S.liturgy === "both" && s.special !== f) rows += '<div class="ev lit"><span class="when">✝</span><span>' + esc(s.special) + "</span></div>";
      birthdaysOn(d).forEach(function (n) { rows += '<div class="ev"><span class="when">🎂</span><span>' + esc(n) + "</span></div>"; });
      eventsOn(d).forEach(function (e) {
        rows += '<div class="ev"><span class="when">' + (e.allDay ? "All day" : fmtTime(new Date(e.start), "plain")) + "</span><span>" + esc(e.title) + "</span></div>";
      });
      if (rows) html += '<div class="day"><h3>' + dayLabel(d) + "</h3>" + rows + "</div>";
    }
    $("calList").innerHTML = html || '<p class="note">Nothing coming up in the next two weeks.</p>';
    var n = eventsOn(new Date()).length + birthdaysOn(new Date()).length;
    $("bCalendar").textContent = n ? n : "";
  }

  /* ================= Google Apps Script backend ================= */
  function api(action, extra) {
    if (!S.apiUrl || !S.apiKey) return Promise.reject(new Error("not set up"));
    var q = "?key=" + encodeURIComponent(S.apiKey) + "&action=" + action + (extra || "") + "&_=" + Date.now();
    return fetch(S.apiUrl.trim() + q).then(function (r) { return r.json(); }).then(function (d) {
      if (d.error) throw new Error(d.error);
      if (d.events) { EVENTS = d.events; lsSet("kdEvents", EVENTS); renderCalendar(); }
      if (d.bins) { BINS = d.bins; lsSet("kdBins", BINS); }
      if (d.items) { ITEMS = d.items; lsSet("kdItems", ITEMS); renderGroceries(); }
      renderChips();
      return d;
    });
  }
  function syncAll() { api("all").catch(function () {}); }

  /* ================= Groceries ================= */
  function renderGroceries() {
    var list = $("gList");
    if (!S.apiUrl) { list.innerHTML = '<p class="note">The grocery list needs a one-time setup. See SETUP.md in the GitHub repo, then add the script URL in Settings.</p>'; $("bGroceries").textContent = ""; return; }
    if (!ITEMS.length) list.innerHTML = '<p class="note">The list is empty.</p>';
    else list.innerHTML = ITEMS.map(function (it, i) {
      return '<div class="gitem' + (it.done ? " done" : "") + '" data-i="' + i + '"><span class="box">' + (it.done ? "✓" : "") + '</span><span class="txt">' + esc(it.item) + "</span></div>";
    }).join("");
    var open = ITEMS.filter(function (x) { return !x.done; }).length;
    $("bGroceries").textContent = open ? open : "";
  }
  $("gList").addEventListener("click", function (e) {
    var el = e.target.closest(".gitem"); if (!el) return;
    var it = ITEMS[+el.getAttribute("data-i")]; if (!it) return;
    it.done = !it.done; renderGroceries();
    api("toggle", "&row=" + it.row + "&item=" + encodeURIComponent(it.item)).catch(function () { it.done = !it.done; renderGroceries(); });
  });
  function addItem() {
    var v = $("gInput").value.trim(); if (!v) return;
    $("gInput").value = ""; $("gInput").blur();
    ITEMS.push({ item: v, done: false, row: 0 }); renderGroceries();
    api("add", "&item=" + encodeURIComponent(v)).catch(function () { alert("Couldn't reach the grocery list. Check the Wi-Fi."); });
  }
  $("gAdd").addEventListener("click", addItem);
  $("gInput").addEventListener("keydown", function (e) { if (e.key === "Enter") addItem(); });
  $("gClear").addEventListener("click", function () {
    if (!ITEMS.some(function (x) { return x.done; })) return;
    if (confirm("Remove all ticked items?")) api("clear").catch(function () {});
  });

  /* ================= Chips (alerts row) ================= */
  function renderChips() {
    var list = [].concat(weatherChips(), eventChips());
    var b = binChip(); if (b) list.push(b);
    var nu = nextUpChip(); if (nu) list.push(nu);
    list.sort(function (a, c) { return a.p - c.p; });
    $("chips").innerHTML = list.slice(0, 3).map(function (c) {
      return '<div class="chip ' + c.cls + '"><span class="e">' + c.e + "</span><span>" + esc(c.t) + "</span></div>";
    }).join("");
  }

  /* ================= Timers ================= */
  var TIMERS = lsGet("kdTimers", []), audio = null, beeper = null;
  function unlockAudio() {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
    } catch (e) {}
  }
  function beep() {
    if (!audio) return;
    [0, .3, .6].forEach(function (t) {
      var o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + t;
      o.type = "square"; o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.35, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + .22);
      o.start(at); o.stop(at + .25);
    });
  }
  function fmtLeft(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ":" + pad(m) : m) + ":" + pad(x);
  }
  function startTimer(min) {
    unlockAudio();
    TIMERS.push({ id: Date.now(), label: min >= 60 && min % 60 === 0 ? (min / 60) + " hr" : min + " min", end: Date.now() + min * 6e4 });
    lsSet("kdTimers", TIMERS); timersTick();
  }
  function timersTick() {
    var now = Date.now(), done = TIMERS.filter(function (t) { return t.end <= now; });
    if (done.length) {
      TIMERS = TIMERS.filter(function (t) { return t.end > now; }); lsSet("kdTimers", TIMERS);
      ring(done.map(function (t) { return t.label; }).join(" + ") + " timer done");
    }
    $("timerList").innerHTML = TIMERS.map(function (t) {
      return '<div class="tmr"><div><div class="tl">' + t.label + ' timer</div><div class="tv">' + fmtLeft(t.end - now) +
        '</div></div><button data-cancel="' + t.id + '">Cancel</button></div>';
    }).join("");
    $("bTimers").textContent = TIMERS.length ? fmtLeft(Math.min.apply(null, TIMERS.map(function (t) { return t.end - now; }))) : "";
    $("saverTimers").textContent = TIMERS.length ? "⏱ " + TIMERS.map(function (t) { return fmtLeft(t.end - now); }).join("  ·  ") : "";
  }
  function ring(text) {
    $("alarmText").textContent = text; $("alarm").classList.add("open");
    body.classList.remove("saver");
    clearInterval(beeper); beep(); beeper = setInterval(beep, 1200);
    setTimeout(stopAlarm, 5 * 60 * 1000); // give up after 5 minutes
  }
  function stopAlarm() { clearInterval(beeper); beeper = null; $("alarm").classList.remove("open"); wake(); }
  $("alarm").addEventListener("click", stopAlarm);
  $("timerList").addEventListener("click", function (e) {
    var id = e.target.getAttribute("data-cancel"); if (!id) return;
    TIMERS = TIMERS.filter(function (t) { return String(t.id) !== id; }); lsSet("kdTimers", TIMERS); timersTick();
  });
  [1, 3, 5, 10, 15, 20, 30, 45, 60].forEach(function (m) {
    var b = document.createElement("button");
    b.innerHTML = m + "<small>min</small>";
    b.addEventListener("click", function () { startTimer(m); });
    $("presets").appendChild(b);
  });
  var customMin = 25;
  function showCustom() { $("customMin").textContent = customMin >= 60 ? Math.floor(customMin / 60) + " h " + (customMin % 60) + " m" : customMin + " min"; }
  $("cMinus").addEventListener("click", function () { customMin = Math.max(1, customMin - (customMin > 10 ? 5 : 1)); showCustom(); });
  $("cPlus").addEventListener("click", function () { customMin = Math.min(240, customMin + (customMin >= 10 ? 5 : 1)); showCustom(); });
  $("cStart").addEventListener("click", function () { startTimer(customMin); });

  /* ================= Weather animation ================= */
  var FX = (function () {
    var cv = $("fx"), ctx = cv.getContext("2d"), flash = $("flash");
    var Wd = 0, Ht = 0, parts = [], kind = null, running = false, last = 0, nextFlash = 0;
    var force = new URLSearchParams(location.search).get("fx");
    function kindFor(code) {
      if ([71, 73, 75, 77, 85, 86].indexOf(code) >= 0) return code === 75 || code === 86 ? "heavysnow" : "snow";
      if ([95, 96, 99].indexOf(code) >= 0) return "storm";
      if ([65, 67, 82].indexOf(code) >= 0) return "heavyrain";
      if ([61, 63, 66, 80, 81].indexOf(code) >= 0) return "rain";
      if ([51, 53, 55, 56, 57].indexOf(code) >= 0) return "drizzle";
      return null;
    }
    var COUNT = { snow: 90, heavysnow: 170, drizzle: 70, rain: 130, heavyrain: 200, storm: 180 };
    function resize() { Wd = cv.width = window.innerWidth; Ht = cv.height = window.innerHeight; }
    function make(top) {
      var z = Math.random();
      return kind.indexOf("snow") >= 0
        ? { x: Math.random() * Wd, y: top ? -10 : Math.random() * Ht, r: 1.5 + z * 3.5, vy: 25 + z * 55, sway: Math.random() * 6.28, a: .45 + z * .5 }
        : { x: Math.random() * (Wd + 200) - 100, y: top ? -40 : Math.random() * Ht, len: 12 + z * 22, vy: (kind === "drizzle" ? 380 : 700) + z * 500, a: .18 + z * .35 };
    }
    function build() { parts = []; if (kind) for (var i = 0; i < COUNT[kind]; i++) parts.push(make(false)); }
    function frame(t) {
      if (!running) return;
      var dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
      ctx.clearRect(0, 0, Wd, Ht);
      var dimFx = body.classList.contains("saver") ? 1 : .6;
      var wind = kind === "storm" || kind === "heavyrain" ? .28 : .15;
      if (kind.indexOf("snow") >= 0) {
        ctx.fillStyle = "#fff";
        for (var i = 0; i < parts.length; i++) {
          var p = parts[i]; p.y += p.vy * dt; p.sway += dt * .9; p.x += Math.sin(p.sway) * 18 * dt;
          if (p.y > Ht + 10) parts[i] = make(true);
          ctx.globalAlpha = p.a * dimFx; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        }
      } else {
        ctx.strokeStyle = "#cfe3ff"; ctx.lineWidth = kind === "drizzle" ? 1 : 1.4; ctx.lineCap = "round";
        for (var j = 0; j < parts.length; j++) {
          var q = parts[j]; q.y += q.vy * dt; q.x += q.vy * wind * dt;
          if (q.y > Ht + 40) parts[j] = make(true);
          ctx.globalAlpha = q.a * dimFx; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.len * wind, q.y - q.len); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      if (kind === "storm" && t > nextFlash) {
        nextFlash = t + 6000 + Math.random() * 12000;
        flash.style.transition = "none"; flash.style.opacity = ".55";
        setTimeout(function () { flash.style.transition = "opacity .9s"; flash.style.opacity = "0"; }, 90);
      }
      requestAnimationFrame(frame);
    }
    function start() {
      var on = kind && +S.anim === 1 && !document.hidden && !body.classList.contains("nightclock");
      if (on && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
      if (!on) { running = false; ctx.clearRect(0, 0, Wd, Ht); }
    }
    window.addEventListener("resize", function () { resize(); build(); });
    document.addEventListener("visibilitychange", start);
    resize();
    return { set: function (code) { var k = force || kindFor(code); if (k !== kind) { kind = k; build(); } start(); }, refresh: start };
  })();
  if (new URLSearchParams(location.search).get("fx")) FX.set(-1);

  /* ================= Photos (IndexedDB on the iPad) ================= */
  var dbp = new Promise(function (res, rej) {
    var r = indexedDB.open("kitchen", 1);
    r.onupgradeneeded = function () { r.result.createObjectStore("photos", { autoIncrement: true }); };
    r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
  });
  function store(mode) { return dbp.then(function (db) { return db.transaction("photos", mode).objectStore("photos"); }); }
  function req(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function allKeys() { return store("readonly").then(function (s) { return req(s.getAllKeys()); }); }
  function getPhoto(k) { return store("readonly").then(function (s) { return req(s.get(k)); }); }
  function putPhoto(rec) { return store("readwrite").then(function (s) { return req(s.add(rec)); }); }
  function updatePhoto(key, rec) { return store("readwrite").then(function (s) { return req(s.put(rec, key)); }); }

  /* Read the date taken and GPS position from a JPEG's EXIF data (before it is resized, which drops EXIF) */
  function readExif(file) {
    var part = file.slice(0, 262144);
    var p = part.arrayBuffer ? part.arrayBuffer() : new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsArrayBuffer(part); });
    return p.then(parseExif).catch(function () { return {}; });
  }
  function parseExif(buf) {
    var v = new DataView(buf), out = {}, off = 2;
    if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return out;
    while (off + 10 < v.byteLength) {
      var marker = v.getUint16(off); if ((marker & 0xFF00) !== 0xFF00) break;
      var len = v.getUint16(off + 2);
      if (marker === 0xFFE1 && v.getUint32(off + 4) === 0x45786966) {
        var t = off + 10, le = v.getUint16(t) === 0x4949, L = v.byteLength;
        var g16 = function (o) { return t + o + 2 <= L ? v.getUint16(t + o, le) : 0; }, g32 = function (o) { return t + o + 4 <= L ? v.getUint32(t + o, le) : 0; };
        var ifd = function (o, cb) { var n = g16(o); for (var i = 0; i < n && i < 300; i++) { var e = o + 2 + i * 12; if (t + e + 12 > L) return; cb(g16(e), g32(e + 4), e + 8); } };
        var str = function (o, n) { var s = ""; for (var i = 0; i < n - 1 && t + o + i < L; i++) s += String.fromCharCode(v.getUint8(t + o + i)); return s; };
        var rat = function (o) { return g32(o) / (g32(o + 4) || 1); };
        var exifPtr = 0, gpsPtr = 0;
        ifd(g32(4), function (tag, cnt, vo) { if (tag === 0x8769) exifPtr = g32(vo); if (tag === 0x8825) gpsPtr = g32(vo); if (tag === 0x0132) out.taken = str(g32(vo), cnt); });
        if (exifPtr) ifd(exifPtr, function (tag, cnt, vo) { if (tag === 0x9003) out.taken = str(g32(vo), cnt); });
        if (gpsPtr) {
          var g = {};
          ifd(gpsPtr, function (tag, cnt, vo) {
            if (tag === 1 || tag === 3) g[tag] = String.fromCharCode(v.getUint8(t + vo));
            if (tag === 2 || tag === 4) { var q = g32(vo); g[tag] = rat(q) + rat(q + 8) / 60 + rat(q + 16) / 3600; }
          });
          if (g[2] && g[4]) { out.lat = g[2] * (g[1] === "S" ? -1 : 1); out.lon = g[4] * (g[3] === "W" ? -1 : 1); }
        }
        if (out.taken && !/^\d{4}:\d{2}/.test(out.taken)) delete out.taken;
        return out;
      }
      off += 2 + len;
    }
    return out;
  }
  function placeName(lat, lon) {
    return fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=en&latitude=" + lat + "&longitude=" + lon)
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var city = d.city || d.locality || "", region = d.countryCode === "CA" || d.countryCode === "US" ? d.principalSubdivision : d.countryName;
        return [city, region].filter(function (x, i, arr) { return x && arr.indexOf(x) === i; }).join(", ");
      }).catch(function () { return ""; });
  }
  function captionFor(rec) {
    if (!rec || rec instanceof Blob) return "";
    var parts = [];
    if (rec.place) parts.push("📍 " + rec.place);
    if (rec.taken) { var y = +rec.taken.slice(0, 4), m = +rec.taken.slice(5, 7); if (y > 1990) parts.push(MONTHS[m - 1] + " " + y); }
    return parts.join("  ·  ");
  }
  function clearPhotos() { DRIVE = {}; lsSet("kdDrive", DRIVE); return store("readwrite").then(function (s) { return req(s.clear()); }); }
  function deletePhoto(k) { return store("readwrite").then(function (s) { return req(s.delete(k)); }); }
  // One reused canvas: iPad Safari has a small total canvas-memory budget, and making a new
  // canvas per photo exhausts it after a few photos, which made big batches fail.
  var workCanvas = document.createElement("canvas");
  function shrink(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      function cleanup() { URL.revokeObjectURL(url); img.onload = img.onerror = null; img.src = ""; workCanvas.width = workCanvas.height = 0; }
      img.onload = function () {
        var sc = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), cv = workCanvas;
        cv.width = Math.round(img.naturalWidth * sc); cv.height = Math.round(img.naturalHeight * sc);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        cv.toBlob(function (b) { cleanup(); b ? res(b) : rej(new Error("encode failed")); }, "image/jpeg", 0.82);
      };
      img.onerror = function () { cleanup(); rej(new Error("unreadable")); };
      img.src = url;
    });
  }
  var keys = [], pos = 0, layer = 0, slideTimer = null, urls = [null, null];
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function refreshKeys() {
    return allKeys().then(function (k) {
      keys = shuffle(k); pos = 0;
      $("photoStatus").textContent = k.length ? k.length + " photo" + (k.length === 1 ? "" : "s") + " saved on this iPad" : "No photos yet";
      $("fallback").style.display = k.length ? "none" : "";
      return k.length;
    });
  }
  function nextSlide() {
    if (!keys.length || body.classList.contains("nightclock")) return;
    if (pos >= keys.length) {
      var lastKey = keys[keys.length - 1];
      shuffle(keys); pos = 0;
      if (keys.length > 1 && keys[0] === lastKey) { keys.push(keys.shift()); } // never show the same photo twice in a row
    }
    getPhoto(keys[pos++]).then(function (rec) {
      if (!rec) return;
      var blob = rec instanceof Blob ? rec : rec.blob, cap = captionFor(rec);
      var next = 1 - layer, el = $("s" + next), url = URL.createObjectURL(blob), pre = new Image();
      pre.onload = function () {
        el.querySelector(".bg").style.backgroundImage = 'url("' + url + '")';
        var fg = el.querySelector(".fg"); fg.style.backgroundImage = 'url("' + url + '")';
        fg.style.animation = "none"; void fg.offsetWidth; fg.style.animation = "";
        el.classList.add("show"); $("s" + layer).classList.remove("show");
        $("caption").textContent = cap; $("caption").classList.toggle("on", !!cap && +S.captions === 1);
        var old = urls[next]; urls[next] = url;
        setTimeout(function () { if (old) URL.revokeObjectURL(old); }, 2500);
        layer = next;
      };
      pre.src = url;
    });
  }
  // While idle, alternate photos with the clock & weather screen
  var idleMode = false, step = 0;
  function slideStep() {
    if (idleMode && +S.infoEvery > 0 && keys.length && !body.classList.contains("nightclock")) {
      step++;
      if (step % (+S.infoEvery + 1) === 0) { body.classList.remove("saver"); return; } // info turn
      body.classList.add("saver");
    }
    nextSlide();
  }
  function restartSlides() { clearInterval(slideTimer); nextSlide(); slideTimer = setInterval(slideStep, S.interval * 1000); }
  $("addPhotos").addEventListener("click", function () { $("file").click(); });
  // Photos queue: you can pick more while earlier ones are still being added
  var queue = [], qDone = 0, qFailed = 0, qTotal = 0, busy = false, hadNoPhotos = false;
  $("file").addEventListener("change", function () {
    var picked = Array.prototype.slice.call(this.files);
    this.value = "";
    if (!picked.length) return;
    if (!busy) { qDone = qFailed = qTotal = 0; hadNoPhotos = !keys.length; }
    queue = queue.concat(picked); qTotal += picked.length;
    if (!busy) processQueue();
  });
  function processQueue() {
    if (!queue.length) {
      busy = false;
      refreshKeys().then(function () {
        $("photoStatus").textContent = "Added " + qDone + " photo" + (qDone === 1 ? "" : "s") + (qFailed ? " (" + qFailed + " couldn't be read)" : "") + " · " + keys.length + " total";
        if (hadNoPhotos) restartSlides();
      });
      return;
    }
    busy = true;
    $("photoStatus").textContent = "Adding " + (qDone + qFailed + 1) + " of " + qTotal + "… keep this screen open";
    var file = queue.shift(), meta = {};
    readExif(file).then(function (m) { meta = m; return shrink(file); })
      .then(function (blob) { return putPhoto({ blob: blob, taken: meta.taken ? meta.taken.slice(0, 7).replace(":", "-") : "", lat: meta.lat, lon: meta.lon, place: "" }); })
      .then(function (key) {
        qDone++;
        if (meta.lat != null) return placeName(meta.lat, meta.lon).then(function (pl) {
          if (pl) return getPhoto(key).then(function (rec) { rec.place = pl; return updatePhoto(key, rec); });
        });
      }, function () { qFailed++; })
      .then(function () { setTimeout(processQueue, 20); }); // brief pause lets the iPad free memory
  }
  $("clearPhotos").addEventListener("click", function () {
    if (!confirm("Remove all photos from this display?")) return;
    clearPhotos().then(refreshKeys).then(function () { $("s0").classList.remove("show"); $("s1").classList.remove("show"); });
  });

  /* ================= Photos from a Google Drive folder ================= */
  var DRIVE = lsGet("kdDrive", {}), syncing = false;
  function b64ToBlob(b64, type) {
    var bin = atob(b64), n = bin.length, arr = new Uint8Array(n);
    for (var i = 0; i < n; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: type || "image/jpeg" });
  }
  function syncStatus(t) { $("syncStatus").textContent = t; }
  function driveSync(manual) {
    if (syncing || !S.apiUrl || !S.apiKey) { if (manual && !S.apiUrl) syncStatus("Add the script URL and key first"); return; }
    syncing = true;
    if (manual) syncStatus("Checking the Drive folder…");
    var hadNone = !keys.length, added = 0, failed = 0, removed = 0;
    api("photos").then(function (d) {
      if (!d.photos) { syncStatus("No photo folder set in the Google script (PHOTO_FOLDER_ID)"); syncing = false; return; }
      var ids = {}; d.photos.forEach(function (p) { ids[p.id] = 1; });
      var chain = Promise.resolve();
      Object.keys(DRIVE).forEach(function (id) {               // removed from Drive → remove here too
        if (!ids[id]) chain = chain.then(function () { return deletePhoto(DRIVE[id]); }).then(function () { delete DRIVE[id]; removed++; });
      });
      var missing = d.photos.filter(function (p) { return !DRIVE[p.id]; }), total = missing.length;
      function next() {
        if (!missing.length) return;
        var p = missing.shift();
        syncStatus("Downloading " + (added + failed + 1) + " of " + total + " from Drive…");
        var meta;
        return api("photo", "&id=" + encodeURIComponent(p.id))
          .then(function (r) { meta = r.photo; return shrink(b64ToBlob(meta.data, meta.type)); })
          .then(function (blob) { return putPhoto({ blob: blob, taken: meta.taken || "", lat: meta.lat, lon: meta.lon, place: "", driveId: p.id }); })
          .then(function (key) {
            DRIVE[p.id] = key; lsSet("kdDrive", DRIVE); added++;
            if (meta.lat != null) return placeName(meta.lat, meta.lon).then(function (pl) {
              if (pl) return getPhoto(key).then(function (rec) { rec.place = pl; return updatePhoto(key, rec); });
            });
          }, function () { failed++; })
          .then(function () { return new Promise(function (r) { setTimeout(r, 50); }); })
          .then(next);
      }
      return chain.then(function () { lsSet("kdDrive", DRIVE); return next(); }).then(function () {
        syncing = false; lsSet("kdSyncAt", Date.now());
        return refreshKeys().then(function () {
          syncStatus("Drive photos up to date · " + (added ? added + " added" : "nothing new") + (removed ? ", " + removed + " removed" : "") + (failed ? ", " + failed + " couldn't be read" : ""));
          if (hadNone && keys.length) restartSlides();
        });
      });
    }).catch(function (e) { syncing = false; syncStatus("Photo sync failed: " + e.message); });
  }
  $("syncNow").addEventListener("click", function () { driveSync(true); });

  /* ================= Settings backup (to the Google script) ================= */
  var backupTimer = null;
  function showBackup() {
    var t = lsGet("kdBackupAt", 0);
    $("backupStatus").textContent = t ? "Settings backed up " + dayLabel(dayStart(new Date(t))).toLowerCase() + " at " + fmtTime(new Date(t), "plain") : "";
  }
  function scheduleBackup() { if (!S.apiUrl || !S.apiKey) return; clearTimeout(backupTimer); backupTimer = setTimeout(backupNow, 8000); }
  function backupNow() {
    var copy = Object.assign({}, S); delete copy.apiUrl; delete copy.apiKey;
    return fetch(S.apiUrl.trim(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ key: S.apiKey, action: "saveSettings", settings: copy }) })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d.ok) { lsSet("kdBackupAt", Date.now()); showBackup(); } })
      .catch(function () {});
  }
  $("restoreBtn").addEventListener("click", function () {
    $("backupStatus").textContent = "Looking for a backup…";
    api("loadSettings").then(function (d) {
      if (!d.settings) { $("backupStatus").textContent = "No backup found yet"; return; }
      if (!confirm("Replace the settings on this iPad with the backup?")) { showBackup(); return; }
      Object.keys(d.settings).forEach(function (k) { if (k !== "apiUrl" && k !== "apiKey" && k in DEFAULTS) S[k] = d.settings[k]; });
      save(); location.reload();
    }).catch(function (e) { $("backupStatus").textContent = "Couldn't reach the backup: " + e.message; });
  });

  /* ================= Panels & idle ================= */
  var panels = ["timers", "groceries", "calendar", "settings"];
  function openPanel(id) {
    panels.forEach(function (p) { $(p).classList.toggle("open", p === id); });
    if (id === "groceries" || id === "calendar") syncAll();
    if (id === "calendar") renderCalendar();
    if (id === "settings") { $("placeInput").value = ""; $("placeStatus").textContent = "Current: " + S.place; }
    wake();
  }
  function closePanels() { panels.forEach(function (p) { $(p).classList.remove("open"); }); }
  Array.prototype.forEach.call(document.querySelectorAll("[data-open]"), function (b) {
    b.addEventListener("click", function () { openPanel(b.getAttribute("data-open")); });
  });
  Array.prototype.forEach.call(document.querySelectorAll(".close"), function (b) {
    b.addEventListener("click", function () { closePanels(); renderChips(); wake(); });
  });
  $("gear").addEventListener("click", function () { openPanel("settings"); });

  var idleTimer = null;
  function wake() {
    idleMode = false;
    body.classList.remove("saver");
    clearTimeout(idleTimer);
    if (+S.idle > 0) idleTimer = setTimeout(sleep, S.idle * 1000);
  }
  function sleep() {
    if ($("settings").classList.contains("open") || $("alarm").classList.contains("open") || document.activeElement === $("gInput")) return wake();
    closePanels();
    idleMode = true; step = 0;
    body.classList.add("saver");
  }
  document.addEventListener("touchstart", function (e) {
    unlockAudio();
    if (body.classList.contains("saver")) e.preventDefault(); // a tap only wakes it
    wake();
  }, { passive: false });
  document.addEventListener("mousedown", wake);

  /* ================= Settings bindings ================= */
  ["idle", "interval", "infoEvery", "liturgy", "captions", "clock24", "units", "anim", "showVerse", "showFeast", "nightMode", "nightStart", "nightEnd",
   "binDay", "binRef", "binGarbage", "binRecycle", "binGreen", "birthdays", "apiUrl", "apiKey"].forEach(function (id) {
    var el = $(id); el.value = String(S[id]);
    var ev = el.tagName === "SELECT" || el.type === "date" ? "change" : "input";
    el.addEventListener(ev, function () {
      var v = el.value;
      S[id] = (typeof DEFAULTS[id] === "number") ? +v : v; save();
      if (id === "units" || id === "clock24") loadWeather();
      if (id === "interval" || id === "infoEvery") restartSlides();
      if (id === "anim") FX.refresh();
      if (id === "showVerse" || id === "showFeast" || id === "liturgy" || id === "birthdays") renderDaily();
      if (id === "captions") $("caption").classList.toggle("on", !!$("caption").textContent && +S.captions === 1);
      tick(); renderChips(); renderCalendar(); renderGroceries();
      if (id !== "apiUrl" && id !== "apiKey") scheduleBackup();
    });
  });
  $("apiTest").addEventListener("click", function () {
    $("apiStatus").textContent = "Connecting…";
    api("all").then(function (d) {
      $("apiStatus").textContent = "Connected ✓  " + (d.events ? d.events.length : 0) + " events, " + (d.items ? d.items.length : 0) + " grocery items";
      if (!lsGet("kdBackupAt", 0)) backupNow();
    }).catch(function (e) { $("apiStatus").textContent = "Couldn't connect: " + e.message; });
  });
  $("placeBtn").addEventListener("click", function () {
    var q = $("placeInput").value.trim(); if (!q) return;
    $("placeStatus").textContent = "Searching…";
    fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=" + encodeURIComponent(q))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var p = d.results && d.results[0];
        if (!p) { $("placeStatus").textContent = "Couldn't find that place"; return; }
        S.lat = p.latitude; S.lon = p.longitude; S.place = p.name + (p.admin1 ? ", " + p.admin1 : ""); save();
        $("placeStatus").textContent = "Set to " + S.place; loadWeather(); scheduleBackup();
      })
      .catch(function () { $("placeStatus").textContent = "No connection"; });
  });

  /* ================= Start ================= */
  tick(); setInterval(tick, 1000);
  loadWeather(); setInterval(loadWeather, 15 * 60 * 1000);
  renderCalendar(); renderGroceries(); renderChips();
  syncAll(); setInterval(syncAll, 5 * 60 * 1000);
  refreshKeys().then(restartSlides);
  showBackup();
  setTimeout(function () { if (Date.now() - lsGet("kdSyncAt", 0) > 30 * 60 * 1000) driveSync(false); }, 20000);
  setInterval(function () { driveSync(false); }, 6 * 3600 * 1000);
  wake();
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { tick(); loadWeather(); syncAll(); wake(); } });
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function () {});

  window.KD = { S: S, openPanel: openPanel, startTimer: startTimer, ring: ring }; // handy for testing
})();
