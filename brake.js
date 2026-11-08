'use strict';

// Emergency stop: something jumps onto the road, brake in time. Shows reaction distance + braking distance.
// Facts from the traffic-education booklet: stopping distance = reaction distance + braking distance,
// average reaction time in good conditions is about 3/4 second, at 90 km/h a car covers 25 m every second.
(() => {
  const DECEL = 7; // m/s², a fair estimate for a car braking hard on a dry road
  const CFG = [
    { kmh: 30, allow: 1.0, decoys: 0, phone: false },
    { kmh: 50, allow: 0.85, decoys: 0, phone: false },
    { kmh: 70, allow: 0.75, decoys: 1, phone: false },
    { kmh: 90, allow: 0.68, decoys: 1, phone: true },
    { kmh: 110, allow: 0.62, decoys: 2, phone: true },
  ];
  const ROUNDS = 3;
  const DANGERS = [
    { e: '⚽', t: 'כדור התגלגל לכביש!' },
    { e: '🐈', t: 'חתול קפץ לכביש!' },
    { e: '🧒', t: 'ילד רץ אחרי כדור!' },
    { e: '🚧', t: 'מחסום פתאומי!' },
    { e: '🦌', t: 'צבי חוצה את הכביש!' },
  ];
  const DECOYS = [
    { e: '🕊️', t: 'סתם יונה בשמיים' },
    { e: '🎈', t: 'בלון עף מעל הכביש' },
    { e: '🟢', t: 'רמזור ירוק' },
  ];
  const m1 = (x) => U.trim(x, 1);

  Games.register({
    id: 'brake',
    cat: 'games',
    icon: '🛑',
    title: 'בלימת חירום',
    desc: 'משהו קופץ לכביש – בלמו בזמן! לומדים מרחק תגובה ומרחק בלימה.',
    long: `נוסעים, ופתאום משהו קופץ לכביש. <b>לחצו "בלמו!"</b> (או מקש רווח) מהר ככל האפשר. <b>מרחק עצירה = מרחק תגובה + מרחק בלימה</b>. מרחק התגובה גדל ביחד עם המהירות, ומרחק הבלימה גדל <b>בריבוע</b> שלה. בשלבים הגבוהים יש גם הסחות דעת – לא בולמים סתם! 🕊️`,
    levels: CFG.length,
    levelNames: CFG.map((c) => `${c.kmh} קמ"ש`),
    levelIcons: ['🐢', '🚗', '🚙', '🚀', '🏎️'],
    play(stage, lvl, api) {
      const cfg = CFG[lvl];
      const v = cfg.kmh / 3.6;
      const brakeDist = (v * v) / (2 * DECEL);
      const D = v * cfg.allow + brakeDist;
      let round = 0;
      let mistakes = 0;
      let raf = 0;
      const timers = [];
      const later = (fn, ms) => timers.push(setTimeout(() => { if (api.alive()) fn(); }, ms));

      api.hint(`מהירות <b>${cfg.kmh} קמ"ש</b> = ${m1(v)} מטר בכל שנייה. הדבר יקפוץ לכביש ${m1(D)} מטר לפניכם ⚠️`);

      stage.innerHTML = `
        <div class="brake-wrap">
          <canvas id="bkCv" class="brake-cv"></canvas>
          <div class="brake-msg" id="bkMsg">מתכוננים...</div>
          <div class="phone-pop hidden" id="bkPhone">📱 <b>הודעה חדשה:</b> "איפה אתה?? 😜"</div>
        </div>
        <div class="row mt"><button class="btn big brake-btn" id="bkBtn">🛑 בלמו!</button></div>
        <div id="bkRes"></div>`;
      const $ = (s) => stage.querySelector(s);
      const cv = $('#bkCv');
      const ctx = cv.getContext('2d');
      const fit = () => {
        const r = cv.getBoundingClientRect();
        cv.width = r.width * devicePixelRatio;
        cv.height = r.height * devicePixelRatio;
      };
      fit();

      // state of one round
      let st = null;

      const draw = (now) => {
        const W = cv.width / devicePixelRatio;
        const H = cv.height / devicePixelRatio;
        ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
        ctx.clearRect(0, 0, W, H);
        // sky + road
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#1b2a6b');
        g.addColorStop(0.45, '#3a2e7a');
        g.addColorStop(0.46, '#2f3440');
        g.addColorStop(1, '#22252e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        const roadY = H * 0.46;
        ctx.fillStyle = '#e9e9e9';
        ctx.fillRect(0, roadY, W, 3);
        ctx.fillRect(0, H - 6, W, 3);
        // moving lane dashes
        const speedPx = st ? st.speed * 9 : 0;
        if (st) st.dash = (st.dash + speedPx * (st.dt || 0)) % 70;
        ctx.fillStyle = '#ffd166';
        const dy = roadY + (H - roadY) * 0.5;
        for (let x = -70 + (st ? st.dash : 0); x < W + 70; x += 70) ctx.fillRect(x, dy, 36, 4);

        const carX = W - 70;
        const carY = roadY + (H - roadY) * 0.62;
        ctx.font = '46px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (st && st.decoy) {
          ctx.font = '40px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
          ctx.fillText(st.decoy.e, W * 0.35, roadY * 0.45 + Math.sin(now / 200) * 6);
        }
        if (st && st.danger && st.d !== null) {
          const scale = (W - 150) / (D * 1.08);
          const ox = carX - 40 - Math.max(0, st.d) * scale;
          ctx.font = '42px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
          ctx.fillText(st.danger.e, ox, carY - 4);
          if (st.phase === 'react') {
            ctx.strokeStyle = 'rgba(255,92,122,.9)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(ox, carY - 4, 30 + Math.sin(now / 60) * 4, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.font = '50px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
        ctx.fillText(st && st.phase === 'crash' ? '💥' : '🚗', carX, carY);
        if (st && st.phase === 'brake') {
          ctx.fillStyle = 'rgba(255,60,60,.85)';
          ctx.fillRect(carX + 22, carY - 6, 6, 10);
        }
        // speedometer
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        ctx.fillRect(10, 10, 118, 34);
        ctx.fillStyle = '#7dffc8';
        ctx.font = 'bold 20px Rubik, Segoe UI, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`${Math.round((st ? st.speed : 0) * 3.6)} km/h`, 18, 28);
      };

      const loop = (now) => {
        if (!api.alive()) return;
        if (st) {
          st.dt = st.last ? Math.min(0.05, (now - st.last) / 1000) : 0;
          st.last = now;
          if (st.phase === 'react') st.d -= st.speed * st.dt;
          if (st.phase === 'brake') {
            st.speed = Math.max(0, st.speed - DECEL * st.dt);
            st.d -= st.speed * st.dt;
          }
          if ((st.phase === 'react' || st.phase === 'brake') && st.d <= 0) { st.d = 0; crash(); }
          else if (st.phase === 'brake' && st.speed <= 0) stopped();
        }
        draw(now);
        raf = requestAnimationFrame(loop);
      };

      const msg = (html, cls = '') => {
        const m = $('#bkMsg');
        m.className = 'brake-msg ' + cls;
        m.innerHTML = html;
      };

      const startRound = () => {
        api.rounds(round, ROUNDS);
        $('#bkRes').innerHTML = '';
        $('#bkBtn').disabled = false;
        st = { phase: 'drive', speed: v, d: null, dash: 0, danger: null, decoy: null, last: 0, dt: 0 };
        msg(`נוסעים ב-${cfg.kmh} קמ"ש... עיניים על הכביש 👀`);
        Sound.engine();
        const wait = U.rand(1600, 4200);
        let t = 400;
        for (let k = 0; k < cfg.decoys; k++) {
          const at = t + U.rand(0, Math.max(200, wait - t - 1300));
          later(() => { if (st.phase === 'drive') { st.decoy = U.pick(DECOYS); msg(`${st.decoy.e} ${st.decoy.t} – זה לא מסוכן`); } }, at);
          later(() => { if (st.decoy) { st.decoy = null; msg('ממשיכים לנסוע...'); } }, at + 1100);
          t = at + 1200;
        }
        const appear = Math.max(wait, t + 300);
        if (cfg.phone) later(() => $('#bkPhone').classList.remove('hidden'), appear - 700);
        later(() => {
          if (st.phase !== 'drive') return;
          st.decoy = null;
          st.danger = U.pick(DANGERS);
          st.d = D;
          st.phase = 'react';
          st.t0 = performance.now();
          msg(`⚠️ ${st.danger.t}`, 'alert');
          Sound.beep();
        }, appear);
      };

      const resultHtml = (rt, ok, extra) => {
        const react = v * rt;
        const avg = v * 0.75;
        const bar = (x) => `${U.clamp((100 * x) / (Math.max(D, react + brakeDist) * 1.05), 0, 100)}%`;
        return `
          <div class="brake-res ${ok ? 'good' : 'bad'} fade-in">
            <div class="br-title">${ok ? '✅ עצרתם בזמן!' : '💥 לא הספקתם לעצור'} ${extra || ''}</div>
            <div class="br-bar">
              <i class="r" style="width:${bar(react)}"></i><i class="b" style="width:${bar(brakeDist)}"></i>
              <span class="br-obj" style="inset-inline-start:${bar(D)}">${st.danger ? st.danger.e : '⚠️'}</span>
            </div>
            <div class="br-legend"><span class="r">■ מרחק תגובה</span><span class="b">■ מרחק בלימה</span></div>
            <ul class="br-list">
              <li>⏱️ זמן התגובה שלכם: <b class="ltr">${U.trim(rt, 2)}</b> שנ' → עברתם <b>${m1(react)}</b> מ' <u>עוד לפני</u> שהתחלתם לבלום.</li>
              <li>🛑 מרחק בלימה ב-${cfg.kmh} קמ"ש (כביש יבש, בערך): <b>${m1(brakeDist)}</b> מ'.</li>
              <li>📏 מרחק עצירה: <b>${m1(react + brakeDist)}</b> מ'. הסכנה הייתה במרחק <b>${m1(D)}</b> מ'.</li>
              <li>📘 בנהיגה אמיתית זמן תגובה ממוצע בתנאים טובים הוא <b>בערך 3/4 שנייה</b> – כלומר ${m1(avg)} מ' של מרחק תגובה. עייפות או הסחת דעת מאריכים אותו.</li>
              ${cfg.phone ? `<li>📱 קריאת הודעה לוקחת בערך 3 שניות. ב-${cfg.kmh} קמ"ש זה <b>${Math.round(v * 3)}</b> מ' בלי להסתכל על הכביש!</li>` : ''}
            </ul>
            <div class="row mt"><button class="btn" id="bkNext">${round + 1 < ROUNDS ? 'לנסיעה הבאה ◀' : 'סיום 🏁'}</button></div>
          </div>`;
      };

      const finishRound = (html) => {
        $('#bkBtn').disabled = true;
        $('#bkPhone').classList.add('hidden');
        $('#bkRes').innerHTML = html;
        const nb = $('#bkNext');
        if (nb) nb.onclick = () => {
          Sound.click();
          round++;
          if (round < ROUNDS) { startRound(); return; }
          api.rounds(ROUNDS, ROUNDS);
          if (mistakes >= 2) api.fail(`היו ${mistakes} טעויות ב-${ROUNDS} נסיעות. נסו שוב – ותזכרו: הרבה רווח מהרכב שלפניכם = יותר זמן לעצור.`);
          else api.win(mistakes === 0 ? 3 : 2, `נסעתם ${ROUNDS} פעמים ב-${cfg.kmh} קמ"ש ועצרתם בזמן.`);
        };
        setTimeout(() => $('#bkRes').scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 100);
      };

      const crash = () => {
        st.phase = 'crash';
        mistakes++;
        Sound.boom();
        FX.shake(cv);
        msg('💥 בום! לא הספקתם לעצור', 'alert');
        const rt = st.rt != null ? st.rt : (performance.now() - st.t0) / 1000;
        finishRound(resultHtml(rt, false));
      };

      const stopped = () => {
        st.phase = 'done';
        msg(`✅ עצרתם ${m1(st.d)} מ' לפני ה${st.danger.e}`, 'good');
        api.good(`זמן תגובה ${U.trim(st.rt, 2)} שנ'`, cv);
        finishRound(resultHtml(st.rt, true));
      };

      const brake = () => {
        if (!st || $('#bkBtn').disabled) return;
        if (st.phase === 'drive') {
          mistakes++;
          $('#bkBtn').disabled = true;
          st.speed = 0;
          Sound.screech();
          const why = st.decoy
            ? `${st.decoy.e} זה לא היה מסוכן. בלימת פתע בלי סיבה עלולה לגרום לרכב שמאחוריכם להתנגש בכם.`
            : 'בלמתם לפני שהייתה סכנה. בכביש, בלימה בלי סיבה מפתיעה את הנהגים שמאחוריכם.';
          msg('🚫 בלימה מיותרת', 'alert');
          timers.splice(0).forEach(clearTimeout);
          later(() => {
            finishRound(`
              <div class="brake-res bad fade-in">
                <div class="br-title">🚫 בלימה מיותרת</div>
                <p>${why}</p>
                <div class="row mt"><button class="btn" id="bkNext">${round + 1 < ROUNDS ? 'לנסיעה הבאה ◀' : 'סיום 🏁'}</button></div>
              </div>`);
          }, 300);
          return;
        }
        if (st.phase !== 'react') return;
        st.rt = (performance.now() - st.t0) / 1000;
        st.phase = 'brake';
        Sound.screech();
        msg(`🛑 בולמים! (${U.trim(st.rt, 2)} שנ')`);
      };

      $('#bkBtn').onclick = brake;
      cv.onpointerdown = brake;
      const onKey = (e) => {
        if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); brake(); }
      };
      addEventListener('keydown', onKey);
      addEventListener('resize', fit);

      raf = requestAnimationFrame(loop);
      later(startRound, 700);

      return () => {
        cancelAnimationFrame(raf);
        timers.forEach(clearTimeout);
        removeEventListener('keydown', onKey);
        removeEventListener('resize', fit);
      };
    },
  });
})();
