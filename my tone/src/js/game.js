/* =====================================================================
   game.js — محرك الجولة: الجدولة، الكلمات، التقييم، الأنماط
   ---------------------------------------------------------------------
   - Tone.Transport هي الساعة الوحيدة، وTone.Draw يحدّث الواجهة.
   - التقييم يعتمد على «متى بدأ الكلام» لا على «ماذا قيل».
   - يقيس زمن بداية الكلام على ساعة الصوت نفسها (delta = 0).
   ===================================================================== */
window.TG = window.TG || {};

TG.Game = class Game {
    constructor(opts) {
        this.audio = opts.audio;
        this.ui = opts.ui;
        this.storage = opts.storage;
        this.onFinish = opts.onFinish || function () {};

        this.running = false;
        this.paused = false;
        this.playingRound = false;

        this.session = null;
        this.cfg = null;
        this.targets = [];
        this.activeTarget = null;
        this.judged = new Set();

        this.spb = 0.625;
        this.wp = TG.CONFIG.windows.perfect;
        this.wg = TG.CONFIG.windows.good;
        this.beatCounter = 0;
        this.roundDuration = 0;
        this.t0 = 0;

        this.raf = null;
        this.chainTimer = null;
        this.micEnabled = false;
        this.micArmed = true;
        this.pausedTotal = 0;
        this.pausedAt = 0;
    }

    /* ---------- بدء جلسة (قد تحتوي عدة جولات) ---------- */

    async startSession(cfg) {
        this.abortTimer();
        this.running = true;
        this.paused = false;
        this.pausedTotal = 0;
        this.cfg = cfg;

        this.session = {
            mode: cfg.mode,
            label: cfg.label,
            levelId: cfg.levelId || null,
            scoring: cfg.scoring !== false,
            score: 0,
            combo: 0,
            bestCombo: 0,
            perfects: 0,
            goods: 0,
            misses: 0,
            judged: 0,
            micHits: 0,
            manualHits: 0,
            deltas: [],
            rounds: 0,
            bpm: cfg.bpm,
            windowScale: cfg.windowScale || 1,
            startPerf: performance.now(),
        };

        this.ui.setMicButton(false);
        this.ui.showPause(false);
        this.ui.setStatus('جارٍ تجهيز الصوت…');
        this.ui.setMicStatus(this.storage.settings.micEnabled ? 'جارٍ تجهيز الميكروفون…' : 'الميكروفون متوقف — استخدم المسافة أو زر النطق');
        this.ui.resetProgress();
        this.ui.resetWord();

        if (this.storage.settings.micEnabled) {
            await this.setMic(true);
        } else {
            this.ui.setMicStatus('الميكروفون متوقف — استخدم المسافة أو زر النطق');
        }

        if (!this.running) return;
        await this.startRound();
    }

    /* ---------- جولة واحدة ---------- */

    async startRound() {
        if (!this.running) return;
        const s = this.session;
        const cfg = this.cfg;

        try {
            await this.audio.unlock();
        } catch (e) {
            this.ui.setStatus('تعذّر تشغيل الصوت — اضغط في الصفحة أولًا');
            return;
        }

        this.spb = 60 / s.bpm;
        this.wp = TG.CONFIG.windows.perfect * s.windowScale;
        this.wg = TG.CONFIG.windows.good * s.windowScale;

        const rand = TG.Data.rng((cfg.seed || 1) + s.rounds * 7919);
        const shuffled = TG.Data.shuffle(cfg.pool, rand);
        const words = [];
        for (let i = 0; i < 4; i++) {
            const w = shuffled[i % shuffled.length];
            words.push(w ? w.word : 'قافية');
        }

        this.targets = TG.CONFIG.targetBars.map((bar, i) => ({
            beatIndex: (bar - 1) * TG.CONFIG.beatsPerBar,
            word: words[i],
            judgment: null,
            delta: null,
        }));
        this.judged = new Set();
        this.activeTarget = null;
        this.beatCounter = 0;
        this.lastBeatUi = -1;
        this.roundCompleted = false;
        this.playingRound = true;
        this.micArmed = true;
        this.roundDuration = this.spb * TG.CONFIG.beatsPerBar * (cfg.bars || TG.CONFIG.barsPerRound);

        this.t0 = this.audio.startRound(cfg.beat, s.bpm);
        s.rounds += 1;

        this.ui.beginRound({
            mode: s.mode,
            label: s.label,
            scoring: s.scoring,
            round: s.rounds,
        });
        this.ui.setStatus('قيد التشغيل… استمع وانطق في اللحظة المناسبة');
        this.ui.setHint('الكلمة تظهر قبل لحظتها ببيتين — انطق عند وصول النبضة.');
        this.ui.updateHUD(this.hud());
        this.ui.setProgress(0);
        this.ui.setTimer((TG.MODE_OPTIONS.challenge.timeLimitMs - this.elapsed()) / 1000);
        this.updateMicUI();
        this.startLoop();
    }

    nextTargetText() {
        const now = this.audio.transport.seconds;
        const next = this.targets.find((tg) => !this.judged.has(tg.beatIndex) && tg.beatIndex * this.spb >= now - this.wg);
        if (!next) return '—';
        const ms = (next.beatIndex * this.spb - now) * 1000;
        return next.word + ' بعد ' + (ms > 0 ? Math.round(ms) + 'ms' : 'الآن');
    }

    /* ---------- تحديث الواجهة من ساعة الإيقاع كل إطار ---------- */

    updateRoundUI(t) {
        const totalBars = this.cfg.bars || TG.CONFIG.barsPerRound;

        const beatIndex = Math.floor(t / this.spb + 1e-4);
        if (beatIndex !== this.lastBeatUi) {
            this.lastBeatUi = beatIndex;
            const inBar = beatIndex % TG.CONFIG.beatsPerBar;
            const bar = Math.floor(beatIndex / TG.CONFIG.beatsPerBar) + 1;
            this.ui.setBeat(inBar, Math.min(bar, totalBars), totalBars);
            this.ui.setProgress((t / this.roundDuration) * 100);
            if (this.storage.settings.devMode) {
                this.ui.setDebug(
                    't=' + t.toFixed(2) + 's · window=±' + Math.round(this.wp * 1000) +
                    'ms · الهدف القادم: ' + this.nextTargetText()
                );
            }
        }

        // الكلمة التي يجب أن تكون معروضة الآن
        const lead = TG.CONFIG.telegraphBeats * this.spb;
        let current = null;
        for (const tg of this.targets) {
            const targetAt = tg.beatIndex * this.spb;
            if (!this.judged.has(tg.beatIndex) && t >= targetAt - lead && t < targetAt + this.spb) {
                current = tg;
                break;
            }
        }

        if (current && this.activeTarget !== current) {
            this.activeTarget = current;
            this.ui.showWord(current.word);
            this.ui.setHint('انطق الآن! عند وصول النبضة.');
        }

        // انتهت نافذة الكلمة دون نطق → فائت
        if (this.activeTarget && this.activeTarget !== current) {
            const tg = this.activeTarget;
            this.activeTarget = null;
            if (!this.judged.has(tg.beatIndex)) {
                this.judge(tg, null, 'miss', null);
            }
            this.ui.hideWord();
        }
    }

    /* ---------- النطق والتقييم ---------- */

    registerHit(source) {
        if (!this.running || this.paused || !this.playingRound) return false;
        const tg = this.activeTarget;
        if (!tg || this.judged.has(tg.beatIndex)) return false;

        const now = Tone.getContext().currentTime;
        const targetTime = this.t0 + tg.beatIndex * this.spb;
        const delta = (now - targetTime) - (this.storage.settings.latencyMs || 0) / 1000;
        this.judge(tg, delta, source, now);
        return true;
    }

    judge(tg, delta, source, when) {
        if (!this.running || !this.playingRound) return;
        if (this.judged.has(tg.beatIndex)) return;
        this.judged.add(tg.beatIndex);

        const s = this.session;
        const verdict = TG.judgeDelta(delta, this.wp, this.wg);
        const abs = delta === null ? null : Math.abs(delta);
        let points = 0;

        if (verdict === 'perfect' || verdict === 'good') {
            s.combo += 1;
            s.bestCombo = Math.max(s.bestCombo, s.combo);
            if (verdict === 'perfect') s.perfects += 1;
            else s.goods += 1;
            const base = verdict === 'perfect' ? 100 : 50;
            points = s.scoring ? Math.round(base * TG.comboMultiplier(s.combo)) : 0;
            s.score += points;
            if (abs !== null) s.deltas.push(abs);
            if (source === 'mic') s.micHits += 1;
            if (source === 'manual' || source === 'keyboard') s.manualHits += 1;
        } else {
            s.combo = 0;
            s.misses += 1;
        }
        s.judged += 1;

        tg.judgment = verdict;
        tg.delta = delta;

        const wordEl = this.ui.el('word');
        wordEl.classList.remove('perfect', 'good', 'miss', 'bad');
        wordEl.classList.add(verdict === 'perfect' ? 'perfect' : verdict === 'good' ? 'good' : 'miss');

        this.ui.setFeedback(this.feedbackText(verdict, delta, points), verdict === 'miss' || verdict === 'bad' ? 'bad' : verdict);
        this.ui.updateHUD(this.hud());
        this.audio.sfx(verdict === 'miss' ? 'miss' : verdict);

        if (this.storage.settings.devMode) {
            this.ui.setDebug('حكم: ' + verdict + ' · delta=' + (delta === null ? '—' : Math.round(delta * 1000) + 'ms'));
        }

        if (s.mode === 'survival' && s.misses >= TG.MODE_OPTIONS.survival.maxMisses) {
            this.finish('survival');
        }
    }

    feedbackText(verdict, delta, points) {
        const s = this.session;
        if (verdict === 'miss') return 'فائت · لم يُسمع كلام';
        if (verdict === 'bad') {
            const ms = Math.round((delta || 0) * 1000);
            return 'خطأ · ' + Math.abs(ms) + 'ms ' + (ms > 0 ? 'متأخر' : 'مبكر') + ' — أعد المحاولة';
        }
        const ms = Math.round((delta || 0) * 1000);
        const dir = ms === 0 ? 'دقيق' : (ms > 0 ? ms + 'ms متأخر' : Math.abs(ms) + 'ms مبكر');
        const label = verdict === 'perfect' ? 'ممتاز' : 'جيد';
        const mult = TG.comboMultiplier(s.combo);
        const combo = s.combo >= 2 ? ' · كومبو ×' + s.combo + (mult > 1 ? ' (×' + mult + ')' : '') : '';
        const pts = points ? ' · +' + points : '';
        return label + ' · ' + dir + pts + combo;
    }

    hud() {
        const s = this.session;
        const judged = s.judged;
        const accuracy = judged ? Math.round(((s.perfects + s.goods * 0.5) / judged) * 100) : 100;
        return {
            score: s.score,
            combo: s.combo,
            bestCombo: s.bestCombo,
            accuracy,
            multiplier: TG.comboMultiplier(s.combo),
        };
    }

    /* ---------- الحلقة الزمنية (ميكروفون + مؤقت) ---------- */

    elapsed() {
        if (!this.session) return 0;
        const now = performance.now();
        const pause = this.paused ? now - this.pausedAt : 0;
        return now - this.session.startPerf - this.pausedTotal - pause;
    }

    startLoop() {
        this.stopLoop();
        const loop = () => {
            if (!this.running) return;
            this.tick();
            this.raf = requestAnimationFrame(loop);
        };
        this.raf = requestAnimationFrame(loop);
    }

    stopLoop() {
        if (this.raf) {
            cancelAnimationFrame(this.raf);
            this.raf = null;
        }
    }

    tick() {
        if (!this.session) return;

        if (this.micEnabled && !this.paused) {
            const threshold = this.storage.settings.micThreshold || 0.02;
            const level = this.audio.getLevel();
            this.ui.setVU(level, threshold);
            if (level >= threshold) {
                if (this.micArmed && this.playingRound) {
                    this.micArmed = false;
                    this.registerHit('mic');
                }
            } else if (level < threshold * 0.6) {
                this.micArmed = true;
            }
        }

        if (this.session.mode === 'challenge' && !this.paused) {
            const remaining = (TG.MODE_OPTIONS.challenge.timeLimitMs - this.elapsed()) / 1000;
            this.ui.setTimer(remaining);
            if (remaining <= 0) {
                this.finish('time');
                return;
            }
        }

        if (!this.playingRound || this.paused) return;

        const t = this.audio.transport.seconds;
        if (t >= this.roundDuration) {
            this.onRoundComplete();
            return;
        }

        this.updateRoundUI(t);
    }

    /* ---------- نهاية الجولة / الجلسة ---------- */

    onRoundComplete() {
        if (!this.running || !this.playingRound) return;
        this.playingRound = false;
        this.activeTarget = null;
        this.stopLoop();
        this.audio.stopRound();

        const s = this.session;

        // أي هدف لم يُحكم حتى نهاية الجولة يُحسب فائتًا
        for (const tg of this.targets) {
            if (!this.judged.has(tg.beatIndex)) {
                this.judged.add(tg.beatIndex);
                tg.judgment = 'miss';
                s.misses += 1;
                s.judged += 1;
            }
        }
        this.ui.updateHUD(this.hud());

        if (s.mode === 'challenge' && this.elapsed() >= TG.MODE_OPTIONS.challenge.timeLimitMs) {
            return this.finish('time');
        }
        if (s.mode === 'survival' && s.misses >= TG.MODE_OPTIONS.survival.maxMisses) {
            return this.finish('survival');
        }

        const chained = s.mode === 'free' || s.mode === 'challenge' || s.mode === 'survival';
        if (chained) {
            if (s.mode === 'survival') {
                s.bpm = Math.min(160, Math.round(s.bpm * 1.03));
                s.windowScale = Math.max(0.6, Number((s.windowScale * 0.95).toFixed(3)));
            }
            this.ui.setStatus('استعد للجولة التالية…');
            this.ui.setFeedback('', '');
            this.chainTimer = setTimeout(() => {
                if (this.running) this.startRound();
            }, 400);
            return;
        }

        this.finish('complete');
    }

    finish(reason) {
        if (!this.running) return;
        this.running = false;
        this.playingRound = false;
        this.paused = false;
        this.abortTimer();
        this.stopLoop();
        this.audio.stopRound();
        if (this.micEnabled) this.setMic(false);
        this.ui.setPaused(false);

        const s = this.session;
        const judged = s.judged;
        const accuracy = judged ? (s.perfects + s.goods * 0.5) / judged : 0;
        const stars = this.computeStars(accuracy, judged);
        const xp = s.scoring ? (s.perfects * 10 + s.goods * 5 + (judged > 0 ? 20 : 0)) : 0;

        const result = {
            mode: s.mode,
            label: s.label,
            levelId: s.levelId,
            score: s.score,
            combo: s.bestCombo,
            perfects: s.perfects,
            goods: s.goods,
            misses: s.misses,
            judged,
            accuracy,
            stars,
            xp,
            micHits: s.micHits,
            manualHits: s.manualHits,
            rounds: s.rounds,
            scoring: s.scoring,
            reason,
        };

        const totalRounds = this.storage.snapshot().rounds + 1;
        console.info('[لعبة الإيقاع] جولة #' + totalRounds + ' — ' + result.score + ' نقطة، دقة ' +
            Math.round(accuracy * 100) + '% — هل تريد المزيد؟');

        this.onFinish(result);
    }

    computeStars(accuracy, judged) {
        const s = this.session;
        if (s.mode !== 'level' && s.mode !== 'daily') return 0;
        if (!judged) return 0;
        if (accuracy >= 0.9 && s.misses === 0) return 3;
        if (accuracy >= 0.7) return 2;
        return 1;
    }

    /* ---------- الإيقاف المؤقت ---------- */

    pause() {
        if (!this.running || this.paused || !this.playingRound) return;
        this.paused = true;
        this.pausedAt = performance.now();
        this.audio.transport.pause();
        this.ui.setPaused(true);
        this.ui.setStatus('متوقف مؤقتًا');
    }

    resume() {
        if (!this.running || !this.paused) return;
        this.pausedTotal += performance.now() - this.pausedAt;
        this.paused = false;
        this.audio.transport.start();
        this.ui.setPaused(false);
        this.ui.setStatus('قيد التشغيل…');
        this.micArmed = true;
    }

    stop() {
        if (!this.running) return;
        this.finish('stopped');
    }

    /* تخطي الكلمة (وضع المطوّر) دون تقييم */
    skipWord() {
        if (!this.playingRound || !this.activeTarget) return;
        const tg = this.activeTarget;
        this.judged.add(tg.beatIndex);
        tg.judgment = 'skipped';
        this.activeTarget = null;
        this.ui.hideWord();
        this.ui.setFeedback('تخطي (مطوّر) — الكلمة التالية', '');
    }

    /* الخروج للقائمة دون شاشة نتائج */
    abandon() {
        this.running = false;
        this.playingRound = false;
        this.paused = false;
        this.abortTimer();
        this.stopLoop();
        this.audio.stopRound();
        if (this.micEnabled) this.setMic(false);
        this.ui.setPaused(false);
        this.ui.setStatus('جاهز للبدء');
    }

    /* ---------- الميكروفون ---------- */

    async setMic(on) {
        if (on) {
            try {
                await this.audio.enableMic();
                this.micEnabled = true;
                this.micArmed = true;
                this.ui.setMicButton(true);
                this.ui.setMicStatus('الميكروفون مفعّل — انطق الكلمة عند نبضتها');
            } catch (e) {
                this.micEnabled = false;
                this.ui.setMicButton(false);
                this.ui.setMicStatus('تعذّر الوصول للميكروفون — استخدم المسافة أو زر النطق');
            }
        } else {
            this.audio.disableMic();
            this.micEnabled = false;
            this.ui.setMicButton(false);
            this.ui.setMicStatus('الميكروفون متوقف');
            this.ui.setVU(0, this.storage.settings.micThreshold || 0.02);
        }
    }

    async toggleMic() {
        await this.setMic(!this.micEnabled);
    }

    updateMicUI() {
        this.ui.setMicButton(this.micEnabled);
        if (this.micEnabled) this.ui.setMicStatus('الميكروفون مفعّل — انطق الكلمة عند نبضتها');
    }

    abortTimer() {
        if (this.chainTimer) {
            clearTimeout(this.chainTimer);
            this.chainTimer = null;
        }
    }

    destroy() {
        this.running = false;
        this.abortTimer();
        this.stopLoop();
        this.audio.stopRound();
        this.audio.stopPreview();
    }
};
