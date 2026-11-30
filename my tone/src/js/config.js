/* =====================================================================
   config.js — الثوابت والأنماط والرتب والإنجازات
   ===================================================================== */
window.TG = window.TG || {};

TG.CONFIG = {
    beatsPerBar: 4,
    barsPerRound: 8,
    targetBars: [2, 4, 6, 8],     // الكلمة تُستهدف في أول هذه الأبيات
    telegraphBeats: 2,            // تظهر الكلمة قبل اللحظة المستهدفة ببيتين
    windows: { perfect: 0.050, good: 0.120 },
    defaultBpm: 96,
    micPollMs: 40,
    storageKey: 'tone_game_v1',
    levelCount: 100,
    dailySeedBase: 20260101,
};

TG.MODES = [
    { id: 'free',      name: 'الوضع الحر',        icon: '♾️', desc: 'تدرّب بلا ضغط وبلا نهاية. الإيقاع لا يتوقف حتى توقف أنت.' },
    { id: 'challenge', name: 'تحدي 60 ثانية',     icon: '⏱️', desc: 'اجمع أعلى نتيجة في دقيقة واحدة فقط.' },
    { id: 'survival',  name: 'البقاء',            icon: '🔥', desc: 'ثلاثة أخطاء = النهاية. السرعة تتصاعد جولة بعد جولة.' },
    { id: 'practice',  name: 'التدريب',           icon: '🎯', desc: 'سرعة أبطأ ونوافذ أوسع وبلا نقاط — للتعلم فقط.' },
    { id: 'daily',     name: 'التحدي اليومي',     icon: '📅', desc: 'نفس الكلمات والإيقاع لكل اللاعبين اليوم.' },
];

TG.MODE_OPTIONS = {
    free:      { scoring: true,  chained: true  },
    challenge: { scoring: true,  timeLimitMs: 60000 },
    survival:  { scoring: true,  maxMisses: 3 },
    practice:  { scoring: false, bpmScale: 0.8, windowScale: 1.8 },
    daily:     { scoring: true },
};

TG.RANKS = [
    { id: 'bronze',   name: 'برونزي',  icon: '🥉', minXp: 0 },
    { id: 'silver',   name: 'فضي',     icon: '🥈', minXp: 500 },
    { id: 'gold',     name: 'ذهبي',    icon: '🥇', minXp: 1500 },
    { id: 'platinum', name: 'بلاتيني', icon: '💠', minXp: 3500 },
    { id: 'diamond',  name: 'ماسي',    icon: '💎', minXp: 7000 },
    { id: 'legend',   name: 'أسطورة',  icon: '👑', minXp: 12000 },
];

TG.ACHIEVEMENTS = [
    { id: 'first_round',   name: 'البداية',          desc: 'أكمل أول جولة',                    check: (s) => s.rounds >= 1 },
    { id: 'rounds_10',     name: 'متمرّس',           desc: 'أكمل 10 جولات',                    check: (s) => s.rounds >= 10 },
    { id: 'rounds_100',    name: 'مدمن الإيقاع',     desc: 'أكمل 100 جولة',                    check: (s) => s.rounds >= 100 },
    { id: 'perfect_10',    name: 'عشرة كاملة',       desc: '10 نطقات ممتازة',                  check: (s) => s.perfects >= 10 },
    { id: 'perfect_50',    name: 'دقيق',             desc: '50 نطقة ممتازة',                   check: (s) => s.perfects >= 50 },
    { id: 'combo_10',      name: 'سلسلة',            desc: 'كومبو ×10',                        check: (s) => s.bestCombo >= 10 },
    { id: 'combo_25',      name: 'شعلة',             desc: 'كومبو ×25',                        check: (s) => s.bestCombo >= 25 },
    { id: 'combo_50',      name: 'إعصار',            desc: 'كومبو ×50',                        check: (s) => s.bestCombo >= 50 },
    { id: 'score_1000',    name: 'ألف',              desc: '1000 نقطة في جولة واحدة',          check: (s) => s.bestScore >= 1000 },
    { id: 'levels_10',     name: 'مستكشف',           desc: 'أكمل 10 مراحل',                    check: (s) => s.levelsCompleted >= 10 },
    { id: 'levels_50',     name: 'نصف الطريق',       desc: 'أكمل 50 مرحلة',                    check: (s) => s.levelsCompleted >= 50 },
    { id: 'levels_100',    name: 'الفاتح',           desc: 'أكمل 100 مرحلة',                   check: (s) => s.levelsCompleted >= 100 },
    { id: 'stars_30',      name: 'نجم',              desc: 'اجمع 30 نجمة',                     check: (s) => s.totalStars >= 30 },
    { id: 'stars_100',     name: 'سماء النجوم',      desc: 'اجمع 100 نجمة',                    check: (s) => s.totalStars >= 100 },
    { id: 'daily_1',       name: 'اليومي',           desc: 'أكمل أول تحدي يومي',               check: (s) => s.dailyDone >= 1 },
    { id: 'daily_7',       name: 'أسبوع كامل',       desc: '7 تحديات يومية متتالية',           check: (s) => s.dailyStreak >= 7 },
    { id: 'streak_3',      name: 'مواظب',            desc: '3 أيام لعب متتالية',               check: (s) => s.dayStreak >= 3 },
    { id: 'streak_7',      name: 'أسبوع من الإيقاع', desc: '7 أيام لعب متتالية',               check: (s) => s.dayStreak >= 7 },
    { id: 'challenge_500', name: 'عدّاء',            desc: '500 نقطة في وضع التحدي',           check: (s) => s.challengeBest >= 500 },
    { id: 'survival_10',   name: 'صامد',             desc: '10 أهداف في وضع البقاء',           check: (s) => s.survivalBest >= 10 },
    { id: 'mic_on',        name: 'صوتك مسموع',       desc: 'سجّل نطقة بالميكروفون الحقيقي',     check: (s) => s.micHits >= 1 },
    { id: 'free_20',       name: 'حر',               desc: '20 جولة في الوضع الحر',            check: (s) => s.freeRounds >= 20 },
];

/* ---------- أدوات مساعدة عامة ---------- */

TG.levelFromXp = (xp) => Math.min(50, Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1);
TG.xpForLevel = (level) => Math.pow(Math.max(1, level) - 1, 2) * 100;

TG.rankForXp = (xp) => {
    let rank = TG.RANKS[0];
    for (const r of TG.RANKS) if (xp >= r.minXp) rank = r;
    return rank;
};

TG.nextRank = (xp) => TG.RANKS.find((r) => r.minXp > xp) || null;

TG.comboMultiplier = (combo) => Math.min(3, 1 + Math.floor(combo / 5) * 0.5);

TG.gainToDbSafe = (v) => {
    if (typeof Tone !== 'undefined' && Tone.gainToDb) return Tone.gainToDb(Math.max(0.001, v));
    return 20 * Math.log10(Math.max(0.001, v));
};

TG.judgeDelta = (delta, perfect, good) => {
    if (delta === null || !isFinite(delta)) return 'miss';
    const abs = Math.abs(delta);
    if (abs <= perfect) return 'perfect';
    if (abs <= good) return 'good';
    return 'bad';
};

TG.dayKey = (d = new Date()) => {
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
};

TG.yesterdayKey = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return TG.dayKey(d);
};

TG.hashString = (str) => {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
};

TG.escapeHtml = (str) => String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
