'use strict';

// Race the clock: every right answer drives the car forward. Reach the flag before the time runs out.
(() => {
  const CFG = [
    { goal: 6, sec: 120 },
    { goal: 8, sec: 120 },
    { goal: 10, sec: 120 },
    { goal: 12, sec: 120 },
    { goal: 15, sec: 120 },
  ];

  Games.register({
    id: 'blitz',
    cat: 'games',
    icon: '🏎️',
    title: 'מרוץ נגד השעון',
    desc: 'כל תשובה נכונה מקדמת את המכונית. מגיעים לדגל לפני שנגמר הזמן!',
    long: 'כל תשובה נכונה = <b>צעד קדימה</b> 🏎️. צריך להגיע לדגל 🏁 לפני שנגמר הזמן. טעיתם? <b>השעון עוצר</b> בזמן שקוראים את ההסבר – אז אל תמהרו לדלג עליו 😉',
    levels: CFG.length,
    levelNames: CFG.map((c) => `${c.goal} נכונות ב-${c.sec / 60} דק'`),
    levelIcons: ['🚲', '🛵', '🚗', '🚙', '🏎️'],
    play(stage, lvl, api) {
      const cfg = CFG[lvl];
      const car = ['🚲', '🛵', '🚗', '🚙', '🏎️'][lvl];
      const deck = U.shuffle(Bank.all().filter((q) => !q.v));
      let right = 0;
      let wrong = 0;
      let left = cfg.sec;
      let paused = false;
      let last = Date.now();
      let over = false;

      api.hint(`<b>${cfg.goal}</b> תשובות נכונות ב-<b>${cfg.sec / 60}</b> דקות. סעו! 🚦`);
      api.rounds(0, cfg.goal);
      Sound.engine();

      stage.innerHTML = `
        <div class="race">
          <div class="race-head">
            <div class="exam-clock" id="bClock">⏱️ ${U.mmss(left)}</div>
            <div class="score">✅ <b id="bRight">0</b>/${cfg.goal} · ❌ <b id="bWrong">0</b></div>
          </div>
          <div class="race-track"><span class="race-flag">🏁</span><span class="race-car" id="bCar">${car}</span></div>
        </div>
        <div id="bQ"></div>`;
      const $ = (s) => stage.querySelector(s);
      const box = $('#bQ');

      const move = () => {
        $('#bCar').style.insetInlineStart = `${(88 * right) / cfg.goal}%`;
        $('#bRight').textContent = right;
        $('#bWrong').textContent = wrong;
        api.rounds(right, cfg.goal);
      };

      const ask = () => {
        if (!deck.length) deck.push(...U.shuffle(Bank.all().filter((q) => !q.v)));
        const item = DQ.prepare(deck.pop());
        paused = false;
        DQ.ask(box, item, api, {
          nextLabel: 'ממשיכים לנסוע ◀',
          explainRight: false,
          onAnswer: (ok) => {
            if (ok) {
              right++;
              move();
              Sound.engine();
              if (right >= cfg.goal) { end(true); return; }
              setTimeout(() => { if (api.alive() && !over) ask(); }, 650);
            } else {
              wrong++;
              move();
              paused = true;
              $('#bClock').classList.add('paused');
            }
          },
          onNext: () => { $('#bClock').classList.remove('paused'); ask(); },
        });
      };

      const end = (won) => {
        if (over) return;
        over = true;
        clearInterval(timer);
        box.querySelectorAll('.answer').forEach((x) => { x.disabled = true; });
        if (won) {
          Sound.honk(2);
          api.win(wrong === 0 ? 3 : wrong <= 2 ? 2 : 1, `הגעתם לדגל עם ${right} תשובות נכונות ו-${wrong} טעויות, ונשארו ${U.mmss(left)} דקות.`);
        } else {
          Sound.screech();
          api.fail(`נגמר הזמן ⏰ הגעתם ל-${right} מתוך ${cfg.goal}. עוד קצת תרגול ותגיעו!`);
        }
      };

      const timer = setInterval(() => {
        const now = Date.now();
        if (!api.alive()) { clearInterval(timer); return; }
        if (!paused && !over) left -= (now - last) / 1000;
        last = now;
        const c = $('#bClock');
        if (c) {
          c.textContent = (paused ? '⏸️ ' : '⏱️ ') + U.mmss(left);
          c.classList.toggle('low', left < 20);
        }
        if (left <= 0) end(false);
      }, 200);

      ask();
      return () => clearInterval(timer);
    },
  });
})();
