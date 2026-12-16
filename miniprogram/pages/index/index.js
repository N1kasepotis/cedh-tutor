const { enableShareMenu } = require('../../utils/share');
const { HOME_VORONOI_EDGES } = require('../../config/home-voronoi');
const { homePixelFontBase64 } = require('../../assets/home-pixel-font');
const { titleFontBase64 } = require('../../assets/title-font');
const monthlyLatest = require('../../utils/monthly-latest');

function getHomeNavClearancePx() {
  let windowInfo = {};

  try {
    windowInfo = typeof wx.getWindowInfo === 'function'
      ? wx.getWindowInfo()
      : wx.getSystemInfoSync();
  } catch (error) {
    windowInfo = {};
  }

  const statusBarHeight = Number(windowInfo.statusBarHeight) || 20;
  const windowHeight = Number(windowInfo.windowHeight) || 0;

  try {
    const menuRect = wx.getMenuButtonBoundingClientRect();
    const menuBottom = Number(menuRect && menuRect.bottom);
    const menuBottomIsPlausible = Number.isFinite(menuBottom)
      && menuBottom > statusBarHeight
      && (!windowHeight || menuBottom < windowHeight / 2);

    if (menuBottomIsPlausible) {
      return Math.ceil(menuBottom + 8);
    }
  } catch (error) {
    // A status-bar fallback keeps older base-library versions usable.
  }

  return Math.ceil(statusBarHeight + 56);
}

const HOME_ACTION_COUNT = 8;

Page({
  goCommunity() { wx.navigateTo({ url: '/community/pages/hub/index' }); },
  data: {
    homeNavClearancePx: 96,
    // 每次回到首页高亮一个入口
    glitchIndex: 0,
    // 月报入口的“X月X日更新”，读不到时为空，整块不显示
    metaUpdatedLabel: '',
    // 整页背景 Voronoi 线场：构建期算好的静态几何，进页面推一次就不再动数据。
    // 动效全部交给 CSS transform，不走 setData——每帧过桥重算是移动端最贵的做法。
    fieldLines: HOME_VORONOI_EDGES.map((edge, index) => ({ ...edge, k: `l${index}` })),
  },

  onLoad() {
    enableShareMenu();
    this.setData({ homeNavClearancePx: getHomeNavClearancePx() });

    if (typeof wx.loadFontFace === 'function') {
      wx.loadFontFace({
        family: 'HomePixel',
        source: `url("data:font/ttf;base64,${homePixelFontBase64}")`,
        global: false,
        scopes: ['webview'],
        success: () => {},
        fail: () => {},
      });
      wx.loadFontFace({
        family: 'cEDHDisplay',
        source: `url("data:font/woff2;base64,${titleFontBase64}")`,
        // 字体本身就是黑体。不声明的话会按常规字重登记，字标要 900 时 iOS 会再描粗一层，边缘发虚
        desc: { weight: '900' },
        global: false,
        scopes: ['webview'],
        success: () => {},
        fail: () => {},
      });
    }
  },

  onShow() {
    const latest = monthlyLatest.readLatest();
    this.setData({
      glitchIndex: Math.floor(Math.random() * HOME_ACTION_COUNT),
      metaUpdatedLabel: monthlyLatest.updatedLabel(latest && latest.publishedAt),
    });
    this.refreshMetaUpdated();
  },

  // 本机记着的日期先显示；六小时内没问过才问一次云函数，问不到就保持原样，首页不为这个弹提示
  refreshMetaUpdated() {
    const request = (this.metaRequest || 0) + 1;
    this.metaRequest = request;
    this.metaRefresh = monthlyLatest.refreshLatest()
      .then((latest) => {
        if (latest && request === this.metaRequest) {
          this.setData({ metaUpdatedLabel: monthlyLatest.updatedLabel(latest.publishedAt) });
        }
      })
      .catch(() => {});
    return this.metaRefresh;
  },

  onShareAppMessage() {
    return {
      title: 'cEDH Tutor 竞技指挥官导师',
      path: '/pages/index/index',
    };
  },

  onShareTimeline() {
    return {
      title: 'cEDH Tutor 竞技指挥官导师',
    };
  },

  goQuiz() {
    wx.navigateTo({
      url: '/pages/quiz/quiz',
    });
  },

  goEdhti() {
    wx.navigateTo({
      url: '/pages/edhti/edhti',
    });
  },

  goTracker() {
    wx.navigateTo({
      url: '/pages/tracker/tracker',
    });
  },

  goRandom() {
    wx.navigateTo({
      url: '/pages/random/random',
    });
  },

  goLifeTracker() {
    wx.navigateTo({
      url: '/pages/life-tracker/life-tracker',
    });
  },

  goPlaytest() {
    wx.navigateTo({
      url: '/pages/playtest/playtest',
    });
  },

  goBracket() {
    wx.navigateTo({
      url: '/pages/bracket/bracket',
    });
  },

  goMeta() {
    wx.navigateTo({
      url: '/pages/meta/meta',
    });
  },
});
