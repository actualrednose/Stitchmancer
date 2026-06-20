/**
 * RoomTemplateLoader.js — loads room template JSON files and provides them
 * to the dungeon generator + game scene.
 *
 * Templates are stored in /public/room-templates/ as JSON files exported
 * from the editor. Naming convention: {theme}_{type}_{n}.json
 *   e.g. gaol_starter_1.json, gaol_enemy_1.json, gaol_enemy_2.json, etc.
 *
 * On game start, all templates are fetched and parsed. When a room is built,
 * the loader picks a random template matching the floor theme + room type.
 * If no template exists for that combination, the procedural spawn logic
 * falls back (the existing GameScene._buildRoom behavior).
 */

const TEMPLATE_DIR = '/room-templates';

// Cache of loaded templates, keyed by "theme_type" (e.g. "gaol_STARTER")
let templateCache = null;
let loadPromise = null;

/**
 * Fetch the template index (list of JSON filenames in /public/room-templates/).
 * Since we can't list directories in a static deployment, we use a manifest
 * file. If no manifest exists, we try fetching files with guessed names.
 */
async function loadAllTemplates() {
  if (templateCache) return templateCache;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    templateCache = {};

    // Try to fetch a manifest file listing all available templates
    try {
      const resp = await fetch(`${TEMPLATE_DIR}/manifest.json`);
      if (resp.ok) {
        const manifest = await resp.json();
        console.log('[RoomTemplateLoader] Manifest loaded:', manifest.files.length, 'files');
        for (const filename of manifest.files) {
          await loadTemplateFile(filename);
        }
        console.log('[RoomTemplateLoader] Cache keys:', Object.keys(templateCache));
        return templateCache;
      } else {
        console.log('[RoomTemplateLoader] Manifest fetch failed:', resp.status);
      }
    } catch (e) {
      console.log('[RoomTemplateLoader] No manifest:', e.message);
    }

    // Brute-force: try loading templates with common naming patterns
    const themes = ['gaol'];
    const types = ['starter', 'enemy', 'empty', 'treasure', 'boss'];
    const maxPerType = 10;

    for (const theme of themes) {
      for (const type of types) {
        for (let n = 1; n <= maxPerType; n++) {
          const filename = `${theme}_${type}_${n}.json`;
          await loadTemplateFile(filename);
        }
      }
    }

    // Also try timestamped filenames by checking a range of recent timestamps
    // (the editor exports with Date.now() in the filename)
    // We'll try a handful of common patterns
    for (const theme of themes) {
      for (const type of types) {
        // Try fetching with wildcard-like approach: gaol_starter_*.json
        // Since we can't glob, we rely on the manifest or numbered files.
        // The timestamped file will be caught by the manifest if it exists.
      }
    }

    return templateCache;
  })();

  return loadPromise;
}

/**
 * Try to fetch and parse a single template file. If it doesn't exist (404),
 * silently skip. If it loads, add it to the cache.
 */
async function loadTemplateFile(filename) {
  try {
    const resp = await fetch(`${TEMPLATE_DIR}/${filename}`);
    if (!resp.ok) return; // 404 or other error — skip
    const data = await resp.json();
    if (!data.floorTheme || !data.type) return;

    const cacheKey = `${data.floorTheme.toLowerCase()}_${data.type.toUpperCase()}`;
    if (!templateCache[cacheKey]) templateCache[cacheKey] = [];
    templateCache[cacheKey].push(data);
  } catch (e) {
    // Network error or JSON parse error — skip
  }
}

/**
 * Add a template directly (e.g. from an imported file in the editor).
 */
function addTemplate(template) {
  if (!templateCache) templateCache = {};
  if (!template.floorTheme || !template.type) return;
  const cacheKey = `${template.floorTheme.toLowerCase()}_${template.type.toUpperCase()}`;
  if (!templateCache[cacheKey]) templateCache[cacheKey] = [];
  templateCache[cacheKey].push(template);
}

/**
 * Get a random template for the given floor theme + room type.
 * @param {string} floorTheme — e.g. 'Gaol'
 * @param {string} roomType — e.g. 'STARTER', 'ENEMY', 'EMPTY', 'TREASURE', 'BOSS'
 * @returns {object|null} — the template, or null if none available
 */
function getTemplate(floorTheme, roomType) {
  if (!templateCache) return null;
  const cacheKey = `${floorTheme.toLowerCase()}_${roomType.toUpperCase()}`;
  const templates = templateCache[cacheKey];
  if (!templates || templates.length === 0) return null;
  return templates[Math.floor(Math.random() * templates.length)];
}

/**
 * Check if any templates exist for the given theme + type.
 */
function hasTemplate(floorTheme, roomType) {
  if (!templateCache) return false;
  const cacheKey = `${floorTheme.toLowerCase()}_${roomType.toUpperCase()}`;
  return templateCache[cacheKey] && templateCache[cacheKey].length > 0;
}

/**
 * Generate a manifest.json listing all template files in /public/room-templates/.
 * Call this whenever templates are added/removed. The manifest is saved
 * client-side (downloaded) — the user places it in /public/room-templates/.
 */
function generateManifest(templateFiles) {
  return JSON.stringify({ files: templateFiles }, null, 2);
}

export default { loadAllTemplates, addTemplate, getTemplate, hasTemplate, generateManifest };
