// Mulberry32 PRNG — deterministic random from a 32-bit seed
function mulberry32(seed) {
    return function () {
        seed |= 0;
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function hashDateString(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        hash = ((hash << 5) - hash + ch) | 0;
    }
    return hash >>> 0;
}

function getDailySeed() {
    const d = new Date();
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return hashDateString(dateStr);
}

class SeededRandom {
    constructor(seed) {
        this._next = mulberry32(seed);
    }

    // [0, 1)
    random() {
        return this._next();
    }

    // [min, max)
    range(min, max) {
        return min + this.random() * (max - min);
    }

    // integer [min, max]
    int(min, max) {
        return Math.floor(this.range(min, max + 1));
    }

    // pick from array
    pick(arr) {
        return arr[Math.floor(this.random() * arr.length)];
    }
}
