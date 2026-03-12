const UI = {
    els: {},

    init() {
        this.els = {
            title: document.getElementById('title-screen'),
            overview: document.getElementById('overview-screen'),
            hud: document.getElementById('hud'),
            holeComplete: document.getElementById('hole-complete'),
            roundComplete: document.getElementById('round-complete'),
            dateLine: document.getElementById('date-line'),
            overviewPar: document.getElementById('overview-par'),
            hudStroke: document.getElementById('hud-stroke'),
            hudHoles: document.getElementById('hud-holes'),
            hudTotal: document.getElementById('hud-total'),
            clubInfo: document.getElementById('club-info'),
            popupHoleName: document.getElementById('popup-hole-name'),
            popupResult: document.getElementById('popup-result'),
            popupDetail: document.getElementById('popup-detail'),
            finalScore: document.getElementById('final-score'),
            scoreRows: document.getElementById('score-rows'),
            shareBtn: document.getElementById('share-btn'),
            againBtn: document.getElementById('again-btn'),
        };

        // Set date
        const d = new Date();
        this.els.dateLine.textContent = d.toLocaleDateString('en-US', {
            weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
        });

        // Draw pixel art island + birds
        this._drawIsland();
        this._drawBirds();

        // Club buttons
        document.querySelectorAll('.club-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const club = btn.dataset.club;
                if (window._gameState) {
                    window._gameState.selectedClub = club;
                    this.updateClubSelection(club);
                }
            });
        });
    },

    showScreen(screen) {
        this.els.title.classList.toggle('hidden', screen !== Screen.TITLE);
        this.els.overview.classList.toggle('hidden', screen !== Screen.OVERVIEW);
        this.els.hud.classList.toggle('hidden',
            screen !== Screen.PLAYING && screen !== Screen.HOLE_COMPLETE);
        this.els.holeComplete.classList.toggle('hidden', screen !== Screen.HOLE_COMPLETE);
        this.els.roundComplete.classList.toggle('hidden', screen !== Screen.ROUND_COMPLETE);
    },

    showOverview(course) {
        this.els.overviewPar.textContent = `Par ${course.par}  |  ${C.HOLE_COUNT} holes`;
    },

    updateHUD(gs) {
        this.els.hudStroke.textContent = `Stroke: ${gs.currentStrokes}`;
        this.els.hudHoles.textContent = `Holes: ${gs.holesCompleted}/${C.HOLE_COUNT}`;
        this.els.hudTotal.textContent = `Total: ${gs.totalStrokes}`;

        const club = Clubs[gs.selectedClub];
        this.els.clubInfo.textContent = `${club.name} \u2014 ${club.desc}`;
    },

    updateClubSelection(clubType) {
        document.querySelectorAll('.club-btn').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.club === clubType);
        });
    },

    showHoleComplete(gs) {
        const hole = gs.lastSunkHole;
        if (!hole) return;

        const strokes = gs.holeStrokes[hole.index];
        const label = gs.getScoreLabel(strokes, hole.par);
        const diff = strokes - hole.par;

        this.els.popupHoleName.textContent = `Hole ${hole.index + 1}`;
        this.els.popupResult.textContent = label;
        this.els.popupResult.className = this._scoreClass(diff);
        this.els.popupDetail.textContent =
            `${strokes} stroke${strokes !== 1 ? 's' : ''} (par ${hole.par})`;
    },

    showRoundComplete(gs) {
        const diff = gs.totalStrokes - gs.course.par;
        const scoreStr = diff === 0 ? 'E' : (diff > 0 ? `+${diff}` : `${diff}`);

        this.els.finalScore.textContent = `${gs.totalStrokes} (${scoreStr})`;
        this.els.finalScore.className = this._scoreClass(diff);

        // Build scorecard rows
        let html = '';
        // Header
        html += '<div class="score-row" style="color:#999;font-size:12px">';
        html += '<span>Hole</span><span>Par</span><span>Score</span></div>';
        html += '<div class="score-divider"></div>';

        for (let i = 0; i < gs.sinkOrder.length; i++) {
            const holeIdx = gs.sinkOrder[i];
            const hole = gs.course.holes[holeIdx];
            const strokes = gs.holeStrokes[holeIdx];
            const holeDiff = strokes - hole.par;

            html += `<div class="score-row">`;
            html += `<span>#${hole.index + 1}</span>`;
            html += `<span>${hole.par}</span>`;
            html += `<span class="sr-score ${this._scoreClass(holeDiff)}">${strokes}</span>`;
            html += `</div>`;
        }

        html += '<div class="score-divider"></div>';
        html += `<div class="score-row total">`;
        html += `<span>Total</span>`;
        html += `<span>${gs.course.par}</span>`;
        html += `<span class="sr-score ${this._scoreClass(diff)}">${gs.totalStrokes}</span>`;
        html += `</div>`;

        this.els.scoreRows.innerHTML = html;
    },

    _scoreClass(diff) {
        if (diff <= -2) return 'sc-eagle';
        if (diff === -1) return 'sc-birdie';
        if (diff === 0) return 'sc-par';
        if (diff === 1) return 'sc-bogey';
        return 'sc-dbl';
    },

    _drawIsland() {
        const c = document.getElementById('island-art');
        if (!c) return;
        const ctx = c.getContext('2d');

        // Color palette
        const _ = null;                    // transparent
        const G = '#4CAF50';              // grass green
        const D = '#388E3C';              // dark green (tree)
        const T = '#2E7D32';              // tree top
        const K = '#5D4037';              // trunk brown
        const S = '#E8C840';              // sand/beach
        const W = '#2E8BC0';              // water
        const R = '#E74C3C';              // red flag
        const P = '#9E9E9E';              // flag pole
        const L = '#66BB6A';              // light grass

        // 16x14 pixel art island with flag and palm tree
        const pixels = [
            [_,_,_,_,_,_,_,_,_,_,T,T,_,_,_,_],
            [_,_,_,_,_,_,_,_,_,T,D,T,T,_,_,_],
            [_,_,_,R,R,_,_,_,T,T,D,T,_,_,_,_],
            [_,_,_,R,R,_,_,_,_,T,K,_,_,_,_,_],
            [_,_,_,P,_,_,_,_,_,_,K,_,_,_,_,_],
            [_,_,_,P,_,_,G,G,L,G,K,_,_,_,_,_],
            [_,_,S,G,G,G,G,L,G,G,G,G,G,S,_,_],
            [_,S,G,G,L,G,G,G,G,L,G,G,G,G,S,_],
            [_,S,G,G,G,G,L,G,G,G,G,G,L,G,S,_],
            [_,_,S,G,G,G,G,G,G,G,G,G,G,S,_,_],
            [_,_,_,S,S,G,G,G,G,G,G,S,S,_,_,_],
            [_,_,_,W,S,S,S,S,S,S,S,S,W,_,_,_],
            [_,_,W,W,W,W,W,W,W,W,W,W,W,W,_,_],
            [_,W,W,W,W,W,W,W,W,W,W,W,W,W,W,_],
        ];

        ctx.clearRect(0, 0, 16, 14);
        for (let y = 0; y < pixels.length; y++) {
            for (let x = 0; x < pixels[y].length; x++) {
                if (pixels[y][x]) {
                    ctx.fillStyle = pixels[y][x];
                    ctx.fillRect(x, y, 1, 1);
                }
            }
        }
    },

    _drawBirds() {
        const _ = null;
        const B = '#f5e6d3';

        // Two frames for wing flap animation
        const frames = [
            // Wings up
            [
                [_,B,_,_,_,_,_,B,_],
                [_,B,B,_,_,_,B,B,_],
                [_,_,B,B,B,B,B,_,_],
                [_,_,_,B,B,B,_,_,_],
                [_,_,_,_,B,_,_,_,_],
            ],
            // Wings down
            [
                [_,_,_,_,B,_,_,_,_],
                [_,_,_,B,B,B,_,_,_],
                [_,_,B,B,B,B,B,_,_],
                [_,B,B,_,_,_,B,B,_],
                [_,B,_,_,_,_,_,B,_],
            ],
        ];

        const ids = ['bird-1', 'bird-2', 'bird-3'];
        const delays = [0, 150, 300]; // stagger each bird
        let frame = 0;

        const drawFrame = () => {
            ids.forEach((id, i) => {
                setTimeout(() => {
                    const c = document.getElementById(id);
                    if (!c) return;
                    const ctx = c.getContext('2d');
                    const bird = frames[(frame + i) % 2];
                    ctx.clearRect(0, 0, 9, 5);
                    for (let y = 0; y < bird.length; y++) {
                        for (let x = 0; x < bird[y].length; x++) {
                            if (bird[y][x]) {
                                ctx.fillStyle = bird[y][x];
                                ctx.fillRect(x, y, 1, 1);
                            }
                        }
                    }
                }, delays[i]);
            });
            frame++;
        };

        drawFrame();
        setInterval(drawFrame, 400);
    },
};
