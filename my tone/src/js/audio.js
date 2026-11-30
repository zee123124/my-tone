/* =====================================================================
   audio.js — محرك الصوت: إيقاعات اصطناعية، مؤثرات، ميكروفون
   ---------------------------------------------------------------------
   كل الأصوات مولّدة بـ Tone.js (بديل مؤقت عن إيقاعات الاستوديو).
   استبدال الإيقاع الحقيقي: ضع الملف في assets/audio/ وعدّل audio.js فقط.
   ===================================================================== */
window.TG = window.TG || {};

/* أنماط 16 خطوة لكل بيت (x = تشغيل) */
TG.PATTERNS = {
    'boom-bap': {
        kick:  'x.....x.x.......',
        snare: '....x.......x...',
        hat:   'x.x.x.x.x.x.x.x.',
    },
    'trap': {
        kick:  'x.....x...x.....',
        snare: '........x.......',
        hat:   'xxxxxxxxxxxxxxxx',
    },
    'old-school': {
        kick:  'x..x..x..x..x...',
        snare: '....x.......x...',
        hat:   'x.x.x.x.x.x.x.x.',
    },
    'house': {
        kick:  'x...x...x...x...',
        snare: '....x.......x...',
        hat:   '..x...x...x...x.',
    },
    'maqsum': {
        kick:  'x..x..x..x..x...',
        snare: '....x.......x..x',
        hat:   '..x...x...x...x.',
    },
};

TG.AudioEngine = class AudioEngine {
    constructor() {
        this.transport = Tone.Transport;
        this.master = new Tone.Volume(0).toDestination();
        this.synths = {};
        this.feedback = null;
        this.mic = null;
        this.previewTimer = null;
        this.isPreviewing = false;
    }

    /* ---------- مستوى الصوت العام ---------- */

    setVolume(v) {
        this.master.volume.value = TG.gainToDbSafe(v);
    }

    async unlock() {
        if (Tone.context.state !== 'running') {
            await Tone.start();
        }
    }

    /* ---------- بناء الأدوات ---------- */

    _buildSynths() {
        if (this.synths.kick && this.feedback) return;
        this._disposeSynths();

        this.synths.kick = new Tone.MembraneSynth({
            pitchDecay: 0.045,
            octaves: 6,
            envelope: { attack: 0.001, decay: 0.24, sustain: 0 },
        }).connect(this.master);

        this.synths.snare = new Tone.NoiseSynth({
            noise: { type: 'white' },
            envelope: { attack: 0.001, decay: 0.13, sustain: 0 },
        }).connect(this.master);
        this.synths.snare.volume.value = -14;

        this.synths.hat = new Tone.NoiseSynth({
            noise: { type: 'pink' },
            envelope: { attack: 0.001, decay: 0.04, sustain: 0 },
        }).connect(this.master);
        this.synths.hat.volume.value = -24;

        this.feedback = new Tone.PolySynth(Tone.Synth, {
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.004, decay: 0.28, sustain: 0, release: 0.1 },
        }).connect(this.master);
        this.feedback.volume.value = -8;
    }

    _disposeSynths() {
        for (const key of Object.keys(this.synths)) {
            try { this.synths[key].dispose(); } catch (e) { /* تجاهل */ }
        }
        this.synths = {};
        if (this.feedback) {
            try { this.feedback.dispose(); } catch (e) { /* تجاهل */ }
            this.feedback = null;
        }
    }

    /* ---------- الإيقاع ---------- */

    _schedulePattern(beat) {
        const pattern = TG.PATTERNS[beat.pattern] || TG.PATTERNS['boom-bap'];
        let step = 0;
        this.transport.scheduleRepeat((time) => {
            const i = step % 16;
            if (pattern.kick[i] === 'x') {
                this.synths.kick.triggerAttackRelease('C1', '16n', time, i % 4 === 0 ? 1 : 0.8);
            }
            if (pattern.snare[i] === 'x') {
                this.synths.snare.triggerAttackRelease('16n', time, 0.8);
            }
            if (pattern.hat[i] === 'x') {
                this.synths.hat.triggerAttackRelease('32n', time, i % 2 === 0 ? 0.7 : 0.35);
            }
            step += 1;
        }, '16n');
    }

    _prime(beat, bpm) {
        this.transport.stop();
        this.transport.cancel(0);
        this.transport.position = 0;
        this.transport.bpm.value = bpm;
        this.transport.loop = false;
        this._buildSynths();
        this._schedulePattern(beat);
    }

    /* يبدأ الجولة ويعيد اللحظة المرجعية بالساعة الصوتية */
    startRound(beat, bpm) {
        this.stopPreview();
        this._prime(beat, bpm);
        this.transport.start();
        return Tone.getContext().currentTime;
    }

    stopRound() {
        this.transport.stop();
        this.transport.cancel(0);
    }

    /* معاينة قصيرة لاختيار الإيقاع */
    preview(beat, ms) {
        this.stopPreview();
        this._prime(beat, beat.bpm);
        this.transport.start();
        this.isPreviewing = true;
        this.previewTimer = setTimeout(() => this.stopPreview(), ms || 4000);
    }

    stopPreview() {
        if (this.previewTimer) {
            clearTimeout(this.previewTimer);
            this.previewTimer = null;
        }
        if (this.isPreviewing) {
            this.transport.stop();
            this.transport.cancel(0);
            this.isPreviewing = false;
        }
    }

    /* ---------- مؤثرات التقييم ---------- */

    sfx(verdict) {
        if (!this.feedback) return;
        const t = Tone.getContext().currentTime + 0.01;
        try {
            if (verdict === 'perfect') {
                this.feedback.triggerAttackRelease(['E6', 'B6'], '16n', t);
            } else if (verdict === 'good') {
                this.feedback.triggerAttackRelease(['A5'], '16n', t);
            } else if (verdict === 'bad') {
                this.feedback.triggerAttackRelease(['C3'], '8n', t);
            } else if (verdict === 'miss') {
                this.feedback.triggerAttackRelease(['G2'], '8n', t);
            }
        } catch (e) { /* تجاهل */ }
    }

    /* ---------- الميكروفون ---------- */

    async enableMic() {
        if (this.mic) return true;
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('getUserMedia غير مدعوم');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
            },
        });
        const raw = Tone.getContext().rawContext;
        const source = raw.createMediaStreamSource(stream);
        const analyser = raw.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.2;
        // لا نوصل المحلل بالمخرج لتجنّب التغذية الراجعة
        source.connect(analyser);
        this.mic = {
            stream,
            source,
            analyser,
            buffer: new Uint8Array(analyser.fftSize),
        };
        return true;
    }

    disableMic() {
        if (!this.mic) return;
        try { this.mic.source.disconnect(); } catch (e) { /* تجاهل */ }
        try { this.mic.stream.getTracks().forEach((t) => t.stop()); } catch (e) { /* تجاهل */ }
        this.mic = null;
    }

    micActive() {
        return !!this.mic;
    }

    /* مستوى الصوت الحالي 0..1 (RMS) */
    getLevel() {
        if (!this.mic) return 0;
        const { analyser, buffer } = this.mic;
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
            const v = (buffer[i] - 128) / 128;
            sum += v * v;
        }
        return Math.sqrt(sum / buffer.length);
    }
};
