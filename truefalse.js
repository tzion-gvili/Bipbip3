'use strict';

// True or false: a question with ONE answer. Is that answer right?
(() => {
  const CFG = [
    { n: 10, sec: 0 },
    { n: 12, sec: 0 },
    { n: 14, sec: 20 },
    { n: 16, sec: 15 },
    { n: 20, sec: 12 },
  ];
  const LIVES = 3;

  Games.register({
    id: 'truefalse',
    cat: 'quiz',
    icon: '⚖️',
    title: 'נכון או לא נכון?',
    desc: 'שאלה ותשובה אחת. האם התשובה נכונה? מהר!',
    long: 'מופיעה שאלה מהמאגר עם <b>תשובה אחת בלבד</b>. האם היא נכונה? לוחצים ✔ או ✘. יש לכם 3 לבבות ❤️. בשלבים הגבוהים יש גם שעון. אחרי כל טעות רואים את התשובה הנכונה וההסבר.',
    levels: CFG.length,
    levelNames: CFG.map((c) => `${c.n} שאלות${c.sec ? ` · ${c.sec} שנ'` : ''}`),
    play(stage, lvl, api) {
      const cfg = CFG[lvl];
      const qs = Bank.sample(Bank.all().filter((q) => !q.v), cfg.n);
      let i = 0;
      let lives = LIVES;
      let mistakes = 0;
      let timer = null;
      let locked = false;

      api.hint(cfg.sec ? `יש לכם ${cfg.sec} שניות לכל שאלה ⏱️` : 'קראו טוב את התשובה. מילה אחת יכולה לשנות הכל 🔍');

      const stop = () => { clearInterval(timer); timer = null; };

      const show = () => {
        api.rounds(i, qs.length);
        locked = false;
        const q = qs[i];
        const truth = Math.random() < 0.5;
        const shown = truth ? q.a : U.pick([0, 1, 2, 3].filter((k) => k !== q.a));
        const item = DQ.prepare(q);
        stage.innerHTML = `
          <div class="fade-in">
            <div class="tf-top">
              <div class="lives">${'❤️'.repeat(lives)}<em>${'🤍'.repeat(LIVES - lives)}</em></div>
              ${cfg.sec ? `<div class="timebar" id="tfBar"><i style="width:100%"></i></div>` : ''}
            </div>
            ${DQ.mediaHtml(q)}
            <div class="quiz-q">${U.esc(q.q)}</div>
            <div class="tf-claim" id="tfClaim">${DQ.optionText(q.o[shown])}</div>
            <div class="tf-buttons">
              <button class="tf-btn yes" data-tf="1">✔ נכון</button>
              <button class="tf-btn no" data-tf="0">✘ לא נכון</button>
            </div>
            <div id="qExplain"></div>
          </div>`;
        DQ.wireMedia(stage);

        const answer = (said) => {
          if (locked) return;
          locked = true;
          stop();
          stage.querySelectorAll('.tf-btn').forEach((b) => { b.disabled = true; });
          const ok = said === truth;
          const claim = stage.querySelector('#tfClaim');
          claim.classList.add(truth ? 'right' : 'wrong');
          Mistakes.record(q.id, ok);
          if (ok) {
            api.good(truth ? 'נכון – זו התשובה הנכונה!' : 'נכון – התשובה הזאת שגויה!', claim);
            setTimeout(() => { if (api.alive()) next(); }, 900);
            return;
          }
          mistakes++;
          lives--;
          api.bad(said === null ? 'נגמר הזמן ⏰' : (truth ? 'דווקא כן נכון!' : 'זו לא התשובה הנכונה'), claim);
          stage.querySelector('.lives').innerHTML = `${'❤️'.repeat(lives)}<em>${'🤍'.repeat(LIVES - lives)}</em>`;
          const ex = stage.querySelector('#qExplain');
          ex.innerHTML = `${DQ.explainHtml(item, false)}
            <div class="row mt"><button class="btn" id="qNext">${lives > 0 ? 'ממשיכים ◀' : 'סיום'}</button></div>`;
          ex.querySelector('#qNext').onclick = () => { Sound.click(); next(); };
        };

        stage.querySelector('.tf-buttons').onclick = (e) => {
          const b = e.target.closest('[data-tf]');
          if (b) answer(b.dataset.tf === '1');
        };

        if (cfg.sec) {
          const end = Date.now() + cfg.sec * 1000;
          timer = setInterval(() => {
            if (!api.alive()) { stop(); return; }
            const left = (end - Date.now()) / 1000;
            const bar = stage.querySelector('#tfBar');
            if (bar) {
              bar.firstElementChild.style.width = `${U.clamp((100 * left) / cfg.sec, 0, 100)}%`;
              bar.classList.toggle('low', left < 4);
            }
            if (left < 4 && Math.ceil(left) !== Math.ceil(left + 0.1)) Sound.tick();
            if (left <= 0) answer(null);
          }, 100);
        }
      };

      const next = () => {
        if (lives <= 0) {
          api.fail('נגמרו הלבבות 💔 כל הטעויות נשמרו במחברת הטעויות. נסו שוב!');
          return;
        }
        i++;
        if (i >= qs.length) {
          api.rounds(i, qs.length);
          api.win(U.starsByMistakes(mistakes), `עניתם נכון על ${qs.length - mistakes} מתוך ${qs.length}.`);
          return;
        }
        show();
      };

      show();
      return stop;
    },
  });
})();
