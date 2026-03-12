const ObstacleType = {
    WATER: 'water',
    SAND: 'sand',
    WALL: 'wall',
    TREE: 'tree',
};

class Hole {
    constructor(x, y, index, par) {
        this.x = x;
        this.y = y;
        this.index = index;  // 0-4
        this.par = par;
        this.sunk = false;
    }
}

class Obstacle {
    constructor(type, x, y, props) {
        this.type = type;
        this.x = x;
        this.y = y;
        Object.assign(this, props);
    }
}

class Course {
    constructor() {
        this.holes = [];
        this.obstacles = [];
        this.tee = { x: 0, y: 0 };
        this.par = 0;
    }

    reset() {
        this.holes.forEach(h => h.sunk = false);
    }
}
