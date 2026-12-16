// 官方 Game Changers 清单，2026-12-14 更新，按官网公告里的分色名单和五类名单逐张核对，两份一致，共 59 张。
// 强度分级和禁牌页的 Game Changer 视图都读这一份，别在别处再抄一遍。
// 页面上一律写英文原名 Game Changer（用户定），不用官方中文译名：赛制页写作变局牌，早先的公告写作主宰牌。
// 五类的英文名是官方原名。官方中文页上五类还是英文，中文类名是本产品的说明，不是官方译名。
const SOURCE = 'https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026';

const GAME_CHANGER_CATEGORIES = Object.freeze([
  Object.freeze({
    id: 'disruption',
    en: 'Disruption',
    zh: '干扰',
    cards: Object.freeze([
      'Aura Shards',
      'Braids, Cabal Minion',
      'Cyclonic Rift',
      'Drannith Magistrate',
      'Farewell',
      'Fierce Guardianship',
      'Force of Will',
      'Glacial Chasm',
      'Grand Arbiter Augustin IV',
      'Humility',
      'Narset, Parter of Veils',
      'Notion Thief',
      'Opposition Agent',
      'Orcish Bowmasters',
      "Teferi's Protection",
      'Tergrid, God of Fright',
      'The Tabernacle at Pendrell Vale',
    ]),
  }),
  Object.freeze({
    id: 'tutors',
    en: 'Tutors',
    zh: '导师',
    cards: Object.freeze([
      'Crop Rotation',
      'Demonic Consultation',
      'Demonic Tutor',
      'Enlightened Tutor',
      'Entomb',
      'Gamble',
      'Gifts Ungiven',
      'Imperial Seal',
      'Intuition',
      'Mystical Tutor',
      'Natural Order',
      'Survival of the Fittest',
      'Tainted Pact',
      'Vampiric Tutor',
      'Worldly Tutor',
    ]),
  }),
  Object.freeze({
    id: 'resource',
    en: 'Resource Advantage',
    zh: '资源优势',
    cards: Object.freeze([
      "Bolas's Citadel",
      'Field of the Dead',
      'Griselbrand',
      "Jeska's Will",
      'Mana Drain',
      'Necropotence',
      'Rhystic Study',
      'Seedborn Muse',
      'Smothering Tithe',
      'Sylvan Primordial',
      'The One Ring',
    ]),
  }),
  Object.freeze({
    id: 'fastMana',
    en: 'Permanent Fast Mana',
    zh: '快速法术力永久物',
    cards: Object.freeze([
      'Ancient Tomb',
      'Chrome Mox',
      "Gaea's Cradle",
      'Gemstone Caverns',
      'Grim Monolith',
      "Lion's Eye Diamond",
      'Mana Vault',
      "Mishra's Workshop",
      'Mox Amber',
      'Mox Diamond',
      'Mox Opal',
      "Serra's Sanctum",
    ]),
  }),
  Object.freeze({
    id: 'combo',
    en: 'Combo Pieces',
    zh: '组合技组件',
    cards: Object.freeze([
      'Ad Nauseam',
      'Displacer Kitten',
      "Thassa's Oracle",
      'Underworld Breach',
    ]),
  }),
]);

const GAME_CHANGERS = Object.freeze(GAME_CHANGER_CATEGORIES.flatMap((category) => category.cards));

// 这次更新和上一版（2026-02-09，53 张）的差别。下次换名单时一起换，别往上累加。
const GAME_CHANGERS_ADDED = Object.freeze([
  'Griselbrand',
  'Sylvan Primordial',
  'Entomb',
  'Demonic Consultation',
  'Tainted Pact',
  'Displacer Kitten',
  'Mana Drain',
  'Mox Opal',
  'Mox Amber',
  'Gemstone Caverns',
]);
const GAME_CHANGERS_REMOVED = Object.freeze([
  'Biorhythm',
  'Coalition Victory',
  'Consecrated Sphinx',
  'Panoptic Mirror',
]);

module.exports = {
  GAME_CHANGERS,
  GAME_CHANGER_CATEGORIES,
  GAME_CHANGERS_ADDED,
  GAME_CHANGERS_REMOVED,
  GAME_CHANGERS_SOURCE: SOURCE,
  GAME_CHANGERS_UPDATED: '2026-12-14',
};
