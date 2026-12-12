const {
  ZONE_LABELS,
  parseMtgoDeckText,
  createGame,
  cloneGame,
  drawCards,
  moveCard,
  toggleTapped,
  adjustCardCounters,
  cardCounterTotal,
  countZones,
  shuffleInPlace,
  MAX_DECK_CHARS,
} = require('../../utils/playtest');
const {
  MANA_COLORS,
  createManaPool,
  addMana,
  removeMana,
  resetManaPool,
  totalMana,
  saveManaPool,
  loadManaPool,
} = require('../../utils/playtest-mana');
const { buildScryfallImageUrl, normalizeCardName } = require('../../utils/scryfall');
const { prefetchCardArt, getCardArt } = require('../../utils/card-art');
const { splitCommanderNames } = require('../../utils/result-display');
const { enableShareMenu } = require('../../utils/share');
const { readStorage, removeStorage, writeStorage } = require('../../utils/storage');
const { rollInteger } = require('../../utils/random');

const DECK_TEXT_STORAGE_KEY = 'playtestDeckText';
// 手机上粘 100 行成本很高，够长才认为剪贴板里真是一份牌表
const CLIPBOARD_DECK_MIN_LINES = 8;
const CARD_WIDTH = 66;
const CARD_HEIGHT = 92;
const DRAG_THRESHOLD = 6;
const LONGPRESS_MS = 350;
const DRAG_RENDER_INTERVAL_MS = 32;
const PANEL_PAGE_SIZE = 40;

function buildInspectTargets(zone) {
  // 主将只在手牌 / 战场 / 坟场之间移动，不入库、不放逐、不回统帅区
  if (zone === 'command') {
    return [
      { zone: 'hand', label: ZONE_LABELS.hand },
      { zone: 'battlefield', label: ZONE_LABELS.battlefield },
      { zone: 'graveyard', label: ZONE_LABELS.graveyard },
    ];
  }

  // 非统帅区的牌不再提供「移到统帅区」——统帅区只容纳开局的主将
  const targets = [
    { zone: 'hand', label: ZONE_LABELS.hand },
    { zone: 'battlefield', label: ZONE_LABELS.battlefield },
    { zone: 'graveyard', label: ZONE_LABELS.graveyard },
    { zone: 'exile', label: ZONE_LABELS.exile },
    { zone: 'library', position: 'top', label: '库顶' },
    { zone: 'library', position: 'bottom', label: '库底' },
  ];

  return targets.filter((target) => target.zone === 'library' || target.zone !== zone);
}

Page({
  data: {
    imported: false,
    deckText: '',
    importWarning: '',
    life: 40,
    battlefield: [],
    hand: [],
    handScrollLeft: 0,
    counts: { battlefield: 0, hand: 0, library: 0, graveyard: 0, exile: 0, command: 0 },
    panelZone: '',
    panelTitle: '',
    panelCards: [],
    panelTotal: 0,
    panelHasMore: false,
    panelQuery: '',
    revealTop: false,
    topCardArt: '',
    commandPreview: { mode: 'empty', single: '', left: '', right: '' },
    graveyardTopArt: '',
    exileTopArt: '',
    inspect: null,
    inspectTargets: [],
    dragId: 0,
    // 拖动中手指所在的投放区。松手时本来就要做一次命中检测判落点，
    // 这里只是把同一次检测提前到拖动过程中，好让用户在**松手前**就知道会落到哪——
    // 否则只能靠猜，而松手之后牌已经移走了。
    hoverZone: '',
    canUndo: false,
    manaPool: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 },
    manaTotal: 0,
  },

  onLoad() {
    enableShareMenu();
    this.game = null;
    this.parsed = null;
    this.zoneRects = null;
    this.drag = null;
    this.longpressFired = false;
    this.nextTokenId = -1;
    this.handScrollLeft = 0;
    this.manaPool = loadManaPool();
    this.lowMemoryMode = false;
    // 预解析这一轮是否已结束。未结束时 cardArt 返回空串（只显示占位底），
    // 避免先渲染回落链、解析完再换直链造成的双份下载。
    this.artReady = false;
    if (wx.onMemoryWarning) {
      this.memoryWarningHandler = () => {
        this.lowMemoryMode = true;
        if (this.game) this.syncView();
      };
      wx.onMemoryWarning(this.memoryWarningHandler);
    }

    const storedDeck = readStorage(DECK_TEXT_STORAGE_KEY, {
      schemaVersion: 1,
      defaultValue: '',
      validate: (value) => typeof value === 'string',
    });
    if (storedDeck.value) {
      const deckText = storedDeck.value.slice(0, MAX_DECK_CHARS);
      this.setData({
        deckText,
        importWarning: deckText.length < storedDeck.value.length ? '已截断过长的历史牌表，请重新导入' : '',
      });
      // 进页面就先把存着的牌表解析成直链，别等按下「导入」。
      // 微信的 image 换了 src 就会重新下载同一张图，所以「先用回落链渲染、
      // 解析完再换成直链」对**已经显示出来的**卡是双份下载。开局七张正好撞在这上面。
      // 而牌表本来就存着，提前一步解析，导入时首帧直接就是直链，那七张也省掉。
      this.prefetchDeckArt(parseMtgoDeckText(deckText));
    }
  },

  onHide() {
    this.clearFieldLongpress();
    this.clearDragRender();
    this.drag = null;
  },

  onUnload() {
    this.clearFieldLongpress();
    this.clearDragRender();
    this.drag = null;
    this.zoneRects = null;
    if (this.memoryWarningHandler && wx.offMemoryWarning) {
      wx.offMemoryWarning(this.memoryWarningHandler);
    }
    this.memoryWarningHandler = null;
  },

  onShareAppMessage() {
    return {
      title: '在手机上试玩你的 cEDH 套牌',
      path: '/pages/playtest/playtest',
    };
  },

  onShareTimeline() {
    return { title: '在手机上试玩你的 cEDH 套牌' };
  },

  handleDeckInput(event) {
    this.setData({ deckText: event.detail.value, importWarning: '' });
  },

  // 显式按钮而不是进页面偷读：微信读剪贴板会弹系统提示，静默读既惊吓又踩隐私准则
  importFromClipboard() {
    wx.getClipboardData({
      success: (clipboard) => {
        const text = String((clipboard && clipboard.data) || '');
        const lineCount = text.replace(/\r\n?/g, '\n').split('\n')
          .filter((line) => line.trim()).length;
        if (lineCount < CLIPBOARD_DECK_MIN_LINES) {
          this.setData({ importWarning: '剪贴板里没有找到牌表' });
          return;
        }
        this.setData({ deckText: text.slice(0, MAX_DECK_CHARS), importWarning: '' });
        wx.showToast({ title: `已导入 ${lineCount} 行`, icon: 'none' });
      },
      fail: () => this.setData({ importWarning: '读取剪贴板失败' }),
    });
  },

  confirmClearDeckText() {
    if (!this.data.deckText) return;

    wx.showModal({
      title: '清除现套牌',
      content: '会清空输入框和已保存的牌表文本',
      confirmText: '清除',
      success: (result) => {
        if (!result.confirm) return;
        const removed = removeStorage(DECK_TEXT_STORAGE_KEY);
        if (!removed.ok) {
          wx.showToast({ title: '牌表清除失败', icon: 'none' });
          return;
        }
        this.setData({ deckText: '', importWarning: '' });
      },
    });
  },

  importDeck() {
    const parsed = parseMtgoDeckText(this.data.deckText);

    if (!parsed.main.length && !parsed.commanders.length) {
      this.setData({ importWarning: parsed.warnings[0] || '没有识别到卡牌，请检查格式：每行「数量 卡名」' });
      return;
    }

    const stored = writeStorage(DECK_TEXT_STORAGE_KEY, this.data.deckText, {
      schemaVersion: 1,
      validate: (value) => typeof value === 'string',
    });
    if (!stored.ok) {
      wx.showToast({ title: '牌表保存失败，请重试', icon: 'none' });
      return;
    }
    this.parsed = parsed;
    this.game = createGame(parsed);
    // 换了牌表就重新等一轮解析：沿用上一轮的 artReady 会让新牌先走回落链，
    // 那正是双份下载的来源
    this.artReady = false;
    // 一次性把整副牌的卡图直链批量解析好（75/批，百张牌两次请求），之后每张图直连 CDN。
    // 不 await：解析期间卡片先只显示占位底，解析结束再刷一次视图补上图。
    // 这一瞬的「没有图」是有意的——先渲染回落链再换直链会让同一张图下载两次。
    this.prefetchDeckArt(parsed);
    this.nextTokenId = -1;
    this.handScrollLeft = 0;
    this.manaPool = createManaPool();
    // 新开局没有「上一步」可回
    this.undoSnapshot = null;

    this.setData({
      imported: true,
      canUndo: false,
      life: 40,
      importWarning: parsed.warnings.length ? `${parsed.warnings.length} 行未识别，已跳过` : '',
      handScrollLeft: 0,
      revealTop: false,
    }, () => this.measureZones());
    this.syncView();
  },

  // 缓存各投放区域的视口矩形，供拖放命中检测
  measureZones() {
    const query = this.createSelectorQuery();
    query.select('#battlefield').boundingClientRect();
    query.select('#hand').boundingClientRect();
    query.select('#zone-command').boundingClientRect();
    query.select('#zone-library').boundingClientRect();
    query.select('#zone-graveyard').boundingClientRect();
    query.select('#zone-exile').boundingClientRect();
    query.exec((rects) => {
      if (!rects || !rects[0]) return;
      this.zoneRects = {
        battlefield: rects[0],
        hand: rects[1],
        command: rects[2],
        library: rects[3],
        graveyard: rects[4],
        exile: rects[5],
      };
    });
  },

  // 卡图统一从这里取。三种情况：
  //   ① 已解析到直链 → 用直链（cards.scryfall.io，一次建连、可缓存一年）
  //   ② 还没解析完 → 返回空串，先只显示占位底，**不要先渲染回落链**
  //   ③ 解析已结束但这张没查到 → 回落到按名取图（api.scryfall.com，带 302）
  //
  // ② 是这次修的重点。微信的 image 一旦换掉 src 就会重新下载同一张图，
  // 所以「先用回落链渲染、解析完再换直链」对已经显示出来的卡就是**下载两次**——
  // 开局七张手牌正好全撞上，比不做这个优化还慢。宁可让那一瞬只有占位底：
  // 占位底本来就是加载态该有的样子，而双份下载是纯浪费。
  //
  // 尺寸命名两边不同：Scryfall URL 用 art_crop，image_uris 的键是 artCrop。
  // 映射只放这一处，调用点一律写 Scryfall 那套。
  cardArt(name, version) {
    if (this.lowMemoryMode) return '';
    const key = version === 'art_crop' ? 'artCrop' : (version || 'small');
    const direct = getCardArt(name, key);
    if (direct) return direct;
    if (!this.artReady) return '';
    return buildScryfallImageUrl(name, version);
  },

  // 这一刻真的会显示成图的那几张：开局就是七张手牌加统帅区，战场还是空的。
  // 牌库里那九十多张一张图都不渲染，却要陪着一起等——先解析这几张，首屏快得多。
  visibleCardNames() {
    if (!this.game) return [];
    return []
      .concat(this.game.hand || [])
      .concat(this.game.battlefield || [])
      .concat(this.game.command || [])
      .filter((card) => card && !card.token)
      .map((card) => card.name)
      .filter((name) => typeof name === 'string' && name);
  },

  // 解析整副牌（含指挥官）。解析结束后放开回落并刷一次视图。
  // artReady 表示「解析这一轮已经结束」，不表示「全都解析成功」——
  // 没查到的那些从此走回落，不会被永远卡成空白。
  //
  // 名字按「屏幕上真会显示的排最前」重排，再交给批量解析，每批回来刷一次视图。
  // 百张牌是两批：以前要两批都跑完才出第一张图，现在第一批一回来七张手牌就有图了。
  // 请求数一点没多——只是把该先要的排到了前面。
  //
  // 中间那次刷视图时 artReady 仍是 false，所以还没解析到的卡返回空串、只显示占位底。
  // 绝不能在这时候放开回落：后面那批一到就要把已显示的图换掉重下一遍，
  // 正是一路在躲的双份下载。
  prefetchDeckArt(parsed) {
    const finish = () => {
      this.artReady = true;
      if (this.game) this.syncView();
    };
    if (!parsed) { finish(); return; }
    const deckNames = []
      .concat(parsed.commanders || [])
      .concat(parsed.main || [])
      .map((entry) => (entry && entry.name) || entry)
      .filter((name) => typeof name === 'string' && name);
    if (!deckNames.length) { finish(); return; }

    // 可见的排前面；重复的名字由 prefetchCardArt 自己去重，这里不必先滤一遍
    const names = this.visibleCardNames().concat(deckNames);
    prefetchCardArt(names, {
      onBatch: () => { if (this.game) this.syncView(); },
    }).then(finish);
  },

  syncView(options) {
    if (!this.game) return;

    const config = typeof options === 'function' ? { callback: options } : (options || {});

    this.setData({
      // 小卡片只加载 small 图，详视才使用 normal，降低真机图片解码内存。
      battlefield: this.game.battlefield.map((card) => ({
        ...card,
        art: card.token ? '' : this.cardArt(card.name, 'small'),
        counterTotal: cardCounterTotal(card),
      })),
      hand: this.game.hand.map((card) => ({
        id: card.id,
        name: card.name,
        art: this.cardArt(card.name, 'small'),
      })),
      counts: countZones(this.game),
      topCardArt: this.buildTopCardArt(this.data.revealTop),
      commandPreview: this.buildCommandPreview(),
      graveyardTopArt: this.buildZoneTopArt('graveyard'),
      exileTopArt: this.buildZoneTopArt('exile'),
      manaPool: { ...this.manaPool },
      manaTotal: totalMana(this.manaPool),
    }, () => {
      if (!config.skipPanelRefresh && this.data.panelZone) this.refreshPanel(this.data.panelZone);
      if (typeof config.callback === 'function') config.callback();
    });
  },

  scrollHandToEnd() {
    this.handScrollLeft = (this.handScrollLeft || 0) + 10000;
    this.setData({ handScrollLeft: this.handScrollLeft });
  },

  // ===== 抓牌 / 打出 =====

  drawOne() {
    if (!this.game || !this.game.library.length) {
      wx.showToast({ title: '牌库已空', icon: 'none' });
      return;
    }
    this.captureUndo('抓牌');
    drawCards(this.game, 1);
    this.syncView(() => this.scrollHandToEnd());
  },

  // 只留一步：拖错一张牌能收回来，但不做多级历史——内存与心智成本都不划算
  captureUndo(label) {
    if (!this.game) return;
    this.undoSnapshot = { game: cloneGame(this.game), label };
    if (!this.data.canUndo) this.setData({ canUndo: true });
  },

  undoLastAction() {
    if (!this.undoSnapshot) return;
    const { game, label } = this.undoSnapshot;
    this.undoSnapshot = null;
    this.game = game;
    this.setData({ canUndo: false });
    this.closeInspect();
    this.syncView();
    wx.showToast({ title: `已撤销${label}`, icon: 'none' });
  },

  // 找战场上第一个没被占用的网格格子。以「已占格子」而非「战场牌数」定位，
  // 否则把中间某张牌收回手后再打出时，index=牌数 会正好落在最后一张牌的格子上，直接压住它。
  nextFieldSlot() {
    const rect = this.zoneRects && this.zoneRects.battlefield;
    const stepX = CARD_WIDTH + 8;
    const stepY = CARD_HEIGHT + 8;
    const width = rect && rect.width ? rect.width : 320;
    const height = rect && rect.height ? rect.height : 8 + stepY * 4;
    const columns = Math.max(1, Math.floor((width - 16) / stepX));
    const rows = Math.max(1, Math.floor((height - 8) / stepY));
    const cards = (this.game && this.game.battlefield) || [];

    // 第 index 格的左上角：有战场尺寸时从左下角往上铺，否则从左上角往下铺
    const slotAt = (index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = 8 + col * stepX;
      const y = rect
        ? Math.max(8, height - CARD_HEIGHT - 8 - row * stepY)
        : 8 + row * stepY;
      return { x, y };
    };

    // 该格是否已被某张牌占据（含被手动拖到附近的牌），避免新牌精确压在旧牌上
    const occupied = (x, y) => cards.some((card) => (
      Math.abs((card.x || 0) - x) < CARD_WIDTH * 0.6
      && Math.abs((card.y || 0) - y) < CARD_HEIGHT * 0.6
    ));

    for (let index = 0; index < columns * rows; index += 1) {
      const slot = slotAt(index);
      if (!occupied(slot.x, slot.y)) return slot;
    }

    // 网格排满：沿对角线小幅级联偏移，尽量不与任何牌精确重叠
    let fallback = slotAt(0);
    for (let bump = 0; bump < 24 && occupied(fallback.x, fallback.y); bump += 1) {
      fallback = { x: fallback.x + 10, y: Math.max(8, fallback.y - 10) };
    }
    return fallback;
  },

  playFromHand(event) {
    const cardId = Number(event.currentTarget.dataset.id);
    this.captureUndo('打出');
    moveCard(this.game, 'hand', cardId, 'battlefield', this.nextFieldSlot());
    this.syncView();
  },

  addToken() {
    if (!this.game) return;

    const slot = this.nextFieldSlot();
    this.game.battlefield.push({
      id: this.nextTokenId,
      name: 'Token',
      tapped: false,
      x: slot.x,
      y: slot.y,
      token: true,
    });
    this.nextTokenId -= 1;
    this.syncView();
  },

  randomDiscard() {
    if (!this.game) return;
    const hand = this.game.hand;
    if (!hand.length) return;

    const idx = rollInteger(0, hand.length - 1);
    const card = hand[idx];

    wx.showModal({
      title: '随机弃牌',
      content: `弃掉「${card.name}」？`,
      confirmText: '弃掉',
      success: (result) => {
        if (!result.confirm) return;
        this.captureUndo('随机弃牌');
        moveCard(this.game, 'hand', card.id, 'graveyard');
        this.syncView();
      },
    });
  },

  // ===== 战场拖放：移动更新单卡坐标，释放时命中检测 =====

  fieldTouchStart(event) {
    if (!this.game) return;
    const index = Number(event.currentTarget.dataset.index);
    const card = this.game.battlefield[index];
    if (!card) return;

    const touch = event.touches && event.touches[0];
    if (!touch) return;
    this.longpressFired = false;
    this.drag = {
      id: card.id,
      index,
      startX: touch.clientX,
      startY: touch.clientY,
      cardX: card.x,
      cardY: card.y,
      moved: false,
    };
    // 战场卡的自定义拖拽 touch 会打断系统 bindlongpress，另用计时器保证长按放大稳定触发
    this.clearFieldLongpress();
    this.fieldLongpressTimer = setTimeout(() => this.fireFieldLongpress(card.id), LONGPRESS_MS);
  },

  fieldTouchMove(event) {
    const drag = this.drag;
    if (!drag) return;
    if (this.longpressFired) return;

    const touch = event.touches && event.touches[0];
    if (!touch) return;
    const deltaX = touch.clientX - drag.startX;
    const deltaY = touch.clientY - drag.startY;
    if (!drag.moved && Math.abs(deltaX) < DRAG_THRESHOLD && Math.abs(deltaY) < DRAG_THRESHOLD) return;

    // 位移超过阈值 = 拖拽，取消待触发的长按
    this.clearFieldLongpress();
    drag.moved = true;
    const rect = this.zoneRects && this.zoneRects.battlefield;
    let x = drag.cardX + deltaX;
    let y = drag.cardY + deltaY;
    if (rect) {
      x = Math.max(-CARD_WIDTH / 2, Math.min(x, rect.width - CARD_WIDTH / 2));
      y = Math.max(-CARD_HEIGHT / 2, Math.min(y, rect.height + CARD_HEIGHT / 2));
    }

    drag.latestX = x;
    drag.latestY = y;
    // 命中检测要的是**手指的视口坐标**，不是上面那对被夹紧过的卡牌坐标
    drag.pointerX = touch.clientX;
    drag.pointerY = touch.clientY;
    this.scheduleDragRender(drag);
  },

  scheduleDragRender(drag) {
    if (this.dragRenderTimer) return;
    this.dragRenderTimer = setTimeout(() => {
      this.dragRenderTimer = null;
      if (!this.drag || this.drag !== drag) return;
      const patch = {
        [`battlefield[${drag.index}].x`]: drag.latestX,
        [`battlefield[${drag.index}].y`]: drag.latestY,
        dragId: drag.id,
      };
      // 只在悬停区**变化时**才推：这是每 DRAG_RENDER_INTERVAL_MS 一次的高频 setData，
      // 每帧都带一个没变的字段过桥是白花钱
      const hover = this.hitTestZone(drag.pointerX, drag.pointerY);
      if (hover !== this.data.hoverZone) patch.hoverZone = hover;
      this.setData(patch);
    }, DRAG_RENDER_INTERVAL_MS);
  },

  clearDragRender() {
    if (this.dragRenderTimer) clearTimeout(this.dragRenderTimer);
    this.dragRenderTimer = null;
  },

  fieldTouchEnd(event) {
    this.clearFieldLongpress();
    this.clearDragRender();
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;

    if (this.longpressFired) {
      this.longpressFired = false;
      return;
    }

    // 位移未超过阈值视为单击：横置 / 竖置
    if (!drag.moved) {
      this.captureUndo('横置');
      toggleTapped(this.game, drag.id);
      this.syncView();
      return;
    }

    const touch = event.changedTouches && event.changedTouches[0];
    if (!touch) {
      this.setData({ dragId: 0, hoverZone: '' });
      return;
    }
    const dropZone = this.hitTestZone(touch.clientX, touch.clientY);

    if (dropZone && dropZone !== 'battlefield') {
      this.captureUndo('移动');
      moveCard(this.game, 'battlefield', drag.id, dropZone);
      this.setData({ dragId: 0, hoverZone: '' });
      this.syncView(dropZone === 'hand' ? () => this.scrollHandToEnd() : undefined);
      return;
    }

    // 落在战场之外、又不属于任何指定区域的「黑区」：收回手牌。
    // 否则卡牌会被夹在战场边缘外、被 overflow:hidden 裁掉，看着像凭空消失。
    if (!dropZone && !this.isInsideBattlefield(touch.clientX, touch.clientY)) {
      this.captureUndo('收回手牌');
      moveCard(this.game, 'battlefield', drag.id, 'hand');
      this.setData({ dragId: 0, hoverZone: '' });
      this.syncView(() => this.scrollHandToEnd());
      return;
    }

    // 留在战场：把新坐标写回状态
    const card = this.game.battlefield[drag.index];
    if (card) {
      card.x = Number.isFinite(drag.latestX) ? drag.latestX : card.x;
      card.y = Number.isFinite(drag.latestY) ? drag.latestY : card.y;
    }
    this.setData({
      [`battlefield[${drag.index}].x`]: card ? card.x : 0,
      [`battlefield[${drag.index}].y`]: card ? card.y : 0,
      dragId: 0,
      hoverZone: '',
    });
  },

  fieldTouchCancel() {
    this.clearFieldLongpress();
    this.clearDragRender();
    this.drag = null;
    this.longpressFired = false;
    this.setData({ dragId: 0, hoverZone: '' });
  },

  hitTestZone(clientX, clientY) {
    const rects = this.zoneRects;
    if (!rects) return '';

    const zones = ['hand', 'command', 'library', 'graveyard', 'exile'];
    for (let i = 0; i < zones.length; i += 1) {
      const rect = rects[zones[i]];
      if (rect
        && clientX >= rect.left && clientX <= rect.right
        && clientY >= rect.top && clientY <= rect.bottom) {
        return zones[i];
      }
    }
    return '';
  },

  isInsideBattlefield(clientX, clientY) {
    const rect = this.zoneRects && this.zoneRects.battlefield;
    // 测不到战场矩形时保守处理：维持「留在战场」旧行为，不误把牌收回手
    if (!rect) return true;
    return clientX >= rect.left && clientX <= rect.right
      && clientY >= rect.top && clientY <= rect.bottom;
  },

  // ===== 区域面板（单击展开 / 牌库长按查找） =====

  openZone(event) {
    const zone = event.currentTarget.dataset.zone;
    if (!zone || !this.game) return;
    const panelQuery = zone === this.data.panelZone ? this.data.panelQuery : '';
    this.refreshPanel(zone, { reset: true, query: panelQuery });
  },

  refreshPanel(zone, options = {}) {
    // 查询也归一化弯引号，与已归一化的存储名对齐
    const panelQuery = options.query === undefined ? this.data.panelQuery : String(options.query || '');
    const query = normalizeCardName(panelQuery).toLowerCase();
    const cards = (this.game[zone] || [])
      .filter((card) => !query || card.name.toLowerCase().includes(query))
      .map((card) => ({ id: card.id, name: card.name }));
    if (options.reset || !this.panelVisibleCount) this.panelVisibleCount = PANEL_PAGE_SIZE;
    const panelCards = cards.slice(0, this.panelVisibleCount);

    this.setData({
      panelZone: zone,
      panelTitle: zone === 'library' ? '查找牌库' : (ZONE_LABELS[zone] || zone),
      panelQuery,
      panelCards,
      panelTotal: cards.length,
      panelHasMore: panelCards.length < cards.length,
    });
  },

  handlePanelSearch(event) {
    if (this.data.panelZone) {
      this.refreshPanel(this.data.panelZone, { reset: true, query: event.detail.value });
    }
  },

  loadMorePanelCards() {
    if (!this.data.panelZone || !this.data.panelHasMore) return;
    this.panelVisibleCount = (this.panelVisibleCount || PANEL_PAGE_SIZE) + PANEL_PAGE_SIZE;
    this.refreshPanel(this.data.panelZone);
  },

  closeZone() {
    this.panelVisibleCount = PANEL_PAGE_SIZE;
    this.setData({
      panelZone: '',
      panelCards: [],
      panelQuery: '',
      panelTotal: 0,
      panelHasMore: false,
    });
  },

  shuffleLibrary() {
    shuffleInPlace(this.game.library);
    // 洗牌后牌库顺序回归隐藏信息，自动关闭检索面板
    this.closeZone();
    wx.showToast({ title: '已洗牌', icon: 'none' });
    this.syncView();
  },

  // 展示库顶模式（Bolas's Citadel / Mystic Forge 类效应）：开启后牌库芯片以库顶
  // 第一张的 art_crop 无字大画铺底。syncView 每次重算，抓牌/检索/洗牌后自动跟随。
  buildTopCardArt(revealTop) {
    if (this.lowMemoryMode || !revealTop || !this.game || !this.game.library.length) return '';
    return this.cardArt(this.game.library[0].name, 'art_crop');
  },

  toggleRevealTop() {
    const revealTop = !this.data.revealTop;
    this.setData({ revealTop, topCardArt: this.buildTopCardArt(revealTop) });
  },

  // 统帅区：按 主将推荐结算界面 呈现——单主将居中大画，双拍档左右分屏。
  // 主将可能一行一张（game.command 多条目）或一行 "A / B"（splitCommanderNames 再拆）。
  buildCommandPreview() {
    const faces = ((this.game && this.game.command) || [])
      .reduce((list, card) => list.concat(splitCommanderNames(card.name)), []);
    if (this.lowMemoryMode || !faces.length) {
      return { mode: 'empty', single: '', left: '', right: '' };
    }
    if (faces.length === 1) {
      return { mode: 'single', single: this.cardArt(faces[0], 'art_crop'), left: '', right: '' };
    }
    return {
      mode: 'dual',
      single: '',
      left: this.cardArt(faces[0], 'art_crop'),
      right: this.cardArt(faces[1], 'art_crop'),
    };
  },

  // 坟场 / 放逐区：最上方（最近置入 = 数组末位）一张的 art_crop 大画，恒显（无开关，逻辑同展示库顶）。
  buildZoneTopArt(zone) {
    const cards = (this.game && this.game[zone]) || [];
    if (this.lowMemoryMode || !cards.length) return '';
    return this.cardArt(cards[cards.length - 1].name, 'art_crop');
  },

  movePanelCard(event) {
    const cardId = Number(event.currentTarget.dataset.id);
    const toZone = event.currentTarget.dataset.to;
    const fromZone = this.data.panelZone;
    const options = toZone === 'battlefield' ? this.nextFieldSlot() : {};

    this.captureUndo('移动');
    const moved = moveCard(this.game, fromZone, cardId, toZone, options);
    if (!moved) return;

    if (fromZone === 'library') {
      shuffleInPlace(this.game.library);
      this.closeZone();
      wx.showToast({ title: '已查找并洗牌', icon: 'none' });
      this.syncView({
        skipPanelRefresh: true,
        callback: toZone === 'hand' ? () => this.scrollHandToEnd() : null,
      });
      return;
    }

    this.syncView(toZone === 'hand' ? () => this.scrollHandToEnd() : undefined);
  },

  // ===== 长按详视 =====

  // 长按战场卡：放大查看卡图（衍生物无卡图，长按直接移除）。
  // 系统 bindlongpress 与拖拽计时器都进这里，靠 longpressFired 去重。
  inspectFieldCard(event) {
    this.fireFieldLongpress(Number(event.currentTarget.dataset.id));
  },

  clearFieldLongpress() {
    if (this.fieldLongpressTimer) {
      clearTimeout(this.fieldLongpressTimer);
      this.fieldLongpressTimer = null;
    }
  },

  fireFieldLongpress(cardId) {
    this.clearFieldLongpress();
    if (this.longpressFired || !this.game) return;
    this.longpressFired = true;

    const card = this.game.battlefield.find((item) => item.id === cardId);
    if (card && card.token) {
      this.game.battlefield = this.game.battlefield.filter((item) => item.id !== cardId);
      this.syncView();
      return;
    }

    this.showInspect('battlefield', cardId);
  },

  inspectHandCard(event) {
    this.showInspect('hand', Number(event.currentTarget.dataset.id));
  },

  inspectPanelCard(event) {
    this.showInspect(this.data.panelZone, Number(event.currentTarget.dataset.id));
  },

  showInspect(zone, cardId) {
    const card = (this.game[zone] || []).find((item) => item.id === cardId);
    if (!card) return;

    this.setData({
      inspect: {
        id: card.id,
        zone,
        name: card.name,
        imageUrl: this.cardArt(card.name, 'normal'),
        // 指示物只在战场卡上可编辑（token 长按是删除，走不到详视）
        canCounter: zone === 'battlefield' && !card.token,
        counterTotal: cardCounterTotal(card),
      },
      inspectTargets: buildInspectTargets(zone),
    });
  },

  // 详视内 ± 调整战场卡指示物；角标随 syncView 同步刷新
  adjustInspectCounter(event) {
    const inspect = this.data.inspect;
    if (!inspect || !inspect.canCounter || !this.game) return;
    const delta = Number(event.currentTarget.dataset.delta) || 0;
    if (!adjustCardCounters(this.game, inspect.id, delta)) return;

    const found = this.game.battlefield.find((card) => card.id === inspect.id);
    this.setData({ 'inspect.counterTotal': found ? cardCounterTotal(found) : 0 });
    this.syncView();
  },

  closeInspect() {
    this.setData({ inspect: null, inspectTargets: [] });
  },

  moveInspectCard(event) {
    const inspect = this.data.inspect;
    if (!inspect) return;

    const toZone = event.currentTarget.dataset.to;
    const position = event.currentTarget.dataset.position;
    const options = toZone === 'battlefield' ? this.nextFieldSlot() : { position };

    this.captureUndo('移动');
    const moved = moveCard(this.game, inspect.zone, inspect.id, toZone, options);
    if (!moved) return;

    if (inspect.zone === 'library') {
      shuffleInPlace(this.game.library);
      this.closeZone();
      this.closeInspect();
      wx.showToast({ title: '已查找并洗牌', icon: 'none' });
      this.syncView({
        skipPanelRefresh: true,
        callback: toZone === 'hand' ? () => this.scrollHandToEnd() : null,
      });
      return;
    }

    this.closeInspect();
    this.syncView(toZone === 'hand' ? () => this.scrollHandToEnd() : undefined);
  },

  // ===== 刷新 / 换套牌 =====

  lifeUp() {
    this.setData({ life: Math.min(this.data.life + 1, 999) });
  },

  lifeDown() {
    this.setData({ life: Math.max(this.data.life - 1, 0) });
  },

  resetBoard() {
    if (!this.game) return;
    this.game.battlefield.forEach((card) => {
      card.tapped = false;
    });
    this.syncView();
    wx.showToast({ title: '已重置所有永久物', icon: 'none' });
  },

  manaAdd(event) {
    const color = event.currentTarget.dataset.color;
    if (!color || !this.manaPool) return;
    addMana(this.manaPool, color);
    this.persistManaPool();
    this.syncManaView();
  },

  manaRemove(event) {
    const color = event.currentTarget.dataset.color;
    if (!color || !this.manaPool) return;
    removeMana(this.manaPool, color);
    this.persistManaPool();
    this.syncManaView();
  },

  manaReset() {
    if (!this.manaPool || !totalMana(this.manaPool)) return;
    wx.showModal({
      title: '清空法术力池',
      content: '将所有颜色的法术力归零？',
      confirmText: '清空',
      success: (result) => {
        if (!result.confirm) return;
        resetManaPool(this.manaPool);
        this.persistManaPool();
        this.syncManaView();
      },
    });
  },

  persistManaPool() {
    if (saveManaPool(this.manaPool) || this.manaStorageWarningShown) return;
    this.manaStorageWarningShown = true;
    wx.showToast({ title: '法术力池保存失败', icon: 'none' });
  },

  syncManaView() {
    this.setData({
      manaPool: { ...this.manaPool },
      manaTotal: totalMana(this.manaPool),
    });
  },

  confirmRestart() {
    wx.showModal({
      title: '刷新局面',
      content: '重新洗牌并抓起手 7 张，当前局面会被清空',
      confirmText: '刷新',
      success: (result) => {
        if (!result.confirm || !this.parsed) return;
        this.game = createGame(this.parsed);
        // 刷新是已确认的破坏性操作，不该还能撤回到上一局面
        this.undoSnapshot = null;
        this.setData({ canUndo: false });
        this.nextTokenId = -1;
        this.handScrollLeft = 0;
        this.manaPool = createManaPool();
        this.closeZone();
        this.closeInspect();
        // 新对局：授予展示库顶的永久物已随局面清空，回到隐藏，不泄露新库顶
        this.setData({ life: 40, handScrollLeft: 0, revealTop: false });
        this.syncView();
      },
    });
  },

});
