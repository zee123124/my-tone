/* =====================================================================
   app.js — نقطة التشغيل: التنقل، الجلسات، الإعدادات، الإنجازات
   ===================================================================== */
(function () {
    'use strict';

    class App {
        constructor() {
            this.storage = new TG.Storage();
            this.audio = new TG.AudioEngine();
            this.ui = new TG.UI();
            this.game = null;
            this.beats = [];
            this.groups = [];
            this.levels = [];
            this.lastMode = null;
            this.lastLevelId = null;
            this.prevScreen = 'home';
            this.micTestRaf = null;
        }

        async boot() {
            this.ui.setTheme(this.storage.settings.theme);
            this.audio.setVolume(this.storage.settings.volume);
            this.ui.init();
            this.applyDevMode();
            this.bindNav();

            if (typeof Tone === 'undefined') {
                this.ui.toast('تعذّر تحميل Tone.js — تحقق من src/vendor/tone.js', 'bad');
                this.ui.el('quickPlayBtn').disabled = true;
                return;
            }

            this.game = new TG.Game({
                audio: this.audio,
                ui: this.ui,
                storage: this.storage,
                onFinish: (res) => this.onFinish(res),
            });

            this.bindGameControls();
            this.bindSettings();
            this.bindResults();
            this.bindKeyboard();

            try {
                const data = await TG.Data.load();
                this.beats = data.beats;
                this.groups = data.groups;
            } catch (e) {
                console.error(e);
                this.ui.toast('تعذّر تحميل بيانات القوافي/الإيقاعات — شغّل الخادم المحلي', 'bad');
                return;
            }

            this.levels = TG.Data.generateLevels(TG.CONFIG.levelCount);

            this.refreshHome();
            this.ui.renderModes(TG.MODES, (id) => this.startMode(id));
            this.ui.renderBeats(
                this.beats,
                this.storage.settings.selectedBeatId,
                (id) => this.selectBeat(id),
                (beat) => this.previewBeat(beat)
            );
            this.ui.renderLevels(this.levels, this.storage, (id) => this.startLevel(id));
            this.ui.renderSettings(this.storage.settings);
            this.ui.el('setDifficulty').value = this.storage.settings.difficulty;
            this.syncSettingsToPlay();

            this.registerServiceWorker();
        }

        /* ---------- التنقل ---------- */

        bindNav() {
            const go = (screen) => this.go(screen);

            this.ui.el('homeLink').addEventListener('click', () => {
                if (this.game && this.game.running) {
                    this.ui.toast('أنهِ الجولة أولًا للعودة للقائمة', 'warn');
                    return;
                }
                this.audio.stopPreview();
                go('home');
            });

            this.ui.el('quickPlayBtn').addEventListener('click', () => this.startMode('free'));
            this.ui.el('levelsBtn').addEventListener('click', () => go('levels'));
            this.ui.el('modesBtn').addEventListener('click', () => go('modes'));
            this.ui.el('statsBtn').addEventListener('click', () => this.openStats());
            this.ui.el('headerStatsBtn').addEventListener('click', () => this.openStats());
            this.ui.el('settingsBtn').addEventListener('click', () => this.openSettings());
            this.ui.el('headerSettingsBtn').addEventListener('click', () => this.openSettings());
            this.ui.el('dailyBtn').addEventListener('click', () => this.startMode('daily'));

            document.querySelectorAll('[data-back]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    this.audio.stopPreview();
                    go('home');
                });
            });

            this.ui.el('pauseMenuBtn').addEventListener('click', () => this.quitToMenu());
            this.ui.el('resMenu').addEventListener('click', () => go('home'));
        }

        go(screen) {
            if (this.game && this.game.running && screen !== 'results') {
                this.ui.toast('هناك جولة قيد التشغيل', 'warn');
                return;
            }
            this.prevScreen = this.ui.current;
            this.ui.show(screen);
        }

        openStats() {
            this.ui.renderStats({
                xpInfo: this.storage.xpProgress(),
                snapshot: this.storage.snapshot(),
                sessions: this.storage.progress.sessions,
                unlocked: this.storage.progress.achievements,
            });
            this.go('stats');
        }

        openSettings() {
            this.ui.renderSettings(this.storage.settings);
            this.go('settings');
        }

        /* ---------- بدء الجلسات ---------- */

        startLevel(id) {
            const lv = this.levels.find((l) => l.id === id);
            if (!lv) return;
            if (!this.storage.isLevelUnlocked(id)) {
                this.ui.toast('أكمل المرحلة السابقة أولًا', 'warn');
                return;
            }
            const cfg = TG.Data.buildRoundConfig({ mode: 'level', level: lv });
            this.beginSession(cfg);
        }

        startMode(modeId) {
            const cfg = TG.Data.buildRoundConfig({
                mode: modeId,
                beatId: this.storage.settings.selectedBeatId,
                difficulty: this.storage.settings.difficulty,
            });
            if (modeId === 'daily') {
                const done = this.storage.progress.stats.lastDaily === TG.dayKey();
                if (done) this.ui.toast('أعدت لعب تحدي اليوم — النتيجة لا تُحتسب للتسلسل', 'info');
            }
            this.beginSession(cfg);
        }

        beginSession(cfg) {
            this.lastMode = cfg.mode;
            this.lastLevelId = cfg.levelId || null;
            this.audio.stopPreview();
            this.ui.show('play');
            this.ui.setMicButton(false);
            this.ui.beginRound({ mode: cfg.mode, label: cfg.label, scoring: cfg.scoring });
            this.ui.setMicStatus('جارٍ تجهيز الميكروفون…');
            this.game.startSession(cfg).catch((err) => {
                console.error(err);
                this.ui.setStatus('تعذّر بدء الجلسة: ' + (err && err.message ? err.message : 'خطأ غير متوقع'));
            });
        }

        retry() {
            if (this.lastLevelId) this.startLevel(this.lastLevelId);
            else if (this.lastMode) this.startMode(this.lastMode);
            else this.go('home');
        }

        /* ---------- نهاية الجلسة ---------- */

        onFinish(result) {
            this.ui.setPaused(false);
            const beforeBest = this.storage.progress.bestScore;
            const beforeLevelBest = result.levelId
                ? (this.storage.progress.levels[result.levelId] || {}).bestScore || 0
                : 0;

            if (result.mode === 'daily' && result.judged > 0) this.storage.recordDaily();
            const newAchievements = this.storage.recordRound(result);

            const xpInfo = this.storage.xpProgress();
            const isLevel = result.mode === 'level';
            const hasNext = isLevel && result.levelId < this.levels.length && result.stars > 0;
            const newBest = (isLevel ? result.score > beforeLevelBest : result.score > beforeBest) && result.score > 0;

            this.ui.renderResults(result, { newBest, newAchievements, hasNext });
            this.lastResult = result;
            this.ui.show('results');

            this.refreshHome();
            this.ui.renderLevels(this.levels, this.storage, (id) => this.startLevel(id));

            if (newAchievements.length) {
                this.ui.toast('إنجاز جديد: ' + newAchievements[0].name + ' 🏅', 'good');
            }
        }

        quitToMenu() {
            if (!this.game) return;
            this.game.abandon();
            this.ui.setPaused(false);
            this.refreshHome();
            this.ui.show('home');
        }

        bindResults() {
            this.ui.el('resRetry').addEventListener('click', () => this.retry());
            this.ui.el('resNext').addEventListener('click', () => {
                if (this.lastResult && this.lastResult.levelId) {
                    this.startLevel(this.lastResult.levelId + 1);
                }
            });
        }

        /* ---------- أزرار اللعب ---------- */

        bindGameControls() {
            this.ui.el('pauseBtn').addEventListener('click', () => {
                if (!this.game.running) return;
                if (this.game.paused) this.game.resume();
                else this.game.pause();
            });
            this.ui.el('resumeBtn').addEventListener('click', () => this.game.resume());
            this.ui.el('pauseStopBtn').addEventListener('click', () => this.game.stop());
            this.ui.el('stopBtn').addEventListener('click', () => this.game.stop());
            this.ui.el('micBtn').addEventListener('click', () => this.game.toggleMic());
            this.ui.el('hitBtn').addEventListener('click', () => {
                if (!this.game.registerHit('manual')) {
                    this.ui.toast('لا توجد كلمة مستهدفة الآن — انتظر ظهورها', 'info');
                }
            });

            const latency = this.ui.el('latencyInput');
            latency.addEventListener('input', (e) => {
                const v = Number(e.target.value) || 0;
                this.storage.setSetting('latencyMs', v);
                this.ui.el('latencyVal').textContent = v + 'ms';
                this.ui.el('setLatency').value = Math.max(-200, Math.min(200, v));
                this.ui.el('setLatencyVal').textContent = v + 'ms';
            });
        }

        bindKeyboard() {
            window.addEventListener('keydown', (e) => {
                if (e.repeat) return;
                const tag = (e.target.tagName || '').toLowerCase();
                if (tag === 'input' || tag === 'select' || tag === 'textarea') return;

                if (e.code === 'Escape') {
                    if (this.game && this.game.running) {
                        if (this.game.paused) this.game.resume();
                        else this.game.pause();
                    }
                    return;
                }

                if (this.ui.current !== 'play' || !this.game || !this.game.running) return;

                if (e.code === 'Space') {
                    e.preventDefault();
                    this.game.registerHit('keyboard');
                } else if (e.key === 'k' || e.key === 'K') {
                    if (this.storage.settings.devMode) this.game.skipWord();
                }
            });
        }

        /* ---------- الإعدادات ---------- */

        bindSettings() {
            const ui = this.ui;

            ui.el('setTheme').addEventListener('change', (e) => {
                this.storage.setSetting('theme', e.target.value);
                ui.setTheme(e.target.value);
            });

            ui.el('setVolume').addEventListener('input', (e) => {
                const v = Number(e.target.value) / 100;
                this.storage.setSetting('volume', v);
                this.audio.setVolume(v);
                ui.el('setVolumeVal').textContent = e.target.value + '%';
            });

            ui.el('setMicThreshold').addEventListener('input', (e) => {
                const v = Number(e.target.value) / 1000;
                this.storage.setSetting('micThreshold', v);
                ui.el('setMicThresholdVal').textContent = e.target.value;
            });

            ui.el('setLatency').addEventListener('input', (e) => {
                const v = Number(e.target.value) || 0;
                this.storage.setSetting('latencyMs', v);
                ui.el('setLatencyVal').textContent = v + 'ms';
                ui.el('latencyInput').value = v;
                ui.el('latencyVal').textContent = v + 'ms';
            });

            ui.el('setMicEnabled').addEventListener('change', (e) => {
                this.storage.setSetting('micEnabled', e.target.checked);
            });

            ui.el('setDevMode').addEventListener('change', (e) => {
                this.storage.setSetting('devMode', e.target.checked);
                this.applyDevMode();
            });

            ui.el('setDifficulty').addEventListener('change', (e) => {
                this.storage.setSetting('difficulty', e.target.value);
                const names = { beginner: 'مبتدئ', normal: 'عادي', pro: 'متقدم' };
                ui.toast('الصعوبة: ' + (names[e.target.value] || e.target.value), 'info');
            });

            ui.el('micTestBtn').addEventListener('click', () => this.testMic());

            ui.el('resetProgress').addEventListener('click', () => {
                if (!window.confirm('سيتم مسح كل التقدم والإنجازات والإعدادات. متأكد؟')) return;
                this.storage.reset();
                this.audio.setVolume(this.storage.settings.volume);
                ui.setTheme(this.storage.settings.theme);
                ui.renderSettings(this.storage.settings);
                ui.el('setDifficulty').value = this.storage.settings.difficulty;
                ui.renderLevels(this.levels, this.storage, (id) => this.startLevel(id));
                this.refreshHome();
                this.applyDevMode();
                ui.toast('تم مسح كل التقدم', 'info');
            });
        }

        async testMic() {
            const status = this.ui.el('micTestStatus');
            if (this.micTestRaf) {
                cancelAnimationFrame(this.micTestRaf);
                this.micTestRaf = null;
                this.audio.disableMic();
                status.textContent = 'أُوقف الاختبار';
                this.ui.el('setVuFill').style.width = '0%';
                return;
            }
            status.textContent = 'جارٍ طلب إذن الميكروفون…';
            try {
                await this.audio.enableMic();
            } catch (e) {
                status.textContent = 'تعذّر الوصول للميكروفون: ' + (e.message || 'مرفوض');
                return;
            }
            status.textContent = 'تكلّم الآن… (اضغط مرة أخرى للإيقاف)';
            const threshold = this.storage.settings.micThreshold || 0.02;
            const limit = performance.now() + 8000;
            this.ui.el('setVuThreshold').style.left = Math.min(100, Math.round(threshold * 320)) + '%';

            const loop = () => {
                const level = this.audio.getLevel();
                this.ui.el('setVuFill').style.width = Math.min(100, Math.round(level * 320)) + '%';
                this.ui.el('setVuFill').classList.toggle('hot', level >= threshold);
                if (performance.now() > limit) {
                    this.audio.disableMic();
                    this.micTestRaf = null;
                    status.textContent = 'انتهى الاختبار — يمكنك إعادته';
                    this.ui.el('setVuFill').style.width = '0%';
                    return;
                }
                this.micTestRaf = requestAnimationFrame(loop);
            };
            this.micTestRaf = requestAnimationFrame(loop);
        }

        applyDevMode() {
            document.body.classList.toggle('dev', !!this.storage.settings.devMode);
        }

        syncSettingsToPlay() {
            this.ui.el('latencyInput').value = this.storage.settings.latencyMs || 0;
            this.ui.el('latencyVal').textContent = (this.storage.settings.latencyMs || 0) + 'ms';
        }

        /* ---------- الإيقاعات ---------- */

        selectBeat(id) {
            this.storage.setSetting('selectedBeatId', id);
            this.ui.renderBeats(
                this.beats,
                id,
                (bid) => this.selectBeat(bid),
                (beat) => this.previewBeat(beat)
            );
            const beat = TG.Data.beatById(id);
            this.ui.toast('الإيقاع الافتراضي: ' + beat.name, 'info');
        }

        previewBeat(beat) {
            this.audio.unlock().then(() => {
                this.audio.setVolume(this.storage.settings.volume);
                this.audio.preview(beat, 4200);
                this.ui.toast('معاينة: ' + beat.name, 'info');
            });
        }

        /* ---------- الرئيسية ---------- */

        refreshHome() {
            const xpInfo = this.storage.xpProgress();
            const snapshot = this.storage.snapshot();
            this.ui.renderHome({
                xpInfo,
                snapshot,
                achievementCount: this.storage.progress.achievements.length,
                dailyDoneToday: this.storage.progress.stats.lastDaily === TG.dayKey(),
            });
        }

        /* ---------- PWA ---------- */

        registerServiceWorker() {
            if (!('serviceWorker' in navigator)) return;
            if (!location.protocol.startsWith('http')) return;
            navigator.serviceWorker.register('sw.js').catch(() => {
                /* يعمل التطبيق دون SW */
            });
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        const app = new App();
        window.__app = app;
        app.boot().catch((err) => {
            console.error(err);
            const status = document.getElementById('status');
            if (status) status.textContent = 'تعذّر تشغيل اللعبة: ' + err.message;
        });
    });
})();
