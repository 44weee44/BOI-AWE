// PIXEL REALMS — Classes & constants

export const CLASSES = {
  tank: {
    id: 'tank',
    name: 'Дамагер',
    role: 'Танк',
    icon: '🛡',
    desc: 'Защита и выживаемость. Высокое HP и броня.',
    base: { hp: 180, atk: 12, def: 18, speed: 8, crit: 5, magic: 0 },
    growth: { hp: 22, atk: 2.5, def: 3.2, speed: 0.8, crit: 0.3, magic: 0 },
    skill: { name: 'Стена щитов', desc: 'Снижает входящий урон на 40% на 2 хода', cd: 4 },
    sprite: '🛡'
  },
  assassin: {
    id: 'assassin',
    name: 'Киллер',
    role: 'Ассасин',
    icon: '🗡',
    desc: 'Высокий урон и крит. Низкая защита.',
    base: { hp: 110, atk: 22, def: 7, speed: 16, crit: 18, magic: 0 },
    growth: { hp: 12, atk: 4.5, def: 1.2, speed: 1.5, crit: 1.2, magic: 0 },
    skill: { name: 'Смертельный удар', desc: 'Гарантированный крит ×2.5', cd: 3 },
    sprite: '🗡'
  },
  medic: {
    id: 'medic',
    name: 'Медик',
    role: 'Маг',
    icon: '✨',
    desc: 'Лечение и магический урон.',
    base: { hp: 130, atk: 8, def: 9, speed: 11, crit: 6, magic: 20 },
    growth: { hp: 14, atk: 1.5, def: 1.5, speed: 1.0, crit: 0.4, magic: 3.5 },
    skill: { name: 'Исцеление', desc: 'Восстанавливает 35% max HP', cd: 3 },
    sprite: '✨'
  },
  necro: {
    id: 'necro',
    name: 'Некромант',
    role: 'Призыв',
    icon: '💀',
    desc: 'Призыв нежити и ослабление врагов.',
    base: { hp: 120, atk: 14, def: 8, speed: 10, crit: 8, magic: 16 },
    growth: { hp: 13, atk: 2.8, def: 1.4, speed: 1.0, crit: 0.6, magic: 2.8 },
    skill: { name: 'Призыв скелета', desc: 'Призывает скелета (30% атаки)', cd: 4 },
    sprite: '💀'
  }
};

export const RARITIES = {
  common:    { id: 'common',    name: 'Обычный',     color: '#aaa',    mult: 1.0 },
  uncommon:  { id: 'uncommon',  name: 'Необычный',   color: '#2ecc71', mult: 1.25 },
  rare:      { id: 'rare',      name: 'Редкий',      color: '#3498db', mult: 1.55 },
  epic:      { id: 'epic',      name: 'Эпический',   color: '#9b59b6', mult: 2.0 },
  legendary: { id: 'legendary', name: 'Легендарный', color: '#e2b657', mult: 2.8 }
};

export const SLOT_TYPES = [
  { id: 'helmet',  name: 'Шлем',   icon: '⛑' },
  { id: 'armor',   name: 'Броня',  icon: '🧥' },
  { id: 'gloves',  name: 'Перчатки', icon: '🧤' },
  { id: 'boots',   name: 'Обувь',  icon: '👢' },
  { id: 'weapon',  name: 'Оружие', icon: '⚔' },
  { id: 'amulet',  name: 'Амулет', icon: '🔮' },
  { id: 'ring',    name: 'Кольцо', icon: '💍' },
  { id: 'belt',    name: 'Пояс',   icon: '🪢' }
];

export const ITEM_TEMPLATES = [
  { slot: 'helmet',  names: ['Кожаный шлем', 'Стальной шлем', 'Шлем стража', 'Корона тьмы', 'Шлем дракона'], icons: ['⛑','🪖','🎩','👑','🐲'] },
  { slot: 'armor',   names: ['Кожаный доспех', 'Кольчуга', 'Латный доспех', 'Мантия мага', 'Броня тени'], icons: ['🧥','🦺','🛡','👘','🦇'] },
  { slot: 'gloves',  names: ['Кожаные перчатки', 'Стальные рукавицы', 'Перчатки ловкости', 'Перчатки мага', 'Коготь'], icons: ['🧤','✊','✋','🙌','🦴'] },
  { slot: 'boots',   names: ['Кожаные сапоги', 'Стальные ботинки', 'Сапоги скорости', 'Сапоги тени', 'Крылья'], icons: ['👢','🥾','👟','👻','🪽'] },
  { slot: 'weapon',  names: ['Меч новобранца', 'Стальной меч', 'Кинжал ассасина', 'Посох мага', 'Коса смерти'], icons: ['⚔','🗡','🔪','🪄','☠'] },
  { slot: 'amulet',  names: ['Амулет силы', 'Амулет защиты', 'Амулет маны', 'Амулет удачи', 'Сердце дракона'], icons: ['🔮','💎','💠','🍀','❤️'] },
  { slot: 'ring',    names: ['Кольцо силы', 'Кольцо ловкости', 'Кольцо мудрости', 'Кольцо вампира', 'Кольцо короля'], icons: ['💍','🔸','🔹','🩸','👑'] },
  { slot: 'belt',    names: ['Кожаный пояс', 'Пояс силы', 'Пояс мага', 'Пояс охотника', 'Пояс титана'], icons: ['🪢','🔗','📿','🎯','⚡'] }
];

export const SUPPORT_POOL = [
  { name: 'Гаррик', classId: 'tank', icon: '🛡', bonusType: 'def', bonusBase: 8 },
  { name: 'Лира', classId: 'assassin', icon: '🗡', bonusType: 'crit', bonusBase: 6 },
  { name: 'Элара', classId: 'medic', icon: '✨', bonusType: 'magic', bonusBase: 10 },
  { name: 'Морд', classId: 'necro', icon: '💀', bonusType: 'atk', bonusBase: 7 },
  { name: 'Бран', classId: 'tank', icon: '🛡', bonusType: 'hp', bonusBase: 12 },
  { name: 'Сильва', classId: 'assassin', icon: '🗡', bonusType: 'speed', bonusBase: 5 },
  { name: 'Каэль', classId: 'medic', icon: '✨', bonusType: 'magic', bonusBase: 9 },
  { name: 'Нуар', classId: 'necro', icon: '💀', bonusType: 'crit', bonusBase: 5 },
  { name: 'Торин', classId: 'tank', icon: '🛡', bonusType: 'def', bonusBase: 10 },
  { name: 'Векс', classId: 'assassin', icon: '🗡', bonusType: 'atk', bonusBase: 9 },
  { name: 'Мира', classId: 'medic', icon: '✨', bonusType: 'hp', bonusBase: 10 },
  { name: 'Зул', classId: 'necro', icon: '💀', bonusType: 'magic', bonusBase: 8 }
];

export const GUILD_NPCS = [
  { id: 'darkguild', name: 'DarkGuild', desc: 'Тёмные силы объединились.', level: 3, members: 14, maxMembers: 20, emblem: '🏴', bonuses: { atk: 5, def: 3 } },
  { id: 'ironfist', name: 'Iron Fist', desc: 'Сила и честь.', level: 5, members: 18, maxMembers: 25, emblem: '✊', bonuses: { hp: 8, def: 5 } },
  { id: 'shadows', name: 'Shadows', desc: 'Мы в тени.', level: 2, members: 9, maxMembers: 15, emblem: '🌑', bonuses: { crit: 4, speed: 3 } },
  { id: 'arcane', name: 'Arcane Order', desc: 'Знание — сила.', level: 4, members: 12, maxMembers: 20, emblem: '🔮', bonuses: { magic: 7, atk: 2 } }
];

export const ENEMY_NAMES = [
  'Гоблин-разбойник', 'Орк-воин', 'Скелет-лучник', 'Тёмный рыцарь', 'Волк-демон',
  'Бандит', 'Нежить', 'Призрак', 'Гарпия', 'Тролль', 'Ящер', 'Культист'
];

export const QUEST_TEMPLATES = [
  { id: 'kill_any', name: 'Охота', desc: 'Победить {n} врагов', type: 'kill', target: 5, reward: { exp: 80, bronze: 40, silver: 5 } },
  { id: 'kill_high', name: 'Сильные противники', desc: 'Победить {n} врагов выше вашего уровня', type: 'kill_higher', target: 3, reward: { exp: 120, silver: 15, gold: 1 } },
  { id: 'explore', name: 'Исследователь', desc: 'Вступить в {n} боёв', type: 'battles', target: 8, reward: { exp: 60, bronze: 60 } },
  { id: 'guard', name: 'Охрана торговца', desc: 'Защитить торговца от бандитов', type: 'guard', target: 1, reward: { exp: 150, silver: 25, gold: 2 } }
];

export function expForLevel(lvl) {
  return Math.floor(100 * Math.pow(1.35, lvl - 1));
}

export function calcPower(stats) {
  return Math.floor(
    stats.hp * 0.15 +
    stats.atk * 2.2 +
    stats.def * 1.8 +
    stats.speed * 1.2 +
    stats.crit * 1.5 +
    stats.magic * 2.0
  );
}
