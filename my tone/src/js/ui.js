/* =====================================================================
   ui.js — إدارة الشاشات وكل تحديثات الواجهة
   ===================================================================== */
window.TG = window.TG || {};

TG.UI = class UI {
    constructor() {
        this.current = 'home';
        this.toastTimer = null;
    }

    el(id) { return document.getElementById(id); }

    init() {
        this.screens = Array.from(document.querySelectorAll('[data-screen]'));
        this.show('home');
    }

    /* ---------- الشاشات ---------- */

    show(name) {
        this.current = name;
        for (const s of this.screens) {
            s.classList.toggle('active', s.dataset.screen === name);
        }
        document.body.dataset.screen = name;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    toast(text, type) {
        const el = this.el('toast');
        if (!el) return;
        el.textContent = text;
        el.className = 'toast show ' + (type || 'info');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
            el.className = 'toast';
        }, 2800);
    }

    setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', theme === 'light' ? '#f4f1ea' : '#0a0c10');
    }

    stars(count, max) {
        const total = max || 3;
        let out = '';
        for (let i = 0; i < total; i++) out += i < count ? '★' : '☆';
        return out;
    }

    /* ---------- الرئيسية ---------- */

    renderHome(state) {
        const { xpInfo, snapshot, dailyDoneToday } = state;
        this.el('homeRankIcon').textContent = xpInfo.rank.icon;
        this.el('homeRankName').textContent = xpInfo.rank.name;
        this.el('homeLevel').textContent = 'المستوى ' + xpInfo.level;
        this.el('homeXpFill').style.width = xpInfo.percent + '%';
        this.el('homeXpText').textContent = xpInfo.level >= 50
            ? 'أعلى مستوى · ' + xpInfo.xp + ' XP'
            : xpInfo.inLevel + ' / ' + xpInfo.span + ' XP';
        this.el('homeStreak').textContent = (snapshot.dayStreak || 0) + ' 🔥';
        this.el('homeStars').textContent = snapshot.totalStars + ' ★';
        this.el('homeAchievements').textContent = state.achievementCount + '/' + TG.ACHIEVEMENTS.length;

        const dailyBtn = this.el('dailyBtn');
        if (dailyBtn) {
            dailyBtn.classList.toggle('done', dailyDoneToday);
            this.el('dailyState').textContent = dailyDoneToday ? 'أُكمل اليوم ✓' : 'لم يُلعب بعد';
        }
        this.updateHeader(xpInfo);
    }

    updateHeader(xpInfo) {
        const hx = this.el('headerXp');
        if (!hx) return;
        hx.textContent = 'Lv ' + xpInfo.level + ' · ' + xpInfo.xp + ' XP';
        this.el('headerRank').textContent = xpInfo.rank.icon;
    }

    /* ---------- الأنماط ---------- */

    renderModes(modes, onPick) {
        const wrap = this.el('modeList');
        wrap.innerHTML = '';
        for (const m of modes) {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'mode-card';
            card.innerHTML =
                '<span class="mode-icon">' + m.icon + '</span>' +
                '<span class="mode-body"><strong>' + TG.escapeHtml(m.name) + '</strong>' +
                '<small>' + TG.escapeHtml(m.desc) + '</small></span>';
            card.addEventListener('click', () => onPick(m.id));
            wrap.appendChild(card);
        }
    }

    renderBeats(beats, selectedId, onSelect, onPreview) {
        const wrap = this.el('beatPicker');
        if (!wrap) return;
        wrap.innerHTML = '';
        for (const b of beats) {
            const row = document.createElement('div');
            row.className = 'beat-row' + (b.id === selectedId ? ' selected' : '');
            row.innerHTML =
                '<button type="button" class="beat-main">' +
                    '<span class="beat-dot-color" style="background:' + b.color + '"></span>' +
                    '<span class="beat-name">' + TG.escapeHtml(b.name) + '</span>' +
                    '<span class="beat-bpm">' + b.bpm + ' BPM</span>' +
                '</button>' +
                '<button type="button" class="btn tiny ghost beat-preview" title="معاينة">▶</button>';
            row.querySelector('.beat-main').addEventListener('click', () => onSelect(b.id));
            row.querySelector('.beat-preview').addEventListener('click', (e) => {
                e.stopPropagation();
                onPreview(b);
            });
            wrap.appendChild(row);
        }
    }

    /* ---------- المراحل ---------- */

    renderLevels(levels, storage, onPick) {
        const grid = this.el('levelsGrid');
        grid.innerHTML = '';
        let completed = 0;
        let stars = 0;

        for (const lv of levels) {
            const rec = storage.progress.levels[lv.id];
            const unlocked = storage.isLevelUnlocked(lv.id);
            const lvStars = rec ? rec.stars || 0 : 0;
            if (lvStars > 0) completed += 1;
            stars += lvStars;

            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'level-card' + (unlocked ? '' : ' locked') + (lvStars > 0 ? ' done' : '');
            card.disabled = !unlocked;
            card.innerHTML =
                '<span class="lv-num">' + lv.id + '</span>' +
                '<span class="lv-stars">' + (unlocked ? this.stars(lvStars) : '🔒') + '</span>' +
                '<span class="lv-diff">' + '●'.repeat(lv.difficulty) + '</span>';
            if (unlocked) card.addEventListener('click', () => onPick(lv.id));
            grid.appendChild(card);
        }

        this.el('levelsProgress').textContent =
            completed + ' / ' + levels.length + ' مكتملة · ' + stars + ' نجمة';
    }

    /* ---------- الإعدادات ---------- */

    renderSettings(settings) {
        this.el('setTheme').value = settings.theme || 'dark';
        this.el('setVolume').value = Math.round((settings.volume ?? 0.8) * 100);
        this.el('setVolumeVal').textContent = Math.round((settings.volume ?? 0.8) * 100) + '%';
        this.el('setLatency').value = settings.latencyMs || 0;
        this.el('setLatencyVal').textContent = (settings.latencyMs || 0) + 'ms';
        this.el('setMicThreshold').value = Math.round((settings.micThreshold || 0.02) * 1000);
        this.el('setMicThresholdVal').textContent = Math.round((settings.micThreshold || 0.02) * 1000);
        this.el('setMicEnabled').checked = settings.micEnabled !== false;
        this.el('setDevMode').checked = !!settings.devMode;
    }

    /* ---------- الإحصائيات ---------- */

    renderStats(state) {
        const { xpInfo, snapshot, sessions, unlocked } = state;
        this.el('statsRankIcon').textContent = xpInfo.rank.icon;
        this.el('statsRankName').textContent = xpInfo.rank.name;
        this.el('statsLevel').textContent = 'المستوى ' + xpInfo.level;
        this.el('statsXpFill').style.width = xpInfo.percent + '%';
        this.el('statsXpText').textContent = xpInfo.xp + ' XP';
        this.el('statRounds').textContent = snapshot.rounds;
        this.el('statPerfects').textContent = snapshot.perfects;
        this.el('statBestCombo').textContent = snapshot.bestCombo;
        this.el('statBestScore').textContent = snapshot.bestScore;
        this.el('statStars').textContent = snapshot.totalStars;
        this.el('statLevels').textContent = snapshot.levelsCompleted;
        this.el('statAccuracy').textContent = this.overallAccuracy(snapshot) + '%';
        this.el('statDailyStreak').textContent = snapshot.dailyStreak;
        this.el('statDayStreak').textContent = snapshot.dayStreak;

        this.renderSessions(sessions);
        this.renderAchievements(unlocked);
    }

    overallAccuracy(st) {
        const judged = st.perfects + st.goods + st.misses;
        if (!judged) return 0;
        return Math.round(((st.perfects + st.goods * 0.5) / judged) * 100);
    }

    renderSessions(sessions) {
        const wrap = this.el('sessionsList');
        if (!sessions.length) {
            wrap.innerHTML = '<div class="empty">لا توجد جلسات بعد — العب أول جولة!</div>';
            return;
        }
        wrap.innerHTML = sessions.map((s) => {
            const d = new Date(s.date);
            const date = d.toLocaleDateString('ar', { day: 'numeric', month: 'short' });
            return '<div class="session-row">' +
                '<span class="s-date">' + TG.escapeHtml(date) + '</span>' +
                '<span class="s-mode">' + TG.escapeHtml(s.label || s.mode) + '</span>' +
                '<span class="s-score">' + s.score + '</span>' +
                '<span class="s-acc">' + s.accuracy + '%</span>' +
                '<span class="s-combo">×' + s.combo + '</span>' +
            '</div>';
        }).join('');
    }

    renderAchievements(unlockedIds) {
        const wrap = this.el('achievementsGrid');
        const set = new Set(unlockedIds || []);
        wrap.innerHTML = TG.ACHIEVEMENTS.map((a) => {
            const on = set.has(a.id);
            return '<div class="achievement' + (on ? ' unlocked' : '') + '" title="' + TG.escapeHtml(a.desc) + '">' +
                '<span class="ach-icon">' + (on ? '🏅' : '🔒') + '</span>' +
                '<span class="ach-name">' + TG.escapeHtml(a.name) + '</span>' +
                '<span class="ach-desc">' + TG.escapeHtml(a.desc) + '</span>' +
            '</div>';
        }).join('');
        this.el('achCount').textContent = set.size + ' / ' + TG.ACHIEVEMENTS.length;
    }

    /* ---------- اللعب ---------- */

    beginRound(opts) {
        this.el('playTitle').textContent = opts.label || '';
        this.el('playMode').textContent = opts.mode === 'level' ? 'مرحلة' : 'وضع';
        const timerWrap = this.el('timerWrap');
        timerWrap.classList.toggle('hidden', opts.mode !== 'challenge');
        this.el('scoreboard').classList.toggle('practice', opts.scoring === false);
        this.el('practiceNote').classList.toggle('hidden', opts.scoring !== false);
        this.resetWord();
        this.setFeedback('', '');
        this.el('debugLine').textContent = '—';
        this.resetProgress();
    }

    resetProgress() {
        this.el('progressFill').style.width = '0%';
        this.el('barLabel').textContent = '—';
        document.querySelectorAll('.beat-dot').forEach((d) => d.classList.remove('active'));
    }

    setStatus(text) { this.el('status').textContent = text; }
    setMicStatus(text) { this.el('micStatus').textContent = text; }
    setHint(text) { this.el('hint').textContent = text; }
    setDebug(text) { this.el('debugLine').textContent = text; }

    showWord(word) {
        const el = this.el('word');
        el.textContent = word;
        el.classList.remove('show', 'perfect', 'good', 'miss', 'bad');
        void el.offsetWidth;
        el.classList.add('show');
    }

    hideWord() {
        this.el('word').classList.remove('show');
    }

    resetWord() {
        const el = this.el('word');
        el.classList.remove('show', 'perfect', 'good', 'miss', 'bad');
        el.textContent = '؟';
    }

    setFeedback(text, verdict) {
        const fb = this.el('feedback');
        fb.textContent = text;
        fb.className = 'feedback' + (verdict ? ' ' + verdict : '');
    }

    setBeat(inBar, bar, totalBars) {
        document.querySelectorAll('.beat-dot').forEach((d, i) => {
            d.classList.toggle('active', i === inBar);
        });
        this.el('barLabel').textContent = 'البيت ' + bar + ' من ' + totalBars;
    }

    setProgress(percent) {
        this.el('progressFill').style.width = Math.max(0, Math.min(100, percent)) + '%';
    }

    updateHUD(hud) {
        this.el('score').textContent = hud.score || 0;
        this.el('combo').textContent = '×' + (hud.combo || 0);
        this.el('acc').textContent = (hud.accuracy || 0) + '%';
        this.el('bestCombo').textContent = '×' + (hud.bestCombo || 0);
        if (hud.multiplier) this.el('multiplier').textContent = '×' + hud.multiplier;
    }

    setTimer(seconds) {
        const s = Math.max(0, seconds);
        const m = Math.floor(s / 60);
        const r = Math.floor(s % 60);
        this.el('playTimer').textContent = m + ':' + String(r).padStart(2, '0');
    }

    setVU(level, threshold) {
        const pct = Math.min(100, Math.round(level * 320));
        this.el('vuFill').style.width = pct + '%';
        this.el('vuThreshold').style.left = Math.min(100, Math.round(threshold * 320)) + '%';
        this.el('vuFill').classList.toggle('hot', level >= threshold);
    }

    setMicButton(on) {
        const btn = this.el('micBtn');
        btn.textContent = on ? '🎤 الميكروفون: مفعّل' : '🔇 الميكروفون: متوقف';
        btn.classList.toggle('active', !!on);
    }

    setPaused(paused) {
        this.el('pauseOverlay').classList.toggle('visible', !!paused);
        this.el('pauseBtn').textContent = paused ? '▶ استئناف' : '⏸ إيقاف مؤقت';
    }

    showPause(show) { this.el('pauseOverlay').classList.toggle('visible', !!show); }

    /* ---------- النتائج ---------- */

    renderResults(res, ctx) {
        const accuracy = Math.round((res.accuracy || 0) * 100);
        let title = 'انتهت الجولة';
        if (res.reason === 'time') title = 'انتهى الوقت!';
        else if (res.reason === 'stopped') title = 'توقفت الجولة';
        else if (res.mode === 'level' || res.mode === 'daily') {
            title = accuracy >= 90 ? 'أداء أسطوري! 🔥' : accuracy >= 70 ? 'أداء رائع!' : 'أكملت المرحلة';
        } else if (res.mode === 'survival' && res.reason === 'survival') title = 'انتهت المحاولات';

        this.el('resTitle').textContent = title;
        this.el('resStars').textContent = (res.mode === 'level' || res.mode === 'daily')
            ? this.stars(res.stars)
            : this.stars(res.stars) + '';
        this.el('resStars').classList.toggle('hidden', !(res.mode === 'level' || res.mode === 'daily'));
        this.el('resScore').textContent = res.score;
        this.el('resAccuracy').textContent = accuracy + '%';
        this.el('resPerfect').textContent = res.perfects;
        this.el('resGood').textContent = res.goods;
        this.el('resMiss').textContent = res.misses;
        this.el('resCombo').textContent = '×' + res.combo;
        this.el('resRounds').textContent = res.rounds || 1;
        this.el('resXp').textContent = '+' + (res.xp || 0) + ' XP';

        const bestEl = this.el('resBest');
        bestEl.textContent = ctx && ctx.newBest ? '🏆 رقم شخصي جديد!' : '';
        bestEl.classList.toggle('hidden', !(ctx && ctx.newBest));

        this.el('resRetry').textContent = res.mode === 'level' ? 'إعادة المرحلة' : 'إعادة';
        this.el('resNext').classList.toggle('hidden', !(ctx && ctx.hasNext));
        this.el('resLevelName').textContent = res.label || '';

        const news = (ctx && ctx.newAchievements) || [];
        const achEl = this.el('resAchievements');
        if (news.length) {
            achEl.classList.remove('hidden');
            achEl.innerHTML = news.map((a) => '<span class="ach-pill">🏅 ' + TG.escapeHtml(a.name) + '</span>').join('');
        } else {
            achEl.classList.add('hidden');
            achEl.innerHTML = '';
        }
    }
};
