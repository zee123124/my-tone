/* =====================================================================
   data.js — تحميل القوافي/الإيقاعات + مولّد المراحل + التحدي اليومي
   ===================================================================== */
window.TG = window.TG || {};

TG.Data = {
    async load() {
        const [beatsRes, rhymesRes] = await Promise.all([
            fetch('data/beats.json', { cache: 'no-cache' }),
            fetch('data/rhymes.json', { cache: 'no-cache' }),
        ]);
        if (!beatsRes.ok || !rhymesRes.ok) throw new Error('تعذّر تحميل ملفات البيانات');
        const beatsJson = await beatsRes.json();
        const rhymesJson = await rhymesRes.json();

        this.beats = beatsJson.beats;
        this.groups = rhymesJson.groups;
        this.words = rhymesJson.words;

        this.wordsByGroup = {};
        for (const g of this.groups) this.wordsByGroup[g.id] = [];
        for (const w of this.words) {
            if (this.wordsByGroup[w.group]) this.wordsByGroup[w.group].push(w);
        }

        return { beats: this.beats, groups: this.groups, words: this.words };
    },

    rng(seed) {
        let a = (seed >>> 0) || 1;
        return function () {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    },

    shuffle(list, rand) {
        const arr = list.slice();
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    },

    /* 100 مرحلة: تدرّج في السرعة وضيق النوافذ كل 10 مراحل */
    generateLevels(count) {
        const total = count || TG.CONFIG.levelCount;
        const levels = [];
        for (let i = 0; i < total; i++) {
            const band = Math.floor(i / 10);                 // 0..9
            const beat = this.beats[(i * 2 + band) % this.beats.length];
            const group = this.groups[i % this.groups.length];
            const bpm = Math.min(148, beat.bpm + band * 2);
            const windowScale = Math.max(0.6, 1 - band * 0.035);
            levels.push({
                id: i + 1,
                name: 'مرحلة ' + (i + 1),
                beatId: beat.id,
                groupId: group.id,
                bpm,
                difficulty: Math.min(5, 1 + Math.floor(i / 20)),
                windowScale: Number(windowScale.toFixed(3)),
                targets: 4,
                bars: 8,
                starsRequired: i < 11 ? 0 : 1,
            });
        }
        return levels;
    },

    daily(beats, groups, dateKey) {
        const seed = TG.hashString((dateKey || TG.dayKey()) + ':' + TG.CONFIG.dailySeedBase);
        const rand = this.rng(seed);
        const beat = beats[Math.floor(rand() * beats.length) % beats.length];
        const group = groups[Math.floor(rand() * groups.length) % groups.length];
        return {
            id: 'daily-' + (dateKey || TG.dayKey()),
            name: 'التحدي اليومي',
            beatId: beat.id,
            groupId: group.id,
            bpm: beat.bpm,
            difficulty: 3,
            windowScale: 0.9,
            targets: 4,
            bars: 8,
            seed,
            isDaily: true,
        };
    },

    beatById(id) {
        return this.beats.find((b) => b.id === id) || this.beats[0];
    },

    groupById(id) {
        return this.groups.find((g) => g.id === id) || this.groups[0];
    },

    poolForGroup(groupId) {
        return (this.wordsByGroup[groupId] || this.words).slice();
    },

    /* يبني كائن إعداد جولة كامل من مرحلة أو نمط */
    buildRoundConfig(opts) {
        const cssMode = opts.mode || 'level';
        const modeOptions = TG.MODE_OPTIONS[cssMode] || {};
        let beat;
        let group;
        let bpm;
        let windowScale;
        let levelId = null;
        let label = opts.label || '';
        let seed = opts.seed;

        if (opts.level) {
            const lv = opts.level;
            beat = this.beatById(lv.beatId);
            group = this.groupById(lv.groupId);
            bpm = lv.bpm;
            windowScale = lv.windowScale;
            levelId = lv.id;
            label = lv.name + ' · ' + group.name;
            seed = seed || TG.CONFIG.dailySeedBase + lv.id;
        } else {
            const dateKey = TG.dayKey();
            if (cssMode === 'daily') {
                const d = this.daily(this.beats, this.groups, dateKey);
                beat = this.beatById(d.beatId);
                group = this.groupById(d.groupId);
                bpm = d.bpm;
                windowScale = d.windowScale;
                label = 'التحدي اليومي · ' + group.name;
                seed = d.seed;
            } else {
                const rand = this.rng(TG.hashString(dateKey + ':' + cssMode));
                beat = opts.beatId ? this.beatById(opts.beatId) : this.beats[Math.floor(rand() * this.beats.length)];
                group = this.groups[Math.floor(rand() * this.groups.length)];
                bpm = beat.bpm;
                windowScale = 1;
                label = (TG.MODES.find((m) => m.id === cssMode) || {}).name || 'لعب';
                seed = TG.hashString(cssMode + ':' + Date.now());
            }
        }

        if (modeOptions.bpmScale) bpm = Math.round(bpm * modeOptions.bpmScale);
        if (modeOptions.windowScale) windowScale = windowScale * modeOptions.windowScale;

        // صعوبة الأنماط الحرة (المراحل والتحدي اليومي لها صعوبتها الخاصة)
        const diff = opts.difficulty || 'normal';
        if (cssMode !== 'level' && cssMode !== 'daily') {
            if (diff === 'beginner') {
                windowScale *= 1.4;
                bpm = Math.round(bpm * 0.95);
            } else if (diff === 'pro') {
                windowScale *= 0.75;
                bpm = Math.round(bpm * 1.08);
            }
        }

        return {
            mode: cssMode,
            levelId,
            label,
            beat,
            group,
            bpm,
            windowScale: Number(windowScale.toFixed(3)),
            pool: this.poolForGroup(group.id),
            bars: opts.bars || 8,
            targets: 4,
            scoring: opts.scoring !== undefined ? opts.scoring : modeOptions.scoring !== false,
            seed,
        };
    },
};
