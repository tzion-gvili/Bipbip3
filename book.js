'use strict';

// Question book: go through a whole chapter, guess, then reveal the answer and the explanation.
(() => {
  const chs = BANK.chapters;

  Games.register({
    id: 'book',
    cat: 'learn',
    icon: '📖',
    title: 'ספר השאלות',
    desc: 'עוברים על כל השאלות בפרק, לפי הסדר, עם תשובות והסברים.',
    long: 'כאן <b>לומדים בלי לחץ</b>. בחרו פרק, נסו לענות לבד, ואז קראו את התשובה הנכונה ואת ההסבר. אפשר לדפדף קדימה ואחורה. מי שמגיע לסוף הפרק מקבל כוכב ⭐',
    levels: chs.length,
    free: true,
    levelNames: chs.map((c) => c.name),
    levelIcons: chs.map((c) => c.n),
    play(stage, lvl, api) {
      const ch = chs[lvl];
      const items = Bank.inChapter(ch.n).map((q) => DQ.prepare(q, false));
      let i = 0;
      api.hint(`<b>פרק ${ch.n}: ${ch.name}</b> – ${items.length} שאלות. נסו לענות, ואז קראו את ההסבר 📖`);

      const show = () => {
        api.rounds(i, items.length);
        const item = items[i];
        const last = i + 1 >= items.length;
        DQ.ask(stage, item, api, {
          nextLabel: last ? 'סיימתי את הפרק 🏁' : 'לשאלה הבאה ◀',
          onNext: () => {
            if (last) { api.rounds(items.length, items.length); api.win(1, `קראתם את כל ${items.length} השאלות בפרק "${ch.name}". עכשיו נסו את הפרק ב"פרק אחר פרק" 🛣️`); return; }
            i++;
            show();
          },
        });
        const nav = document.createElement('div');
        nav.className = 'book-nav';
        nav.innerHTML = `
          <button class="btn small secondary" data-b="prev" ${i === 0 ? 'disabled' : ''}>→ הקודמת</button>
          <button class="btn small secondary" data-b="reveal">👀 הראו לי את התשובה</button>
          <button class="btn small secondary" data-b="skip" ${last ? 'disabled' : ''}>הבאה ←</button>`;
        stage.firstElementChild.appendChild(nav);
        nav.onclick = (e) => {
          const b = e.target.closest('[data-b]');
          if (!b || b.disabled) return;
          Sound.click();
          if (b.dataset.b === 'prev') { i--; show(); }
          else if (b.dataset.b === 'skip') { i++; show(); }
          else {
            // reveal without counting a mistake
            stage.querySelectorAll('.answer').forEach((x, k) => {
              x.disabled = true;
              if (item.order[k] === item.a) x.classList.add('right');
            });
            const ex = stage.querySelector('#qExplain');
            ex.innerHTML = `${DQ.explainHtml(item, true).replace('✅ נכון!', '👀 זו התשובה הנכונה')}
              <div class="row mt"><button class="btn" id="qNext">${last ? 'סיימתי את הפרק 🏁' : 'לשאלה הבאה ◀'}</button></div>`;
            ex.querySelector('#qNext').onclick = () => {
              Sound.click();
              if (last) { api.rounds(items.length, items.length); api.win(1, `קראתם את כל ${items.length} השאלות בפרק "${ch.name}".`); return; }
              i++;
              show();
            };
            b.disabled = true;
          }
        };
      };
      show();
    },
  });
})();
