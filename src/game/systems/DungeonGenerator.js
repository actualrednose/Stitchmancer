/**
 * DungeonGenerator.js — procedural floor layout generation.
 *
 * Algorithm overview:
 *   1. Place a start room at grid (0, 0).
 *   2. Randomly grow the layout: pick a random existing room + random direction,
 *      add a new room there if the cell is empty. Repeat until target room count.
 *   3. Run BFS from the start room to find the farthest room — that becomes
 *      the boss room.
 *   4. Assign room types (ENEMY, EMPTY, TREASURE) to the remaining rooms,
 *      guaranteeing at least 50% are ENEMY.
 *
 * Rooms are placed on an integer grid (gx, gy). Two rooms are neighbors if
 * they share an edge — that means a door connects them. The rooms Map is
 * keyed by "gx,gy" strings.
 */

import { CONFIG } from '../config.js';
import { rng, reseed } from '../rng.js';

// Cardinal directions: N=up, E=right, S=down, W=left
const DIRS = [
  { name: 'N', dx: 0, dy: -1 },
  { name: 'E', dx: 1, dy: 0 },
  { name: 'S', dx: 0, dy: 1 },
  { name: 'W', dx: -1, dy: 0 },
];

/** Convert grid coordinates to a Map key string. */
function key(gx, gy) {
  return `${gx},${gy}`;
}

/**
 * Room — a single room in the dungeon.
 *
 * Properties:
 *   gx, gy        — grid position (integer)
 *   id            — unique numeric ID
 *   neighbors     — { N, E, S, W } → Room | null. Non-null means a door connects them.
 *   cleared       — true once all enemies are dead / potion collected
 *   isStart       — true for the starting room
 *   isBoss        — true for the boss room
 *   visited       — true once the player has entered (for mini-map reveal)
 *   droppedPickups — body parts / potions dropped here but not yet collected
 *   type          — 'START' | 'ENEMY' | 'EMPTY' | 'TREASURE' | 'BOSS'
 */
export class Room {
  constructor(gx, gy, id) {
    this.gx = gx;
    this.gy = gy;
    this.id = id;
    this.neighbors = { N: null, E: null, S: null, W: null };
    this.cleared = false;
    this.isStart = false;
    this.isBoss = false;
    this.visited = false;
    this.droppedPickups = [];
    this.type = 'ENEMY';
  }

  /** Returns true if this room has at least one neighbor (i.e., has doors). */
  hasDoors() {
    return Object.values(this.neighbors).some(n => n !== null);
  }
}

/**
 * Floor — the entire dungeon for one level.
 *
 * Contains a Map of all rooms, plus keys for the start and boss rooms.
 */
export class Floor {
  constructor(rooms, startRoomKey, bossRoomKey, floorIndex, seed) {
    this.rooms = rooms;               // Map<"gx,gy", Room>
    this.startRoomKey = startRoomKey;
    this.bossRoomKey = bossRoomKey;
    this.floorIndex = floorIndex;
    this.seed = seed;                 // for debugging/reproduction
  }

  /** Get a room by grid coordinates, or null if none exists there. */
  getRoom(gx, gy) {
    return this.rooms.get(key(gx, gy)) || null;
  }

  /** Convenience getter for the start room. */
  get start() {
    return this.rooms.get(this.startRoomKey);
  }

  /** Convenience getter for the boss room. */
  get boss() {
    return this.rooms.get(this.bossRoomKey);
  }
}

/**
 * Generate a complete floor layout.
 *
 * @param {number} floorIndex — which floor (1, 2, 3, ...)
 * @param {number} [seed] — optional seed for reproducible layouts. If
 *   omitted, a new random seed is generated and stored on the Floor.
 * @returns {Floor}
 */
export function generateFloor(floorIndex = 1, seed) {
  const { MIN_ROOMS, MAX_ROOMS, ROOMS_PER_FLOOR } = CONFIG.FLOOR;

  // Seed the RNG for this floor — either with the provided seed (for
  // reproducibility) or a fresh random one.
  const actualSeed = (seed != null) ? seed : reseed();

  // Each subsequent floor adds ROOMS_PER_FLOOR to both min and max room
  // counts. Floor 1: 7-14, Floor 2: 9-16, Floor 3: 11-18, etc.
  const floorBonus = ROOMS_PER_FLOOR * (floorIndex - 1);
  const minRooms = MIN_ROOMS + floorBonus;
  const maxRooms = MAX_ROOMS + floorBonus;

  // Pick a random target room count within the configured range
  const target = rng.int(minRooms, maxRooms);

  const rooms = new Map();
  let nextId = 0;

  /** Helper: create a room at (gx, gy), add it to the map, and return it. */
  const addRoom = (gx, gy) => {
    const room = new Room(gx, gy, nextId++);
    rooms.set(key(gx, gy), room);
    return room;
  };

  // --- Step 1: Seed the start room at (0, 0) ---
  const start = addRoom(0, 0);
  start.isStart = true;
  const startRoomKey = key(0, 0);

  // --- Step 2: Randomly grow the layout ---
  // Pick a random existing room, pick a random direction, try to add a new
  // room there. Repeat until we hit the target count or run out of attempts.
  let attempts = 0;
  const maxAttempts = target * 8;

  while (rooms.size < target && attempts < maxAttempts) {
    attempts++;
    const allRooms = Array.from(rooms.values());
    const seed = allRooms[rng.int(0, allRooms.length - 1)];
    const dir = DIRS[rng.int(0, DIRS.length - 1)];
    const nx = seed.gx + dir.dx;
    const ny = seed.gy + dir.dy;

    // Skip if a room already exists at that position
    if (rooms.has(key(nx, ny))) continue;

    // Create the new room and link it bidirectionally to the seed room
    const newRoom = addRoom(nx, ny);
    seed.neighbors[dir.name] = newRoom;
    newRoom.neighbors[opposite(dir.name)] = seed;
  }

  // --- Step 3: Find the boss room (farthest from start by BFS hop count) ---
  const distances = bfsDistances(start);
  let bossRoom = start;
  let bossDist = 0;
  for (const [k, d] of distances) {
    if (d > bossDist) {
      bossDist = d;
      bossRoom = rooms.get(k);
    }
  }
  bossRoom.isBoss = true;
  bossRoom.type = 'BOSS';
  const bossRoomKey = key(bossRoom.gx, bossRoom.gy);

  // --- Step 4: Assign room types to the remaining rooms ---
  start.type = 'STARTER';
  const contentRooms = Array.from(rooms.values()).filter(r => !r.isStart && !r.isBoss);
  assignRoomTypes(contentRooms);

  return new Floor(rooms, startRoomKey, bossRoomKey, floorIndex, actualSeed);
}

/**
 * Assign room types (ENEMY, EMPTY, TREASURE) to content rooms.
 *
 * Uses weighted distribution from CONFIG.FLOOR.ROOM_TYPE_WEIGHTS.
 * Current weights: ENEMY=3, EMPTY=2, TREASURE=1 (i.e. 3/6, 2/6, 1/6).
 * Types are shuffled randomly and assigned.
 */
function assignRoomTypes(contentRooms) {
  const n = contentRooms.length;
  if (n === 0) return;

  const weights = CONFIG.FLOOR.ROOM_TYPE_WEIGHTS;
  const totalWeight = weights.ENEMY + weights.EMPTY + weights.TREASURE;

  // Calculate counts proportional to weights
  let enemyCount = Math.round(n * weights.ENEMY / totalWeight);
  let emptyCount = Math.round(n * weights.EMPTY / totalWeight);
  let treasureCount = n - enemyCount - emptyCount;
  // Fix any rounding discrepancy (treasure absorbs the remainder)
  if (treasureCount < 0) { emptyCount += treasureCount; treasureCount = 0; }

  // Build the type array
  const types = [];
  for (let i = 0; i < enemyCount; i++) types.push('ENEMY');
  for (let i = 0; i < emptyCount; i++) types.push('EMPTY');
  for (let i = 0; i < treasureCount; i++) types.push('TREASURE');

  // Fisher-Yates shuffle
  for (let i = types.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [types[i], types[j]] = [types[j], types[i]];
  }

  // Assign each room a type
  for (let i = 0; i < contentRooms.length; i++) {
    contentRooms[i].type = types[i];
  }
}

/** Get the opposite direction name (N↔S, E↔W). */
function opposite(dirName) {
  return { N: 'S', S: 'N', E: 'W', W: 'E' }[dirName];
}

/**
 * BFS from the start room, returning a Map of room key → hop distance.
 * Used to find the farthest room (which becomes the boss room).
 */
function bfsDistances(startRoom) {
  const distances = new Map();
  distances.set(key(startRoom.gx, startRoom.gy), 0);
  const queue = [startRoom];

  while (queue.length) {
    const r = queue.shift();
    const d = distances.get(key(r.gx, r.gy));

    for (const n of Object.values(r.neighbors)) {
      if (!n) continue;
      const k = key(n.gx, n.gy);
      if (distances.has(k)) continue;
      distances.set(k, d + 1);
      queue.push(n);
    }
  }

  return distances;
}
