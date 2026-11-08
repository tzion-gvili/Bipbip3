'use strict';

// Mock theory exam: 30 questions, 40 minutes, at least 26 right to pass. Feedback only at the end.
(() => {
  const N = 30;
  const MINUTES = 40;
  const PASS = 26;

  Games.register({
    id: 'exam',
    cat: 'quiz',
    icon: '🎓',
    title: 'מבחן תיאוריה מדומה',
    desc: `${N} שאלות, ${MINUTES} דקות, עוברים עם ${PASS} תשובות נכונות לפחות.`,
    long: `בדיוק כמו במבחן: <b>${N} שאלות</b> מכל הפרקים, שעון של <b>${MINUTES} דקות</b>, ואין רמזים באמצע. עוברים עם <b>${PASS}</b> תשובות נכונות לפחות (מותר לטעות עד ${N - PASS} פעמים). בסוף רואים כל טעות עם התשובה הנכונה וההסבר 📋`,
    levels: 5,
    levelNames: ['מבחן 1', 'מבחן 2', 'מבחן 3', 'מבחן 4', 'מבחן 5'],
    levelIcons: ['📝', '📝', '📝', '📝', '🏆'],
    play(stage, lvl, api) {
      // spread the questions over the chapters, like a real exam
      const byCh = BANK.chapters.map((c) => U.shuffle(Bank.inChapter(c.n).filter((q) => !q.v)));
      const picked = [];
      while (picked.length < N) {
        for (const list of U.shuffle(byCh)) {
          if (picked.length >= N) break;
          if (list.length) picked.push(list.pop());
        }
      }
      const items = U.shuffle(picked).map((q) => DQ.prepare(q));
      const answers = new Array(N).fill(null);
      let i = 0;
      let ended = false;
      const endAt = Date.now() + MINUTES * 60 * 1000;

      api.hint('ענו על כל השאלות. אפשר לדלג ולחזור. התוצאה וההסברים – בסוף המבחן ⏱️');
      stage.innerHTML = `
        <div class="exam-top">
          <div class="exam-clock" id="xClock">⏱️ ${MINUTES}:00</div>
          <div class="exam-dots" id="xDots"></div>
          <button class="btn small good" id="xEnd">הגשת המבחן ✔</button>
        </div>
        <div id="xQ"></div>`;
      const $ = (s) => stage.querySelector(s);

      const paintDots = () => {
        $('#xDots').innerHTML = items.map((_, k) =>
          `<button class="xdot ${answers[k] !== null ? 'done' : ''} ${k === i ? 'now' : ''}" data-x="${k}">${k + 1}</button>`).join('');
      };

      const show = () => {
        const item = items[i];
        const box = $('#xQ');
        box.innerHTML = DQ.questionHtml(item, { meta: false });
        DQ.wireMedia(box);
        const btns = box.querySelectorAll('.answer');
        if (answers[i] !== null) btns[answers[i]].classList.add('picked');
        box.querySelector('.answers').onclick = (e) => {
          const b = e.target.closest('.answer');
          if (!b || ended) return;
          Sound.click();
          answers[i] = +b.dataset.k;
          btns.forEach((x) => x.classList.remove('picked'));
          b.classList.add('picked');
          paintDots();
          setTimeout(() => {
            if (ended || !api.alive()) return;
            const next = answers.findIndex((a, k) => a === null && k > i);
            const any = answers.findIndex((a) => a === null);
            if (next >= 0) { i = next; show(); } else if (any >= 0) { i = any; show(); } else paintDots();
          }, 350);
        };
        box.querySelector('.fade-in').insertAdjacentHTML('beforeend', `
          <div class="book-nav">
            <button class="btn small secondary" data-n="-1" ${i === 0 ? 'disabled' : ''}>→ הקודמת</button>
            <span class="chip">שאלה ${i + 1} מתוך ${N}</span>
            <button class="btn small secondary" data-n="1" ${i === N - 1 ? 'disabled' : ''}>הבאה ←</button>
          </div>`);
        box.querySelector('.book-nav').onclick = (e) => {
          const b = e.target.closest('[data-n]');
          if (!b || b.disabled) return;
          Sound.click();
          i += +b.dataset.n;
          show();
        };
        paintDots();
      };

      $('#xDots').onclick = (e) => {
        const b = e.target.closest('[data-x]');
        if (!b || ended) return;
        Sound.click();
        i = +b.dataset.x;
        show();
      };

      const finish = (timeUp) => {
        if (ended) return;
        ended = true;
        clearInterval(timer);
        let right = 0;
        const wrong = [];
        items.forEach((item, k) => {
          const ok = answers[k] !== null && item.order[answers[k]] === item.a;
          if (ok) right++;
          else wrong.push({ item, k });
          Mistakes.record(item.id, ok);
        });
        const mistakes = N - right;
        stage.innerHTML = `
          <div class="exam-result fade-in ${right >= PASS ? 'pass' : 'fail'}">
            <div class="big-emoji">${right >= PASS ? '🎉🚗' : '🚧'}</div>
            <h2>${right >= PASS ? 'עברתם את המבחן!' : 'הפעם לא עברתם'}</h2>
            <p class="score-line"><b>${right}</b> / ${N} תשובות נכונות ${timeUp ? '· ⏰ נגמר הזמן' : ''}</p>
          </div>
          ${wrong.length ? `<h3 class="review-title">📋 הטעויות שלכם (${wrong.length})</h3>` : '<p class="center">אין אף טעות. מושלם! 🏆</p>'}
          <div class="review-list">
            ${wrong.map(({ item, k }) => `
              <div class="review-item">
                <div class="q-meta"><span>שאלה ${k + 1}</span><span class="q-id">מאגר <span class="ltr">${item.id}</span></span></div>
                ${item.img ? `<div class="q-pic small"><img src="${item.img}" alt="" data-zoom></div>` : ''}
                <div class="review-q">${U.esc(item.q)}</div>
                <div class="ex-mine">✋ עניתם: ${answers[k] === null ? '<i>לא עניתם</i>' : DQ.optionText(item.o[item.order[answers[k]]])}</div>
                ${DQ.explainHtml(item, false).replace('<div class="ex-title">❌ לא הפעם</div>', '')}
              </div>`).join('')}
          </div>`;
        DQ.wireMedia(stage);
        const msg = `${right} תשובות נכונות מתוך ${N}.`;
        const extra = wrong.length ? '<div class="row"><button class="btn secondary" data-m="close">📋 לראות את הטעויות</button></div>' : '';
        if (right >= PASS) api.win(mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1, msg, extra);
        else api.fail(`${msg} כדי לעבור צריך לפחות ${PASS}. כל הטעויות נשמרו במחברת הטעויות 📒`, extra);
      };

      const timer = setInterval(() => {
        if (!api.alive()) { clearInterval(timer); return; }
        const left = (endAt - Date.now()) / 1000;
        const c = $('#xClock');
        if (c) {
          c.textContent = '⏱️ ' + U.mmss(left);
          c.classList.toggle('low', left < 300);
        }
        if (left <= 0) finish(true);
      }, 500);

      $('#xEnd').onclick = () => {
        Sound.click();
        const open = answers.filter((a) => a === null).length;
        if (open && !confirm(`נשארו ${open} שאלות בלי תשובה. להגיש בכל זאת?`)) return;
        finish(false);
      };

      show();
      return () => clearInterval(timer);
    },
  });
})();
