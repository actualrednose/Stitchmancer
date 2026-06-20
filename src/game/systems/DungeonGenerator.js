import { CONFIG } from '../config.js';
const DIRS = [{ name: 'N', dx: 0, dy: -1 }, { name: 'E', dx: 1, dy: 0 }, { name: 'S', dx: 0, dy: 1 }, { name: 'W', dx: -1, dy: 0 }];
function key(gx, gy) { return `${gx},${gy}`; }
export class Room {
  constructor(gx, gy, id) { this.gx = gx; this.gy = gy; this.id = id; this.neighbors = { N: null, E: null, S: null, W: null }; this.cleared = false; this.isStart = false; this.isBoss = false; this.visited = false; this.droppedPickups = []; this.type = 'ENEMY'; }
  hasDoors() { return Object.values(this.neighbors).some(n => n !== null); }
}
export class Floor {
  constructor(rooms, startRoomKey, bossRoomKey, floorIndex) { this.rooms = rooms; this.startRoomKey = startRoomKey; this.bossRoomKey = bossRoomKey; this.floorIndex = floorIndex; }
  getRoom(gx, gy) { return this.rooms.get(key(gx, gy)) || null; }
  get start() { return this.rooms.get(this.startRoomKey); }
  get boss() { return this.rooms.get(this.bossRoomKey); }
}
export function generateFloor(floorIndex = 1) {
  const { MIN_ROOMS, MAX_ROOMS } = CONFIG.FLOOR;
  const target = MIN_ROOMS + Math.floor(Math.random() * (MAX_ROOMS - MIN_ROOMS + 1));
  const rooms = new Map(); let nextId = 0;
  const addRoom = (gx, gy) => { const room = new Room(gx, gy, nextId++); rooms.set(key(gx, gy), room); return room; };
  const start = addRoom(0, 0); start.isStart = true; const startRoomKey = key(0, 0);
  let attempts = 0; const maxAttempts = target * 8;
  while (rooms.size < target && attempts < maxAttempts) {
    attempts++; const allRooms = Array.from(rooms.values()); const seed = allRooms[Math.floor(Math.random() * allRooms.length)];
    const dir = DIRS[Math.floor(Math.random() * DIRS.length)]; const nx = seed.gx + dir.dx; const ny = seed.gy + dir.dy;
    if (rooms.has(key(nx, ny))) continue;
    const newRoom = addRoom(nx, ny); seed.neighbors[dir.name] = newRoom; newRoom.neighbors[opposite(dir.name)] = seed;
  }
  const distances = bfsDistances(start); let bossRoom = start; let bossDist = 0;
  for (const [k, d] of distances) { if (d > bossDist) { bossDist = d; bossRoom = rooms.get(k); } }
  bossRoom.isBoss = true; bossRoom.type = 'BOSS'; const bossRoomKey = key(bossRoom.gx, bossRoom.gy);
  start.type = 'START';
  const contentRooms = Array.from(rooms.values()).filter(r => !r.isStart && !r.isBoss);
  assignRoomTypes(contentRooms);
  return new Floor(rooms, startRoomKey, bossRoomKey, floorIndex);
}
function assignRoomTypes(contentRooms) {
  const n = contentRooms.length; if (n === 0) return;
  const weights = CONFIG.FLOOR.ROOM_TYPE_WEIGHTS; const minEnemy = Math.ceil(n * 0.5); const remaining = n - minEnemy;
  const nonEnemyTotal = weights.EMPTY + weights.TREASURE;
  let emptyCount = Math.round(remaining * weights.EMPTY / nonEnemyTotal); let treasureCount = remaining - emptyCount;
  if (emptyCount + treasureCount !== remaining) treasureCount = remaining - emptyCount;
  const types = [];
  for (let i = 0; i < minEnemy; i++) types.push('ENEMY');
  for (let i = 0; i < emptyCount; i++) types.push('EMPTY');
  for (let i = 0; i < treasureCount; i++) types.push('TREASURE');
  for (let i = types.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [types[i], types[j]] = [types[j], types[i]]; }
  for (let i = 0; i < contentRooms.length; i++) contentRooms[i].type = types[i];
}
function opposite(dirName) { return { N: 'S', S: 'N', E: 'W', W: 'E' }[dirName]; }
function bfsDistances(startRoom) {
  const distances = new Map(); distances.set(key(startRoom.gx, startRoom.gy), 0); const queue = [startRoom];
  while (queue.length) { const r = queue.shift(); const d = distances.get(key(r.gx, r.gy)); for (const n of Object.values(r.neighbors)) { if (!n) continue; const k = key(n.gx, n.gy); if (distances.has(k)) continue; distances.set(k, d + 1); queue.push(n); } }
  return distances;
}
