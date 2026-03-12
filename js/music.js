// Bogey Archipelago — 8-bit tropical theme song (Web Audio API chiptune)
const Music = {
    ctx: null,
    playing: false,
    masterGain: null,
    loopTimer: null,

    // Tropical melody in the style of GBA-era Pokemon routes
    // Notes as [frequency, duration in 16th notes, rest after]
    TEMPO: 140, // BPM

    // C major pentatonic with tropical feel
    NOTE_MAP: {
        'C4': 261.63, 'D4': 293.66, 'E4': 329.63, 'F4': 349.23,
        'G4': 392.00, 'A4': 440.00, 'B4': 493.88,
        'C5': 523.25, 'D5': 587.33, 'E5': 659.25, 'F5': 698.46,
        'G5': 783.99, 'A5': 880.00,
        'C3': 130.81, 'D3': 146.83, 'E3': 164.81, 'F3': 174.61,
        'G3': 196.00, 'A3': 220.00, 'B3': 246.94,
        'R': 0,  // rest
    },

    // Main melody — bright, bouncy tropical tune
    melody: [
        // Bar 1-2: Opening motif
        'E4',2, 'G4',2, 'A4',2, 'C5',2,
        'B4',2, 'A4',2, 'G4',4,
        // Bar 3-4: Response
        'A4',2, 'G4',2, 'E4',2, 'G4',2,
        'A4',3, 'R',1, 'E4',4,
        // Bar 5-6: Higher energy
        'C5',2, 'B4',2, 'A4',2, 'G4',2,
        'A4',2, 'C5',2, 'D5',4,
        // Bar 7-8: Resolution
        'C5',2, 'A4',2, 'G4',2, 'E4',2,
        'D4',2, 'E4',2, 'C4',4,
        // Bar 9-10: Bridge (island vibes)
        'E4',3, 'R',1, 'E4',2, 'G4',2,
        'A4',4, 'G4',4,
        // Bar 11-12: Playful
        'C5',2, 'D5',2, 'C5',2, 'A4',2,
        'G4',3, 'R',1, 'E4',4,
        // Bar 13-14: Recap
        'G4',2, 'A4',2, 'C5',2, 'A4',2,
        'G4',2, 'E4',2, 'D4',4,
        // Bar 15-16: Ending
        'E4',2, 'G4',2, 'A4',3, 'R',1,
        'G4',2, 'E4',2, 'C4',4,
    ],

    // Bass line — steady rhythm
    bass: [
        'C3',4, 'G3',4, 'A3',4, 'G3',4,
        'F3',4, 'C3',4, 'G3',4, 'G3',4,
        'A3',4, 'E3',4, 'F3',4, 'G3',4,
        'C3',4, 'G3',4, 'C3',4, 'R',4,
        'C3',4, 'E3',4, 'A3',4, 'G3',4,
        'F3',4, 'G3',4, 'C3',4, 'E3',4,
        'A3',4, 'E3',4, 'F3',4, 'G3',4,
        'C3',4, 'G3',4, 'C3',4, 'R',4,
    ],

    init() {
        // Defer AudioContext creation until user interaction
    },

    _ensureContext() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = 0.25;
            this.masterGain.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    },

    // Create a square wave oscillator (classic 8-bit sound)
    _playNote(freq, startTime, duration, type, gainVal) {
        if (freq === 0) return; // rest

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.value = freq;

        // Slight attack and release for less harsh sound
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(gainVal, startTime + 0.02);
        gain.gain.setValueAtTime(gainVal, startTime + duration - 0.03);
        gain.gain.linearRampToValueAtTime(0, startTime + duration);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start(startTime);
        osc.stop(startTime + duration);
    },

    _scheduleTrack(notes, startTime, type, gainVal) {
        const sixteenth = 60 / this.TEMPO / 4;
        let time = startTime;

        for (let i = 0; i < notes.length; i += 2) {
            const noteName = notes[i];
            const dur = notes[i + 1];
            const freq = this.NOTE_MAP[noteName];
            const noteDur = dur * sixteenth;

            this._playNote(freq, time, noteDur * 0.85, type, gainVal);
            time += noteDur;
        }

        return time; // return end time
    },

    _playLoop() {
        if (!this.playing) return;

        const startTime = this.ctx.currentTime + 0.05;

        // Schedule melody (square wave — classic chiptune lead)
        const melodyEnd = this._scheduleTrack(this.melody, startTime, 'square', 0.3);

        // Schedule bass (triangle wave — warm low end)
        this._scheduleTrack(this.bass, startTime, 'triangle', 0.4);

        // Add a simple percussion track (noise bursts)
        this._schedulePercussion(startTime, melodyEnd - startTime);

        // Schedule next loop
        const loopDuration = (melodyEnd - startTime) * 1000;
        this.loopTimer = setTimeout(() => this._playLoop(), loopDuration - 50);
    },

    _schedulePercussion(startTime, totalDuration) {
        const sixteenth = 60 / this.TEMPO / 4;
        const totalSixteenths = Math.floor(totalDuration / sixteenth);

        for (let i = 0; i < totalSixteenths; i++) {
            const time = startTime + i * sixteenth;

            // Hi-hat on every other 16th
            if (i % 2 === 0) {
                this._playNoise(time, sixteenth * 0.3, 0.06, 8000);
            }

            // Kick on beat 1 and 3 of each bar (every 16 sixteenths)
            if (i % 16 === 0 || i % 16 === 8) {
                this._playNoise(time, sixteenth * 0.8, 0.12, 150);
            }

            // Snare on beat 2 and 4
            if (i % 16 === 4 || i % 16 === 12) {
                this._playNoise(time, sixteenth * 0.5, 0.08, 3000);
            }
        }
    },

    _playNoise(startTime, duration, gainVal, filterFreq) {
        const bufferSize = this.ctx.sampleRate * duration;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const source = this.ctx.createBufferSource();
        source.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = filterFreq < 500 ? 'lowpass' : 'highpass';
        filter.frequency.value = filterFreq;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(gainVal, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        source.start(startTime);
        source.stop(startTime + duration);
    },

    toggle() {
        if (this.playing) {
            this.stop();
        } else {
            this.play();
        }
        return this.playing;
    },

    play() {
        this._ensureContext();
        this.playing = true;
        this._playLoop();
    },

    stop() {
        this.playing = false;
        if (this.loopTimer) {
            clearTimeout(this.loopTimer);
            this.loopTimer = null;
        }
    },

    setVolume(v) {
        if (this.masterGain) {
            this.masterGain.gain.value = Math.max(0, Math.min(1, v));
        }
    },
};
