// PIXEL REALMS — LocalStorage save/load

const KEY = 'pixel_realms_save_v1';

export function saveGame(state) {
  try {
    const data = {
      version: 1,
      player: state.player,
      tavern: state.tavern,
      worldEnemies: state.worldEnemies,
      savedAt: Date.now()
    };
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    console.error('Save failed', e);
    return false;
  }
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !data.player || !data.player.nick) return null;
    // Basic integrity
    if (typeof data.player.level !== 'number' || data.player.level < 1) return null;
    if (!data.player.currency) data.player.currency = { bronze: 0, silver: 0, gold: 0 };
    data.player.supports = data.player.supports || [];
    data.player.activeSupports = data.player.activeSupports || [];
    data.player.inventory = data.player.inventory || [];
    data.player.quests = data.player.quests || [];
    data.player.equipment = data.player.equipment || {};
    return data;
  } catch (e) {
    console.error('Load failed', e);
    return null;
  }
}

export function clearSave() {
  localStorage.removeItem(KEY);
}

export function hasSave() {
  return !!localStorage.getItem(KEY);
}
