# 事实、计算与含义审查

审查日期：2026-10-06。首次审查基线：`9425b9c46b4c1c98e83a4c0e76572768c264e54c`；本轮继续审查基线：`218513d0d330b2d3755a37d7479d41919834f56f`。
本记录区分数学正确、来源已核对、产品启发式与尚未验证的内容。测试通过不代表数据快照真实，也不构成规则或实战强度的证明。

## 已核对并修正

| 环节 | 结论与处理 | 验证 |
| --- | --- | --- |
| 推荐统计 | 转化率只指 `topCuts / entries`，不能用对局胜率补缺；无 topCuts 时保持未知；以同一源窗口替换全部 100 条历史统计 | 当前公共 API、快照遍历与缺样本反例 |
| 源胜率 | 全部 100 位主将逐记录复算为 `sum(wins) / sum(wins + losses + draws)`，计入平局；不能平均各参赛记录的百分比 | 完整分页、条目计数、汇总凭据与快照哈希绑定 |
| 推荐标签与诊断 | 少量参赛不自动意味着 irrelevant；补上 Scion 与 Hashaton 的能力特征；覆盖诊断使用生产中间舍入，并增加近邻差异画像 | 当前 Oracle、Scion 配方、实际推荐结果对照 |
| 拍档惩罚命名 | 原 bottomHalf 使用固定参赛数 / 份额阈值，并未计算半数、分位或中位数；改名 sparsePartner，保留现有权重 | 配置、调用与既有推荐反例 |
| 赛事份额范围 | 同一六个月窗口下，人数筛选改变源份额分母；完整源列表的 count 合计仍不能当作源分母 | 16 / 50 / 100 人门槛的完整分页对照与 [凭据](audits/edhtop16-share-window-2026-10-06.json) |
| 战绩 | 分母为胜 + 负，默认排除平局；无有效样本显示 —；座次图标注样本数；无样本日期保留断点 | 独立算例、绘图轨迹与 ISO 跨年/DST 检查 |
| EDHTI | 24 题中 4 题有 5 个选项，旧模拟遗漏第 5 项；按实际选项数重算；结果仅为独立等概随机作答的占比，不是玩家稀有度 | 固定种子、评分指纹与独立评分模拟 |
| 分级中的法术力值 | 卡牌 MV 合计不是施放/启动成本，不足以判断第几回合能完成组合技；删除由此产生的提前升档 | 有额外启动条件的权杖/逆转反例 |
| 分级的数据覆盖 | 元数据覆盖与曲线覆盖分开；可靠造价至少覆盖 20 张有价牌 | 部分元数据与 15/20 有价反例 |
| 分级的依据等级 | 充分/有限/不足描述输入及启发式边界，不表示判断正确的概率 | 输出含义与说明核对 |
| 分级的回合标签 | 官方给出牌桌预期，不能当成牌组预测取胜回合；B4.5 是工具自定义细分 | 官方 Brackets 更新 |
| 衍生物工具 | Peregrin Took 与 Academy Manufactor 是替代效应，需要实际的衍生物创造事件；不能凭在场状态凭空造衍生物 | 相关 Oracle 与无事件反例 |
| 贴纸概率 | 抽取 k 张时使用不放回组合数的补事件；先约分再乘，防止最终结果仍安全而中间乘积丢精度；拒绝不安全结果 | 独立子集枚举、BigInt 参照；`C(56,23) = 3,167,295,784,216,200` 的旧结果差 1 |
| 社区百分比 | 排除不了解后作分母；以整数商和余数作最大余数分配；相同余数按选项顺序，标签总和为 100% | 1:7、145:55 及安全整数上界反例；未知样本不显示百分比 |
| 组合技分类 | 区分生命获得与流失；不从“生物”字样推断衍生物；魔艺不等同于施放；默认分类不宣称无限 | 当前全部 4,035 条源产出名称、具体反例及重新生成的配对快照 |
| Commander 生命 | 两人标准 Commander 也从 40 点开始（CR 903.7）；工具的两人模式默认 20 点是 2026-11-20 用户定的产品默认（对应法禁这类 20 点赛制），不是规则结论，README 与配置注释都写明了 | CR 903.7；人数切换检查（2 人 20，3–5 人 40，两人重置仍 20） |
| 随机范围与洗牌 | 上下限及跨度须能用 JS 安全整数表示；改用等大小整数桶并拒绝不完整尾部；骰子、先手、洗牌、贴纸与随机弃牌复用抽取函数 | BigInt 整数参照、大小范围端点、尾部重抽、停滞随机源及六种洗牌路径 |
| 试玩导入 | 无 Commander 标题或分隔时全部进入主牌，不把头三行擅自放进统帅区 | 有无末尾换行的等价导入 |
| 试玩法术力 | 数量操作与新存档只接受安全整数，不把 0.5 取整为 0 后报告成功；0–99 是现有工具范围，不是游戏上限 | 小数与不安全数反例、整数存档往返、非法写入保留旧记录 |
| 价格与 B1 意图 | 价格只作参考，不再支持 B3→B4 或池内主将 B4→B5；低信号不自动代表 B1 主题展示 | 同牌不同价格的档位不变反例、官方构筑意图定义 |
| 多部分牌费用 | 历险、连体牌从各部分的 `mana_cost` 解析 MV，不假定 Scryfall 提供各部分 `cmc` | 真实 API 形状的 Petty Theft 与 Wear / Tear |
| 社区重试 | 作者重复撤回返回同一版本；投票和约定计数拒绝负数与安全整数溢出 | 丢响应重试、所有权与损坏计数反例 |
| 战绩日期 | 无效日历日期保持未知，不伪造今天的对局；总体胜负保留，日期图跳过未知日期 | 闰年与错误月份 / 日期算例 |
| 伊捷计数 | 风暴用所有牌手已施放的咒语数；自己的瞬间 / 法术另计；正面 Ral 只在自己的回合启用 | 当前 Oracle、CR 风暴定义与计数测试 |
| 名片 | 一位玩家一份本机档案，移除主将选择；卡图放大三分之一；达到最小字号后扩大画布，保留长牌名与署名全文 | 页面 / 存储契约、绘制与换行检查；Canvas 两种图片预览 |
| 图片规格与请求 | art_crop 尺寸随印次变化；像素面积不等于文件字节；API 302 + CDN 请求不等于每图新建两条连接 | 当前 Scryfall 官方图片规格、代码中实际使用的档位 |
| 牌名归一化 | 当前 named API 可接受被测试的弯引号写法；归一化用于一致的缓存 / 匹配，不再声称弯引号必定报 400 | 同牌两种引号写法均返回 200；collection 的三种完整多部分名未找到、正面名均找到 |
| 发布与相册措辞 | 配置 AppID、声明隐私接口或使用细线动效不等于提审资格、相册成功或 WCAG 已验收 | 删除 README 中的无依据保证，保留实际前置条件与未验证项 |

## 当前快照与含义边界

- **赛事**：2026-10-06 从 EDHTop16 当前站点公开查询取得 652 条记录，窗口为最近六个月、赛事至少 50 人；100 位本地主将全部匹配。各正数条目的 `entries / metaShare` 对应同一分母 17,625。该分母来自比值一致性，不是本站 100 人列表合计；源列表条目合计不覆盖全部份额的原因未独立确认。另完整读取全部 100 位主将的参赛记录，以 `sum(wins) / sum(wins + losses + draws)` 复算，100/100 与源值一致。Hashaton 为 35 胜 / 85 负 / 37 平，`35 / 157 ≈ 22.293%`；排除平局会得到不同结果。这里指源记录报告的胜负平，不额外声称它们都对应实际打完的牌局。[汇总凭据](audits/edhtop16-win-rates-2026-10-06-b5a7629f6e03.json)不含牌手身份；元数据保存其 SHA-256。公开站点的查询协议与这次观察不是永久接口承诺，后续刷新只有加 `--verify-games` 并全量一致才标注已复算。
- **组合技**：当前 Spellbook API 共遍历 4,035 条双卡记录，筛选并去重为 3,086 组配对，涉及 1,853 张牌；全部配对反查成功。字母标签是社区定性指南，可能被编辑覆盖；映射是工具策略，命中配对至少 B4 的内容基线来自 2026-12-14 的官方规则。快照只保留配对和分类，不能验证配方额外条件已在实际游戏中满足，也不是官方判决或实战校准。
- **Planechase**：当前 Scryfall 的 MOC 简中集合仍为 45 时空 / 5 异象；全部 50 张印次的中文名称、类型、文字与身份无差异；另取得并阅读全部 50 张英文 Oracle。特殊动作费用、异象状态动作、同时换出多时空、开局不触发，与当前 CR 901 / 704.6f 一致。四张特殊牌的来源实例、副本、追加和展示处理已复核；其余生物、支付、目标与实体牌桌触发由牌桌处理，应用不是完整堆叠引擎。
- **起手练习**：核对了 Play to Win 视频字幕的八手对应牌张、座次及结论，TopDeck 文章的两种案例结论与调度阶段。视频中的“三分之一”来自当时牌表的估算，不是任意 Kinnan 牌表的概率；Esper Sentinel 抓牌数量取决于对手施放和付费。题目展示来源观点，不是最优策略证明。已打开原文两幅图片核对七张牌；第二例以原文的 Rhystic Study 名称记录该效应。
- **梯度与推荐**：梯度来自已有人工编辑快照，属于编辑观点。推荐、主题轴、准竞技与 cEDH 的分界和相关阈值是启发式；百分数展示是相对缩放，不是未来胜率、判断准确率或玩家人格分布。测试覆盖可达性与函数算例，不证明竞争力或心理测量效度。
- **随机**：骰面与抽签按等机会随机源建模。直接 `floor(U * span)` 会产生浮点取整差异：在范围 `0…2^52`、`U = 1 - 2^-52` 时，旧方法得到 `2^52`，而精确实数乘积取整应为 `2^52 - 1`。新方法从二次幂缩放得到整数候选，小范围用 32 位，大范围分两次取 21 + 32 位；每个输出分配相同数量的候选，舍弃不足一个桶的尾部，最多重试 128 次。等机会结论以源整数块均匀且独立为条件。运行时仍使用 `Math.random`；ECMAScript 只要求近似均匀，未完成微信各设备随机源的分布检验，也不是可验证的物理随机或密码学随机。组合数概率针对从给定池不放回抽取的条件模型；不代表社区的牌表组成。
- **手动试玩**：按区段导入、洗牌、抽牌和手动跨区操作，不自动执行支付、London 调度、失败抽牌的败北、统帅区返回或完整 Commander 合法性；统帅区容量是界面容量，不是合法主将数量规则。

## 来源

- [完整规则入口](https://magic.wizards.com/en/rules)，2026-09-25 生效的完整规则：202.3、601.2f、903.7、901、103、704.5d
- [Commander Brackets 2025-10-21 更新](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-october-21-2025)
- [Commander Brackets 2026-02-09 更新](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-february-9-2026)
- [Commander Brackets 2026-12-14 更新](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026)：五档新名字、回合预期、59 张 Game Changer 和五类。分色名单与五类名单逐张对过，两份一致
- [2026-12-14 禁限公告](https://magic.wizards.com/en/news/announcements/commander-banned-and-restricted-december-14-2026)：解禁 Griselbrand 和 Sylvan Primordial，两张都进 Game Changer，没有新增禁牌
- [当前官方禁限牌表](https://magic.wizards.com/en/banned-restricted-list)：2026-12-16 核对，40 张具名禁牌与 Lutri 行侣限定状态一致；Conspiracy、ante、冒犯性牌的类别禁令另列
- [官方简中赛制页](https://magic.wizards.com/zh-Hans/formats/commander)：Game Changers 在官方中文页上译作变局牌，本工具按用户的意思写英文原名。五档的名字和五类在中文页上仍是英文，页面里的中文档名和类名是本工具的说明
- Game Changer 与禁牌的 65 个中文名取自 Scryfall 收录的官方简中印次，和 Forge 的译名表对过，64 个一致。Prophet of Kruphix 以印刷牌面「克鲁菲斯的先知」为准
- [Commander 格式页](https://magic.wizards.com/en/formats/commander)：五档的目的为牌桌匹配，构筑意图不能仅由牌价或低曲线推断
- Scryfall 当前 Oracle：The Cabbage Merchant、Peregrin Took、Academy Manufactor、Jaheira, Friend of the Forest、Ral, Monsoon Mage、Isochron Scepter、Dramatic Reversal
- [Commander Spellbook 标签指南](https://commanderspellbook.com/syntax-guide/)、当前公开双卡 API 与 [EDHTop16](https://edhtop16.com/)
- [Scion Oracle](https://scryfall.com/card/c17/192/scion-of-the-ur-dragon)、[Hashaton Oracle](https://scryfall.com/card/drc/1/hashaton-scarabs-fist)；[Scion 战斗配方](https://commanderspellbook.com/combo/1015-2194-4860/)、[Scion 生物循环](https://commanderspellbook.com/combo/2194-3362-6481/)。这些配方有组件、资源与场面条件，推荐标签仅描述可构筑机制。
- [Play to Win 起手测试](https://www.youtube.com/watch?v=aS1EDqC2sPg)、[Matt Sperling 调度文章](https://topdeck.gg/articles/can-i-keep-this-how-to-mulligan-cedh)
- [Scryfall 图片规格](https://scryfall.com/docs/api/images)：small / normal 的标准尺寸，以及 art_crop 的可变尺寸
- [微信相册接口](https://developers.weixin.qq.com/miniprogram/dev/api/media/image/wx.saveImageToPhotosAlbum.html)：scope.writePhotosAlbum、本地文件路径与成功 / 失败回调
- [ECMAScript Math.random](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-math.random)：近似均匀、算法由实现定义；不承诺 52 / 53 位或密码学随机

## 交付验证与未确认项

- 当前全部 23 个 WXML 与 29 个 WXSS 通过微信工具原生编译；只证明编译，不证明真机行为。
- 全仓门禁通过：共享契约一致、134 个 JS 通过语法检查、393 项测试通过；397,232 个确定性画像覆盖全部 100 位主将。诊断与生产评分 / 舍入结果已对照。
- 前次交付的代码提交 `218513d0d330b2d3755a37d7479d41919834f56f` 已推送 `origin/main` 并快进同步开发者工具实际 checkout；该目录原有 `project.config.json` 修改的文件哈希保持一致。[GitHub Actions](https://github.com/N1kasepotis/cedh-tutor/actions/runs/37479829808) 的 Ubuntu 与 Windows 检查均通过。
- 官方 CLI `islogin` 当前为 `login:false`；云函数状态查询报 41001，本轮部署与开发版上传需要登录后执行。此前验收记录不作为当前生产状态证据。2026-11-04 已登录并完成部署和开发版上传，见 `community-release.md`。
- 本轮维护脚本的 `--verify-games` 已对当前 API 只读实测通过：100/100 复算一致；组合技快照有 213 组产出分类修正，全部 3,086 组配对与映射档位保持一致。
- 全部 Spellbook 配方的额外条件未在规则引擎中重建；本文与界面不赋予配对命中超出来源的含义。
- 真机的首次隐私授权、相册落盘、窄屏 / 大字体及双用户云端并发仍需设备验收，不能由本机测试代替。

代码层面的审查与独立算例不等于对任何牌表、网络状态或未来源数据作零错误保证。
