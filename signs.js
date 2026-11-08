'use strict';

// Signs king: only questions with a sign/photo. A clock per question, 3 lives, a combo for a streak.
(() => {
  const CFG = [
    { n: 8, sec: 25 },
    { n: 10, sec: 20 },
    { n: 12, sec: 17 },
    { n: 14, sec: 14 },
    { n: 16, sec: 12 },
  ];
  const LIVES = 3;

  Games.register({
    id: 'signs',
    cat: 'games',
    icon: '🚸',
    title: 'מלך התמרורים',
    desc: 'מזהים תמרורים ומצבים בתמונה מול השעון. רצף נכון = בונוס!',
    long: 'רק שאלות עם <b>תמרור או תמונה</b>. לכל שאלה יש שעון ⏱️, ויש לכם 3 לבבות ❤️. כמה תשובות נכונות ברצף נותנות <b>קומבו</b> 🔥 ונקודות כפולות. כשטועים – השעון עוצר ואפשר לקרוא את ההסבר בנחת.',
    levels: CFG.length,
    levelNames: CFG.map((c) => `${c.n} תמרורים · ${c.sec} שנ'`),
    levelIcons: ['🟢', '🟡', '🟠', '🔴', '👑'],
    play(stage, lvl, api) {
      const cfg = CFG[lvl];
      const pool = [...Bank.signMeaning(), ...Bank.signPick(), ...Bank.inChapter(23).filter((q) => q.img)];
      const uniq = [...new Map(pool.map((q) => [q.id, q])).values()];
      const qs = Bank.sample(uniq, cfg.n).map((q) => DQ.prepare(q));
      let i = 0;
      let lives = LIVES;
      let mistakes = 0;
      let combo = 0;
      let score = 0;
      let timer = null;

      api.hint('הסתכלו קודם על התמונה: צורה, צבע וסמל. הם אומרים הרבה על התמרור 👀');

      const stop = () => { clearInterval(timer); timer = null; };
      const hud = () => `
        <div class="tf-top">
          <div class="lives">${'❤️'.repeat(lives)}<em>${'🤍'.repeat(LIVES - lives)}</em></div>
          <div class="score">⭐ <b>${score}</b> ${combo >= 2 ? `<span class="combo">🔥 x${Math.min(combo, 5)}</span>` : ''}</div>
          <div class="timebar" id="sgBar"><i style="width:100%"></i></div>
        </div>`;

      const show = () => {
        api.rounds(i, qs.length);
        const item = qs[i];
        DQ.ask(stage, item, api, {
          nextLabel: 'ממשיכים ◀',
          explainRight: false,
          onAnswer: (ok, el) => {
            stop();
            if (ok) {
              combo++;
              score += 10 * Math.min(combo, 5);
              if (combo >= 3) Sound.honk(1);
              setTimeout(() => { if (api.alive()) next(); }, 1100);
            } else {
              combo = 0;
              mistakes++;
              lives--;
            }
            stage.querySelector('.tf-top').outerHTML = hud();
          },
          onNext: () => next(),
        });
        stage.firstElementChild.insertAdjacentHTML('afterbegin', hud());

        const end = Date.now() + cfg.sec * 1000;
        timer = setInterval(() => {
          if (!api.alive()) { stop(); return; }
          const left = (end - Date.now()) / 1000;
          const bar = stage.querySelector('#sgBar');
          if (bar) {
            bar.firstElementChild.style.width = `${U.clamp((100 * left) / cfg.sec, 0, 100)}%`;
            bar.classList.toggle('low', left < 5);
          }
          if (left <= 0) {
            stop();
            // time is up: show it like a wrong answer
            stage.querySelectorAll('.answer').forEach((x, k) => {
              x.disabled = true;
              if (item.order[k] === item.a) x.classList.add('right');
            });
            Mistakes.record(item.id, false);
            api.bad('נגמר הזמן ⏰');
            combo = 0;
            mistakes++;
            lives--;
            stage.querySelector('.tf-top').outerHTML = hud();
            const box = stage.querySelector('#qExplain');
            box.innerHTML = `${DQ.explainHtml(item, false)}
              <div class="row mt"><button class="btn" id="qNext">ממשיכים ◀</button></div>`;
            box.querySelector('#qNext').onclick = () => { Sound.click(); next(); };
          }
        }, 100);
      };

      const next = () => {
        if (lives <= 0) { api.fail(`נגמרו הלבבות 💔 צברתם ${score} נקודות. נסו שוב!`); return; }
        i++;
        if (i >= qs.length) {
          api.rounds(i, qs.length);
          api.win(lives === 3 ? 3 : lives === 2 ? 2 : 1, `צברתם ${score} נקודות, עם ${qs.length - mistakes} תשובות נכונות מתוך ${qs.length}.`);
          return;
        }
        show();
      };

      show();
      return stop;
    },
  });
})();
