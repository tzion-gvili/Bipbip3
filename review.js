'use strict';

// Mistakes notebook: practise the questions you got wrong anywhere in the app.
(() => {
  const PER_ROUND = 10;

  Games.register({
    id: 'review',
    cat: 'learn',
    icon: '📒',
    title: 'מחברת הטעויות',
    desc: 'כל שאלה שטעיתם בה מחכה כאן לתרגול חוזר.',
    long: 'כל שאלה שטעיתם בה, בכל משחק, נכנסת למחברת. <b>שתי תשובות נכונות ברצף</b> מוציאות אותה מהמחברת. ככה לומדים בדיוק את מה שעוד לא יושב טוב 💪',
    levels: 1,
    direct: true,
    badge: () => (Mistakes.count() ? `${Mistakes.count()}` : ''),
    play(stage, lvl, api) {
      const ids = Mistakes.ids().filter((id) => Bank.get(id));
      if (!ids.length) {
        api.hint('המחברת ריקה 🎉');
        stage.innerHTML = `
          <div class="empty-state fade-in">
            <div class="big-emoji">📒✨</div>
            <h2>אין טעויות במחברת!</h2>
            <p>שחקו ב"פרק אחר פרק" או במבחן. כל שאלה שתטעו בה תגיע לכאן לתרגול.</p>
            <div class="row mt"><button class="btn" data-act="hub">לתפריט 🎮</button></div>
          </div>`;
        return;
      }
      const qs = Bank.sample(ids.map((id) => Bank.get(id)), Math.min(PER_ROUND, ids.length));
      DQ.play(stage, api, qs, {
        hint: `במחברת יש <b>${ids.length}</b> שאלות. הנה ${qs.length} מהן. ענו נכון פעמיים על שאלה והיא יוצאת מהמחברת ✅`,
        winMsg: 'תרגול הטעויות הסתיים.',
      });
    },
  });
})();
