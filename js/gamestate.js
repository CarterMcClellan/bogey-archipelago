const Screen = {
    TITLE: 'title',
    OVERVIEW: 'overview',
    PLAYING: 'playing',
    HOLE_COMPLETE: 'hole_complete',
    ROUND_COMPLETE: 'round_complete',
};

class GameState {
    constructor() {
        this.screen = Screen.TITLE;
        this.course = null;
        this.ball = { x: 0, y: 0, vx: 0, vy: 0 };
        this.selectedClub = ClubType.DRIVER;
        this.strokes = 0;
        this.holeStrokes = [];       // strokes per hole (indexed by hole.index)
        this.holesCompleted = 0;
        this.sinkOrder = [];          // order holes were sunk
        this.currentStrokes = 0;      // strokes since last sink
        this.totalStrokes = 0;

        // Ball state
        this.ballMoving = false;
        this.ballInAir = false;       // wedge arc
        this.arcProgress = 0;
        this.arcStart = { x: 0, y: 0 };
        this.arcEnd = { x: 0, y: 0 };
        this.arcVx = 0;
        this.arcVy = 0;

        // Screen transitions
        this.screenTimer = 0;
        this.lastSunkHole = null;
        this._prevScreen = null;
    }

    init(course) {
        this.course = course;
        this.ball.x = course.tee.x;
        this.ball.y = course.tee.y;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ballMoving = false;
        this.ballInAir = false;
        this.strokes = 0;
        this.holeStrokes = new Array(C.HOLE_COUNT).fill(0);
        this.holesCompleted = 0;
        this.sinkOrder = [];
        this.currentStrokes = 0;
        this.totalStrokes = 0;
        this.selectedClub = ClubType.DRIVER;
        this.lastSunkHole = null;
        this._prevScreen = null;
    }

    shoot(vx, vy) {
        const club = Clubs[this.selectedClub];
        this.ball.vx = vx * club.power;
        this.ball.vy = vy * club.power;
        this.ballMoving = true;
        this.currentStrokes++;
        this.totalStrokes++;

        if (club.arcHeight) {
            this.ballInAir = true;
            this.arcProgress = 0;
            this.arcStart.x = this.ball.x;
            this.arcStart.y = this.ball.y;
            this.arcEnd.x = this.ball.x + vx * club.power * club.arcDuration * 0.3;
            this.arcEnd.y = this.ball.y + vy * club.power * club.arcDuration * 0.3;
            this.arcVx = vx;
            this.arcVy = vy;
        }
    }

    sinkHole(hole) {
        hole.sunk = true;
        this.holeStrokes[hole.index] = this.currentStrokes;
        this.sinkOrder.push(hole.index);
        this.holesCompleted++;
        this.lastSunkHole = hole;

        // Spawn ball at sunk hole
        this.ball.x = hole.x;
        this.ball.y = hole.y;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ballMoving = false;
        this.currentStrokes = 0;

        if (this.holesCompleted >= C.HOLE_COUNT) {
            this.screen = Screen.ROUND_COMPLETE;
        } else {
            this.screen = Screen.HOLE_COMPLETE;
            this.screenTimer = C.HOLE_COMPLETE_DURATION;
        }
    }

    getScoreLabel(strokes, par) {
        const diff = strokes - par;
        if (strokes === 1) return 'Hole in One!';
        if (diff <= -3) return 'Albatross';
        if (diff === -2) return 'Eagle';
        if (diff === -1) return 'Birdie';
        if (diff === 0) return 'Par';
        if (diff === 1) return 'Bogey';
        if (diff === 2) return 'Double Bogey';
        return `+${diff}`;
    }

    getShareText() {
        const d = new Date();
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const diff = this.totalStrokes - this.course.par;
        const scoreStr = diff === 0 ? 'E' : (diff > 0 ? `+${diff}` : `${diff}`);

        let text = `🏝️⛳ Bogey Archipelago ${dateStr}\n`;
        text += `Score: ${this.totalStrokes} (${scoreStr})\n\n`;

        for (let i = 0; i < this.sinkOrder.length; i++) {
            const holeIdx = this.sinkOrder[i];
            const hole = this.course.holes[holeIdx];
            const strokes = this.holeStrokes[holeIdx];
            const diff = strokes - hole.par;
            if (diff <= -2) text += '🟡';      // eagle+
            else if (diff === -1) text += '🟢';  // birdie
            else if (diff === 0) text += '⚪';   // par
            else if (diff === 1) text += '🟠';   // bogey
            else text += '🔴';                    // double+
        }
        text += '\n';
        return text;
    }
}
