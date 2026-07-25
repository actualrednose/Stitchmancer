import Phaser from 'phaser';
import { CONFIG, hexToInt } from '../config.js';
import Player from '../Player.js';
import Crawler from '../Crawler.js';
import Shade from '../Shade.js';
import Shambler from '../Shambler.js';
import Gaolman from '../Gaolman.js';
import RotRat from '../RotRat.js';
import Tormentor from '../Tormentor.js';
import Maiden from '../Maiden.js';
import Boss from '../Boss.js';
import Projectile from '../Projectile.js';
import BodyPartPickup from '../BodyPartPickup.js';
import HealthPotion from '../HealthPotion.js';
import { generateFloor } from '../systems/DungeonGenerator.js';
import { rollBodyPart, rollEnemyDrop } from '../data/bodyParts.js';
import { getGraftFlavor } from '../data/graftFlavor.js';
import { GraftManager, SLOT } from '../systems/GraftManager.js';
import audio from '../AudioManager.js';
import { spawnBurst } from '../ParticleBurst.js';
import RoomTemplateLoader from '../systems/RoomTemplateLoader.js';

export default class GameScene extends Phaser.Scene {
  constructor() { super('GameScene'); }

  preload() {
    const bp = (typeof window !== 'undefined' && window.location.origin) ? window.location.origin : '';
    this.load.image('player-torso', `${bp}/sprites/player/default-torso.png`);
    this.load.image('player-head', `${bp}/sprites/player/default-head.png`);
    this.load.image('player-arm', `${bp}/sprites/player/default-arm.png`);
    this.load.image('player-leg', `${bp}/sprites/player/default-leg.png`);
    this.load.image('shambler', `${bp}/sprites/enemies/shambler.png`);
    // Gaolman sprites live in "Enemy Sprites" (note the space — URL-encoded).
    this.load.image('gaolman', `${bp}/Enemy%20Sprites/Gaolman.png`);
    this.load.image('gaolman_bone', `${bp}/Enemy%20Sprites/Gaolman_Bone.png`);
    this.load.image('shambler_arm', `${bp}/sprites/player/Gaol/shambler_arm.png`);
    this.load.image('shambler_leg', `${bp}/sprites/player/Gaol/shambler_leg.png`);
    this.load.image('shambler_head', `${bp}/sprites/player/Gaol/shambler_head.png`);
    // Load tilesets for all floor themes
    for (const theme of CONFIG.FLOOR_THEMES) {
      const t = theme.toLowerCase();
      for (let n = 1; n <= 5; n++) {
        this.load.image(`tileset_${t}_${n}`, `${bp}/tilesets/tileset_${t}_${n}.png`);
      }
    }
  }

  async create() {
    // First floor is always Gaol
    this.floorTheme = 'Gaol';

    // Load room templates before building the first room
    await RoomTemplateLoader.loadAllTemplates();

    this.floor = generateFloor(1); this.currentRoom = this.floor.start; this.currentRoom.visited = true;
    this.enemies = []; this.projectiles = []; this.pickups = []; this.traps = []; this.boss = null; this.bossDefeated = false;
    this.paused = false; this.hitStopUntil = 0;
    this.stats = { roomsVisited: 1, enemiesKilled: 0, graftsCollected: 0, floorReached: this.floor.floorIndex };
    this.persistentGrafts = new GraftManager(); this.persistentHp = CONFIG.PLAYER.MAX_HP; this.persistentGodMode = false;
    this.consecutiveNonDropKills = 0; // pity drop counter — forces a drop at PITY_DROP_THRESHOLD
    this._ensureShadowTexture(); // create soft radial-gradient shadow texture (cached globally)
    this._buildRoom(this.currentRoom, null);
    this.input.keyboard.on('keydown-ESC', () => { if (this.player?.dead || this.bossDefeated) { this.scene.stop('UIScene'); this.scene.start('MenuScene'); return; } if (this.paused) this._resume(); else this._pause(); });
    this.input.keyboard.on('keydown-Q', () => { if (this.paused) { this.scene.stop('UIScene'); this.scene.start('MenuScene'); } });
    this.input.keyboard.on('keydown-R', () => { if (this.player?.dead || this.bossDefeated) { this.scene.stop('UIScene'); this.scene.restart(); this.scene.launch('UIScene'); } });
  }

  _pause() {
    if (this.paused) return; this.paused = true; this.physics.pause(); this.scene.pause('UIScene'); audio.play('pause');
    const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM; const overlay = this.add.rectangle(RW / 2, RH / 2, RW, RH, 0x000000, 0.75); overlay.setDepth(2000);
    const title = this.add.text(RW / 2, RH / 2 - 40, 'PAUSED', { fontFamily: 'Courier New, monospace', fontSize: '56px', color: '#e4e4e7', fontStyle: 'bold', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5).setDepth(2001);
    const prompt = this.add.text(RW / 2, RH / 2 + 30, '[ ESC ] resume       [ Q ] quit to menu', { fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#a1a1aa' }).setOrigin(0.5).setDepth(2001);
    this._pauseElements = [overlay, title, prompt];
  }
  _resume() { if (!this.paused) return; this.paused = false; this.physics.resume(); this.scene.resume('UIScene'); if (this._pauseElements) { for (const el of this._pauseElements) { if (el && el.active) el.destroy(); } this._pauseElements = null; } audio.play('resume'); }

  shake(d, i) { this.cameras.main.shake(d, i / 100); }
  hitStop(d) { this.hitStopUntil = Math.max(this.hitStopUntil, this.time.now + d); }
  burst(x, y, color, opts) { spawnBurst(this, x, y, { color, ...opts }); }

  _buildRoom(room, enteredFromDir) {
    const { WIDTH: RW, HEIGHT: RH, WALL_THICKNESS: WT, DOOR_WIDTH: DW } = CONFIG.ROOM;
    const wallColor = hexToInt(CONFIG.COLORS.WALL), floorColor = hexToInt(CONFIG.COLORS.FLOOR);
    this.enemies = []; this.projectiles = []; this.pickups = []; this.traps = [];
    this.physics.world.setBounds(0, 0, RW, RH);

    // Check for a room template for this floor theme + room type
    const template = RoomTemplateLoader.getTemplate(this.floorTheme, room.type);
    console.log('[GameScene] _buildRoom:', this.floorTheme, room.type, 'template found:', !!template);
    if (template) {
      this._buildRoomFromTemplate(room, enteredFromDir, template);
      return;
    }

    // Fallback: procedural room (existing logic)
    this.add.rectangle(RW / 2, RH / 2, RW, RH, floorColor);
    this.walls = this.physics.add.staticGroup();
    this._buildWallWithDoor('N', WT, DW, wallColor); this._buildWallWithDoor('S', WT, DW, wallColor);
    this._buildWallWithDoor('E', WT, DW, wallColor); this._buildWallWithDoor('W', WT, DW, wallColor);
    let px = RW / 2, py = RH / 2;
    if (enteredFromDir) { const opp = { N: 'S', S: 'N', E: 'W', W: 'E' }[enteredFromDir]; const sp = this._doorSpawnPosition(opp); px = sp.x; py = sp.y; }
    this.player = new Player(this, px, py); this.physics.add.collider(this.player.sprite, this.walls);
    if (this.persistentHp != null) { this.player.hp = this.persistentHp; if (this.player.hp <= 0) this.player.hp = 1; }
    if (this.persistentGrafts) { for (const slot of Object.values(SLOT)) { const part = this.persistentGrafts.getPart(slot); if (part) this.player.grafts.equip(part); } this.player._applyStatMods(); this.player._refreshGraftIndicators(); this.player._emitGraftsChanged(); }
    this.cameras.main.setBounds(0, 0, RW, RH); this.cameras.main.centerOn(RW / 2, RH / 2);
    const typeLabel = { STARTER: { text: 'START', color: '#4ade80' }, START: { text: 'START', color: '#4ade80' }, ENEMY: { text: 'ROOM', color: '#52525b' }, EMPTY: { text: 'EMPTY ROOM', color: '#52525b' }, TREASURE: { text: 'TREASURE', color: '#facc15' }, BOSS: { text: 'BOSS ROOM', color: '#dc2626' } }[room.type] || { text: 'ROOM', color: '#52525b' };
    this.add.text(RW / 2, 60, typeLabel.text, { fontFamily: 'Courier New, monospace', fontSize: '16px', color: typeLabel.color, fontStyle: 'bold' }).setOrigin(0.5);
    this.add.text(RW / 2, RH - 30, `floor ${this.floor.floorIndex}  room (${room.gx}, ${room.gy})  ${room.type}`, { fontFamily: 'Courier New, monospace', fontSize: '12px', color: '#3f3f46' }).setOrigin(0.5);
    this.locked = false;
    if (room.type === 'ENEMY' && !room.cleared) { const { MIN, MAX } = CONFIG.CRAWLER.SPAWN_PER_ROOM; const count = MIN + Math.floor(Math.random() * (MAX - MIN + 1)); for (let i = 0; i < count; i++) { let ex, ey, a = 0; do { ex = 100 + Math.random() * (RW - 200); ey = 100 + Math.random() * (RH - 200); a++; } while (a < 20 && Math.hypot(ex - px, ey - py) < 250); let enemy; const roll = Math.random(); const shadeW = CONFIG.SHADE.SPAWN_WEIGHT; const gaolmanW = CONFIG.GAOLMAN.SPAWN_WEIGHT; const rotratW = CONFIG.ROTRAT.SPAWN_WEIGHT; const tormentorW = CONFIG.TORMENTOR.SPAWN_WEIGHT; const maidenW = CONFIG.MAIDEN.SPAWN_WEIGHT; if (roll < shadeW) enemy = new Shade(this, ex, ey); else if (roll < shadeW + gaolmanW) enemy = new Gaolman(this, ex, ey); else if (roll < shadeW + gaolmanW + rotratW) enemy = new RotRat(this, ex, ey); else if (roll < shadeW + gaolmanW + rotratW + tormentorW) enemy = new Tormentor(this, ex, ey); else if (roll < shadeW + gaolmanW + rotratW + tormentorW + maidenW) enemy = new Maiden(this, ex, ey); else if (roll < shadeW + gaolmanW + rotratW + tormentorW + maidenW + 0.3) enemy = new Shambler(this, ex, ey); else enemy = new Crawler(this, ex, ey); this.enemies.push(enemy); this.physics.add.collider(enemy.sprite, this.walls); } if (this.enemies.length > 0) { this.locked = true; this._renderLockedDoors(); } }
    else if (room.type === 'TREASURE' && !room.cleared) { const has = (room.droppedPickups || []).some(s => s.kind === 'potion'); if (!has) { const potion = new HealthPotion(this, RW / 2, RH / 2); this.pickups.push(potion); } }
    else if (room.type === 'BOSS' && !room.cleared) { this.boss = new Boss(this, RW / 2, RH / 2); this.enemies.push(this.boss); this.physics.add.collider(this.boss.sprite, this.walls); this.locked = true; this._renderLockedDoors(); }
    for (const enemy of this.enemies) { this.physics.add.overlap(this.player.sprite, enemy.sprite, () => { if (!enemy.alive || this.player.dead) return; if (!enemy.contactDamage) return; const now = this.time.now; if (now < this.player.invulnUntil) return; const kdx = this.player.sprite.x - enemy.x, kdy = this.player.sprite.y - enemy.y, len = Math.max(Math.hypot(kdx, kdy), 1); this.player.takeDamage(enemy.contactDamage, { x: kdx / len, y: kdy / len }); this.persistentHp = this.player.hp; this.events.emit('player-hp-changed', { hp: this.player.hp, max: this.player.maxHp }); const ib = enemy.isBoss; if (ib) { this.shake(CONFIG.JUICE.SCREEN_SHAKE.BOSS_CHARGE.duration, CONFIG.JUICE.SCREEN_SHAKE.BOSS_CHARGE.intensity); this.hitStop(CONFIG.JUICE.HIT_STOP.BOSS_CHARGE); } else this.shake(CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.duration, CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.intensity); audio.play('playerHurt'); if (this.player.thornsDamage > 0 && enemy.alive) { enemy.takeDamage(this.player.thornsDamage, { x: -kdx / len, y: -kdy / len }); } }); }
    if (room.droppedPickups && room.droppedPickups.length > 0) { for (const spec of room.droppedPickups) { if (spec.kind === 'potion') { this.pickups.push(new HealthPotion(this, spec.x, spec.y)); } else { this.pickups.push(new BodyPartPickup(this, spec.x, spec.y, spec.part)); } } }
    this._spawnDustMotes();
    this._transitioning = false;
    this.events.emit('room-entered', { room, floor: this.floor }); this.events.emit('player-hp-changed', { hp: this.player.hp, max: this.player.maxHp });
  }

  /**
   * Build a room from a hand-authored template JSON.
   * Renders tiles, custom walls, and objects (spawners, items, boss, props, traps)
   * as specified in the template. Border walls + doors are still generated
   * procedurally based on the room's neighbors.
   */
  _buildRoomFromTemplate(room, enteredFromDir, template) {
    const { WIDTH: RW, HEIGHT: RH, WALL_THICKNESS: WT, DOOR_WIDTH: DW } = CONFIG.ROOM;
    const wallColor = hexToInt(CONFIG.COLORS.WALL), floorColor = hexToInt(CONFIG.COLORS.FLOOR);
    this.enemies = []; this.projectiles = []; this.pickups = []; this.traps = [];
    this.physics.world.setBounds(0, 0, RW, RH);

    const ts = template.tileset || 'tileset_gaol_1';
    const tileSize = 18;
    const tileScale = 32 / 18;
    const TILESET_COLS = 8;
    const GRID = 32;
    const DEFAULT_FLOOR_TILE = 16; // tile 17 (0-indexed)

    // Helper to render a tile from the tileset
    const renderTile = (x, y, tileId, depth) => {
      if (!this.textures.exists(ts)) return;
      const srcCol = tileId % TILESET_COLS;
      const srcRow = Math.floor(tileId / TILESET_COLS);
      const sprite = this.add.image(x + GRID / 2, y + GRID / 2, ts);
      sprite.setCrop(srcCol * tileSize, srcRow * tileSize, tileSize, tileSize);
      sprite.setOrigin(0, 0);
      sprite.x = x - srcCol * tileSize * tileScale;
      sprite.y = y - srcRow * tileSize * tileScale;
      sprite.setScale(tileScale);
      sprite.setDepth(depth);
    };

    // 1. Auto-render default floor tile on all non-edge cells
    const cols = Math.floor(RW / GRID);
    const rows = Math.floor(RH / GRID);
    for (let gy = 1; gy < rows - 1; gy++) {
      for (let gx = 1; gx < cols - 1; gx++) {
        renderTile(gx * GRID, gy * GRID, DEFAULT_FLOOR_TILE, 1);
      }
    }

    // 2. Auto-render edge wall tiles (same layout as editor), but skip
    //    cells that fall inside a door opening on walls with neighbors.
    //    Corners: TL=0, TR=1, BL=8, BR=9; left=2, top=3, bottom=10, right=11
    const doorHalf = DW / 2;
    const doorCenterX = RW / 2;
    const doorCenterY = RH / 2;
    // A grid cell is skipped if its pixel range overlaps the door opening.
    const cellOverlapsDoor = (cellStart, doorCenter) => {
      const cellEnd = cellStart + GRID;
      return cellEnd > doorCenter - doorHalf && cellStart < doorCenter + doorHalf;
    };
    const hasDoorN = this.currentRoom.neighbors.N !== null;
    const hasDoorS = this.currentRoom.neighbors.S !== null;
    const hasDoorE = this.currentRoom.neighbors.E !== null;
    const hasDoorW = this.currentRoom.neighbors.W !== null;

    renderTile(0, 0, 0, 0.5);                              // top-left
    renderTile((cols - 1) * GRID, 0, 1, 0.5);              // top-right
    renderTile(0, (rows - 1) * GRID, 8, 0.5);              // bottom-left
    renderTile((cols - 1) * GRID, (rows - 1) * GRID, 9, 0.5); // bottom-right
    for (let c = 1; c < cols - 1; c++) {
      const cx = c * GRID;
      if (!(hasDoorN && cellOverlapsDoor(cx, doorCenterX))) {
        renderTile(cx, 0, 3, 0.5);                         // top wall
      }
      if (!(hasDoorS && cellOverlapsDoor(cx, doorCenterX))) {
        renderTile(cx, (rows - 1) * GRID, 10, 0.5);        // bottom wall
      }
    }
    for (let r = 1; r < rows - 1; r++) {
      const ry = r * GRID;
      if (!(hasDoorW && cellOverlapsDoor(ry, doorCenterY))) {
        renderTile(0, ry, 2, 0.5);                         // left wall
      }
      if (!(hasDoorE && cellOverlapsDoor(ry, doorCenterY))) {
        renderTile((cols - 1) * GRID, ry, 11, 0.5);        // right wall
      }
    }

    // 3. Render user-placed tiles from template (on top of default floor)
    if (template.tiles) {
      for (const t of template.tiles) {
        renderTile(t.x, t.y, t.t, t.layer === 'overlay' ? 5 : 1);
      }
    }

    // Border walls (procedural physics, based on neighbors)
    this.walls = this.physics.add.staticGroup();
    this._buildWallWithDoor('N', WT, DW, wallColor);
    this._buildWallWithDoor('S', WT, DW, wallColor);
    this._buildWallWithDoor('E', WT, DW, wallColor);
    this._buildWallWithDoor('W', WT, DW, wallColor);

    // Custom walls from template
    if (template.objects) {
      for (const obj of template.objects) {
        if (obj.type === 'wall') {
          const rect = this.add.rectangle(obj.x + obj.w / 2, obj.y + obj.h / 2, obj.w, obj.h, wallColor, 0);
          this.physics.add.existing(rect, true);
          this.walls.add(rect);
        }
      }
    }

    // Player spawn
    let px = RW / 2, py = RH / 2;
    if (enteredFromDir) {
      const opp = { N: 'S', S: 'N', E: 'W', W: 'E' }[enteredFromDir];
      const sp = this._doorSpawnPosition(opp); px = sp.x; py = sp.y;
    }
    this.player = new Player(this, px, py);
    this.physics.add.collider(this.player.sprite, this.walls);

    // Apply persistent state
    if (this.persistentHp != null) { this.player.hp = this.persistentHp; if (this.player.hp <= 0) this.player.hp = 1; }
    if (this.persistentGrafts) {
      for (const slot of Object.values(SLOT)) {
        const part = this.persistentGrafts.getPart(slot);
        if (part) this.player.grafts.equip(part);
      }
      this.player._applyStatMods(); this.player._refreshGraftIndicators(); this.player._emitGraftsChanged();
    }
    if (this.persistentGodMode) this.player.godMode = this.persistentGodMode;

    this.cameras.main.setBounds(0, 0, RW, RH);
    this.cameras.main.centerOn(RW / 2, RH / 2);

    // Room label
    const typeLabel = { STARTER: { text: 'START', color: '#4ade80' }, START: { text: 'START', color: '#4ade80' }, ENEMY: { text: 'ROOM', color: '#52525b' }, EMPTY: { text: 'EMPTY ROOM', color: '#52525b' }, TREASURE: { text: 'TREASURE', color: '#facc15' }, BOSS: { text: 'BOSS ROOM', color: '#dc2626' } }[room.type] || { text: 'ROOM', color: '#52525b' };
    this.add.text(RW / 2, 60, typeLabel.text, { fontFamily: 'Courier New, monospace', fontSize: '16px', color: typeLabel.color, fontStyle: 'bold' }).setOrigin(0.5);
    this.add.text(RW / 2, RH - 30, `${this.floorTheme} — floor ${this.floor.floorIndex}  (${room.gx}, ${room.gy})`, { fontFamily: 'Courier New, monospace', fontSize: '12px', color: '#3f3f46' }).setOrigin(0.5);

    this.locked = false;

    // Spawn objects from template (spawners, items, boss)
    if (template.objects && !room.cleared) {
      for (const obj of template.objects) {
        if (obj.type === 'spawner') {
          for (let i = 0; i < (obj.count || 1); i++) {
            let enemy;
            if (obj.enemy === 'shade') enemy = new Shade(this, obj.x + (i * 20), obj.y);
            else if (obj.enemy === 'shambler') enemy = new Shambler(this, obj.x + (i * 20), obj.y);
            else if (obj.enemy === 'gaolman') enemy = new Gaolman(this, obj.x + (i * 20), obj.y);
            else enemy = new Crawler(this, obj.x + (i * 20), obj.y);
            enemy.sprite.setDepth(3);
            this.enemies.push(enemy);
            this.physics.add.collider(enemy.sprite, this.walls);
          }
        } else if (obj.type === 'item') {
          const potion = new HealthPotion(this, obj.x, obj.y);
          potion.sprite.setDepth(3);
          this.pickups.push(potion);
        } else if (obj.type === 'boss') {
          this.boss = new Boss(this, obj.x, obj.y);
          this.boss.sprite.setDepth(3);
          this.enemies.push(this.boss);
          this.physics.add.collider(this.boss.sprite, this.walls);
        } else if (obj.type === 'trap') {
          this._createTrap(obj.x, obj.y, obj.w, obj.h);
        }
      }
      // Lock the room if enemies spawned
      if (this.enemies.length > 0 && (room.type === 'ENEMY' || room.type === 'BOSS')) {
        this.locked = true;
        this._renderLockedDoors();
      }
    }

    // Set up enemy contact damage
    for (const enemy of this.enemies) {
      this.physics.add.overlap(this.player.sprite, enemy.sprite, () => {
        if (!enemy.alive || this.player.dead) return;
        if (!enemy.contactDamage) return;  // skip enemies with no contact damage (Gaolman, Tormentor, Maiden)
        const now = this.time.now;
        if (now < this.player.invulnUntil) return;
        const kdx = this.player.sprite.x - enemy.x, kdy = this.player.sprite.y - enemy.y;
        const len = Math.max(Math.hypot(kdx, kdy), 1);
        this.player.takeDamage(enemy.contactDamage, { x: kdx / len, y: kdy / len });
        this.persistentHp = this.player.hp;
        this.events.emit('player-hp-changed', { hp: this.player.hp, max: this.player.maxHp });
        if (enemy.isBoss) {
          this.shake(CONFIG.JUICE.SCREEN_SHAKE.BOSS_CHARGE.duration, CONFIG.JUICE.SCREEN_SHAKE.BOSS_CHARGE.intensity);
          this.hitStop(CONFIG.JUICE.HIT_STOP.BOSS_CHARGE);
        } else {
          this.shake(CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.duration, CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.intensity);
        }
        audio.play('playerHurt');
        // Maiden Leg thorns: enemy takes damage when it hits the player
        if (this.player.thornsDamage > 0 && enemy.alive) {
          enemy.takeDamage(this.player.thornsDamage, { x: -kdx / len, y: -kdy / len });
        }
      });
    }

    // Restore dropped pickups
    if (room.droppedPickups && room.droppedPickups.length > 0) {
      for (const spec of room.droppedPickups) {
        if (spec.kind === 'potion') this.pickups.push(new HealthPotion(this, spec.x, spec.y));
        else this.pickups.push(new BodyPartPickup(this, spec.x, spec.y, spec.part));
      }
    }

    this._spawnDustMotes();
    this._transitioning = false;
    this.events.emit('room-entered', { room, floor: this.floor });
    this.events.emit('player-hp-changed', { hp: this.player.hp, max: this.player.maxHp });
  }

  _buildWallWithDoor(dir, thickness, doorWidth, color) {
    const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM; const hasNeighbor = this.currentRoom.neighbors[dir] !== null;
    const leadsToBoss = hasNeighbor && this.currentRoom.neighbors[dir].isBoss; const dfc = leadsToBoss ? hexToInt(CONFIG.COLORS.LOCKED_DOOR) : color;
    let x, y, w, h, doorCenter;
    if (dir === 'N' || dir === 'S') { w = RW; h = thickness; x = RW / 2; y = (dir === 'N') ? thickness / 2 : RH - thickness / 2; doorCenter = RW / 2; } else { w = thickness; h = RH; x = (dir === 'W') ? thickness / 2 : RW - thickness / 2; y = RH / 2; doorCenter = RH / 2; }
    const makeRect = (rx, ry, rw, rh, fc = color) => { const rect = this.add.rectangle(rx, ry, rw, rh, fc); this.physics.add.existing(rect, true); this.walls.add(rect); };
    if (!hasNeighbor) { makeRect(x, y, w, h); return; }
    const hd = doorWidth / 2;
    if (dir === 'N' || dir === 'S') { const lw = doorCenter - hd, rw = RW - doorCenter - hd; makeRect(lw / 2, y, lw, thickness); makeRect(RW - rw / 2, y, rw, thickness); if (leadsToBoss) { const ft = 4; const dy = (dir === 'N') ? thickness : RH - thickness - ft; this.add.rectangle(doorCenter, dy + ft / 2, doorWidth, ft, dfc); } }
    else { const th = doorCenter - hd, bh = RH - doorCenter - hd; makeRect(x, th / 2, thickness, th); makeRect(x, RH - bh / 2, thickness, bh); if (leadsToBoss) { const ft = 4; const dx = (dir === 'W') ? thickness : RW - thickness - ft; this.add.rectangle(dx + ft / 2, doorCenter, ft, doorWidth, dfc); } }
  }

  _renderLockedDoors() { if (this.lockedDoorGfx) this.lockedDoorGfx.destroy(); const g = this.add.graphics(); const bc = hexToInt(CONFIG.COLORS.LOCKED_DOOR); g.fillStyle(bc, 0.85); const { WIDTH: RW, HEIGHT: RH, WALL_THICKNESS: WT, DOOR_WIDTH: DW } = CONFIG.ROOM; const hd = DW / 2; for (const dir of ['N', 'E', 'S', 'W']) { if (!this.currentRoom.neighbors[dir]) continue; if (dir === 'N') g.fillRect(RW / 2 - hd, 0, DW, WT); else if (dir === 'S') g.fillRect(RW / 2 - hd, RH - WT, DW, WT); else if (dir === 'W') g.fillRect(0, RH / 2 - hd, WT, DW); else g.fillRect(RW - WT, RH / 2 - hd, WT, DW); } this.lockedDoorGfx = g; }
  _clearLockedDoors() { if (this.lockedDoorGfx) { this.lockedDoorGfx.destroy(); this.lockedDoorGfx = null; } }
  _doorSpawnPosition(d) { const { WIDTH: RW, HEIGHT: RH, WALL_THICKNESS: WT } = CONFIG.ROOM; const o = WT + CONFIG.PLAYER.SIZE / 2 + CONFIG.PLAYER.DOOR_TRIGGER_PADDING; if (d === 'N') return { x: RW / 2, y: o }; if (d === 'S') return { x: RW / 2, y: RH - o }; if (d === 'E') return { x: RW - o, y: RH / 2 }; if (d === 'W') return { x: o, y: RH / 2 }; return { x: RW / 2, y: RH / 2 }; }
  _checkDoorExit() { if (this._transitioning || this.player?.dead || this.locked) return null; const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM; const cx = this.player.sprite.x, cy = this.player.sprite.y, pad = CONFIG.PLAYER.DOOR_TRIGGER_PADDING; if (cy < -pad && this.currentRoom.neighbors.N) return 'N'; if (cy > RH + pad && this.currentRoom.neighbors.S) return 'S'; if (cx > RW + pad && this.currentRoom.neighbors.E) return 'E'; if (cx < -pad && this.currentRoom.neighbors.W) return 'W'; return null; }

  _transitionTo(dir) {
    this._transitioning = true; const nextRoom = this.currentRoom.neighbors[dir]; if (!nextRoom) return;
    if (this.player) { this.persistentHp = this.player.dead ? 0 : this.player.hp; this.persistentGodMode = this.player.godMode; if (this.player.grafts && this.persistentGrafts) { for (const slot of Object.values(SLOT)) { const part = this.player.grafts.getPart(slot); if (part) this.persistentGrafts.equip(part); else this.persistentGrafts.unequip(slot); } } }
    if (this.currentRoom && this.pickups) { this.currentRoom.droppedPickups = this.pickups.filter(p => !p.collected).map(p => { if (p instanceof HealthPotion) return { kind: 'potion', x: p.x, y: p.y }; return { kind: 'part', x: p.x, y: p.y, part: p.part }; }); }
    for (const e of this.enemies) e.destroy(); for (const p of this.projectiles) p.destroy(); for (const p of this.pickups) p.destroy(); for (const t of (this.traps || [])) { if (t.sprite && t.sprite.active) t.sprite.destroy(); } this.boss = null;
    this.walls.clear(true, true); this.player.destroy(); this.children.removeAll();
    this.currentRoom = nextRoom; if (!this.currentRoom.visited) this.stats.roomsVisited++; this.currentRoom.visited = true;
    this._buildRoom(nextRoom, dir);
  }

  spawnProjectile(type, x, y, dirX, dirY, dmgOverride) {
    const p = new Projectile(this, type, x, y, dirX, dirY);
    if (dmgOverride != null) p.damage = dmgOverride;
    // Apply attack range multiplier to player projectiles — extends lifetime
    // so projectiles travel further (range = speed × lifetime).
    if (this.player && this.player.attackRangeMult) {
      p.lifetime *= this.player.attackRangeMult;
    }
    this.projectiles.push(p);
    for (const enemy of this.enemies) { if (!enemy.alive) continue; this.physics.add.overlap(p.sprite, enemy.sprite, () => { if (p.alive && enemy.alive) p.onHitEnemy(enemy); }); }
    if (this.walls) this.physics.add.collider(p.sprite, this.walls, () => { if (p.alive) p.onHitWall(); });
    return p;
  }
  spawnEnemyProjectile(type, x, y, dirX, dirY) { const p = new Projectile(this, type, x, y, dirX, dirY); this.projectiles.push(p); if (this.player && this.player.sprite) this.physics.add.overlap(p.sprite, this.player.sprite, () => { if (p.alive && this.player && !this.player.dead) p.onHitPlayer(this.player); }); if (this.walls) this.physics.add.collider(p.sprite, this.walls, () => { if (p.alive) p.onHitWall(); }); return p; }
  onProjectileDestroyed(p) { const i = this.projectiles.indexOf(p); if (i >= 0) this.projectiles.splice(i, 1); }

  onEnemyKilled(enemy) {
    // Remove from the live enemies array and bump stats.
    const i = this.enemies.indexOf(enemy);
    if (i >= 0) this.enemies.splice(i, 1);
    this.stats.enemiesKilled++;

    // Tormentor Leg: bloodlust — +50% speed for 5s after a kill
    if (this.player && this.player.alive !== false) {
      const hasBloodlust = Object.values(SLOT).some(slot => {
        const part = this.player.grafts.getPart(slot);
        return part && part.bloodlustOnKill;
      });
      if (hasBloodlust && this.player.triggerBloodlust) {
        this.player.triggerBloodlust();
      }
    }

    this._playEnemyDeathEffects(enemy);
    this._rollEnemyDrop(enemy);
    this._checkRoomCleared();
  }

  /** Spawn death particles, SFX, screen shake, and hit-stop for a killed enemy. */
  _playEnemyDeathEffects(enemy) {
    if (enemy.isBoss) {
      this.burst(enemy.x, enemy.y, '#dc2626', CONFIG.JUICE.PARTICLES.BOSS_DEATH);
      audio.play('bossDeath');
      this.shake(CONFIG.JUICE.SCREEN_SHAKE.BOSS_DEATH.duration, CONFIG.JUICE.SCREEN_SHAKE.BOSS_DEATH.intensity);
      this.hitStop(CONFIG.JUICE.HIT_STOP.BOSS_DEATH);
    } else {
      this.burst(enemy.x, enemy.y, enemy.color || '#f87171', CONFIG.JUICE.PARTICLES.ENEMY_DEATH);
      audio.play('enemyDeath');
      this.hitStop(CONFIG.JUICE.HIT_STOP.MELEE_KILL);
    }
  }

  /**
   * Roll whether the killed enemy drops a body-part graft, using the pity
   * system to guarantee a drop after PITY_THRESHOLD consecutive non-drops.
   * Spawns a BodyPartPickup at the enemy's position and records it in the
   * room's persistent droppedPickups list so it survives room transitions.
   */
  _rollEnemyDrop(enemy) {
    const PITY_THRESHOLD = 6;
    if (this.consecutiveNonDropKills === undefined) this.consecutiveNonDropKills = 0;
    const isPity = this.consecutiveNonDropKills >= PITY_THRESHOLD;
    // God mode: 100% drop chance (always drop, no pity counter increment)
    const isGodMode = this.player && this.player.godMode;
    if (isPity || isGodMode || Math.random() < CONFIG.CRAWLER.DROP_CHANCE) {
      const part = enemy.enemyType ? rollEnemyDrop(enemy.enemyType) : rollBodyPart();
      console.log(`[drop] ${enemy.enemyType || 'unknown'} -> ${part.id}${isPity ? ' (pity)' : ''}`);
      this.consecutiveNonDropKills = 0;
      const pickup = new BodyPartPickup(this, enemy.x, enemy.y, part);
      this.pickups.push(pickup);
      if (this.currentRoom.droppedPickups) {
        this.currentRoom.droppedPickups.push({ kind: 'part', x: enemy.x, y: enemy.y, part });
      }
    } else {
      this.consecutiveNonDropKills++;
      console.log(`[drop] ${enemy.enemyType || 'unknown'} -> (no drop, ${this.consecutiveNonDropKills}/${PITY_THRESHOLD} to pity)`);
    }
  }

  /**
   * If the last enemy in the room has been killed, mark the room cleared,
   * unlock the doors, and emit the room-cleared event. Called after every
   * enemy death.
   */
  _checkRoomCleared() {
    if (this.enemies.length === 0 && !this.currentRoom.cleared) {
      this.currentRoom.cleared = true;
      this.locked = false;
      this._clearLockedDoors();
      audio.play('doorOpen');
      this.events.emit('room-cleared', { room: this.currentRoom });
    }
  }
  onPotionCollected() { if (this.currentRoom.type === 'TREASURE' && !this.currentRoom.cleared) { this.currentRoom.cleared = true; this.events.emit('room-cleared', { room: this.currentRoom }); } }

  /**
   * Create a floor trap at the given position. Traps are hazard zones that
   * deal damage to the player on contact, with a cooldown between damage
   * ticks. The Skeletal Leg graft (Gaolman Leg) halves trap damage per leg;
   * two legs negate it entirely via trapDamageMult (0.5 × 0.5 = 0.25, but
   * we clamp to 0 if both legs are equipped — actually 0.5 × 0.5 = 0.25,
   * so "negate" means very strong reduction; for true negation the player
   * would need trapDamageMult = 0, which requires a special-case check).
   *
   * Traps render as semi-transparent orange rectangles with a dashed border
   * so they're visually distinct from walls and floor.
   */
  _createTrap(x, y, w, h) {
    const tw = w || 32, th = h || 32;
    const cx = x + tw / 2, cy = y + th / 2;
    const sprite = this.add.rectangle(cx, cy, tw, th, CONFIG.TRAP.COLOR, 0.35);
    sprite.setStrokeStyle(2, CONFIG.TRAP.EDGE_COLOR, 0.8);
    sprite.setDepth(2);  // above floor, below characters
    this.traps.push({ sprite, x: cx, y: cy, w: tw, h: th, lastDamageAt: 0 });
  }

  /** Per-frame: check trap overlap and deal damage with cooldown. */
  _updateTraps() {
    if (!this.traps || this.traps.length === 0) return;
    if (!this.player || this.player.dead) return;
    const now = this.time.now;
    const px = this.player.sprite.x, py = this.player.sprite.y;
    const pHalf = CONFIG.PLAYER.SIZE / 2;

    for (const trap of this.traps) {
      // AABB overlap check between player and trap
      const tHalfW = trap.w / 2, tHalfH = trap.h / 2;
      const overlap = Math.abs(px - trap.x) < (tHalfW + pHalf) &&
                      Math.abs(py - trap.y) < (tHalfH + pHalf);
      if (!overlap) continue;

      // Cooldown check — only damage once per COOLDOWN ms
      if (now < trap.lastDamageAt + CONFIG.TRAP.COOLDOWN) continue;
      trap.lastDamageAt = now;

      // Calculate actual damage with trap damage multiplier from grafts.
      // One Skeletal Leg: trapDamageMult = 0.5 (half damage).
      // Two Skeletal Legs: 0.5 × 0.5 = 0.25 (treated as full negation).
      const mult = this.player.trapDamageMult || 1;
      if (mult <= 0.26) continue;  // two legs = fully negated

      const actualDamage = Math.round(CONFIG.TRAP.DAMAGE * mult);
      if (actualDamage <= 0) continue;

      // Deal damage — no knockback from traps (it's a hazard, not a hit)
      const tookDamage = this.player.takeDamage(actualDamage, null);
      if (tookDamage) {
        this.persistentHp = this.player.hp;
        this.events.emit('player-hp-changed', { hp: this.player.hp, max: this.player.maxHp });
        this.shake(CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.duration, CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.intensity);
        audio.play('playerHurt');
      }
    }
  }

  onBossKilled(boss) { const i = this.enemies.indexOf(boss); if (i >= 0) this.enemies.splice(i, 1); this.boss = null; this.bossDefeated = true; this.stats.enemiesKilled++; this.burst(boss.x, boss.y, '#dc2626', CONFIG.JUICE.PARTICLES.BOSS_DEATH); audio.play('bossDeath'); this.shake(CONFIG.JUICE.SCREEN_SHAKE.BOSS_DEATH.duration, CONFIG.JUICE.SCREEN_SHAKE.BOSS_DEATH.intensity); this.hitStop(CONFIG.JUICE.HIT_STOP.BOSS_DEATH); if (this.currentRoom.type === 'BOSS') { this.currentRoom.cleared = true; this.locked = false; this._clearLockedDoors(); } const part = rollBodyPart(); const pickup = new BodyPartPickup(this, boss.x, boss.y, part); this.pickups.push(pickup); if (this.currentRoom.droppedPickups) this.currentRoom.droppedPickups.push({ kind: 'part', x: boss.x, y: boss.y, part }); this._showMvpComplete(); }

  /**
   * Show a graft pickup notification. The graft's title (e.g. "Arm of the
   * Shambler") appears in the graft's color, with the description below in
   * white. The popup fades in, holds for ~1.5s, then fades out and slides up.
   * Multiple notifications stack vertically so they don't overlap.
   */
  _showGraftNotification(part) {
    const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM;
    const flavor = getGraftFlavor(part);
    const color = part.color || CONFIG.COLORS.PICKUP;

    // Stack notifications vertically — track how many are currently active
    if (!this._activeNotifications) this._activeNotifications = [];
    const stackIndex = this._activeNotifications.length;
    const baseY = RH / 2 - 80 + stackIndex * 80;

    // Container so we can animate title + description together
    const container = this.add.container(RW / 2, baseY);
    container.setDepth(500);
    container.setAlpha(0);

    // Title — graft color, bold
    const title = this.add.text(0, 0, flavor.title, {
      fontFamily: 'Courier New, monospace', fontSize: '28px',
      color, fontStyle: 'bold', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(501);
    container.add(title);

    // Description — white, smaller, below the title
    const desc = this.add.text(0, 28, flavor.description, {
      fontFamily: 'Courier New, monospace', fontSize: '16px',
      color: '#e4e4e7', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(501);
    container.add(desc);

    // Track this notification
    const notif = { container, baseY };
    this._activeNotifications.push(notif);

    // Animate: fade in (200ms) → hold (1300ms) → fade out + slide up (500ms)
    this.tweens.add({
      targets: container,
      alpha: { from: 0, to: 1 },
      duration: 200,
      ease: 'Quad.out',
      onComplete: () => {
        this.tweens.add({
          targets: container,
          y: baseY - 30,
          alpha: { from: 1, to: 0 },
          duration: 500,
          delay: 1300,
          ease: 'Quad.in',
          onComplete: () => {
            container.destroy();
            // Remove from active list and re-stack remaining notifications
            if (this._activeNotifications) {
              const idx = this._activeNotifications.indexOf(notif);
              if (idx >= 0) this._activeNotifications.splice(idx, 1);
              // Re-stack remaining notifications to fill the gap
              for (let i = 0; i < this._activeNotifications.length; i++) {
                const n = this._activeNotifications[i];
                n.baseY = RH / 2 - 80 + i * 80;
                this.tweens.add({ targets: n.container, y: n.baseY, duration: 200, ease: 'Quad.out' });
              }
            }
          },
        });
      },
    });
  }

  _showMvpComplete() { const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM; const overlay = this.add.rectangle(RW / 2, RH / 2, RW, RH, 0x000000, 0.8); overlay.setDepth(1000); this.add.text(RW / 2, RH / 2 - 140, 'THE MAW DEFEATED', { fontFamily: 'Courier New, monospace', fontSize: '56px', color: '#facc15', fontStyle: 'bold', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5).setDepth(1001); this.add.text(RW / 2, RH / 2 - 70, 'MVP COMPLETE', { fontFamily: 'Courier New, monospace', fontSize: '36px', color: '#a78bfa', fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(1001); const s = this.stats; this.add.text(RW / 2, RH / 2 + 10, [`floor reached: ${s.floorReached}`, `rooms visited: ${s.roomsVisited}`, `enemies killed: ${s.enemiesKilled}`, `grafts collected: ${s.graftsCollected}`], { fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#e4e4e7', align: 'left', lineSpacing: 6 }).setOrigin(0.5).setDepth(1001); this.add.text(RW / 2, RH / 2 + 110, '[ R ] restart       [ ESC ] back to menu', { fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#a1a1aa' }).setOrigin(0.5).setDepth(1001); }
  onPlayerDeath() { audio.play('death'); this.shake(CONFIG.JUICE.SCREEN_SHAKE.PLAYER_DEATH.duration, CONFIG.JUICE.SCREEN_SHAKE.PLAYER_DEATH.intensity); const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM; const overlay = this.add.rectangle(RW / 2, RH / 2, RW, RH, 0x000000, 0.7); overlay.setDepth(1000); this.add.text(RW / 2, RH / 2 - 120, 'YOU DIED', { fontFamily: 'Courier New, monospace', fontSize: '72px', color: '#ef4444', fontStyle: 'bold', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5).setDepth(1001); const s = this.stats; this.add.text(RW / 2, RH / 2 + 10, [`floor reached: ${s.floorReached}`, `rooms visited: ${s.roomsVisited}`, `enemies killed: ${s.enemiesKilled}`, `grafts collected: ${s.graftsCollected}`], { fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#a1a1aa', align: 'left', lineSpacing: 6 }).setOrigin(0.5).setDepth(1001); this.add.text(RW / 2, RH / 2 + 110, '[ R ] restart       [ ESC ] back to menu', { fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#e4e4e7' }).setOrigin(0.5).setDepth(1001); }

  /**
   * Create a soft radial-gradient shadow texture (cached globally).
   * The texture is a 64x64 canvas with a radial gradient from solid black
   * at the center to fully transparent at the edge. This produces a soft,
   * feathered shadow edge when scaled and placed under characters — much
   * nicer than a hard-edged ellipse.
   *
   * Called once in create(); guarded by textures.exists() so scene restarts
   * don't recreate it. Player and Enemy constructors reference this texture
   * by key 'soft-shadow'.
   */
  _ensureShadowTexture() {
    if (this.textures.exists('soft-shadow')) return;
    const size = 64;
    const canvasTex = this.textures.createCanvas('soft-shadow', size, size);
    if (!canvasTex) return;  // fallback: shadow just won't render
    const ctx = canvasTex.getContext();
    const cx = size / 2, cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size / 2);
    grad.addColorStop(0.0, 'rgba(0, 0, 0, 1.0)');   // solid black center
    grad.addColorStop(0.35, 'rgba(0, 0, 0, 0.75)'); // still dark
    grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.35)'); // fading
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');   // transparent edge
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    canvasTex.refresh();
  }

  /**
   * Spawn ambient dust motes — small semi-transparent dots that drift
   * slowly across the room. Creates a sense of still, dusty air in the
   * dungeon. Motes wrap around at the screen edges so they never despawn.
   *
   * Called once per room build (both procedural and template paths).
   * Old motes are destroyed automatically by `children.removeAll()` in
   * _transitionTo, so we always start fresh.
   */
  _spawnDustMotes() {
    const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM;
    // Destroy any motes left from a previous room (safety — _transitionTo
    // already clears children, but this covers scene restart too).
    if (this._dustMotes) {
      for (const m of this._dustMotes) { if (m.sprite && m.sprite.active) m.sprite.destroy(); }
    }
    this._dustMotes = [];
    const count = 12;  // ~12 motes per room — subtle ambient texture
    for (let i = 0; i < count; i++) {
      const x = Math.random() * RW;
      const y = Math.random() * RH;
      // Size 1-3px — barely visible individually, but adds texture
      const size = 1 + Math.random() * 2;
      // Alpha 0.15-0.45 — most are quite faint
      const alpha = 0.15 + Math.random() * 0.3;
      // Slow drift: 4-14 px/sec in a random direction
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 10;
      const sprite = this.add.circle(x, y, size, 0xe4e4e7, alpha);
      sprite.setDepth(2);  // above floor (1), below player shadow (1.5)
      this._dustMotes.push({
        sprite,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
      });
    }
  }

  /** Update dust motes: drift + wrap at screen edges. */
  _updateDustMotes() {
    if (!this._dustMotes) return;
    const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM;
    const dt = this.game.loop.delta / 1000;
    for (const m of this._dustMotes) {
      if (!m.sprite || !m.sprite.active) continue;
      m.sprite.x += m.vx * dt;
      m.sprite.y += m.vy * dt;
      // Wrap around at edges so motes stay in view
      if (m.sprite.x < -5) m.sprite.x = RW + 5;
      else if (m.sprite.x > RW + 5) m.sprite.x = -5;
      if (m.sprite.y < -5) m.sprite.y = RH + 5;
      else if (m.sprite.y > RH + 5) m.sprite.y = -5;
    }
  }

  update() { if (this.paused || this.player?.dead || this.bossDefeated) return; if (this.time.now < this.hitStopUntil) return; if (this.player) { this.player.update(); const time = this.time.now; for (const enemy of this.enemies) enemy.update(this.player, time); for (const p of this.projectiles) p.update(); for (const pickup of [...this.pickups]) pickup.update(this.player); this._updateTraps(); this._updateDustMotes(); const exitDir = this._checkDoorExit(); if (exitDir) this._transitionTo(exitDir); } }
}
