/* Liturgical calendar: Roman Catholic (Canada) and Syro-Malabar seasons.
   Computed from the date of Easter; no internet needed.
   Roman: Epiphany, Ascension and Corpus Christi are on Sundays as in Canada.
   Notes: transfers when a solemnity collides with a Sunday of Advent/Lent/Easter are not handled. */
(function () {
  "use strict";
  var DAY = 864e5;
  function d0(y, m, d) { return new Date(y, m - 1, d); }
  function add(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function start(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function diff(a, b) { return Math.round((start(a) - start(b)) / DAY); }
  function same(a, b) { return diff(a, b) === 0; }
  function sundayOf(d) { return add(start(d), -d.getDay()); }
  function ord(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
        g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
        l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
        mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return d0(y, mo, da);
  }

  var cache = {};
  function year(y) {
    if (cache[y]) return cache[y];
    var E = easter(y), xmas = d0(y, 12, 25), w = xmas.getDay();
    var advent4 = add(xmas, -(w === 0 ? 7 : w)), advent1 = add(advent4, -21);
    var j2 = d0(y, 1, 2), epiphany = add(j2, (7 - j2.getDay()) % 7);               // Sunday Jan 2–8 (Canada)
    var baptism = epiphany.getDate() >= 7 ? add(epiphany, 1) : add(epiphany, 7);
    var hf = null;
    for (var i = 26; i <= 31; i++) if (d0(y, 12, i).getDay() === 0) hf = d0(y, 12, i);
    var Y = {
      E: E, xmas: xmas, advent1: advent1, epiphany: epiphany, baptism: baptism, holyFamily: hf || d0(y, 12, 30),
      ashWed: add(E, -46), lent1: add(E, -42), palm: add(E, -7), holyThu: add(E, -3), pentecost: add(E, 49),
      christKing: add(advent1, -7),
      // Syro-Malabar
      smAnnunciation: advent1, smDedication: add(advent1, -28), smFast: add(E, -49),
      smApostles: add(E, 49), smSummer: add(E, 98), smElijah: add(E, 147)
    };
    var mov = {};
    mov[0] = "Easter Sunday"; mov[-46] = "Ash Wednesday"; mov[-7] = "Palm Sunday"; mov[-3] = "Holy Thursday";
    mov[-2] = "Good Friday"; mov[-1] = "Holy Saturday"; mov[7] = "Divine Mercy Sunday"; mov[42] = "The Ascension";
    mov[49] = "Pentecost"; mov[56] = "Holy Trinity"; mov[63] = "Corpus Christi"; mov[68] = "Sacred Heart of Jesus";
    Y.mov = mov;
    cache[y] = Y;
    return Y;
  }

  var SOLEMN = ["Christmas", "Mary, Mother of God", "Epiphany", "St Joseph", "The Annunciation", "Easter Sunday", "The Ascension",
    "Pentecost", "Holy Trinity", "Corpus Christi", "Sacred Heart of Jesus", "Birth of St John the Baptist", "Sts Peter & Paul",
    "The Assumption", "All Saints", "Christ the King", "The Immaculate Conception", "St Thomas the Apostle (Dukhrana)", "Holy Family",
    "Baptism of the Lord", "Palm Sunday", "Good Friday", "Holy Thursday", "Ash Wednesday", "Divine Mercy Sunday"];
  // fixed feasts that are kept even on a Sunday
  var SUNDAY_OK = ["01-01", "02-02", "06-24", "06-29", "08-06", "08-15", "09-14", "11-01", "11-02", "11-09", "12-08", "12-25"];
  var COLORS = { purple: "#8b5cc4", rose: "#e58fb3", white: "#efe2b8", green: "#3fae63", red: "#d9493f" };

  function roman(d) {
    d = start(d);
    var y = d.getFullYear(), Y = year(y), P = year(y - 1), sun = d.getDay() === 0, name = null, season, week = 0, color;
    // Season
    if (d >= Y.advent1 && d < Y.xmas) { season = "Advent"; week = Math.floor(diff(d, Y.advent1) / 7) + 1; color = "purple"; }
    else if (d >= Y.xmas || d <= Y.baptism) { season = "Christmas"; color = "white"; }
    else if (d >= Y.ashWed && d < Y.holyThu) {
      season = d >= Y.palm ? "Holy Week" : "Lent"; color = "purple";
      if (d >= Y.lent1 && d < Y.palm) week = Math.floor(diff(d, Y.lent1) / 7) + 1;
    }
    else if (d >= Y.holyThu && d < Y.E) { season = "Easter Triduum"; color = "red"; }
    else if (d >= Y.E && d <= Y.pentecost) { season = "Easter"; week = Math.min(7, Math.floor(diff(d, Y.E) / 7) + 1); color = "white"; }
    else {
      season = "Ordinary Time"; color = "green";
      var base = Y.baptism.getDay() === 0 ? Y.baptism : add(Y.baptism, -1);
      week = d < Y.ashWed ? Math.floor(diff(sundayOf(d), base) / 7) + 1 : 34 - Math.round(diff(Y.christKing, sundayOf(d)) / 7);
    }
    // Named day
    var key = ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
    var fixed = (window.KD_DATA && window.KD_DATA.saints[key]) || null;
    if (key === "01-06") fixed = null;                       // Epiphany is on a Sunday in Canada
    var m = Y.mov[diff(d, Y.E)];
    if (m) name = m;
    else if (same(d, Y.epiphany)) name = "Epiphany";
    else if (same(d, Y.baptism)) name = "Baptism of the Lord";
    else if (same(d, Y.holyFamily)) name = "Holy Family";
    else if (same(d, Y.christKing)) name = "Christ the King";
    else if (sun && fixed && SUNDAY_OK.indexOf(key) >= 0) name = fixed;
    else if (sun) {
      if (season === "Advent") name = ord(week) + " Sunday of Advent" + (week === 3 ? " (Gaudete)" : "");
      else if (season === "Lent") name = ord(week) + " Sunday of Lent" + (week === 4 ? " (Laetare)" : "");
      else if (season === "Easter") name = ord(week) + " Sunday of Easter";
      else if (season === "Ordinary Time") name = ord(week) + " Sunday in Ordinary Time";
      else if (season === "Christmas") name = "Sunday of Christmas";
    }
    else if (fixed) name = fixed;
    if (name === "Palm Sunday" || name === "Good Friday" || name === "Pentecost") color = "red";
    if (sun && (week === 3 && season === "Advent" || week === 4 && season === "Lent")) color = "rose";
    var holy = key === "12-25" || key === "01-01";           // holy days of obligation in Canada (besides Sundays)
    return {
      season: season, week: week, color: color, hex: COLORS[color], name: name, sunday: sun,
      solemn: !!name && (SOLEMN.indexOf(name) >= 0 || sun), holyDay: holy || sun,
      seasonLabel: season + (week ? ", week " + week : "")
    };
  }

  function syro(d) {
    d = start(d);
    var y = d.getFullYear(), Y = year(y), name, startDay;
    var j6 = d0(y, 1, 6);
    if (d >= Y.smAnnunciation && d < Y.xmas) { name = "Annunciation (Subara)"; startDay = Y.smAnnunciation; }
    else if (d >= Y.xmas || d < j6) { name = "Nativity (Yeldo)"; startDay = d >= Y.xmas ? Y.xmas : year(y - 1).xmas; }
    else if (d < Y.smFast) { name = "Epiphany (Denha)"; startDay = j6; }
    else if (d < Y.E) { name = "Great Fast (Sawma Rabba)"; startDay = Y.smFast; }
    else if (d < Y.smApostles) { name = "Resurrection (Qyamtha)"; startDay = Y.E; }
    else if (d < Y.smSummer) { name = "Apostles (Slihe)"; startDay = Y.smApostles; }
    else if (d < Y.smElijah) { name = "Summer (Qaita)"; startDay = Y.smSummer; }
    else if (d < Y.smDedication) { name = "Elijah, Cross & Moses"; startDay = Y.smElijah; }
    else { name = "Dedication of the Church (Qudas Edta)"; startDay = Y.smDedication; }
    var firstSun = add(startDay, (7 - startDay.getDay()) % 7);
    var week = d < firstSun ? 0 : Math.floor(diff(d, firstSun) / 7) + 1;
    var special = null;
    if (same(d, Y.smFast)) special = "Pethrutha Sunday";
    if (same(d, j6)) special = "Denha (Epiphany)";
    return { season: name, week: week, seasonLabel: name + (week ? ", week " + week : ""), special: special };
  }

  window.KD_LIT = { roman: roman, syro: syro, easter: easter };
})();
