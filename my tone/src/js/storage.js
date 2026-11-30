/* =====================================================================
   storage.js — الحفظ المحلي (الإعدادات، التقدم، الجلسات، الإنجازات)
   ===================================================================== */
window.TG = window.TG || {};

TG.Storage = class Storage {
    constructor() {
        this.data = this._load();
    }

    _defaults() {
        return {
            version: 1,
            settings: {
                latencyMs: 0,
                volume: 0.8,
                theme: 'dark',
                micEnabled: true,
                micThreshold: 0.02,
                devMode: false,
                selectedBeatId: 'boom-bap-96',
                difficulty: 'normal',
            },
            progress: {
                xp: 0,
                bestScore: 0,
                bestCombo: 0,
                levels: {},
                achievements: [],
                sessions: [],
                stats: {
                    rounds: 0,
                    perfects: 0,
                    goods: 0,
                    misses: 0,
                    micHits: 0,
                    freeRounds: 0,
                    challengeBest: 0,
                    survivalBest: 0,
                    dailyDone: 0,
                    dailyStreak: 0,
                    dayStreak: 0,
                    lastDaily: null,
                    lastPlayDate: null,
                },
            },
        };
    }

    _load() {
        try {
            const raw = localStorage.getItem(TG.CONFIG.storageKey);
            if (!raw) return this._defaults();
            return this._merge(this._defaults(), JSON.parse(raw));
        } catch (e) {
            return this._defaults();
        }
    }

    _merge(base, extra) {
        if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
        if (base && typeof base === 'object') {
            const out = Object.assign({}, base);
            if (extra && typeof extra === 'object') {
                for (const key of Object.keys(extra)) {
                    out[key] = this._merge(base[key], extra[key]);
                }
            }
            return out;
        }
        return extra === undefined ? base : extra;
    }

    save() {
        try {
            localStorage.setItem(TG.CONFIG.storageKey, JSON.stringify(this.data));
        } catch (e) {
            /* التخزين ممتلئ أو محجوب — نتجاهل بهدوء */
        }
    }

    get settings() { return this.data.settings; }
    get progress() { return this.data.progress; }

    setSetting(key, value) {
        this.data.settings[key] = value;
        this.save();
    }

    reset() {
        this.data = this._defaults();
        this.save();
    }

    levelStars(id) {
        const rec = this.data.progress.levels[id];
        return rec ? rec.stars || 0 : 0;
    }

    isLevelUnlocked(id) {
        if (id === 1) return true;
        return this.levelStars(id - 1) > 0;
    }

    snapshot() {
        const p = this.data.progress;
        const s = p.stats;
        const levels = Object.values(p.levels);
        return {
            rounds: s.rounds,
            perfects: s.perfects,
            goods: s.goods,
            misses: s.misses,
            micHits: s.micHits,
            freeRounds: s.freeRounds,
            challengeBest: s.challengeBest,
            survivalBest: s.survivalBest,
            dailyDone: s.dailyDone,
            dailyStreak: s.dailyStreak,
            dayStreak: s.dayStreak,
            bestCombo: p.bestCombo,
            bestScore: p.bestScore,
            levelsCompleted: levels.filter((l) => (l.stars || 0) > 0).length,
            totalStars: levels.reduce((sum, l) => sum + (l.stars || 0), 0),
        };
    }

    recordRound(r) {
        const p = this.data.progress;
        const s = p.stats;

        s.rounds += 1;
        s.perfects += r.perfects || 0;
        s.goods += r.goods || 0;
        s.misses += r.misses || 0;
        s.micHits += r.micHits || 0;
        if (r.mode === 'free') s.freeRounds += 1;
        if (r.mode === 'challenge') s.challengeBest = Math.max(s.challengeBest, r.score || 0);
        if (r.mode === 'survival') s.survivalBest = Math.max(s.survivalBest, r.score || 0);

        p.xp += r.xp || 0;
        p.bestScore = Math.max(p.bestScore, r.score || 0);
        p.bestCombo = Math.max(p.bestCombo, r.combo || 0);

        if (r.levelId) {
            const prev = p.levels[r.levelId] || { stars: 0, bestScore: 0, bestAccuracy: 0 };
            p.levels[r.levelId] = {
                stars: Math.max(prev.stars || 0, r.stars || 0),
                bestScore: Math.max(prev.bestScore || 0, r.score || 0),
                bestAccuracy: Math.max(prev.bestAccuracy || 0, Math.round((r.accuracy || 0) * 100)),
            };
        }

        this._touchDayStreak();
        this._addSession(r);
        this.save();
        return this.checkAchievements();
    }

    recordDaily() {
        const s = this.data.progress.stats;
        const today = TG.dayKey();
        if (s.lastDaily === today) return;
        s.dailyStreak = s.lastDaily === TG.yesterdayKey() ? (s.dailyStreak || 0) + 1 : 1;
        s.lastDaily = today;
        s.dailyDone = (s.dailyDone || 0) + 1;
        this.save();
    }

    _touchDayStreak() {
        const s = this.data.progress.stats;
        const today = TG.dayKey();
        if (s.lastPlayDate === today) return;
        s.dayStreak = s.lastPlayDate === TG.yesterdayKey() ? (s.dayStreak || 0) + 1 : 1;
        s.lastPlayDate = today;
    }

    _addSession(r) {
        const p = this.data.progress;
        p.sessions.unshift({
            date: Date.now(),
            mode: r.mode,
            label: r.label || r.mode,
            score: r.score || 0,
            accuracy: Math.round((r.accuracy || 0) * 100),
            combo: r.combo || 0,
            levelId: r.levelId || null,
        });
        p.sessions = p.sessions.slice(0, 10);
    }

    checkAchievements() {
        const st = this.snapshot();
        const unlocked = new Set(this.data.progress.achievements);
        const newly = [];
        for (const a of TG.ACHIEVEMENTS) {
            if (!unlocked.has(a.id) && a.check(st)) {
                unlocked.add(a.id);
                newly.push(a);
            }
        }
        if (newly.length) {
            this.data.progress.achievements = Array.from(unlocked);
            this.save();
        }
        return newly;
    }

    xpProgress() {
        const xp = this.data.progress.xp;
        const level = TG.levelFromXp(xp);
        const cur = TG.xpForLevel(level);
        const next = level >= 50 ? cur : TG.xpForLevel(level + 1);
        const span = Math.max(1, next - cur);
        return {
            xp,
            level,
            rank: TG.rankForXp(xp),
            nextRank: TG.nextRank(xp),
            inLevel: xp - cur,
            span,
            percent: level >= 50 ? 100 : Math.min(100, Math.round(((xp - cur) / span) * 100)),
        };
    }
};
