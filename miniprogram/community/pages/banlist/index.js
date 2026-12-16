const { banlist } = require('../../shared/catalog');
const banImages = require('../../shared/ban-cards');
const changerImages = require('../../shared/game-changer-cards');
const zhNames = require('../../shared/card-zh');
const {
  GAME_CHANGER_CATEGORIES,
  GAME_CHANGERS_ADDED,
  GAME_CHANGERS_REMOVED,
  GAME_CHANGERS_SOURCE,
  GAME_CHANGERS_UPDATED,
} = require('../../../config/game-changers');

// 官方简中名只在真印过的牌上有，没有就空着，不自己译。
const withZh = (card) => ({ ...card, zh: zhNames[card.name] || '' });
const cards = banlist.cards.map((card) => withZh({ ...banImages[card.id], ...card }));
const changerGroups = GAME_CHANGER_CATEGORIES.map((category) => {
  const hint = category.id === 'fastMana' ? 'B3 不能用，B4 最多 3 张' : '';
  return {
    id: category.id,
    zh: category.zh,
    en: category.en,
    hint,
    cards: category.cards.map((name) => withZh({
      ...changerImages[name],
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name,
      kind: 'changer',
      status: 'Game Changer',
      category: `${category.zh}（${category.en}）${hint && `，${hint}`}`,
      added: GAME_CHANGERS_ADDED.includes(name),
    })),
  };
});
const changers = changerGroups.reduce((all, group) => all.concat(group.cards), []);
const findCard = (id) => cards.concat(changers).find((card) => card.id === id);

// 两个视图共用一个搜索词：牌会在两份名单之间移动，切过去不用重打。
// query 原样存回输入框，大小写和空格都不改，免得打断中文输入法。
function search(query) {
  // iOS 键盘会把撇号自动换成弯引号，Gaea’s 和 Gaea's 要搜到同一张
  const wanted = query.toLowerCase().replace(/[’‘]/g, "'").trim();
  const found = (list) => list.filter(
    (card) => card.name.toLowerCase().includes(wanted) || card.zh.includes(wanted),
  );
  const groups = changerGroups
    .map((group) => ({ ...group, cards: found(group.cards) }))
    .filter((group) => group.cards.length);
  return {
    query,
    cards: found(cards),
    changerGroups: groups,
    changerCount: groups.reduce((total, group) => total + group.cards.length, 0),
  };
}

Page({
  data: {
    view: 'banned',
    banlist,
    ...search(''),
    changersUpdated: GAME_CHANGERS_UPDATED,
    changersChange: `这次更新加入 ${GAME_CHANGERS_ADDED.length} 张，标了新增，移出 ${GAME_CHANGERS_REMOVED.join('、')}`,
    // 2026-12-14 官方图表里和 Game Changer 有关的几行
    limits: [
      { id: 'b12', bracket: 'B1 B2', text: '不用 Game Changer' },
      { id: 'b3', bracket: 'B3', text: '最多 3 张，不能有快速法术力永久物' },
      { id: 'b4', bracket: 'B4', text: '最多 6 张，其中快速法术力永久物最多 3 张' },
      { id: 'b5', bracket: 'B5', text: '不限' },
    ],
    imageErrors: {},
    // Game Changer 列表用小图、详情用大图，是两个地址，各记各的失败
    thumbErrors: {},
    selected: null,
    pollId: '',
    choices: [],
  },
  onLoad(query) {
    if (query && query.view === 'changers') this.setData({ view: 'changers' });
  },
  selectView(event) {
    const view = event.currentTarget.dataset.view;
    if (view !== this.data.view && ['banned', 'changers'].includes(view))
      this.setData({ view, thumbErrors: {} });
  },
  search(event) {
    this.setData(search(event.detail.value));
  },
  select(event) {
    const selected = findCard(event.currentTarget.dataset.id);
    if (!selected) return;
    // 先记住列表看到哪一行，返回时回到原处
    wx.createSelectorQuery().selectViewport().scrollOffset().exec((result) => {
      if (this.data.selected) return;
      this.listScrollTop = (result && result[0] && result[0].scrollTop) || 0;
      this.setData({
        selected,
        pollId: selected.kind === 'changer' ? '' : `${banlist.round}:${selected.id}`,
        choices: [
          {
            id: 'keep',
            label: selected.status === '禁用' ? '维持禁用' : '维持行侣禁令',
          },
          { id: 'unban', label: '支持解禁' },
          { id: 'unknown', label: '不了解' },
        ],
      });
      wx.pageScrollTo({ scrollTop: 0, duration: 200 });
    });
  },
  close() {
    // 列表重新出现时，没加载出来的小图再试一次
    this.setData({ selected: null, thumbErrors: {} }, () => {
      wx.pageScrollTo({ scrollTop: this.listScrollTop || 0, duration: 0 });
    });
  },
  imageFailed(event) {
    const id = event.currentTarget.dataset.id;
    if (findCard(id)) this.setData({ ['imageErrors.' + id]: true });
  },
  thumbFailed(event) {
    const id = event.currentTarget.dataset.id;
    if (findCard(id)) this.setData({ ['thumbErrors.' + id]: true });
  },
  retryImages() {
    this.setData({ imageErrors: {} });
  },
  source() {
    const { selected, view } = this.data;
    wx.setClipboardData({
      data: (selected && selected.source)
        || (view === 'changers' ? GAME_CHANGERS_SOURCE : banlist.source),
    });
  },
  onShareAppMessage() {
    return this.data.view === 'changers'
      ? { title: 'Commander Game Changer 名单', path: '/community/pages/banlist/index?view=changers' }
      : { title: 'Commander 禁牌表', path: '/community/pages/banlist/index' };
  },
});
