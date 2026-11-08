'use strict';

// Chapter by chapter: every level is one chapter of the syllabus.
(() => {
  const PER_ROUND = 10;
  const chs = BANK.chapters;

  Games.register({
    id: 'chapters',
    cat: 'quiz',
    icon: '🛣️',
    title: 'פרק אחר פרק',
    desc: `${chs.length} פרקים של תכנית הלימודים. בכל סבב ${PER_ROUND} שאלות מהפרק.`,
    long: `<b>כל שלב הוא פרק</b> בתכנית החינוך התעבורתי, ואפשר לבחור כל פרק בלי לפתוח את הקודם. בכל סבב יש ${PER_ROUND} שאלות אקראיות מהמאגר הרשמי. אחרי כל תשובה רואים את התשובה הנכונה והסבר קצר 💡`,
    levels: chs.length,
    free: true,
    levelNames: chs.map((c) => c.name),
    levelIcons: chs.map((c) => c.n),
    play(stage, lvl, api) {
      const ch = chs[lvl];
      const pool = Bank.inChapter(ch.n);
      DQ.play(stage, api, Bank.sample(pool, Math.min(PER_ROUND, pool.length)), {
        hint: `<b>פרק ${ch.n}: ${ch.name}</b> – בפרק הזה יש ${pool.length} שאלות במאגר. כל סבב מגריל שאלות אחרות 🎲`,
      });
    },
  });
})();
