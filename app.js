/* 微记 · 正式版 P3.18
 * 渲染管线沿用已验证的原型 v0.2（见 _proto/ 快照），在其上完成 P1/P2：
 *   - 数据层重构为 HANDOFF §三 的 v2 模型（version / granularity / duration /
 *     pool + shifts + rotation 占位），遵守五条不变量：
 *     1) item.start = 当日绝对分钟 0–1439   2) 粒度永不写入 item
 *     3) overdue 为派生态不入库             4) "今天"归属按班次日（shiftDateOf）
 *     5) 原日数据永不删；跨天不自动搬运，顺延池只保留手动放回
 *   - CRUD 补全：单事项行内改名（原型只能删了重加）
 *   - 存储健壮性：启动自检 + 写入失败常驻告警条（可重试）
 *   - 原生 confirm() 换自定义确认面板
 *   - P2：顺延池、日期切换打磨、3 步引导、空态
 *   - P2.1：轨道风格（蛇形/大弧/直线/折线），仅改渲染坐标；"现在"每 30 秒跟上并响应切前台
 *   - P2.2：横向模式（时间从左到右，事项按 duration 画泳道条），顶栏 ⇄ 切换，风格保留
 *   - P2.3：连线改用自然样条（Catmull-Rom 切线），蛇形放缓为两个来回，折线拐角圆角
 *   - P2.4：时段按完成比例叠绿（1/2、2/3、3/5…），时间标签旁加状态表情
 *   - P2.5：取消跨天自动搬运，未完成事项不再自动进顺延池；池只保留历史条目的手动放回
 *   - P2.6：顺延池改为纯手动入池（事项「⋯」→「放入顺延池」，固定 id 幂等），无任何自动路径
 *   - P3.1：班次模板（新建/改名/删除/一键套用）+ 轮转（周期 + 锚定日期，按日期取模板）；
 *           查看日的起点改为 startOfKey(viewKey())，事项仍存绝对分钟，不随起点搬家
 *   - P3.2：班次日志（交接 / 异常），按班次日归属，底栏入口，可新增与单条删除
 *   - P3.3：JSON 导出 / 导入（含 days / pool / logs / shifts / rotation / settings），
 *           导入先校验再确认覆盖，走与启动相同的 normalize
 *   - P3.4：PWA —— manifest + 图标 + service worker（外壳预缓存、导航网络优先、离线回落），
 *           设置页「安装到桌面」；仅在 https / localhost 下生效
 *   - P3.5：表情修正 —— 一个时段全部完成就显示 🎉（原先「时段已过」会显示 👍）
 *   - P3.6：班次日志改为「今日小记」——类型 highlight(✨今日高光) / review(🌱今日复盘)，
 *           旧值 handover→highlight、issue→review 在 normalize 迁移
 *   - P3.7：设置页通用化 —— 「日程名称 / 日程模板 / 按天轮换」取代班次说法，起点增加自定义，
 *           模板与轮换收进默认折叠的「进阶」区
 *   - P3.8：品牌改名「微记」—— 标题 / manifest / 桌面名 / 引导 / 备份文件名统一，
 *           图标换成深底「微记」字标 + 轨道折线
 *   - P3.8.1：安装入口常驻 —— 不再依赖 beforeinstallprompt；已装显示「已安装」，
 *           拿不到 prompt 时给浏览器菜单引导；manifest 加版本查询串强制刷新
 *   - P3.8.2：底栏重排 —— 「小记 N」升为 13px 胶囊并移到粒度切换同排，「回到现在」缩为 12px
 *   - P3.9：小记第三个分类「＋ 自定义」—— 单类型，4 字名 + 表情，点已选胶囊改名
 *   - P3.9.1：自定义小记的图标/名字记录时定格 —— 改类型只影响新条目，旧条目不回头改写
 *   - P3.10：小记左滑删除（P3.11 已整体回退为常驻 ✕）
 *   - P3.10.1：图标字标试换楷体（已被 P3.10.2 回退）
 *   - P3.10.2：图标回退为黑体；删除按钮显隐修正
 *   - P3.10.3：左滑手势改用 touch 事件 + 延迟定向
 *   - P3.11：删除回归唯一入口 —— 每行常驻 ✕，点开确认框；去掉全部滑动手势与相关样式
 *   - P3.12：备份提醒（有数据且 7 天未导出时设置页提示）+ 顶栏日期后追加节日名（2026–2028 固定表）
 *   - P3.13：日历选天 —— 点顶栏日期弹出月历，任意跳转，有记录的日子带小点
 *   - P3.13.1：顶栏改不透明纯色，修 iOS 主屏运行日期文字发虚
 *   - P3.14：节日按放假区间显示 —— 顶栏「国庆假期 第3天」，区间为通常长度，不含调休
 *   - P3.15：浅色模式 —— 跟随系统 / 深色 / 浅色三选一，只重设主题变量
 *   - P3.16：进阶区卡片化 —— 默认折叠为一张卡片，展开后分组
 *   - P3.18：iOS 27 主屏 PWA 顶部陈旧模糊自愈（WebKit 324438）；日历加年份层（前后各一年）
 *   - P3.19：顶栏节日只显示节日名（国庆节），去掉「假期 / 第N天」，日期行降到 14px；
 *           顶栏文字去掉 ellipsis / 半像素对齐，修 iOS 主屏日期发虚
 *   - P3.20：iOS 状态栏改 default —— 主屏内容整体退到状态栏下方，从根上离开系统模糊带；
 *           移除 P3.18 的 cover/panel 自愈（已证伪）
 *   - P3.21：iOS 主屏改日期后顶栏文字发虚的定向修复 —— 换日改成先收日历、下一帧再渲染，
 *           日期文字变化后叠一块 1.2% 全屏层做一次透明度过渡，逼系统重栅格化
 *   - P3.22：顶栏两行文字提升为独立合成层 + 每次改写都换新文本节点；
 *           换日后把 .titlewrap 摘下来再接回去，强制重建布局对象与图层（实机仍模糊）
 *   - P3.23：日期两行移出顶栏 —— 顶栏只留图标，日期改作轨道上方的 .dayhead
 *           （滚动内容的第一个块，可点击开日历），彻底离开顶栏那条带
 *   - P3.24：顶栏只剩四个图标，放大到 44px 触达区；‹ › 相邻成对放左边，
 *           ⇄ ⚙ 放右边，不再一左一右拉开
 *   - P3.25：图标条与日期条合成一个视觉块（同底色、中间不画线、上下留白收紧）
 *   - P3.26：发虚诊断实验 B —— .topbar 临时下移 60px，验证「越靠近屏幕顶边越会被
 *           按错比例栅格化」；纯诊断，测完回滚
 *   - P3.27：实验 B 成立（60px 内必虚）→ 顶栏顶部改为 60px 纯色安全垫，图标与日期
 *           合并成安全线下方的一条：‹ › 在左、日期居中、⇄ ⚙ 在右
 *   - P3.28：安全垫里加一条极淡的轨道曲线作品牌带（纯图形、无文字，指针穿透）
 *   - P3.29：演示数据换成大众日常事项（晨跑/早饭/周报/邮件/整理桌面），
 *           不再出现行业场景词
 *   - P3.30：记录页 —— 顶栏右滑（跟手）或底栏「记录」打开；上半是当天长文，
 *           边写边存，下半是当天速记，可直接补记一条
 *   - P3.31：删掉「进阶 · 多套日程」，起点回到设置里手选；小记页签移到输入框
 *           上方并标「记成」；新增文本导出（当天 / 全部，UTF-8 txt，不可导回）
 *   - P3.32：顶部滑条 —— 住进 64px 安全线（发虚区只放图形、不放文字），圆钮
 *           拖过半松手切页，记录页带内镜像滑条返回；P3.30 的隐形滑动手势删除
 *   - P3.33：滑条提示文字常驻轨道内（右滑写日记 / 左滑回轨道），圆钮换去向
 *           图标（铅笔 / 轨道折线），安全线下方的浮动提示删除
 *   - P3.34：滑条整体放大（轨高 44 / 圆钮 40 / 图标 20 / 文字 14px）并缩短
 *           （左右边距 36px，不贴屏幕两边）；iOS 顶部发虚经实机确认放弃处理
 *   - P3.35：记录页长文区至少半屏，速记再多也不压缩写作空间；小记面板加
 *           批量选择（右上「选择」→ 勾选 / 全选 → 底部一次删除）
 *   - P3.36：顶栏重排为 ⇄ ‹ 日期 › ⚙，‹ › 放大加亮、边距 10px；iOS 双指缩放
 *           用 gesture 事件拦掉（Safari 忽略 user-scalable=no）
 *   - P3.37：顶栏四个图标从字符换成内联 SVG（‹ › 28px / ⇄ 22px / ⚙ 22px），
 *           纵横切换改为同一图形旋转 90°，两端渲染一致；#orient 不再写 textContent
 *   - P3.38：横向模式时间从底部标尺挪到每个圆点正上方，和纵向「时间贴圆圈」对齐
 *   - P3.39：直线风格竖向轴心 0.3W → 0.5W，轨道居中；该风格强制时间左、事项右
 *   - P3.40：直线风格横向轴心 0.3H → 0.5H（中线），和竖向居中一致
 *   - P3.41：记录页右上新增「全部记录」页：倒序堆叠每天长文+速记，逐天导出 txt；
 *           导出全部直接复用设置页按钮；纯浏览，不跳日期、不删除
 *   - P3.42：速记类型标签改名（显示层）：高光→「💡 小灯泡」、复盘→「📓 笔记本」，
 *           type 数据字段名不变；记录页「已保存」13px、全部记录入口图标 26px
 *   - P3.43：二轮定稿——高光→「💡 灵光一闪」、复盘→「📝 温故知新」；自定义白名单瘦身为
 *           ✨🌱🎯🧩（📝💡 让位主类型），点图标自动带出推荐名（闪光时刻/日拱一卒/正中靶心/今日拼图）
 *   - P3.44：写作区底部只留右下角字数统计（删除「边写边存」引导文案，保存提示由右上「已保存」独家承担）
 *   - P3.45：引导扩为 5 步（新增「想写就写，自动保存」「随时导出，换机不丢」）；记录页返回/全部记录
 *           图标统一 30px SVG，返回箭头从字符换成与顶栏同款折线（P3.37 漏网字符收尾）
 *   - P3.46：安卓侧边返回逐层退出——打开界面往 history 压条目，popstate = 关最上层（与 Esc 共用
 *           backOne 链）；程序性关闭时 back() 消费条目，根页面上按返回自然退出；关后极快重开
 *           先排队等回声落地再压栈（防幽灵条目）；iOS 不受影响
 *   - P3.46.1：iOS 侧滑返回残影修复——系统手势自带页面转场（截图层交换），popstate 再跑 CSS
 *           关闭动画会与截图层重叠留残影；系统返回驱动的关闭改瞬时跳终态（根节点临时挂
 *           .nav-instant 禁过渡，下一帧摘除），Esc / ‹ / X / 滑条等主动关闭的动画不变
 *   - P3.47：全部记录页折叠 + 搜索——每天一张卡片默认收起（摘要行：日期星期 · 约N字 ·
 *           M条速记），点整行展开；顶部搜索框实时过滤（匹配长文 + 速记内容，天级命中即
 *           展开并标黄，拼音组合期间不触发）；「导出全部」仍导全部，不随搜索变
 *   - P3.48：记录页版面重排——「记成」类型胶囊从管理面板搬到记录页速记区，与「今日速记」
 *           同块常驻；长文框收为 34vh 定高，速记区吃满剩余高度并独立滚动；管理面板只留
 *           批量选择删除（去掉类型行与输入框），速记统一从记录页底部输入
 *   - P3.48.1：修「自定义」类型弹窗被记录页盖住——.modal 层级 60 → 95（记录页 70），
 *           删掉只在 sheet-over-diary 下抬到 90 的旧补丁
 *   - P3.49：全部记录改为「点卡片进单日阅读页」——列表不再原地展开，点任意一天（含
 *           搜索结果）进入整页阅读，长文与速记完整展示，搜索命中词继续标黄；返回按钮
 *           或系统返回都回到原列表，搜索词与滚动位置保留（列表不重渲染）
 *   - P3.50：轨道风格重排——删掉与蛇形重复的「大弧」（旧数据 arc → wave）
 *   - P3.50.1：矩形 / 圆形两种闭环下线（观感不佳），风格回到蛇形 / 直线 / 折线
 *           三种；旧存档里的 rect / circle 与 arc 一样折回蛇形
 *   - P3.50.2：自定义小记类型被选中时，标签右上角露出铅笔角标，点它即可改名/换图标
 *           （原先入口藏在「再点一次」，没人知道还能改）；修改弹窗提示只影响之后记的条目
 *   - P3.50.3：小记类型六色身份色——灵光一闪琥珀、温故知新蓝、闪光时刻紫、
 *           日拱一卒绿、正中靶心玫瑰红、今日拼图青；自定义颜色跟着入库时定格的
 *           表情走，历史条目不随改名变色；标签未选中仍为灰
 *   - P3.50.4：记录页速记区防误触——「管理」加大到 36px 高，类型标签收小并下移，
 *           两者间距从 6px 拉到 14px 以上
 *   - P3.50.5：顺延池重做——入口从 11px 下划线文字升级成橙色胶囊；入池时按原事项
 *           时段记一个暂定 slot，池内以大号「07:00 ?」虚线块显示（? = 还没定），
 *           点它可改时段；「放回」直接落在暂定时段，不再二次询问
 *   - P3.50.6：顺延池补「顺延到哪天」——入池默认原日期的第二天（今天是明天），
 *           池内左侧两行「明天 / 07:00 ?」分别可点改日期与时段，「放回」落在该日期
 *   - P3.51：状态不再兼作完成开关——轨道圈只表达状态（空心 / 蓝环 / 绿底白勾 /
 *           橙环 / 虚线圈），圈内只留「完成」的 ✓；点节点进详情，行内「状态」
 *           标签五选一（未开始 / 进行中 / 已完成 / 未完成 / 已取消）；
 *           时段可自定义：行内时段标签打开面板，开始 + 结束按 15 分钟一步，
 *           结束早于开始按次日算；跨时段事项在竖向画贯穿胶囊条
 *   - P3.51.1：自定义时段入口补两处显眼位置——时段标签加虚线下划线 + 尾部「›」，
 *           「⋯」菜单新增「改时段 / 自定义时长」，详情副标题改为「点时间改时段」
 *   - P3.51.2：修返回——状态标签 / 「⋯」/ 顺延池的选择器打开后，系统返回先切回原
 *           面板（choose 增加 backSheet），不再直接掉回主页；行内时段改成带边框
 *           的按钮，右侧明写「改时段」
 *   - P3.51.3：点 ✕ / 遮罩关上层时同样切回下层——新增 dismissSheet()，
 *           确认框 / 状态选择器 / ⋯ 菜单 / 时段面板都用它；时段面板的关闭与
 *           系统返回改为 restoreSheet，不再 hideSheet + showSheet
 *   - P3.52：便签——不按天归属的独立小纸片。记录页在长文与今日速记之间加一条横向
 *           便签带（最近 3 条 + 写便签 + 全部），全部记录页加「按天 / 便签」页签；
 *           新建一条、之后只改同一条并刷新 updatedAt，单条上限 500 字；导出全部
 *           时便签作为独立一节附在末尾
 */
(function () {
'use strict';

/* ===== 常量 ===== */
var ROW_H  = { 30: 64, 60: 88, 120: 132 };   // 每种粒度的行高
var NODE_D = { 30: 44, 60: 56, 120: 70 };    // 每种粒度的节点直径
var TOP_PAD = 56;
var BOTTOM_PAD = 56;

/* ===== 小工具 ===== */
function pad(n) { return (n < 10 ? '0' : '') + n; }
function fmt(min) { min = ((min % 1440) + 1440) % 1440; return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function iso() { return new Date().toISOString(); }
function uid() { return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function nowMin() {
  if (fakeNow != null) return fakeNow;   // 仅用于截图/自检：?now=570
  var d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}
function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function haptic() {
  try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {}
}

/* ===== 存储 =====
 * 单一根 key，结构 = HANDOFF §三 v2 模型。旧原型数据只迁一次（映射字段，不删原 key）。
 */
var KEY = 'timerail.v2';
var PROTO_KEY = 'timerail.proto.v2';   // 手感原型旧 key，仅作迁移来源
var fakeNow = null;   // 调试用：把"现在"钉在某个时刻，便于截图复现

function defaultData() {
  return {
    version: 2,
    settings: { granularity: 60, dayStart: 0, shiftName: '常规日', onboarded: false, trackStyle: 'wave', orientation: 'v', logCustom: null, lastExportAt: '', theme: 'auto' },
    shifts: {},                                             // P3：班次模板
    rotation: { cycle: [], anchorDate: '', active: false }, // P3：轮转规则
    days: {},
    pool: [],                                               // P2：顺延池
    logs: {},                                               // P3.6：今日小记（按班次日归属）
    diary: {},                                              // P3.30：记录页长文 { 日期: { text, updatedAt } }
    notes: []                                               // P3.52：便签（不按天，按最近更新排序）
  };
}
function snapG(v) { v = +v; return (v === 30 || v === 60 || v === 120) ? v : 60; }
/* 自定义小记的表情白名单（P3.43 瘦身）：📝 已归温故知新、💡 已归灵光一闪，
 * 不再进白名单，避免列表里出现同图不同名的徽标 */
var LOG_EMOJIS = ['✨', '🌱', '🎯', '🧩'];
/* 每个表情对应的推荐名（≤4 字）：设置里点哪个图标，名称框自动带出对应名 */
var LOG_NAMES = { '✨': '闪光时刻', '🌱': '日拱一卒', '🎯': '正中靶心', '🧩': '今日拼图' };

/* 节日区间（2026–2028）：[节日名, 起始日, 天数]。
 * 按「通常放假长度」铺成区间，只用于顶栏显示节日名，不改变任何数据；不含调休补班。
 * 顶栏只显示「国庆节」这样的节日名，不显示「假期 / 第 N 天」（P3.19）。
 * 区间重叠时先声明的优先（如 2028 中秋落在国庆区间内，只显示国庆节）。
 * 农历节日的公历日期逐年录入，2029 年起需续表。 */
var HOL_RANGES = [
  ['元旦', '2026-01-01', 3], ['春节', '2026-02-16', 7], ['清明节', '2026-04-05', 3],
  ['劳动节', '2026-05-01', 5], ['端午节', '2026-06-19', 3], ['国庆节', '2026-10-01', 7], ['中秋节', '2026-09-25', 3],
  ['元旦', '2027-01-01', 3], ['春节', '2027-02-05', 7], ['清明节', '2027-04-05', 3],
  ['劳动节', '2027-05-01', 5], ['端午节', '2027-06-09', 3], ['国庆节', '2027-10-01', 7], ['中秋节', '2027-09-15', 3],
  ['元旦', '2028-01-01', 3], ['春节', '2028-01-25', 7], ['清明节', '2028-04-04', 3],
  ['劳动节', '2028-05-01', 5], ['端午节', '2028-05-28', 3], ['国庆节', '2028-10-01', 7], ['中秋节', '2028-10-03', 3]
];
/* 展开成 {日期: 节日名}，只做一次 */
var HOLMAP = (function () {
  var m = {};
  HOL_RANGES.forEach(function (r) {
    var p = r[1].split('-');
    for (var i = 0; i < r[2]; i++) {
      var d = new Date(+p[0], +p[1] - 1, +p[2] + i);
      var k = ymd(d);
      if (!m[k]) m[k] = r[0];
    }
  });
  return m;
})();
function snapStart(v) { v = +v; return (v >= 0 && v < 1440) ? v : 0; }
function snapStatus(v) { return ['todo', 'doing', 'done', 'missed', 'canceled'].indexOf(v) >= 0 ? v : 'todo'; }

/* 轨道风格：只决定节点横坐标与连线方式，不碰任何业务数据 */
var SHAPES = {
  wave:   { amp: 0.22, cycles: 2 },      // 蛇形：全天两个来回，坡度更缓
  rail:   { amp: 0 },                    // 直线：轨道靠左，事项统一向右展开
  zigzag: { amp: 0.21 }                  // 折线：每 2 小时折一次（拐角带圆角）
};
/* P3.50 删掉与蛇形重复的大弧；P3.50.1 撤掉矩形/圆形闭环。旧数据一律折回蛇形 */
function snapStyle(v) {
  return SHAPES[v] ? v : 'wave';
}
function snapOrient(v) { return v === 'h' ? 'h' : 'v'; }

/* 单项兜底：钳值 + 补齐缺失字段。存储态只允许五态，overdue 一律折回 todo */
function normItem(it) {
  if (!it || typeof it !== 'object') return null;
  var title = typeof it.title === 'string' ? it.title.trim() : '';
  var start = Math.floor(+it.start);
  start = isFinite(start) ? ((start % 1440) + 1440) % 1440 : 0;
  var dur = Math.round(+it.duration);
  if (!isFinite(dur) || dur <= 0) dur = 60;
  dur = Math.min(1440, Math.max(5, dur));
  var out = {
    id: typeof it.id === 'string' && it.id ? it.id : uid(),
    title: title ? title.slice(0, 40) : '未命名',
    start: start,
    duration: dur,
    status: snapStatus(it.status),
    note: typeof it.note === 'string' ? it.note : '',
    createdAt: typeof it.createdAt === 'string' ? it.createdAt : iso(),
    updatedAt: typeof it.updatedAt === 'string' ? it.updatedAt : iso()
  };
  // 历史兼容：旧版本自动搬运时打的记账标记；P2.5 起不再写入新值
  if (it.carried) out.carried = true;
  return out;
}

/* 顺延池条目兜底 */
function normPool(p) {
  if (!p || typeof p !== 'object') return null;
  var title = typeof p.title === 'string' ? p.title.trim() : '';
  /* P3.50.5：入池时记下原时段（不确定状态）；老数据没有就落到 09:00 */
  var slot = Math.round(+p.slot);
  if (!isFinite(slot) || slot < 0 || slot > 1439) slot = 540;
  return {
    id: typeof p.id === 'string' && p.id ? p.id : 'pool_' + uid(),
    title: title ? title.slice(0, 40) : '未命名',
    fromDate: /^\d{4}-\d{2}-\d{2}$/.test(p.fromDate) ? p.fromDate : '',
    slot: slot,
    /* P3.50.6：池里也记「顺延到哪天」，老数据默认明天。
     * 注意启动时 data 还没赋值，这里不能走 cfg()/todayKey()，直接用本地日期算 */
    date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : (function () {
      var d = new Date();
      d.setDate(d.getDate() + 1);
      return ymd(d);
    })(),
    carriedTimes: Math.max(1, Math.round(+p.carriedTimes) || 1)
  };
}

/* 结构兜底：补齐缺失段、钳住非法值。任何入口（载入/迁移/后续版本升级）都先过这里 */
function normalize(d) {
  var s = d.settings || {};
  d.settings = {
    granularity: snapG(s.granularity),
    dayStart: snapStart(s.dayStart),
    shiftName: typeof s.shiftName === 'string' ? s.shiftName.slice(0, 10) : '常规日',
    onboarded: !!s.onboarded,
    trackStyle: snapStyle(s.trackStyle),
    orientation: snapOrient(s.orientation),
    logCustom: null,
    lastExportAt: '',
    theme: 'auto'
  };
  // P3.15 主题：只认 auto / dark / light，非法值一律回到跟随系统
  if (s.theme === 'dark' || s.theme === 'light') d.settings.theme = s.theme;
  // 备份提醒用的上次导出时间：必须是能被 Date 解析的字符串
  if (typeof s.lastExportAt === 'string' && !isNaN(new Date(s.lastExportAt).getTime())) {
    d.settings.lastExportAt = s.lastExportAt;
  }
  // 自定义小记类型：最多 4 字，表情必须在白名单里；没有名称视为未启用
  var lc = s.logCustom;
  if (lc && typeof lc === 'object') {
    var lname = typeof lc.name === 'string' ? lc.name.trim().slice(0, 4) : '';
    if (lname) {
      d.settings.logCustom = {
        name: lname,
        /* P3.43：白名单瘦身后的回落用 ✨（旧配置的 📝 不在新白名单里） */
        emoji: LOG_EMOJIS.indexOf(lc.emoji) >= 0 ? lc.emoji : '✨'
      };
    }
  }
  if (!d.shifts || typeof d.shifts !== 'object') d.shifts = {};
  // 班次模板：name 非空、dayStart 0–1439、duration 60–1440
  var shsrc = d.shifts, shifts = {};
  Object.keys(shsrc).forEach(function (id) {
    var t = shsrc[id];
    if (!t || typeof t !== 'object' || !/^[\w-]{1,24}$/.test(id)) return;
    var name = typeof t.name === 'string' ? t.name.trim().slice(0, 10) : '';
    if (!name) return;
    var dur = Math.round(+t.duration);
    shifts[id] = {
      name: name,
      dayStart: snapStart(t.dayStart),
      duration: (isFinite(dur) && dur >= 60 && dur <= 1440) ? dur : 720
    };
  });
  d.shifts = shifts;
  if (!d.rotation || typeof d.rotation !== 'object') d.rotation = { cycle: [], anchorDate: '', active: false };
  var rot = d.rotation;
  rot.anchorDate = /^\d{4}-\d{2}-\d{2}$/.test(rot.anchorDate || '') ? rot.anchorDate : '';
  rot.cycle = Array.isArray(rot.cycle) ? rot.cycle.filter(function (id) {
    return id === 'rest' || Object.prototype.hasOwnProperty.call(shifts, id);
  }).slice(0, 28) : [];
  // P3.31：多套日程已移除。字段留着只为读旧备份，一律关掉，避免"看不见却还生效"
  rot.active = false;
  if (!d.days || typeof d.days !== 'object') d.days = {};
  if (!Array.isArray(d.pool)) d.pool = [];
  var pseen = {};
  d.pool = d.pool.map(normPool).filter(function (p) {
    if (!p) return false;
    if (pseen[p.id]) p.id = p.id + '_' + uid();
    pseen[p.id] = 1;
    return true;
  });
  // 今日小记：按班次日分组，空文本丢弃，单日最多留 100 条
  // P3.6 迁移：旧类型 handover→highlight、issue→review
  if (!d.logs || typeof d.logs !== 'object' || Array.isArray(d.logs)) d.logs = {};
  Object.keys(d.logs).forEach(function (k) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(d.logs[k])) { delete d.logs[k]; return; }
    var lseen = {};
    d.logs[k] = d.logs[k].map(function (l) {
      if (!l || typeof l !== 'object') return null;
      var text = typeof l.text === 'string' ? l.text.trim() : '';
      if (!text) return null;
      var lt = l.type === 'issue' ? 'review' : (l.type === 'handover' ? 'highlight' : l.type);
      if (lt !== 'review' && lt !== 'custom') lt = 'highlight';
      var out = {
        id: typeof l.id === 'string' && l.id ? l.id : 'lg' + uid(),
        type: lt,
        text: text.slice(0, 80),
        createdAt: typeof l.createdAt === 'string' ? l.createdAt : iso()
      };
      // 自定义分类的图标与名字在记录当时定格：之后改类型不回头改写旧条目
      if (lt === 'custom') {
        if (LOG_EMOJIS.indexOf(l.emoji) >= 0) out.emoji = l.emoji;
        if (typeof l.label === 'string' && l.label.trim()) out.label = l.label.trim().slice(0, 4);
      }
      if (lseen[out.id]) out.id = out.id + '_' + uid();
      lseen[out.id] = 1;
      return out;
    }).filter(Boolean).slice(-100);
    if (!d.logs[k].length) delete d.logs[k];
  });
  // 记录页长文（P3.30）：按日期存一篇，空文本丢弃，单篇上限 5000 字
  if (!d.diary || typeof d.diary !== 'object' || Array.isArray(d.diary)) d.diary = {};
  Object.keys(d.diary).forEach(function (k) {
    var r = d.diary[k];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !r || typeof r !== 'object' || typeof r.text !== 'string') {
      delete d.diary[k];
      return;
    }
    var dtxt = r.text.slice(0, 5000);
    if (!dtxt.trim()) { delete d.diary[k]; return; }
    d.diary[k] = {
      text: dtxt,
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : iso()
    };
  });
  /* 便签（P3.52）：不按天，单条上限 500 字；空文本丢弃，id 重复换新，最多留 500 条 */
  if (!Array.isArray(d.notes)) d.notes = [];
  var nseen = {};
  d.notes = d.notes.map(function (n) {
    if (!n || typeof n !== 'object' || typeof n.text !== 'string') return null;
    var txt = n.text.slice(0, 500);
    if (!txt.trim()) return null;
    var out = {
      id: (typeof n.id === 'string' && /^[\w-]{1,40}$/.test(n.id)) ? n.id : ('nt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)),
      text: txt,
      createdAt: typeof n.createdAt === 'string' && !isNaN(new Date(n.createdAt).getTime()) ? n.createdAt : iso(),
      updatedAt: typeof n.updatedAt === 'string' && !isNaN(new Date(n.updatedAt).getTime()) ? n.updatedAt : iso()
    };
    if (nseen[out.id]) out.id = 'nt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    nseen[out.id] = 1;
    return out;
  }).filter(Boolean).slice(-500);
  Object.keys(d.days).forEach(function (k) {
    var day = d.days[k];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !day || !Array.isArray(day.items)) { delete d.days[k]; return; }
    var seen = {};
    day.items = day.items.map(normItem).filter(function (it) {
      if (!it) return false;
      if (seen[it.id]) it.id = uid();   // id 重复会让"改名/删除"误伤同 id 的另一条
      seen[it.id] = 1;
      return true;
    });
  });
  return d;
}

/* 原型数据 → v2：g→granularity、dur→duration，逐项过 normItem；失败则放弃迁移 */
function migrateProto(raw) {
  var d = JSON.parse(raw);
  if (!d || !d.settings || !d.days) return null;
  var out = defaultData();
  out.settings.granularity = snapG(d.settings.g);
  out.settings.dayStart = snapStart(d.settings.dayStart);
  if (typeof d.settings.shiftName === 'string') out.settings.shiftName = d.settings.shiftName.slice(0, 10);
  Object.keys(d.days).forEach(function (k) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return;
    var items = d.days[k] && Array.isArray(d.days[k].items) ? d.days[k].items : [];
    out.days[k] = { items: items.filter(function (it) {
      return it && typeof it.title === 'string' && it.title.trim() && isFinite(+it.start);
    }).map(function (it) {
      return normItem({
        id: String(it.id || uid()),
        title: it.title,
        start: +it.start,
        duration: typeof it.dur === 'number' ? it.dur : it.duration,   // 原型字段是 dur
        status: it.status,
        note: it.note,
        createdAt: it.createdAt,
        updatedAt: it.updatedAt
      });
    }) };
  });
  return normalize(out);
}

/* v2 数据读不出来时先把原文留档，避免下一次保存直接覆盖掉用户数据 */
var loadNotice = '';
function loadData() {
  var raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) {}
  if (raw) {
    var d = null;
    try { d = JSON.parse(raw); } catch (e) {}
    if (d && d.version === 2) return normalize(d);
    try { localStorage.setItem(KEY + '.bak', raw); } catch (e) {}
    loadNotice = '本地数据读取失败，已备份原文并重新开始';
  }
  try {
    var protoRaw = localStorage.getItem(PROTO_KEY);
    if (protoRaw) {
      var m = migrateProto(protoRaw);
      if (m) return m;   // 先用后存：首次改动时经 saveData 落到新 key
    }
  } catch (e) {}
  return defaultData();
}
var data = loadData();
function cfg() { return data.settings; }

/* 存储健康：一次失败 → 常驻告警条；恢复成功自动收起 */
var storageOk = true;
function saveData() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    if (!storageOk) { storageOk = true; hideStoreBar(); }
  } catch (e) {
    storageOk = false;
    showStoreBar();
  }
}
function probeStorage() {   // 启动自检：隐私模式/存储被禁时，一次写入都不做也要亮灯
  try {
    localStorage.setItem(KEY + '.probe', '1');
    localStorage.removeItem(KEY + '.probe');
  } catch (e) {
    storageOk = false;
    showStoreBar();
  }
}
var storeBar = document.getElementById('storebar');
function showStoreBar() { if (storeBar) storeBar.hidden = false; }
function hideStoreBar() { if (storeBar) storeBar.hidden = true; }

/* ===== 日期与时段 =====
 * item.start 存的是「一天中的绝对分钟数」（0–1439），不是相对起点的偏移。
 * 这样改"一天的起点"时，事项仍钉在真实钟点上。
 * P3.31：起点固定取 settings.dayStart（多套日程已移除）。
 */
function parseKey(k) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}
/* 某一天用哪个班次：P3.31 起多套日程已移除，固定用设置里的名称与起点；
 * shifts / rotation 字段仍保留解析，只为读得进旧备份。 */
function shiftOf() {
  return { name: cfg().shiftName || '常规日', dayStart: cfg().dayStart };
}
function startOfKey(key) { return shiftOf(key).dayStart; }
function viewStart() { return startOfKey(viewKey()); }
function shiftDateOf(d) {
  var t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // ?now= 也参与归属判断：夜班 00:30 的截图不再受真实时间影响
  var cur = fakeNow != null ? fakeNow : d.getHours() * 60 + d.getMinutes();
  if (cur < startOfKey(ymd(t))) t.setDate(t.getDate() - 1);
  return t;
}
function todayKey() { return ymd(shiftDateOf(new Date())); }
function viewKey() { return ymd(view.date); }
function isToday() { return viewKey() === todayKey(); }

function dayData(key, create) {
  if (!data.days[key]) {
    if (!create) return null;
    data.days[key] = { items: [] };
  }
  return data.days[key];
}
function itemsOfDay() {
  var d = dayData(viewKey(), false);
  return d ? d.items : [];
}
function blockStartClock(i) { return (viewStart() + i * cfg().granularity) % 1440; }
function blocks() { return 1440 / cfg().granularity; }
function offsetOf(it) { return (((it.start - viewStart()) % 1440) + 1440) % 1440; }
function itemBlock(it) { return Math.floor(offsetOf(it) / cfg().granularity); }
function itemsInBlock(i) {
  return itemsOfDay().filter(function (it) { return itemBlock(it) === i; });
}
/* P3.51：某段时刻被哪些事项「覆盖」——自定义时长会跨越多个时段，
 * 段线配色与进度按覆盖关系算，不再只看起点 */
function itemsCovering(i) {
  var g = cfg().granularity, a = i * g, b = a + g;
  return itemsOfDay().filter(function (it) {
    var s = offsetOf(it), d = Math.max(1, it.duration || 0);
    if (s < b && s + d > a) return true;
    if (s + d > 1440 && a < s + d - 1440) return true;   // 跨夜回到开头那段
    return false;
  });
}
function nowOffset() { return (((nowMin() - viewStart()) % 1440) + 1440) % 1440; }
function isPastBlock(i) {
  var k = viewKey(), tk = todayKey();
  if (k < tk) return true;
  if (k > tk) return false;
  return (i + 1) * cfg().granularity <= nowOffset();
}

/* ===== 跨天 =====
 * P2.5 起不再自动搬运：旧日未完成事项原样留在原日期，不自动进顺延池。
 * 原日数据在任何情况下都不会被删改。
 */

/* 一个时段的状态由它下面的事项聚合而来。
 * 这里只返回"基础态"：描述尚未完成的部分；已完成的比例另由 addProgress() 叠加。
 */
function blockStats(list) {
  var s = { n: 0, done: 0, doing: 0, missed: 0, canceled: 0, todo: 0 };
  list.forEach(function (it) {
    s.n++;
    if (it.status === 'done') s.done++;
    else if (it.status === 'doing') s.doing++;
    else if (it.status === 'canceled') s.canceled++;
    else if (it.status === 'missed') s.missed++;
    else s.todo++;
  });
  return s;
}
function blockState(i, list) {
  if (!list.length) return 'empty';
  var s = blockStats(list);
  if (s.doing) return 'doing';                 // 进行中优先级最高
  if (s.missed) return 'missed';
  if (s.done === s.n) return 'done';           // 只有全部完成才整段绿
  if (s.canceled === s.n) return 'canceled';
  if (s.canceled === s.n - s.done) return 'canceled';   // 剩下的都取消了
  return isPastBlock(i) ? 'overdue' : 'todo';  // 部分完成：底色仍按未完成部分
}

/* 时段表情：纯视觉提示，不参与数据与统计 */
function blockMood(i, list) {
  if (!list.length) return '';
  var s = blockStats(list), past = isPastBlock(i);
  if (s.missed) return '😞';                   // 明确没做成
  if (s.todo && past) return '⏰';             // 该做的时间已过，仍未完成
  if (s.doing) return '🚀';
  if (s.todo) return '💪';                     // 还有待办
  if (s.done === s.n) return '🎉';             // 全完成：不管时段过没过，一律庆祝
  return '🤷';                                 // 剩下的都取消了
}

/* ===== DOM ===== */
var wrap = document.getElementById('wrap');
var track = document.getElementById('track');
var svg = document.getElementById('svg');
var layer = document.getElementById('layer');
var backdrop = document.getElementById('backdrop');
var sheet = document.getElementById('sheet');
var chooser = document.getElementById('chooser');
var poolSheet = document.getElementById('pool-sheet');
var whenSheet = document.getElementById('when-sheet');
var settingsSheet = document.getElementById('settings');
var addForm = document.getElementById('add-form');
var addInput = document.getElementById('add-input');
var shiftInput = document.getElementById('shift-name');
var startCustom = document.getElementById('start-custom');
var logSheet = document.getElementById('log-sheet');
var logTabs = document.getElementById('log-tabs');
var logList = document.getElementById('log-list');
var logSelectBtn = document.getElementById('log-select');
var logSelBar = document.getElementById('log-selbar');
var logSelCount = document.getElementById('log-selcount');
var logSelAllBtn = document.getElementById('log-selall');
var logSelDelBtn = document.getElementById('log-seldel');
var logLink = document.getElementById('log-link');
var diaryPage = document.getElementById('diary-page');
var diaryInput = document.getElementById('diary-input');
var diaryCount = document.getElementById('diary-count');
var diarySaved = document.getElementById('diary-saved');
var diarySub = document.getElementById('diary-sub');
var diaryLogs = document.getElementById('diary-logs');
var noteStrip = document.getElementById('note-strip');
var noteSheet = document.getElementById('note-sheet');
var noteTitle = document.getElementById('note-title');
var noteText = document.getElementById('note-text');
var noteCount = document.getElementById('note-count');
var noteDel = document.getElementById('note-del');
var noteSave = document.getElementById('note-save');
var dqForm = document.getElementById('dq-form');
var dqInput = document.getElementById('dq-input');
var importFile = document.getElementById('import-file');
var installBtn = document.getElementById('install');

var view = { date: shiftDateOf(new Date()), block: 0 };
var activeSheet = null;
var chooserBack = null;   // 确认框的下层面板：返回时切回它，不关闭整层（P3.48）

/* ===== 渲染 ===== */
/* 形状返回 -1..1 的归一化偏移；横向/竖向只是把它乘到不同轴上 */
function shapeUnit(i, B) {
  var st = cfg().trackStyle;
  if (!SHAPES[st] || st === 'rail') return 0;
  if (st === 'zigzag') {
    var half = Math.max(1, Math.round(120 / cfg().granularity));   // 每 2 小时一个折点
    var t = (i % (half * 2)) / half;
    var k = t <= 1 ? t : 2 - t;                                    // 0→1→0 三角波
    return k * 2 - 1;
  }
  return Math.sin(i * Math.PI * 2 * SHAPES[st].cycles / B);
}
/* 竖向：节点横坐标；纵坐标永远是第 i 个时段 */
function xAt(i, W, B) {
  /* P3.39：直线风格轴心居屏幕中线（原 0.3W 太靠左，空日右侧留大片空白） */
  if (cfg().trackStyle === 'rail') return W * 0.5;
  return W / 2 + SHAPES[cfg().trackStyle].amp * W * shapeUnit(i, B);
}

function isHoriz() { return cfg().orientation === 'h'; }

/* 一段轨道的路径：
 * - 曲线风格用 Catmull-Rom 切线（取前后邻点求导），比"每段各自 S"更连贯自然
 * - 折线风格保留直线段，但在拐点前后留半径，用二次曲线磨圆角
 */
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y) || 1; }
function cornerR(pts, i) {
  if (i <= 0 || i >= pts.length - 1) return 0;
  return Math.min(14, dist(pts[i - 1], pts[i]) * 0.45, dist(pts[i], pts[i + 1]) * 0.45);
}
function pathD(pts, i, smooth) {
  var a = pts[i], b = pts[i + 1];
  if (smooth) {
    var p0 = pts[i - 1] || a, p3 = pts[i + 2] || b;
    return 'M ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) +
      ' C ' + (a.x + (b.x - p0.x) / 6).toFixed(1) + ' ' + (a.y + (b.y - p0.y) / 6).toFixed(1) +
      ', ' + (b.x - (p3.x - a.x) / 6).toFixed(1) + ' ' + (b.y - (p3.y - a.y) / 6).toFixed(1) +
      ', ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1);
  }
  var vx = (b.x - a.x) / dist(a, b), vy = (b.y - a.y) / dist(a, b);   // 出向
  var rA = cornerR(pts, i), rB = cornerR(pts, i + 1);
  var d;
  if (rA) {
    var p = pts[i - 1];
    var ux = (a.x - p.x) / dist(p, a), uy = (a.y - p.y) / dist(p, a); // 入向
    d = 'M ' + (a.x - ux * rA).toFixed(1) + ' ' + (a.y - uy * rA).toFixed(1) +
        ' Q ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) +
        ' ' + (a.x + vx * rA).toFixed(1) + ' ' + (a.y + vy * rA).toFixed(1);
  } else {
    d = 'M ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1);
  }
  return d + ' L ' + (b.x - vx * rB).toFixed(1) + ' ' + (b.y - vy * rB).toFixed(1);
}

/* 部分完成：在基础色之上，按 done/总数 的比例叠一段绿色。
 * 用 stroke-dasharray 沿路径长度截取，曲线与圆角折线都能精确按比例填充。
 */
function addProgress(path, list) {
  if (list.length < 2) return;                  // 单项不存在"部分完成"
  var done = 0;
  list.forEach(function (it) { if (it.status === 'done') done++; });
  if (!done || done === list.length) return;
  var L = 0;
  try { L = path.getTotalLength(); } catch (e) {}
  if (!L || !isFinite(L)) return;
  var q = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  q.setAttribute('d', path.getAttribute('d'));
  q.setAttribute('class', 'seg-fill');
  q.setAttribute('stroke-dasharray', (L * done / list.length).toFixed(1) + ' ' + (L + 2).toFixed(1));
  svg.appendChild(q);
}

/* 时间标签 + 时段表情（表情排在时间前面，aria-hidden 不干扰读屏） */
function moodLabel(lb, mood) {
  if (!mood) return lb;
  var em = el('span', 'mood', mood);
  em.setAttribute('aria-hidden', 'true');
  lb.insertBefore(em, lb.firstChild);
  return lb;
}

function render() {
  var h = isHoriz();
  document.body.classList.toggle('horiz', h);
  if (h) renderH(); else renderV();
}

function renderV() {
  track.style.width = '';
  var g = cfg().granularity, rowH = ROW_H[g], nodeD = NODE_D[g], B = blocks();
  var W = track.clientWidth || 360;
  var H = TOP_PAD + B * rowH + BOTTOM_PAD;
  track.style.height = H + 'px';
  svg.innerHTML = '';
  layer.innerHTML = '';
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

  var smooth = cfg().trackStyle === 'wave';
  var pts = [];
  var idx = [];
  for (var i = 0; i < B; i++) {
    idx.push(i);
    pts.push({
      x: xAt(i, W, B),
      y: TOP_PAD + i * rowH + rowH / 2
    });
  }

  // 路径：第 i 段代表第 i 个时段的流逝
  idx.forEach(function (i) {
    if (i >= B - 1) return;
    var segList = itemsCovering(i);
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', pathD(pts, i, smooth));
    p.setAttribute('class', 'seg st-' + blockState(i, segList));
    svg.appendChild(p);
    addProgress(p, segList);   // 部分完成：按比例叠绿色，不整段变绿
  });

  /* P3.51：自定义时长的事项画一条贯穿的胶囊条（起止按真实分钟），
   * 让 3:00–6:00 这种跨时段的事在竖向也一眼看出占了多长 */
  (function () {
    function xyAtF(f) {
      if (f <= 0) return pts[0];
      if (f >= B - 1) {
        var last = pts[B - 1], prev = pts[B - 2] || last;
        var t2 = f - (B - 1);
        return { x: last.x + (last.x - prev.x) * t2, y: last.y + (last.y - prev.y) * t2 };
      }
      var i0 = Math.floor(f), fr = f - i0, a = pts[i0], b2 = pts[i0 + 1];
      return { x: a.x + (b2.x - a.x) * fr, y: a.y + (b2.y - a.y) * fr };
    }
    itemsOfDay().forEach(function (it) {
      if (!(it.duration > g)) return;              // 只给跨时段的长事项画
      var f0 = offsetOf(it) / g;
      if (f0 >= B) return;                          // 起点落在本视图之后，不画
      var f1 = Math.min(B - 0.001, f0 + it.duration / g);
      if (f1 - f0 < 0.5) return;
      var d = '', f, p;
      for (f = f0; f < f1; f += 0.25) {
        p = xyAtF(f);
        d += (d ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1);
      }
      p = xyAtF(f1);
      d += 'L' + p.x.toFixed(1) + ' ' + p.y.toFixed(1);
      var sp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      sp.setAttribute('d', d);
      sp.setAttribute('class', 'spanbar st-' + it.status);
      svg.appendChild(sp);
    });
  })();

  var nowBlock = isToday() ? Math.floor(nowOffset() / g) : -1;

  idx.forEach(function (i) {
    var x = pts[i].x, y = pts[i].y;
    var list = itemsInBlock(i);
    var st = blockState(i, list);
    var clock = blockStartClock(i);
    /* 节点靠左 → 时间贴左、分支向右；P3.39 直线风格轴心居中，
       必须强制 side='left'，否则会判成右半边把时间和事项对调 */
    var side = (cfg().trackStyle === 'rail' || x < W / 2) ? 'left' : 'right';

    // 时间标签（带时段表情）
    var lb = moodLabel(el('span', 'tlabel' +
      (clock % 60 === 0 ? ' hour' : '') +
      (clock < viewStart() ? ' second' : ''), fmt(clock)), blockMood(i, list));
    lb.style.top = y + 'px';
    if (side === 'left') lb.style.right = (W - x + nodeD / 2 + 8) + 'px';
    else lb.style.left = (x + nodeD / 2 + 8) + 'px';
    layer.appendChild(lb);

    // 节点
    var nd = el('button', 'node st-' + st + (i === nowBlock ? ' now' : ''));
    nd.type = 'button';
    nd.style.left = x + 'px';
    nd.style.top = y + 'px';
    nd.style.width = nodeD + 'px';
    nd.style.height = nodeD + 'px';

    var txt = '';
    if (list.length > 1) {
      var doneN = list.filter(function (it) { return it.status === 'done'; }).length;
      txt = doneN + '/' + list.length;
      nd.style.fontSize = Math.round(nodeD * 0.23) + 'px';
    } else if (list.length === 1) {
      /* P3.51：圈里只保留「完成」的对勾，其它状态靠圈的颜色/描边表达，
       * 空圈回到空圈，不再被 ▶ ! — 占掉 */
      txt = list[0].status === 'done' ? '✓' : '';
      nd.style.fontSize = Math.round(nodeD * 0.32) + 'px';
    } else {
      txt = (g === 30 && clock % 60 !== 0) ? '·' : '';
      nd.style.fontSize = '16px';
    }
    nd.textContent = txt;
    nd.setAttribute('aria-label', fmt(clock) + ' 时段' + (list.length ? '，' + list.length + ' 项' : ''));
    nd.addEventListener('click', function () { openBlock(i); });
    layer.appendChild(nd);

    // 事项分支
    if (!list.length) return;
    var box = el('div', 'chips ' + (side === 'left' ? 'on-right' : 'on-left'));
    box.style.top = y + 'px';
    if (side === 'left') {
      box.style.left = (x + nodeD / 2 + 10) + 'px';
      box.style.maxWidth = Math.max(90, W - (x + nodeD / 2 + 10) - 12) + 'px';
    } else {
      box.style.right = (W - x + nodeD / 2 + 10) + 'px';
      box.style.maxWidth = Math.max(90, x - nodeD / 2 - 22) + 'px';
    }
    var maxChips = rowH >= 110 ? 3 : 2;
    list.slice(0, maxChips).forEach(function (it) {
      var chip = el('button', 'chip' + (it.status === 'done' ? ' done' : ''));
      chip.type = 'button';
      chip.appendChild(el('i', 'dot d-' + it.status));
      chip.appendChild(el('span', 't', it.title));
      chip.addEventListener('click', function () { openBlock(i); });
      box.appendChild(chip);
    });
    if (list.length > maxChips) {
      var more = el('button', 'chip more', '+' + (list.length - maxChips));
      more.type = 'button';
      more.addEventListener('click', function () { openBlock(i); });
      box.appendChild(more);
    }
    layer.appendChild(box);
  });

  // 次日分隔线
  if (viewStart() > 0 && (1440 - viewStart()) % g === 0) {
    var di = (1440 - viewStart()) / g;
    if (di < B) {
      var dv = el('div', 'divider');
      dv.style.top = (TOP_PAD + di * rowH) + 'px';
      dv.appendChild(el('span', '', '次日'));
      layer.appendChild(dv);
    }
  }

  // 现在时刻线
  if (isToday()) {
    var nl = el('div', 'nowline');
    nl.style.top = (TOP_PAD + (nowOffset() / g) * rowH) + 'px';
    nl.appendChild(el('span', '', '现在 ' + fmt(nowMin())));
    layer.appendChild(nl);
  }

  // 空状态：今天/过去/未来给不同的话，过去不诱导补录
  if (!itemsOfDay().length) {
    var vk = viewKey(), tk = todayKey();
    var msg = vk === tk ? '今天还空着 · 点任意时段加第一件事'
      : vk < tk ? '这天没有记录 · 过去的日子只做留档'
      : '这天还空着 · 可以先排几件事';
    layer.appendChild(el('div', 'hint', msg));
  }

  updateHeader();
}

/* ===== 横向渲染：时间从左到右，事项走泳道条 ===== */
var HPAD = 56;          // 横向轨道左右留白
var H_LANE0 = 96;       // 第一条泳道离中心线的距离
var H_LANE_STEP = 26;
var H_LANES = 3;

function renderH() {
  var g = cfg().granularity, colW = ROW_H[g], nodeD = NODE_D[g], B = blocks();
  var axisLen = B * colW;
  var W = HPAD * 2 + axisLen;
  var st = cfg().trackStyle;
  /* 先撑开横向宽度并强制回流，再量高度：横向滚动条会让 wrap 的 clientHeight
     变小，先量后撑会让轴心比可视中线偏下（P3.40 修） */
  track.style.width = W + 'px';
  var H = wrap.clientHeight || 560;
  var Hc = H / 2;
  track.style.height = H + 'px';
  svg.innerHTML = '';
  layer.innerHTML = '';
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

  var xOf = function (i) { return HPAD + (i + 0.5) * colW; };
  var axisAmp = SHAPES[st].amp * H * 0.35;   // 横向把风格起伏压扁，给泳道让位
  var axisY = function (i) {
    /* P3.40：rail 轴心从 0.3H 改到正中（与竖向 P3.39 对齐），下方不再留一大片空 */
    if (st === 'rail') return Hc;
    return Hc + axisAmp * shapeUnit(i, B);
  };
  var pts = [];
  for (var i = 0; i < B; i++) pts.push({ x: xOf(i), y: axisY(i) });

  // 轴线：同样走自然样条/圆角折线
  var smooth = st === 'wave';
  for (i = 0; i < B - 1; i++) {
    var segList = itemsCovering(i);
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', pathD(pts, i, smooth));
    p.setAttribute('class', 'seg st-' + blockState(i, segList));
    svg.appendChild(p);
    addProgress(p, segList);
  }

  var nowBlock = isToday() ? Math.floor(nowOffset() / g) : -1;

  // 节点 + 圆点上方时间（P3.38：不再把时间堆在底部标尺）
  for (i = 0; i < B; i++) {
    var list = itemsInBlock(i), s = blockState(i, list), clock = blockStartClock(i);
    var nd = el('button', 'node st-' + s + (i === nowBlock ? ' now' : ''));
    nd.type = 'button';
    nd.style.left = pts[i].x + 'px';
    nd.style.top = pts[i].y + 'px';
    nd.style.width = nodeD + 'px';
    nd.style.height = nodeD + 'px';
    var txt = '';
    if (list.length > 1) {
      var dn = list.filter(function (it) { return it.status === 'done'; }).length;
      txt = dn + '/' + list.length;
      nd.style.fontSize = Math.round(nodeD * 0.23) + 'px';
    } else if (list.length === 1) {
      /* P3.51：横向节点同样只保留完成对勾，状态交给圈色 */
      txt = list[0].status === 'done' ? '✓' : '';
      nd.style.fontSize = Math.round(nodeD * 0.32) + 'px';
    }
    nd.textContent = txt;
    nd.setAttribute('aria-label', fmt(clock) + ' 时段' + (list.length ? '，' + list.length + ' 项' : ''));
    (function (bi) { nd.addEventListener('click', function () { openBlock(bi); }); })(i);
    layer.appendChild(nd);

    /* 时间贴圆点（P3.38）：默认放上方；节点偏上半屏时改放下方，
       始终朝屏幕中线放，避免撞到外侧泳道里的事项条。rail 风格事项全在轴下，固定上方 */
    var above = st === 'rail' || pts[i].y >= Hc;
    var lb = moodLabel(el('span', 'tlabel hlabel' + (above ? '' : ' below') +
      (clock % 60 === 0 ? ' hour' : '') +
      (clock < viewStart() ? ' second' : ''), fmt(clock)), blockMood(i, list));
    lb.style.left = pts[i].x + 'px';
    lb.style.top = (pts[i].y + (above ? -1 : 1) * (nodeD / 2 + 8)) + 'px';
    layer.appendChild(lb);
  }

  // 事项条：长度 = duration，上下各三条泳道，满了进 +N
  var lanes = { up: [0, 0, 0], down: [0, 0, 0] };
  var more = {};
  itemsOfDay().slice().sort(function (a, b) { return offsetOf(a) - offsetOf(b); }).forEach(function (it) {
    var bi = itemBlock(it);
    var x0 = HPAD + (offsetOf(it) / 1440) * axisLen;
    var bw = Math.min(W - 8 - x0, Math.max(26, (it.duration / 1440) * axisLen));
    var order = st === 'rail' ? ['down'] : (bi % 2 ? ['down', 'up'] : ['up', 'down']);
    var placed = -1, side = 'up';
    for (var k = 0; k < order.length && placed < 0; k++) {
      var arr = lanes[order[k]];
      for (var j = 0; j < H_LANES; j++) {
        if (arr[j] <= x0 - 4) { arr[j] = x0 + bw; placed = j; side = order[k]; break; }
      }
    }
    if (placed < 0) { more[bi] = (more[bi] || 0) + 1; return; }
    var cy = st === 'rail'
      ? axisY(bi) + nodeD / 2 + 12 + placed * H_LANE_STEP
      : Hc + (side === 'up' ? -1 : 1) * (H_LANE0 + placed * H_LANE_STEP);
    var bar = el('button', 'hbar st-' + it.status + (it.status === 'done' ? ' done' : ''));
    bar.type = 'button';
    bar.style.left = x0 + 'px';
    bar.style.top = cy + 'px';
    bar.style.width = bw + 'px';
    bar.appendChild(el('i', 'dot d-' + it.status));
    bar.appendChild(el('span', 't', it.title));
    (function (bi2) { bar.addEventListener('click', function () { openBlock(bi2); }); })(bi);
    layer.appendChild(bar);
  });
  Object.keys(more).forEach(function (k) {
    var bd = el('button', 'hbadge', '+' + more[k]);
    bd.type = 'button';
    bd.style.left = xOf(+k) + 'px';
    bd.style.top = (H - 52) + 'px';
    (function (bi) { bd.addEventListener('click', function () { openBlock(bi); }); })(+k);
    layer.appendChild(bd);
  });

  // 次日竖线
  if (viewStart() > 0) {
    var dv = el('div', 'divider v');
    dv.style.left = (HPAD + ((1440 - viewStart()) / 1440) * axisLen) + 'px';
    dv.appendChild(el('span', '', '次日'));
    layer.appendChild(dv);
  }

  // 现在竖线
  if (isToday()) {
    var nl = el('div', 'nowline v');
    nl.style.left = (HPAD + (nowOffset() / 1440) * axisLen) + 'px';
    nl.appendChild(el('span', '', '现在 ' + fmt(nowMin())));
    layer.appendChild(nl);
  }

  if (!itemsOfDay().length) {
    var vk = viewKey(), tk = todayKey();
    layer.appendChild(el('div', 'hint',
      vk === tk ? '今天还空着 · 点任意时段加第一件事'
        : vk < tk ? '这天没有记录 · 过去的日子只做留档'
        : '这天还空着 · 可以先排几件事'));
  }

  updateHeader();
}

/* ===== 顶栏 / 底栏 ===== */
function doneCount() {
  return itemsOfDay().filter(function (it) { return it.status === 'done'; }).length;
}
function activeCount() {
  return itemsOfDay().filter(function (it) { return it.status !== 'canceled'; }).length;
}
function plannedHours() {
  var m = 0;
  itemsOfDay().forEach(function (it) { if (it.status !== 'canceled') m += it.duration || 0; });
  return (m / 60).toFixed(1).replace(/\.0$/, '');
}

/* 起点四选：00:00 / 06:00 / 08:00 / 自定义（自定义时露出时间输入） */
var startCustomMode = false;
function isPresetStart(v) { return v === 0 || v === 360 || v === 480; }
function syncStartUI() {
  var cur = cfg().dayStart;
  var custom = startCustomMode || !isPresetStart(cur);
  Array.prototype.forEach.call(document.querySelectorAll('#startseg button'), function (b) {
    var key = b.dataset.start;
    b.classList.toggle('active', key === 'custom' ? custom : (!custom && +key === cur));
  });
  startCustom.hidden = !custom;
  startCustom.value = fmt(cur);
  document.getElementById('start-hint').textContent = '睡醒算新的一天；跨零点作息可选 20:00';
}

/* ===== 主题（P3.15）=====
 * 设置只存 auto / dark / light；实际生效值写到 documentElement 的 data-theme，
 * CSS 在 :root[data-theme="light"] 里统一重设语义变量。 */
var THEME_META = { dark: '#0e131f', light: '#f5f8fc' };
function systemPrefersLight() {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
  } catch (e) { return false; }
}
function resolveTheme() {
  var t = cfg().theme;
  if (t === 'dark' || t === 'light') return t;
  return systemPrefersLight() ? 'light' : 'dark';
}
function applyTheme() {
  var t = resolveTheme();
  document.documentElement.setAttribute('data-theme', t);
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', THEME_META[t]);
  syncThemeUI();
}
function syncThemeUI() {
  var cur = cfg().theme;
  if (cur !== 'dark' && cur !== 'light') cur = 'auto';
  Array.prototype.forEach.call(document.querySelectorAll('#themeseg button'), function (b) {
    b.classList.toggle('active', b.getAttribute('data-th') === cur);
  });
}
/* auto 时系统外观变化即时生效；手动选深/浅色时忽略系统变化 */
(function watchSystemTheme() {
  var mq = null;
  try { mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)'); } catch (e) {}
  if (!mq) return;
  var onChange = function () { if (cfg().theme === 'auto') applyTheme(); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
})();

/* ===== 日期标题（P3.27）=====
 * 这两行在顶栏正中，但整条顶栏顶部留了 60px 安全垫（见 styles.css），
 * 文字实际落在安全线以下，iOS 主屏不会再按低比例栅格化。
 * 点日期块开日历；「越靠近顶边越发虚」的实机证据见 PROGRESS P3.26。
 */
function updateHeader() {
  var d = view.date;
  var week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  var dayDiff = Math.round((d.getTime() - shiftDateOf(new Date()).getTime()) / 86400000);
  var rel = dayDiff === 0 ? '今天 · ' : dayDiff === -1 ? '昨天 · ' : dayDiff === 1 ? '明天 · ' : '';
  var hol = HOLMAP[ymd(d)];
  var titleEl = document.getElementById('date-label');
  var titleTxt = rel + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + week;
  if (titleEl.textContent !== titleTxt) titleEl.textContent = titleTxt;

  var sub = (hol ? hol + ' · ' : '') + shiftOf(viewKey()).name;
  if (isToday()) sub += ' · 现在 ' + fmt(nowMin());
  else sub += viewKey() < todayKey() ? ' · 历史' : ' · 未来';
  var subEl = document.getElementById('sub-label');
  if (subEl.textContent !== sub) subEl.textContent = sub;

  document.getElementById('stat-done').textContent = '完成 ' + doneCount() + '/' + activeCount();
  document.getElementById('stat-plan').textContent = '已规划 ' + plannedHours() + 'h';
  var poolLink = document.getElementById('pool-link');
  var pn = data.pool.length;
  poolLink.hidden = !pn;
  poolLink.textContent = '顺延池 ' + pn;
  var ln = logCount(viewKey());
  logLink.textContent = ln ? '记录 ' + ln : '记录';

  Array.prototype.forEach.call(document.querySelectorAll('#gseg button'), function (b) {
    b.classList.toggle('active', +b.dataset.g === cfg().granularity);
  });
  syncStartUI();
  Array.prototype.forEach.call(document.querySelectorAll('#styleseg button'), function (b) {
    b.classList.toggle('active', b.dataset.style === cfg().trackStyle);
  });
  var oi = document.getElementById('orient');
  /* P3.37：图标是内联 SVG，只切旋转 class，别再写 textContent（会把 svg 冲掉） */
  oi.classList.toggle('vert', isHoriz());
  oi.setAttribute('aria-label', isHoriz() ? '切换为竖向' : '切换为横向');
  if (document.activeElement !== shiftInput) shiftInput.value = cfg().shiftName || '';
}

/* ===== 时间锚点 ===== */
function scrollToNow(smooth) {
  if (!isToday()) return;
  if (isHoriz()) {
    var x = HPAD + (nowOffset() / 1440) * blocks() * ROW_H[cfg().granularity];
    var left = Math.max(0, x - wrap.clientWidth * 0.42);
    if (smooth && wrap.scrollTo) wrap.scrollTo({ left: left, behavior: 'smooth' });
    else wrap.scrollLeft = left;
    return;
  }
  var y = TOP_PAD + (nowOffset() / cfg().granularity) * ROW_H[cfg().granularity];
  var top = Math.max(0, y - wrap.clientHeight * 0.42);
  if (smooth && wrap.scrollTo) wrap.scrollTo({ top: top, behavior: 'smooth' });
  else wrap.scrollTop = top;
}

/* ===== 面板 ===== */
/* ===== 安卓侧边返回逐层退出（P3.46） =====
   现象：PWA 的各界面不进浏览器返回栈，安卓侧滑返回一律直接退回桌面。
   方案：每打开一层界面往 history 压一条；系统返回 = popstate 关最上层（与 Esc 同一条链）；
   程序性关闭（点 X/遮罩/Esc）时 back() 消费对应条目，保证根页面上按返回自然退出。
   iOS 无侧边返回不受影响；桌面浏览器后退键从「离开网页」变为「逐层关界面」。 */
var navDropPending = 0;   // 程序性 back() 的待回声数（popstate 里跳过不关层）
var navPushQueued = 0;    // 回声未落地期间的新开层排队数（关后极快重开的竞态）
var navPopping = false;   // popstate 正在驱动关闭：close 内的 navDrop 跳过（条目已被系统消费）
function navPush() {
  /* 关闭的 back() 回声还在路上时先排队：此刻压栈会把新层压在旧条目之上，
     回声落地时 back() 落到旧条目而非根，留下幽灵条目（根页面要多按一次返回才退干净） */
  if (navDropPending > 0) { navPushQueued++; return; }
  try { history.pushState({ tr: 1 }, ''); } catch (e) {}
}
function navDrop() {
  if (navPopping) return;
  navDropPending++;
  try { history.back(); } catch (e) { navDropPending--; }
}
/* 逐层关闭链：Esc 与系统返回共用，优先级与 P2 引导时代一致 */
function backOne() {
  if (!logTypeModal.hidden) { closeLogTypeDialog(); return true; }
  if (!calEl.hidden) { closeCal(); return true; }
  if (!onboardEl.hidden) { closeOnboarding(true); return true; }
  /* 确认框按返回：系统已消耗下层共用条目，切回下层面板并补压一条，否则会少一层 */
  if (activeSheet === chooser && chooserBack) {
    var cb = chooserBack; chooserBack = null; restoreSheet(cb); navPush(); return true;
  }
  /* 时段面板（P3.51）浮在详情之上：返回先退回详情，别把两层一起关掉 */
  if (activeSheet === whenSheet) { restoreSheet(sheet); navPush(); return true; }
  if (activeSheet) { hideSheet(); return true; }
  if (dayOpen) { closeDay(); return true; }   // P3.49：单日阅读页在全部记录之上，先关它
  if (allOpen) { closeAll(); return true; }
  if (diaryOpen) { closeDiary(); return true; }
  return false;
}
/* 有没有任何界面开着（补压排队新层前先确认，防「关→瞬开→瞬关」三元竞态留鬼） */
function anyLayerOpen() {
  return !logTypeModal.hidden || !calEl.hidden || !onboardEl.hidden || !!activeSheet || dayOpen || allOpen || diaryOpen;
}
window.addEventListener('popstate', function () {
  if (navDropPending > 0) {
    navDropPending--;   // 程序性消费的回声
    if (navDropPending === 0) {   // 所有回声落地、栈底干净了，补压排队的新层
      while (navPushQueued > 0) {
        navPushQueued--;
        if (anyLayerOpen()) { try { history.pushState({ tr: 1 }, ''); } catch (e) {} }
      }
    }
    return;
  }
  navPopping = true;
  document.documentElement.classList.add('nav-instant');
  backOne();
  navPopping = false;
  /* 关闭已同步到终态，下一帧摘掉：本帧内无过渡，与系统转场的截图层无缝衔接（P3.46.1） */
  requestAnimationFrame(function () { document.documentElement.classList.remove('nav-instant'); });
});

function showSheet(s) {
  if (activeSheet === s) return;   // 已开不重复计数
  if (!activeSheet) navPush();     // 无 → 有才算新开一层（换面板仍是同一层）
  if (activeSheet && activeSheet !== s) {
    activeSheet.classList.remove('open');
    activeSheet.setAttribute('aria-hidden', 'true');
  }
  activeSheet = s;
  // 选择态在 hideSheet 里会重置，重开小记面板时重建行，避免残留勾选
  if (s === logSheet) renderLog();
  s.classList.add('open');
  s.setAttribute('aria-hidden', 'false');
  backdrop.classList.add('open');
}
function hideSheet() {
  var had = !!activeSheet;
  chooserBack = null;
  if (logSelMode) { logSelMode = false; logSelIds = {}; }
  if (activeSheet) {
    activeSheet.classList.remove('open');
    activeSheet.setAttribute('aria-hidden', 'true');
  }
  activeSheet = null;
  backdrop.classList.remove('open');
  document.body.classList.remove('sheet-over-diary');
  if (had) navDrop();
}

/* 确认框浮在下层面板之上、共用同一条 history 条目（打开时不 push）。
 * 选项点击直接切回下层：不 back() 也不 push。若走 hideSheet() + showSheet()，
 * 「back 回声 + 立刻 push」会落在同一同步栈里，Chrome 会合并成跨条目遍历（P3.48 实测） */
function restoreSheet(s) {
  chooserBack = null;
  if (logSelMode) { logSelMode = false; logSelIds = {}; }
  if (activeSheet && activeSheet !== s) {
    activeSheet.classList.remove('open');
    activeSheet.setAttribute('aria-hidden', 'true');
  }
  activeSheet = s;
  if (s === logSheet) {
    renderLog();
    document.body.classList.add('sheet-over-diary');
  }
  s.classList.add('open');
  s.setAttribute('aria-hidden', 'false');
  backdrop.classList.add('open');
}
/* 关闭最上层面板：
 * 确认框 / 选择器 / 时段面板都是从下层面板拉起的，共用同一条 history 条目。
 * 点 ✕ 或点遮罩时只切回下层，不能 hideSheet()——否则会把下层一起关掉、直接掉回主页（P3.51.3） */
function dismissSheet() {
  if (activeSheet === chooser && chooserBack) {
    var cb = chooserBack; chooserBack = null; restoreSheet(cb); return;
  }
  if (activeSheet === whenSheet) { restoreSheet(sheet); return; }
  hideSheet();
}

function openBlock(i) {
  view.block = i;
  renderSheet();
  addInput.value = '';
  showSheet(sheet);
}

function renderSheet() {
  var i = view.block, g = cfg().granularity;
  var s = blockStartClock(i), e = (s + g) % 1440;
  var list = itemsInBlock(i);

  document.getElementById('sheet-title').textContent =
    fmt(s) + ' – ' + fmt(e) + (e <= s ? ' 次日' : '');
  document.getElementById('sheet-sub').textContent =
    list.length ? list.length + ' 项 · 点状态改状态 · 点时间改时段' : '这个时段还空着';

  var ul = document.getElementById('sheet-list');
  ul.innerHTML = '';
  if (!list.length) {
    ul.appendChild(el('li', 'empty-row', '在下面输入框里加第一件事'));
  }
  list.forEach(function (it) {
    var li = el('li', 'row item-row');
    /* P3.51：状态与时段分开成两个明确入口，不再用「显示状态的圈」当完成开关 */
    var stName = STATUS_NAME[it.status] || '未开始';
    var stBtn = el('button', 'status-chip st-' + it.status, stName);
    stBtn.type = 'button';
    stBtn.setAttribute('aria-label', '状态：' + stName + '，点按修改');
    stBtn.addEventListener('click', function () { statusMenu(it); });

    var body = el('div', 'item-body');
    var t = el('div', 'rowtitle' + (it.status === 'canceled' ? ' struck' : ''), it.title);
    t.setAttribute('role', 'button');
    t.tabIndex = 0;
    t.setAttribute('aria-label', '重命名「' + it.title + '」');
    t.addEventListener('click', function () { startRename(it, t); });

    var endMin = (it.start + it.duration) % 1440;
    var scope = fmt(it.start) + '–' + fmt(endMin) + (it.start + it.duration > 1440 ? ' 次日' : '');
    /* P3.51.2：时段做成带边框的按钮，右边明写「改时段」——只靠虚线看不懂能点 */
    var when = el('button', 'when-chip');
    when.appendChild(el('span', 'when-time', scope + ' · ' + durText(it.duration)));
    when.appendChild(el('span', 'when-edit', '改时段'));
    when.type = 'button';
    when.setAttribute('aria-label', '时段 ' + scope + '，点按改时段');
    when.addEventListener('click', function () { openWhen(it); });

    body.appendChild(t);
    body.appendChild(when);

    var more = el('button', 'icon', '⋯');
    more.type = 'button';
    more.setAttribute('aria-label', '更多操作');
    more.addEventListener('click', function () { itemMenu(it); });

    li.appendChild(stBtn);
    li.appendChild(body);
    li.appendChild(more);
    ul.appendChild(li);
  });
}

/* ===== 状态与时段（P3.51）=====
 * 状态：五个明确选项，从状态标签进入，不再有「显示态兼开关」的圈。
 * 时段：15 分钟一步，开始 + 结束两个原生时间输入，结束早于开始按次日算。 */
var STATUS_NAME = { todo: '未开始', doing: '进行中', done: '已完成', missed: '未完成', canceled: '已取消' };
var STATUS_ORDER = ['todo', 'doing', 'done', 'missed', 'canceled'];

function durText(min) {
  min = Math.max(0, Math.round(min));
  var h = Math.floor(min / 60), m = min % 60;
  if (!h) return m + ' 分钟';
  return m ? h + ' 小时 ' + m + ' 分' : h + ' 小时';
}

function statusMenu(it) {
  var opts = STATUS_ORDER.map(function (s) {
    return { v: s, t: STATUS_NAME[s], hint: it.status === s ? '当前' : '' };
  });
  choose('「' + it.title + '」的状态', opts, function (s) {
    if (s !== it.status) {
      it.status = s;
      it.updatedAt = iso();
      saveData();
      haptic();
    }
    renderSheet();
    render();
    showSheet(sheet);
  }, sheet);
}

var whenItem = null;
function clockVal(min) {
  min = ((Math.round(min) % 1440) + 1440) % 1440;
  return pad(Math.floor(min / 60)) + ':' + pad(min % 60);
}
function openWhen(it) {
  whenItem = it;
  document.getElementById('when-title').textContent = '「' + it.title + '」的时段';
  document.getElementById('when-start').value = clockVal(it.start);
  document.getElementById('when-end').value = clockVal(it.start + it.duration);
  showSheet(whenSheet);
}
document.getElementById('when-close').addEventListener('click', dismissSheet);
document.getElementById('when-cancel').addEventListener('click', dismissSheet);
document.getElementById('when-save').addEventListener('click', function () {
  if (!whenItem) { hideSheet(); return; }
  var fallbackE = (whenItem.start + whenItem.duration) % 1440;
  var s = snap15(document.getElementById('when-start').value, whenItem.start);
  var e = snap15(document.getElementById('when-end').value, fallbackE);
  if (s == null || e == null) { toast('时间格式不对'); return; }
  var d = e - s;
  if (d <= 0) d += 1440;
  if (d < 15) d = 15;
  whenItem.start = s;
  whenItem.duration = d;
  whenItem.updatedAt = iso();
  saveData();
  render();
  /* 起点改到别的时段后，详情面板跟着事项走，否则刚改完它就从这个面板里"消失"了 */
  view.block = itemBlock(whenItem);
  renderSheet();
  hideSheet();
  showSheet(sheet);
  toast('时段改为 ' + fmt(s) + '–' + fmt((s + d) % 1440) + ' · ' + durText(d));
  haptic();
});
function snap15(v, fallback) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(v || '');
  if (!m) return fallback == null ? null : fallback;
  var t = (+m[1]) * 60 + (+m[2]);
  if (t < 0 || t >= 1440) return fallback == null ? null : fallback;
  return (Math.round(t / 15) * 15) % 1440;
}

/* 行内改名：点事项名称 → 原位变输入框，Enter/失焦保存，Esc 取消 */
function startRename(it, titleEl) {
  if (titleEl.classList.contains('editing')) return;
  var input = document.createElement('input');
  input.className = 'rename';
  input.type = 'text';
  input.maxLength = 40;
  input.value = it.title;
  input.setAttribute('aria-label', '编辑事项名称');
  titleEl.textContent = '';
  titleEl.classList.add('editing');
  titleEl.appendChild(input);
  input.focus();
  input.select();

  var settled = false;
  function commit() {
    if (settled) return;
    settled = true;
    var v = input.value.trim().slice(0, 40);
    if (v && v !== it.title) {
      it.title = v;
      it.updatedAt = iso();
      saveData();
      render();          // 轨道分支上的 chip 标题同步
      haptic();
    }
    // 延后一拍再重建列表：失焦往往是被"⋯"按钮的 mousedown 触发的，
    // 同步重建会把按钮从 DOM 里摘掉，导致那次点击落空
    setTimeout(renderSheet, 0);
  }
  function cancel() {
    if (settled) return;
    settled = true;
    renderSheet();
  }
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();   // 否则会冒泡到 document，把整个面板也关掉
      cancel();
    }
  });
}

/* 通用选择器
 * backSheet：从哪个面板打开就传哪个面板。系统返回先切回它，而不是直接退回主页面（P3.51.2） */
var chooserCb = null;
function choose(title, opts, cb, backSheet) {
  chooserBack = backSheet || null;
  document.getElementById('chooser-title').textContent = title;
  document.getElementById('chooser-msg').hidden = true;   // 选择器与确认框共用一个面板
  var ul = document.getElementById('chooser-list');
  ul.innerHTML = '';
  chooserCb = cb;
  opts.forEach(function (o) {
    var li = document.createElement('li');
    var b = el('button', 'opt' + (o.danger ? ' danger' : ''));
    b.type = 'button';
    b.appendChild(el('span', '', o.t));
    if (o.hint) b.appendChild(el('span', 'hint-text', o.hint));
    b.addEventListener('click', function () {
      var f = chooserCb;
      chooserCb = null;
      hideSheet();
      if (f) f(o.v);
    });
    li.appendChild(b);
    ul.appendChild(li);
  });
  showSheet(chooser);
  ul.scrollTop = 0;
}

/* 确认面板：替代原生 confirm()。backSheet = 点"取消"后回到哪个面板 */
function confirmBox(title, msg, okText, onOk, backSheet, cancelText) {
  chooserCb = null;   // 清掉上一个选择器可能残留的回调
  chooserBack = backSheet || null;
  document.getElementById('chooser-title').textContent = title;
  var msgEl = document.getElementById('chooser-msg');
  msgEl.textContent = msg;
  msgEl.hidden = false;
  var ul = document.getElementById('chooser-list');
  ul.innerHTML = '';
  [{ t: okText, v: 1, danger: true }, { t: cancelText || '取消', v: 0 }].forEach(function (o) {
    var li = document.createElement('li');
    var b = el('button', 'opt' + (o.danger ? ' danger' : ''));
    b.type = 'button';
    b.appendChild(el('span', '', o.t));
    b.addEventListener('click', function () {
      msgEl.hidden = true;
      /* 有下层面板就原地切回（条目不动）；没有才正常关闭并消耗条目 */
      if (backSheet) {
        restoreSheet(backSheet);
        if (o.v && onOk) onOk();
        return;
      }
      hideSheet();
      if (o.v && onOk) onOk();
    });
    li.appendChild(b);
    ul.appendChild(li);
  });
  showSheet(chooser);
  ul.scrollTop = 0;
}

function itemMenu(it) {
  function hint(v) {
    var cur = v === 'cancel' ? 'canceled' : v;
    return cur === it.status ? '当前' : '';
  }
  var inPool = data.pool.some(function (p) { return p.id === poolIdOf(viewKey(), it.id); });
  choose('「' + it.title + '」', [
    { v: 'doing', t: '标记为进行中', hint: hint('doing') },
    { v: 'missed', t: '标记为未完成', hint: hint('missed') },
    { v: 'cancel', t: '取消此事', hint: hint('cancel') },
    { v: 'when', t: '改时段 / 自定义时长' },
    { v: 'pool', t: '放入顺延池', hint: inPool ? '已在池中' : '' },
    { v: 'move', t: '移动到其他时段' },
    { v: 'del', t: '删除', danger: true }
  ], function (v) {
    if (v === 'when') { openWhen(it); return; }
    if (v === 'move') { pickBlock(it); return; }
    if (v === 'pool') { putIntoPool(it); return; }
    if (v === 'del') {
      confirmBox('删除事项', '删除「' + it.title + '」？此操作不可撤销。', '删除', function () {
        var day = dayData(viewKey(), false);
        if (day) {
          day.items = day.items.filter(function (x) { return x.id !== it.id; });
        }
        saveData();
        renderSheet();
        render();
        showSheet(sheet);
        haptic();
      }, sheet);
      return;
    } else if (v === 'cancel') {
      it.status = 'canceled';
    } else {
      it.status = v;
    }
    it.updatedAt = iso();
    saveData();
    renderSheet();
    render();
    showSheet(sheet);
    haptic();
  }, sheet);
}

function pickBlock(it) {
  var g = cfg().granularity, B = blocks(), cur = itemBlock(it);
  var opts = [];
  for (var i = 0; i < B; i++) {
    if (i === cur) continue;
    opts.push({
      v: i,
      t: fmt(blockStartClock(i)) + ' – ' + fmt((blockStartClock(i) + g) % 1440)
    });
  }
  choose('移动「' + it.title + '」到', opts, function (i) {
    it.start = blockStartClock(i);
    it.updatedAt = iso();
    saveData();
    view.block = i;
    renderSheet();
    render();
    showSheet(sheet);
    haptic();
  }, sheet);
}

/* ===== 顺延池 ===== */
function fmtDay(k) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
  return m ? (+m[2]) + '月' + (+m[3]) + '日' : '未知日期';
}

/* P3.50.6：池里的「哪天」——日期加减与显示名（今天/明天/后天/11/24 周一） */
var WDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
function keyPlus(k, n) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
  if (!m) return k;
  return ymd(new Date(+m[1], +m[2] - 1, +m[3] + n));
}
function whenLabel(k) {
  var t = todayKey();
  if (k === t) return '今天';
  if (k === keyPlus(t, 1)) return '明天';
  if (k === keyPlus(t, 2)) return '后天';
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
  if (!m) return '未知';
  var d = new Date(+m[1], +m[2] - 1, +m[3]);
  return (+m[2]) + '/' + (+m[3]) + ' ' + WDAYS[d.getDay()];
}

/* 池条目 id 固定为 pool_<日期>_<事项id>：同一事项重复点"放入"不会多出一条 */
function poolIdOf(key, itemId) { return 'pool_' + key + '_' + itemId; }

/* 手动入池：只往 pool 追加，原日事项一个字段都不改（不写 carried） */
function putIntoPool(it) {
  var key = viewKey(), pid = poolIdOf(key, it.id);
  if (data.pool.some(function (p) { return p.id === pid; })) {
    toast('「' + it.title + '」已在顺延池中');
    showSheet(sheet);
    return;
  }
  data.pool.push({
    id: pid,
    title: it.title,
    fromDate: key,
    slot: it.start,
    date: keyPlus(key, 1),      // P3.50.6：默认顺延到原日期的第二天
    carriedTimes: 1
  });
  saveData();
  updateHeader();
  showSheet(sheet);
  toast('已放入顺延池 · 暂定 ' + whenLabel(keyPlus(key, 1)) + ' ' + fmt(it.start));
  haptic();
}

function renderPool() {
  var ul = document.getElementById('pool-list');
  ul.innerHTML = '';
  var list = data.pool;
  document.getElementById('pool-sub').textContent = list.length
    ? list.length + ' 项还没定下来 · 点日期或时间都能改，「?」表示暂定'
    : '在事项「⋯」里可手动放入顺延池';
  if (!list.length) {
    ul.appendChild(el('li', 'empty-row', '池子空着'));
    return;
  }
  list.forEach(function (p) {
    var li = el('li', 'row pool-row');
    /* P3.50.6：左侧一列两行——日期（哪天）+ 时段（几点 ?），都是暂定，各自可点改 */
    var when = el('div', 'pool-when');
    var dateBtn = el('button', 'pool-date', whenLabel(p.date));
    dateBtn.type = 'button';
    dateBtn.setAttribute('aria-label', '暂定 ' + whenLabel(p.date) + '，点按可改日期');
    dateBtn.addEventListener('click', function () { pickPoolDate(p); });
    var slotBtn = el('button', 'pool-slot', fmt(p.slot));
    slotBtn.type = 'button';
    slotBtn.setAttribute('aria-label', '暂定 ' + fmt(p.slot) + '，点按可改时段');
    slotBtn.appendChild(el('span', 'q', '?'));
    slotBtn.addEventListener('click', function () { pickPoolSlot(p); });
    when.appendChild(dateBtn);
    when.appendChild(slotBtn);
    var info = el('div', 'poolinfo');
    info.appendChild(el('div', 'rowtitle', p.title));
    info.appendChild(el('div', 'poolmeta',
      '来自 ' + fmtDay(p.fromDate) + (p.carriedTimes > 1 ? ' · 第 ' + p.carriedTimes + ' 次顺延' : '')));
    var back = el('button', 'ghost pool-back', '放回');
    back.type = 'button';
    back.addEventListener('click', function () { restoreFromPool(p); });
    var del = el('button', 'icon mini', '✕');
    del.type = 'button';
    del.setAttribute('aria-label', '移出顺延池');
    del.addEventListener('click', function () { dropFromPool(p); });
    li.appendChild(when);
    li.appendChild(info);
    li.appendChild(back);
    li.appendChild(del);
    ul.appendChild(li);
  });
}

/* 改日期：今天 / 明天 / 后天 / 未来一周 */
function pickPoolDate(p) {
  var t = todayKey(), opts = [];
  for (var i = 0; i < 7; i++) {
    var k = keyPlus(t, i);
    opts.push({ v: k, t: whenLabel(k) + ' · ' + fmtDay(k), hint: k === p.date ? '当前' : '' });
  }
  choose('「' + p.title + '」顺延到哪天', opts, function (k) {
    p.date = k;
    saveData();
    renderPool();
    showSheet(poolSheet);
    toast('暂定为 ' + whenLabel(k) + ' ' + fmt(p.slot) + '（仍是不确定）');
    haptic();
  }, poolSheet);
}

/* 改暂定时段：列表与「放回」共用同一套时间块 */
function pickPoolSlot(p) {
  var g = cfg().granularity, B = blocks(), start0 = startOfKey(viewKey()), opts = [];
  for (var i = 0; i < B; i++) {
    var s0 = (start0 + i * g) % 1440;
    opts.push({ v: s0, t: fmt(s0) + ' – ' + fmt((s0 + g) % 1440), hint: s0 === p.slot ? '当前' : '' });
  }
  choose('「' + p.title + '」暂定几点', opts, function (s) {
    p.slot = s;
    saveData();
    renderPool();
    showSheet(poolSheet);
    toast('暂定为 ' + fmt(s) + '（仍是不确定时段）');
    haptic();
  }, poolSheet);
}

function restoreFromPool(p) {
  /* P3.50.6：落在池里定好的「哪天 + 几点」，不再让用户重选一次 */
  var tk = p.date || todayKey(), g = cfg().granularity, start0 = startOfKey(tk);
  var slot = ((p.slot % 1440) + 1440) % 1440;
  var idx = Math.floor((((slot - start0) % 1440) + 1440) % 1440 / g);
  dayData(tk, true).items.push({
    id: uid(),
    title: p.title,
    start: slot,
    duration: g,
    status: 'todo',
    note: '',
    createdAt: iso(),
    updatedAt: iso()
  });
  data.pool = data.pool.filter(function (x) { return x.id !== p.id; });
  saveData();
  view.date = new Date(+tk.slice(0, 4), +tk.slice(5, 7) - 1, +tk.slice(8, 10));
  view.block = idx;
  render();
  renderSheet();
  showSheet(sheet);
  toast('已放回 ' + whenLabel(tk) + ' ' + fmt(slot) + ' · 可再改');
  haptic();
}

function dropFromPool(p) {
  confirmBox('移出顺延池', '「' + p.title + '」不再出现在池子里，' + fmtDay(p.fromDate) + ' 的记录仍保留。',
    '移出', function () {
      data.pool = data.pool.filter(function (x) { return x.id !== p.id; });
      saveData();
      renderPool();
      updateHeader();
      showSheet(poolSheet);
      haptic();
    }, poolSheet);
}

/* ===== 今日小记（💡 灵光一闪=高光 / 📝 温故知新=复盘 / 自定义分类） =====
 * 归属与事项一致：按班次日（viewKey）分组，夜班 00:30 记的是前一天那一班。
 * logs: { "<dateKey>": [{ id, type: 'highlight'|'review'|'custom', text, createdAt }] }
 * P3.6：旧类型 handover→highlight、issue→review（normalize 内迁移）
 */
var logType = 'highlight';
var logTypeModal = document.getElementById('logtype');
var logTypeTitle = document.getElementById('logtype-title');
var logTypeName = document.getElementById('logtype-name');
var logTypeEmojis = document.getElementById('logtype-emojis');
var logTypeEditing = false;
var logTypeEmoji = '✨';

/* P3.50.3：小记类型的身份色。主类型按语义配色，自定义跟着入库时定格的
 * 表情走（历史条目不随改名变色）；CSS 只认 data-tone，色值集中在 :root。 */
var TONE_OF_EMOJI = { '✨': 'violet', '🌱': 'green', '🎯': 'rose', '🧩': 'teal' };
function toneOf(t, em) {
  if (t === 'review') return 'blue';
  if (t === 'highlight') return 'amber';
  return TONE_OF_EMOJI[em] || 'amber';
}

function logMeta(t, lg) {
  if (t === 'custom') {
    var c = data.settings.logCustom || { name: '闪光时刻', emoji: '✨' };
    // 优先用条目里定格的图标/名字；P3.9 之前记的没有快照，退回当前配置
    var em = (lg && lg.emoji) || c.emoji;
    var lb = (lg && lg.label) || c.name;
    return { tone: toneOf('custom', em), label: em + ' ' + lb };
  }
  return t === 'review'
    ? { tone: 'blue', label: '📝 温故知新' }
    : { tone: 'amber', label: '💡 灵光一闪' };
}
function logBadge(meta) {
  var s = el('span', 'log-badge', meta.label);
  s.dataset.tone = meta.tone;
  return s;
}
function logCount(key) { var a = data.logs[key]; return a ? a.length : 0; }

function renderLogTabs() {
  logTabs.innerHTML = '';
  function add(t, label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.dataset.type = t;
    b.textContent = label;
    /* P3.50.3：每种小记类型一个身份色，未选中时仍是灰的 */
    if (t === 'custom') b.dataset.tone = toneOf('custom', data.settings.logCustom ? data.settings.logCustom.emoji : '✨');
    else if (t === 'review' || t === 'highlight') b.dataset.tone = toneOf(t);
    if (t === logType) {
      b.className = 'active';
      /* P3.50.2：自定义标签选中后右上角露出铅笔角标，提示「点它可改名换图标」 */
      if (t === 'custom') {
        b.classList.add('editable');
        b.setAttribute('aria-label', label + '，点按可修改');
      }
    }
    logTabs.appendChild(b);
  }
  add('highlight', '💡 灵光一闪');
  add('review', '📝 温故知新');
  if (data.settings.logCustom) {
    add('custom', data.settings.logCustom.emoji + ' ' + data.settings.logCustom.name);
  } else {
    add('custom-new', '＋ 自定义');
  }
}

/* 批量选择（P3.35）：面板右上「选择」进入，行左侧出现勾选点，底部一次删除 */
var logSelMode = false;
var logSelIds = {};

function logSelList() { return data.logs[viewKey()] || []; }

function logSelPicked() {
  var n = 0;
  logSelList().forEach(function (lg) { if (logSelIds[lg.id]) n++; });
  return n;
}

function syncLogSelUI() {
  var list = logSelList();
  var n = logSelPicked();
  logSelectBtn.textContent = logSelMode ? '完成' : '选择';
  logSelectBtn.setAttribute('aria-label', logSelMode ? '退出批量选择' : '批量选择小记');
  logSelectBtn.disabled = !list.length;
  logSelBar.hidden = !logSelMode;
  logSelCount.textContent = '已选 ' + n + ' 条';
  logSelDelBtn.disabled = !n;
  logSelAllBtn.textContent = (n > 0 && n === list.length) ? '取消全选' : '全选';
}

function toggleLogPick(id) {
  if (logSelIds[id]) delete logSelIds[id]; else logSelIds[id] = 1;
  renderLog();
  haptic();
}

function renderLog() {
  var key = viewKey();
  if (logType === 'custom' && !data.settings.logCustom) logType = 'highlight';
  renderLogTabs();
  var lcount = logCount(key);
  document.getElementById('log-sub').textContent =
    fmtDay(key) + ' · ' + shiftOf(key).name;

  var list = data.logs[key] || [];
  // 列表空了就自动退出选择态；顺手清掉已不存在条目的选中标记
  if (logSelMode) {
    if (!list.length) { logSelMode = false; logSelIds = {}; }
    else {
      var alive = {};
      list.forEach(function (lg) { if (logSelIds[lg.id]) alive[lg.id] = 1; });
      logSelIds = alive;
    }
  }

  logList.innerHTML = '';
  if (!list.length) {
    logList.appendChild(el('li', 'empty-row', '还没有小记，记一句也算数'));
    syncLogSelUI();
    return;
  }
  list.forEach(function (lg) {
    var meta = logMeta(lg.type, lg);
    var li = el('li', 'row log-row');
    if (logSelMode) {
      if (logSelIds[lg.id]) li.className += ' picked';
      li.appendChild(el('span', 'sel-check', '✓'));
    }
    li.appendChild(logBadge(meta));
    var body = el('div', 'log-body');
    body.appendChild(el('div', 'log-text', lg.text));
    var t = new Date(lg.createdAt);
    var clock = isNaN(t.getTime()) ? '' : pad(t.getHours()) + ':' + pad(t.getMinutes());
    body.appendChild(el('div', 'log-time', clock ? clock + ' 记录' : '记录'));
    li.appendChild(body);

    if (logSelMode) {
      li.addEventListener('click', function () { toggleLogPick(lg.id); });
    } else {
      var x = el('button', 'log-del', '✕');
      x.type = 'button';
      x.setAttribute('aria-label', '删除这条小记');
      x.addEventListener('click', function () {
        confirmBox('删除小记', '删除「' + lg.text.slice(0, 20) + '」？只删这条记录。', '删除', function () {
          data.logs[key] = (data.logs[key] || []).filter(function (o) { return o.id !== lg.id; });
          if (!data.logs[key].length) delete data.logs[key];
          saveData();
          renderLog();
          renderDiaryLogs();
          updateHeader();
          showSheet(logSheet);
          toast('已删除小记');
          haptic();
        }, logSheet);
      });
      li.appendChild(x);
    }
    logList.appendChild(li);
  });
  syncLogSelUI();
}

logSelectBtn.addEventListener('click', function () {
  logSelMode = !logSelMode;
  logSelIds = {};
  renderLog();
  haptic();
});

logSelAllBtn.addEventListener('click', function () {
  var list = logSelList();
  var all = list.length > 0 && logSelPicked() === list.length;
  logSelIds = {};
  if (!all) list.forEach(function (lg) { logSelIds[lg.id] = 1; });
  renderLog();
  haptic();
});

logSelDelBtn.addEventListener('click', function () {
  var ids = Object.keys(logSelIds);
  if (!ids.length) return;
  var n = ids.length;
  confirmBox('删除小记', '删除选中的 ' + n + ' 条小记？此操作不可撤销。', '删除', function () {
    var key = viewKey();
    data.logs[key] = (data.logs[key] || []).filter(function (o) { return ids.indexOf(o.id) < 0; });
    if (!data.logs[key].length) delete data.logs[key];
    logSelMode = false;
    logSelIds = {};
    saveData();
    renderLog();
    renderDiaryLogs();
    updateHeader();
    showSheet(logSheet);
    toast('已删除 ' + n + ' 条小记');
    haptic();
  }, logSheet);
});

function openLog() {
  showSheet(logSheet);
  logList.scrollTop = logList.scrollHeight;
}

function renderEmojiRow() {
  logTypeEmojis.innerHTML = '';
  LOG_EMOJIS.forEach(function (em) {
    var b = document.createElement('button');
    b.type = 'button';
    b.dataset.emoji = em;
    b.textContent = em;
    if (em === logTypeEmoji) b.className = 'on';
    b.setAttribute('aria-label', '表情 ' + em);
    logTypeEmojis.appendChild(b);
  });
}
function openLogTypeDialog(editing) {
  if (!logTypeModal.hidden) return;
  logTypeEditing = !!editing;
  var c = data.settings.logCustom;
  logTypeTitle.textContent = logTypeEditing ? '修改小记类型' : '新建小记类型';
  /* P3.50.2：编辑时说清影响范围——已有小记的图标/名字是定格的（P3.9.1） */
  document.getElementById('logtype-hint').textContent = logTypeEditing
    ? '改名或换图标只影响之后记的条目，已有小记保持原样。'
    : '起个短名字，配一个表情；只作分类，不影响已有小记。';
  /* 新建时：默认图标 ✨，名称跟着推荐名走，不再是「随记」 */
  logTypeName.value = c ? c.name : LOG_NAMES['✨'];
  logTypeEmoji = c ? c.emoji : '✨';
  renderEmojiRow();
  logTypeModal.hidden = false;
  navPush();
  setTimeout(function () { logTypeName.focus(); logTypeName.select(); }, 60);
}
function closeLogTypeDialog() {
  var had = !logTypeModal.hidden;
  logTypeModal.hidden = true;
  if (had) navDrop();
}
function saveLogType() {
  var name = logTypeName.value.trim().slice(0, 4) || LOG_NAMES[logTypeEmoji] || '闪光时刻';
  data.settings.logCustom = { name: name, emoji: logTypeEmoji };
  saveData();
  logType = 'custom';
  closeLogTypeDialog();
  renderLog();
  updateHeader();
  syncDqHint();
  dqInput.focus();
  toast(logTypeEditing ? '已更新小记类型' : '已添加「' + name + '」');
  haptic();
}

logTabs.addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b || !b.dataset.type) return;
  if (b.dataset.type === 'custom-new') { openLogTypeDialog(false); return; }
  if (b.dataset.type === 'custom' && logType === 'custom') { openLogTypeDialog(true); return; }
  logType = (b.dataset.type === 'review' || b.dataset.type === 'custom') ? b.dataset.type : 'highlight';
  renderLogTabs();
  syncDqHint();
  dqInput.focus();
});

logTypeEmojis.addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b || !b.dataset.emoji) return;
  logTypeEmoji = b.dataset.emoji;
  /* P3.43：点哪个图标，名称框自动带出对应推荐名（可再手动改） */
  if (LOG_NAMES[logTypeEmoji]) logTypeName.value = LOG_NAMES[logTypeEmoji];
  renderEmojiRow();
});
document.getElementById('logtype-cancel').addEventListener('click', closeLogTypeDialog);
document.getElementById('logtype-save').addEventListener('click', saveLogType);
logTypeModal.addEventListener('click', function (e) {
  if (e.target === logTypeModal) closeLogTypeDialog();
});
logTypeName.addEventListener('keydown', function (e) {
  if (e.key === 'Enter') { e.preventDefault(); saveLogType(); }
});

/* P3.48：「记成」类型与输入框搬到记录页，管理面板只保留选择删除。
 * 速记输入框的提示随当前类型变化 */
function syncDqHint() {
  dqInput.placeholder = logType === 'review' ? '哪里可以更好一点…'
    : (logType === 'custom' ? '随手记一句…' : '速记一句，如：今天终于跑完 5 公里');
}

/* ===== 记录页（P3.30 / P3.32 / P3.33）=====
 * 数据：data.diary[dateKey] = { text, updatedAt }，与事项/小记一样按查看日归属。
 * 打开：顶部安全带内滑条（P3.32 起圆钮拖过半松手）或底栏「记录」；关闭：记录页
 * 带内反向滑条、左上 ‹、Esc。页面不跟手——滑入的页面会盖住拖动的圆钮，同关机滑条。
 * 滑条文字常驻轨道内（P3.33）：「右滑写日记」/「左滑回轨道」，圆钮画去向图标。
 * 上半是长文，输入后 0.5 秒自动存；下半是当天速记，末尾可直接补记一条。
 */
var diaryOpen = false;
var diaryTimer = null;

function diaryRec(key) { return data.diary[key]; }

function updateDiaryCount() {
  diaryCount.textContent = diaryInput.value.length + ' / 5000 字';
}

function saveDiary() {
  if (diaryTimer) { clearTimeout(diaryTimer); diaryTimer = null; }
  var key = viewKey();
  var text = diaryInput.value.slice(0, 5000);
  var cur = diaryRec(key);
  if (!text.trim()) {
    if (cur) { delete data.diary[key]; saveData(); }
    diarySaved.textContent = '';
    return;
  }
  if (!cur || cur.text !== text) {
    data.diary[key] = { text: text, updatedAt: iso() };
    saveData();
  }
  diarySaved.textContent = '已保存 ' + fmt(nowMin());
}

function renderDiaryLogs() {
  var key = viewKey();
  var list = data.logs[key] || [];
  diaryLogs.innerHTML = '';
  if (!list.length) {
    diaryLogs.appendChild(el('li', 'empty-row', '今天还没有速记，下面记一句'));
    return;
  }
  list.forEach(function (lg) {
    var meta = logMeta(lg.type, lg);
    var li = el('li', 'row log-row');
    li.appendChild(logBadge(meta));
    var body = el('div', 'log-body');
    body.appendChild(el('div', 'log-text', lg.text));
    var t = new Date(lg.createdAt);
    var clock = isNaN(t.getTime()) ? '' : pad(t.getHours()) + ':' + pad(t.getMinutes());
    body.appendChild(el('div', 'log-time', clock ? clock + ' 记录' : '记录'));
    li.appendChild(body);
    diaryLogs.appendChild(li);
  });
}

/* ===== 便签（P3.52）=====
 * 和「长文 / 速记」按天归属不同：便签是一张一张独立的纸，不挂在任何日期下。
 * 新建 = 加一条；之后修改 = 同一条改正文、只刷新 updatedAt。列表永远按 updatedAt 倒序。
 */
var noteEditing = null;
function notesSorted() {
  return data.notes.slice().sort(function (a, b) {
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  });
}
function noteWhen(s, short) {
  var t = new Date(s);
  if (isNaN(t.getTime())) return '';
  var now = new Date();
  var diff = now.getTime() - t.getTime();
  if (diff >= 0 && diff < 60000) return '刚刚' + (short ? '' : '更新');
  var clock = pad(t.getHours()) + ':' + pad(t.getMinutes());
  if (ymd(t) === ymd(now)) return '今天 ' + clock + (short ? '' : ' 更新');
  var y = t.getFullYear() === now.getFullYear() ? '' : t.getFullYear() + '年';
  return y + (t.getMonth() + 1) + '月' + t.getDate() + '日 ' + clock + (short ? '' : ' 更新');
}
function renderNoteStrip() {
  noteStrip.innerHTML = '';
  var list = notesSorted().slice(0, 3);
  if (!list.length) {
    var b = el('button', 'note-card empty', '还没有便签，写一句试试');
    b.type = 'button';
    b.addEventListener('click', function () { openNote(null); });
    noteStrip.appendChild(b);
    return;
  }
  list.forEach(function (n) {
    var b = el('button', 'note-card');
    b.type = 'button';
    b.appendChild(el('span', 'note-card-text', n.text));
    b.appendChild(el('span', 'note-card-time', noteWhen(n.updatedAt, true)));
    b.addEventListener('click', function () { openNote(n.id); });
    noteStrip.appendChild(b);
  });
}
function updateNoteCount() {
  noteCount.textContent = noteText.value.length + ' / 500 字';
}
/* 同一毫秒内连续保存（改完马上新建）会撞时间戳，排序就成了随机；
 * 这里保证每次写出的 updatedAt 严格大于现有最大值 */
function noteStamp() {
  var max = 0;
  data.notes.forEach(function (n) {
    var t = new Date(n.updatedAt).getTime();
    if (isFinite(t) && t > max) max = t;
  });
  var t = Date.now();
  if (t <= max) t = max + 1;
  return new Date(t).toISOString();
}
function openNote(id) {
  var n = null;
  if (id) {
    data.notes.forEach(function (x) { if (x.id === id) n = x; });
  }
  noteEditing = n ? n.id : null;
  noteTitle.textContent = n ? '编辑便签' : '写便签';
  noteText.value = n ? n.text : '';
  noteDel.hidden = !n;
  updateNoteCount();
  /* 便签面板可能从记录页（70）或全部记录页（85）打开，抬到它们上面 */
  document.body.classList.add('sheet-over-diary');
  showSheet(noteSheet);
  setTimeout(function () { try { noteText.focus(); } catch (e) {} }, 60);
}
function saveNote() {
  var text = noteText.value.slice(0, 500);
  if (!text.trim()) { toast('写点什么再存'); noteText.focus(); return; }
  if (noteEditing) {
    var hit = null;
    data.notes.forEach(function (n) { if (n.id === noteEditing) hit = n; });
    if (!hit) return;
    hit.text = text;
    hit.updatedAt = noteStamp();
    toast('已更新');
  } else {
    var stamp = noteStamp();
    data.notes.push({
      id: 'nt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      text: text,
      createdAt: stamp,
      updatedAt: stamp
    });
    toast('已存为便签');
  }
  saveData();
  noteEditing = null;
  hideSheet();
  renderNoteStrip();
  if (allOpen && allTab === 'note') renderAll();
  haptic();
}

function renderDiary() {
  var key = viewKey();
  var rec = diaryRec(key);
  diaryInput.value = rec ? rec.text : '';
  diarySub.textContent = fmtDay(key) + ' · ' + shiftOf(key).name;
  diarySaved.textContent = rec ? '已保存' : '';
  dqInput.value = '';
  /* P3.43：打开记录页就重建「记成」区，自定义第三按钮随配置出现/消失 */
  renderLogTabs();
  syncDqHint();
  updateDiaryCount();
  renderNoteStrip();
  renderDiaryLogs();
}

function openDiary() {
  if (diaryOpen) return;
  renderDiary();
  diaryPage.classList.add('open');
  diaryPage.setAttribute('aria-hidden', 'false');
  diaryOpen = true;
  navPush();
  haptic();
}

function closeDiary() {
  var had = diaryOpen;
  if (diaryOpen) saveDiary();   // 长文可能还没到 0.5s 自动存，先落盘再走
  diaryPage.classList.remove('open');
  diaryPage.setAttribute('aria-hidden', 'true');
  diaryOpen = false;
  if (had) navDrop();
}

diaryInput.addEventListener('input', function () {
  updateDiaryCount();
  diarySaved.textContent = '输入中…';
  if (diaryTimer) clearTimeout(diaryTimer);
  diaryTimer = setTimeout(saveDiary, 500);
});
diaryInput.addEventListener('blur', saveDiary);

document.getElementById('diary-close').addEventListener('click', closeDiary);

/* 便签（P3.52）：写新的 / 看全部 / 编辑 / 保存 / 删除 */
document.getElementById('note-new').addEventListener('click', function () { openNote(null); });
document.getElementById('note-all').addEventListener('click', openAllNotes);
document.getElementById('note-close').addEventListener('click', function () { hideSheet(); });
noteText.addEventListener('input', updateNoteCount);
noteSave.addEventListener('click', saveNote);
noteDel.addEventListener('click', function () {
  if (!noteEditing) return;
  var id = noteEditing;
  confirmBox('删除这条便签？', '删除后无法恢复。', '删除', function () {
    data.notes = data.notes.filter(function (n) { return n.id !== id; });
    saveData();
    noteEditing = null;
    renderNoteStrip();
    if (allOpen && allTab === 'note') renderAll();
    hideSheet();
    toast('已删除');
    haptic();
  }, noteSheet);
});
document.getElementById('diary-manage').addEventListener('click', function () {
  // 小记面板要浮在记录页之上
  document.body.classList.add('sheet-over-diary');
  openLog();
});

dqForm.addEventListener('submit', function (e) {
  e.preventDefault();
  var text = dqInput.value.trim().slice(0, 80);
  if (!text) { dqInput.focus(); return; }
  var key = viewKey();
  if (!data.logs[key]) data.logs[key] = [];
  if (data.logs[key].length >= 100) { toast('这天的小记已经记满 100 条'); return; }
  var entry = {
    id: 'lg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4),
    type: logType,
    text: text,
    createdAt: iso()
  };
  // 自定义分类：把当前的图标和名字写进条目，之后改类型不影响这条
  if (logType === 'custom') {
    var lcNow = data.settings.logCustom || { name: '闪光时刻', emoji: '✨' };
    entry.emoji = lcNow.emoji;
    entry.label = lcNow.name;
  }
  data.logs[key].push(entry);
  saveData();
  dqInput.value = '';
  renderDiaryLogs();
  updateHeader();
  toast('已记下');
  haptic();
});

/* 顶部滑条（P3.32 / P3.33）：圆钮跟手、页面不跟手，松手过半才切页并震动。
 * 提示文字常驻滑轨内（P3.33），拖动不再点亮任何东西。
 * 圆钮只在 40px 范围内起手，不与轨道滚动 / 横向模式抢手势；
 * 移动与松手监听挂在 window 上，手指拖出圆钮也能收到事件。 */
function bindRailSlider(knob, slider, rev, onCommit) {
  var max = 0, drag = false, sx = 0;
  function measure() { max = slider.clientWidth - knob.offsetWidth - 4; }
  function setX(v) {
    v = Math.max(0, Math.min(max, v));
    knob.style.transform = 'translateX(' + (rev ? -v : v) + 'px)';
    return max > 0 ? v / max : 0;
  }
  knob.addEventListener('pointerdown', function (e) {
    measure();
    drag = true; sx = e.clientX;
    knob.classList.remove('spring');
    e.preventDefault();
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    setX(rev ? sx - e.clientX : e.clientX - sx);
  });
  window.addEventListener('pointerup', function (e) {
    if (!drag) return;
    drag = false;
    var p = setX(rev ? sx - e.clientX : e.clientX - sx);
    knob.classList.add('spring');
    if (p >= 0.5) {
      slider.classList.add('commit');
      setTimeout(function () { slider.classList.remove('commit'); }, 300);
      onCommit();
    }
    setX(0);
  });
  window.addEventListener('pointercancel', function () {
    if (!drag) return;
    drag = false;
    knob.classList.add('spring');
    setX(0);
  });
}

bindRailSlider(
  document.getElementById('rail-knob'),
  document.getElementById('rail-slider'),
  false,
  openDiary
);
bindRailSlider(
  document.getElementById('rail-knob-b'),
  document.getElementById('rail-slider-b'),
  true,
  function () { haptic(); closeDiary(); }
);

/* ===== 设置面板辅助 ===== */
function timeVal(v) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(v || '');
  if (!m) return null;
  var t = +m[1] * 60 + +m[2];
  return (t >= 0 && t < 1440) ? t : null;
}
function renderSettings() {
  renderBackupWarn();
  syncThemeUI();
}

/* 备份提醒：有数据且从未导出 / 距上次导出超过 7 天时，在设置页数据区亮一条温和提示 */
function renderBackupWarn() {
  var warn = document.getElementById('backup-warn');
  if (!warn) return;
  var c = backupCounts(data);
  var hasData = c.days > 0 || c.items > 0 || c.logs > 0 || c.pool > 0;
  var days = -1;
  if (cfg().lastExportAt) {
    var t = new Date(cfg().lastExportAt);
    if (!isNaN(t.getTime())) days = Math.floor((Date.now() - t.getTime()) / 86400000);
  }
  if (!hasData || (days >= 0 && days < 7)) { warn.hidden = true; return; }
  warn.hidden = false;
  warn.textContent = days < 0
    ? '已有记录但还没导出过备份，建议先导出一份留底'
    : '已 ' + days + ' 天未导出备份，建议再导出一份';
}

/* ===== 导出 / 导入 =====
 * 备份 = { app:'timerail', kind:'backup', exportedAt, data }
 * 导入接受带信封的备份，也接受裸的 v2 数据；先解析校验，再确认覆盖。
 */
function backupCounts(d) {
  var days = 0, items = 0, logs = 0;
  Object.keys(d.days || {}).forEach(function (k) {
    days++;
    items += (d.days[k].items || []).length;
  });
  Object.keys(d.logs || {}).forEach(function (k) { logs += d.logs[k].length; });
  return { days: days, items: items, logs: logs, diary: Object.keys(d.diary || {}).length,
    shifts: Object.keys(d.shifts || {}).length, pool: (d.pool || []).length };
}

function parseBackup(text) {
  var obj = null;
  try { obj = JSON.parse(text); } catch (e) { return null; }
  var raw = (obj && obj.data && typeof obj.data === 'object') ? obj.data : obj;
  if (!raw || raw.version !== 2 || !raw.settings || typeof raw.settings !== 'object' ||
      !raw.days || typeof raw.days !== 'object') return null;
  return normalize(raw);   // 与启动载入走同一套兜底
}

document.getElementById('export').addEventListener('click', function () {
  data.settings.lastExportAt = iso();   // 导出即备份：记录时间，供设置页提醒
  saveData();
  var text = JSON.stringify({ app: 'timerail', kind: 'backup', exportedAt: iso(), data: data }, null, 2);
  var blob = new Blob([text], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = '微记备份-' + ymd(new Date()) + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  toast('已导出备份');
  haptic();
  renderBackupWarn();
});

/* ===== 文本导出（P3.31）=====
 * 给人看的版本：只导出记录页的内容（长文 + 速记），UTF-8 带 BOM、CRLF 换行，
 * Windows 记事本打开不乱码。不能导回来，导入仍然只认 JSON 备份。
 */
function dayText(key) {
  var d = parseKey(key);
  if (!d) return '';
  var rec = data.diary[key];
  var logs = data.logs[key] || [];
  var hasText = !!(rec && rec.text && rec.text.trim());
  if (!hasText && !logs.length) return '';
  var week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  var out = ['微记 · ' + ymd(d) + ' ' + week + ' · ' + shiftOf(key).name];
  if (hasText) {
    out.push('');
    out.push('【记录】');
    out.push(rec.text);
  }
  if (logs.length) {
    out.push('');
    out.push('【速记】');
    logs.forEach(function (lg) {
      var t = new Date(lg.createdAt);
      var clock = isNaN(t.getTime()) ? '' : pad(t.getHours()) + ':' + pad(t.getMinutes()) + '  ';
      out.push(clock + logMeta(lg.type, lg).label + '  ' + lg.text);
    });
  }
  return out.join('\n');
}

function downloadText(name, text) {
  var blob = new Blob(['\ufeff' + text.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

document.getElementById('export-txt').addEventListener('click', function () {
  var key = viewKey();
  var text = dayText(key);
  if (!text) { toast('这一天还没有记录'); return; }
  downloadText('微记-' + key + '.txt', text);
  toast('已导出文本');
  haptic();
});

document.getElementById('export-all-txt').addEventListener('click', function () {
  var seen = {};
  Object.keys(data.diary).forEach(function (k) { seen[k] = 1; });
  Object.keys(data.logs).forEach(function (k) { seen[k] = 1; });
  var keys = Object.keys(seen).filter(function (k) { return !!dayText(k); }).sort();
  var notes = notesSorted();
  if (!keys.length && !notes.length) { toast('还没有任何记录'); return; }
  var parts = keys.map(dayText);
  if (notes.length) {
    var nb = ['微记 · 便签', ''];
    notes.forEach(function (n) {
      var t = new Date(n.updatedAt);
      var stamp = isNaN(t.getTime()) ? '' : ymd(t) + ' ' + pad(t.getHours()) + ':' + pad(t.getMinutes());
      nb.push('【' + stamp + '】');
      nb.push(n.text, '');
    });
    parts.push(nb.join('\n'));
  }
  downloadText('微记-全部记录-' + ymd(new Date()) + '.txt', parts.join('\n\n──────────\n\n'));
  toast('已导出 ' + keys.length + ' 天记录' + (notes.length ? '与 ' + notes.length + ' 条便签' : ''));
  haptic();
});

/* ===== 全部记录页（P3.41）=====
 * 从记录页右上按钮进入：把所有有内容的日子倒序堆叠，每天一张卡片（长文 + 速记）。
 * 纯浏览 + 导出，不做跳日期和删除（用户拍板）。有内容与否复用 dayText 的取舍，
 * 与「导出全部文本」口径完全一致。
 */
var allPage = document.getElementById('all-page');
var allBody = document.getElementById('all-body');
var allSub = document.getElementById('all-sub');
var allQ = document.getElementById('all-q');
var allQClear = document.getElementById('all-q-clear');
var allTabs = document.getElementById('all-tabs');
var allTab = 'day';   // P3.52：day = 按天，note = 便签
var allOpen = false;

/* 单日阅读页（P3.49）：从列表点任意一天进入，完整阅读当天长文与速记 */
var dayPage = document.getElementById('day-page');
var dayTitle = document.getElementById('day-title');
var daySub = document.getElementById('day-sub');
var dayBody = document.getElementById('day-body');
var dayOpen = false;
var dayKey = null;

function allDays() {
  var seen = {};
  Object.keys(data.diary).forEach(function (k) { seen[k] = 1; });
  Object.keys(data.logs).forEach(function (k) { seen[k] = 1; });
  return Object.keys(seen).filter(function (k) { return !!dayText(k); }).sort().reverse();
}

/* 当天的可搜索正文（长文 + 速记内容），小写化；类型名不算内容，不进索引 */
function allHaystack(k) {
  var parts = [];
  var rec = data.diary[k];
  if (rec && rec.text) parts.push(rec.text);
  (data.logs[k] || []).forEach(function (lg) { parts.push(lg.text || ''); });
  return parts.join('\n').toLowerCase();
}

/* 按命中词切段渲染：命中段套 <mark>。不用 innerHTML 拼接，
 * 用户文本里的 < & 永远不会被当成标签解析 */
function appendHl(parent, text, q) {
  text = String(text == null ? '' : text);
  if (!q) { parent.appendChild(document.createTextNode(text)); return; }
  var lower = text.toLowerCase();
  var i = 0, idx;
  while ((idx = lower.indexOf(q, i)) >= 0) {
    if (idx > i) parent.appendChild(document.createTextNode(text.slice(i, idx)));
    parent.appendChild(el('mark', 'all-hl', text.slice(idx, idx + q.length)));
    i = idx + q.length;
  }
  if (i < text.length) parent.appendChild(document.createTextNode(text.slice(i)));
}

/* 便签页签：不按天分组，只按最近更新倒序；搜索只在便签正文里找 */
function renderNotesAll(q) {
  var list = notesSorted();
  if (q) {
    list = list.filter(function (n) { return n.text.toLowerCase().indexOf(q) >= 0; });
  }
  allSub.textContent = q ? '找到 ' + list.length + ' 条' : '共 ' + list.length + ' 条 · 按最近更新排序';
  if (!list.length) {
    allBody.appendChild(el('div', 'all-empty', q ? '没有找到相关便签' : '还没有便签'));
    return;
  }
  list.forEach(function (n) {
    var card = el('button', 'note-item');
    card.type = 'button';
    var p = el('div', 'note-item-text');
    appendHl(p, n.text, q);
    card.appendChild(p);
    card.appendChild(el('div', 'note-item-time', noteWhen(n.updatedAt)));
    card.addEventListener('click', function () { openNote(n.id); });
    allBody.appendChild(card);
  });
}

function renderAll() {
  var raw = allQ.value || '';
  var q = raw.trim().toLowerCase();
  allQClear.hidden = !raw;
  allBody.innerHTML = '';
  if (allTab === 'note') { renderNotesAll(q); return; }
  var keys = allDays();
  if (q) {
    keys = keys.filter(function (k) { return allHaystack(k).indexOf(q) >= 0; });
  }
  if (!keys.length) {
    allSub.textContent = q ? '找到 0 天' : '';
    allBody.appendChild(el('div', 'all-empty', q ? '没有找到含「' + raw.trim() + '」的记录' : '还没有任何记录'));
    return;
  }
  allSub.textContent = q ? '找到 ' + keys.length + ' 天' : '共 ' + keys.length + ' 天';
  keys.forEach(function (k) {
    var d = parseKey(k);
    if (!d) return;
    var week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
    var rec = data.diary[k];
    var logs = data.logs[k] || [];
    var hasText = !!(rec && rec.text && rec.text.trim());
    var card = el('article', 'all-card');
    var head = el('div', 'all-card-head');
    var tg = el('button', 'all-card-toggle');
    tg.type = 'button';
    var meta = el('div', 'all-card-meta');
    meta.appendChild(el('span', 'all-card-date', ymd(d) + ' ' + week));
    var bits = [];
    if (hasText) bits.push('约 ' + rec.text.trim().length + ' 字');
    if (logs.length) bits.push(logs.length + ' 条速记');
    meta.appendChild(el('span', 'all-card-sum', bits.join(' · ')));
    tg.appendChild(meta);
    tg.appendChild(el('span', 'all-caret'));
    head.appendChild(tg);
    var ex = el('button', 'ghost mini');
    ex.type = 'button';
    ex.textContent = '导出';
    ex.addEventListener('click', function () {
      downloadText('微记-' + k + '.txt', dayText(k));
      toast('已导出 ' + ymd(d) + ' 的文本');
      haptic();
    });
    head.appendChild(ex);
    card.appendChild(head);
    /* P3.49：点卡片进入单日阅读页（不再原地展开），返回后列表与搜索词原样保留 */
    tg.setAttribute('aria-label', '阅读 ' + ymd(d) + ' 的记录');
    tg.addEventListener('click', function () { openDay(k); });
    allBody.appendChild(card);
  });
}

/* 切换页签：样式、搜索占位、列表一起换；搜索词保留，切页后仍按原词过滤 */
function setAllTab(tab) {
  allTab = tab === 'note' ? 'note' : 'day';
  Array.prototype.forEach.call(allTabs.children, function (b) {
    var on = b.getAttribute('data-tab') === allTab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  allQ.placeholder = allTab === 'note' ? '搜索便签内容' : '搜索记录内容';
  renderAll();
}
function openAll() {
  if (allOpen) return;
  allQ.value = '';   // 每次进来都是干净列表，不残留上次的搜索词
  setAllTab('day');
  allPage.classList.add('open');
  allPage.setAttribute('aria-hidden', 'false');
  allOpen = true;
  navPush();
  haptic();
}

/* 从记录页便签区的「全部」进入，直接落在便签页签 */
function openAllNotes() {
  if (!allOpen) openAll();
  if (allTab !== 'note') setAllTab('note');
}

function closeAll() {
  /* 单日阅读页在列表之上；理论上不会同时要关两层，这里兜底直接收掉，不再动 history */
  if (dayOpen) {
    dayPage.classList.remove('open');
    dayPage.setAttribute('aria-hidden', 'true');
    dayOpen = false;
    dayKey = null;
  }
  var had = allOpen;
  allPage.classList.remove('open');
  allPage.setAttribute('aria-hidden', 'true');
  allOpen = false;
  if (had) navDrop();
}

/* 单日阅读页（P3.49）：把当天长文与速记完整渲染出来；
 * 如果是从搜索结果点进来的，命中词继续标黄，直接看到对应文本 */
function renderDay(k, q) {
  var d = parseKey(k);
  var rec = data.diary[k];
  var logs = data.logs[k] || [];
  var hasText = !!(rec && rec.text && rec.text.trim());
  var week = d ? ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()] : '';
  var bits = [];
  if (hasText) bits.push('约 ' + rec.text.trim().length + ' 字');
  if (logs.length) bits.push(logs.length + ' 条速记');
  dayTitle.textContent = d ? ymd(d) + ' ' + week : k;
  daySub.textContent = bits.join(' · ');
  dayBody.innerHTML = '';
  if (hasText) {
    dayBody.appendChild(el('div', 'all-sec', '【记录】'));
    var tEl = el('div', 'all-text');
    appendHl(tEl, rec.text, q);
    dayBody.appendChild(tEl);
  }
  if (logs.length) {
    dayBody.appendChild(el('div', 'all-sec', '【速记】'));
    var ul = el('ul', 'all-logs');
    logs.forEach(function (lg) {
      var metaLg = logMeta(lg.type, lg);
      var li = el('li', 'row log-row');
      li.appendChild(logBadge(metaLg));
      var b = el('div', 'log-body');
      var tx = el('div', 'log-text');
      appendHl(tx, lg.text, q);
      b.appendChild(tx);
      var t = new Date(lg.createdAt);
      var clock = isNaN(t.getTime()) ? '' : pad(t.getHours()) + ':' + pad(t.getMinutes());
      b.appendChild(el('div', 'log-time', clock ? clock + ' 记录' : '记录'));
      li.appendChild(b);
      ul.appendChild(li);
    });
    dayBody.appendChild(ul);
  }
  if (!hasText && !logs.length) dayBody.appendChild(el('div', 'all-empty', '这天还没有记录'));
  dayBody.scrollTop = 0;
}

function openDay(k) {
  if (dayOpen) return;
  dayKey = k;
  renderDay(k, (allQ.value || '').trim().toLowerCase());
  dayPage.classList.add('open');
  dayPage.setAttribute('aria-hidden', 'false');
  dayOpen = true;
  navPush();
  haptic();
}

function closeDay() {
  var had = dayOpen;
  dayPage.classList.remove('open');
  dayPage.setAttribute('aria-hidden', 'true');
  dayOpen = false;
  dayKey = null;
  if (had) navDrop();
}

document.getElementById('day-close').addEventListener('click', closeDay);
document.getElementById('day-export').addEventListener('click', function () {
  if (!dayKey) return;
  downloadText('微记-' + dayKey + '.txt', dayText(dayKey));
  toast('已导出 ' + dayKey + ' 的文本');
  haptic();
});

document.getElementById('diary-all').addEventListener('click', openAll);
document.getElementById('all-close').addEventListener('click', closeAll);
allTabs.addEventListener('click', function (e) {
  var t = e.target;
  while (t && t !== allTabs && !t.getAttribute('data-tab')) t = t.parentNode;
  if (t && t !== allTabs) setAllTab(t.getAttribute('data-tab'));
});
/* 搜索输入（P3.47）：拼音组合期间不过滤，选字上屏后才筛，避免打拼音时列表乱闪 */
var allQComposing = false;
allQ.addEventListener('compositionstart', function () { allQComposing = true; });
allQ.addEventListener('compositionend', function () { allQComposing = false; renderAll(); });
allQ.addEventListener('input', function () {
  if (allQComposing) return;
  renderAll();
});
allQClear.addEventListener('click', function () {
  allQ.value = '';
  renderAll();
  allQ.focus();
});
/* 导出全部 = 设置里那个按钮的原逻辑，直接复用，不抄第二份 */
document.getElementById('all-export').addEventListener('click', function () {
  document.getElementById('export-all-txt').click();
});

document.getElementById('import').addEventListener('click', function () {
  importFile.value = '';   // 允许连续导入同一个文件
  importFile.click();
});

importFile.addEventListener('change', function () {
  var file = importFile.files && importFile.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { toast('文件太大（上限 5MB）'); return; }
  var reader = new FileReader();
  reader.onload = function () {
    var next = parseBackup(String(reader.result || ''));
    if (!next) { toast('不是有效的微记备份'); return; }
    var s = backupCounts(next);
    confirmBox('导入备份',
      '将覆盖本机数据：' + s.days + ' 天 · ' + s.items + ' 条事项 · ' + s.logs + ' 条小记 · ' +
      s.diary + ' 篇长文 · 顺延池 ' + s.pool + ' 条。当前数据会被替换，不可撤销。',
      '覆盖导入', function () {
        data = next;
        saveData();
        applyTheme();
        hideSheet();
        view.date = shiftDateOf(new Date());
        view.block = 0;
        render();
        scrollToNow(false);
        toast(storageOk ? '已导入备份' : '已载入，但写入本地失败');
        haptic();
      }, settingsSheet);
  };
  reader.onerror = function () { toast('读取文件失败'); };
  reader.readAsText(file);
});

/* ===== 事件 ===== */
document.getElementById('prev').addEventListener('click', function () { shiftDay(-1); });
document.getElementById('next').addEventListener('click', function () { shiftDay(1); });

/* ===== 日历选天（P3.13 / P3.18 两层）：点顶栏日期打开，任意跳转 =====
 * 月视图 → 点顶部年月栏进入年份层（查看年的前后各一年）→ 选年回到同一月份的月视图。
 */
var calEl = document.getElementById('cal');
var calY = 0, calM = 0;
var calLevel = 'month';

function openCal() {
  if (!calEl.hidden) return;
  calY = view.date.getFullYear();
  calM = view.date.getMonth();
  calLevel = 'month';
  renderCal();
  calEl.hidden = false;
  navPush();
}
function closeCal() {
  var had = !calEl.hidden;
  calEl.hidden = true;
  if (had) navDrop();
}

function renderCal() {
  var ymEl = document.getElementById('cal-ym');
  var prevEl = document.getElementById('cal-prev');
  var nextEl = document.getElementById('cal-next');
  var weekEl = document.getElementById('cal-week');
  var grid = document.getElementById('cal-grid');
  var yearsEl = document.getElementById('cal-years');
  var todayEl = document.getElementById('cal-today');

  if (calLevel === 'year') {
    ymEl.textContent = '选择年份';
    prevEl.hidden = true;
    nextEl.hidden = true;
    weekEl.hidden = true;
    grid.hidden = true;
    todayEl.hidden = true;
    yearsEl.hidden = false;
    yearsEl.innerHTML = '';
    var thisY = shiftDateOf(new Date()).getFullYear();
    for (var k = -1; k <= 1; k++) {
      var y = calY + k;
      var yb = el('button', 'cal-year' + (y === calY ? ' sel' : ''), y + ' 年');
      yb.type = 'button';
      if (y === thisY) yb.appendChild(el('span', 'cal-year-tag', '今年'));
      yb.addEventListener('click', (function (yy) {
        return function () {
          calY = yy;
          calLevel = 'month';
          renderCal();
        };
      })(y));
      yearsEl.appendChild(yb);
    }
    return;
  }

  ymEl.textContent = calY + '年' + (calM + 1) + '月';
  prevEl.hidden = false;
  nextEl.hidden = false;
  weekEl.hidden = false;
  grid.hidden = false;
  todayEl.hidden = false;
  yearsEl.hidden = true;
  grid.innerHTML = '';
  var first = new Date(calY, calM, 1);
  var start = first.getDay();                 // 周日=0
  var todayS = ymd(shiftDateOf(new Date()));  // 按班次口径的"今天"
  var selS = ymd(view.date);
  for (var i = 0; i < 42; i++) {
    var d = new Date(calY, calM, 1 - start + i);
    var ks = ymd(d);
    var dd = data.days[ks];
    var lg = data.logs[ks];
    var b = el('button', 'cal-d');
    b.type = 'button';
    b.textContent = d.getDate();
    if (d.getMonth() !== calM) b.className += ' dim';
    if (ks === todayS) b.className += ' today';
    if (ks === selS) b.className += ' sel';
    if ((dd && dd.items.length) || (lg && lg.length)) b.className += ' has';
    b.addEventListener('click', (function (dd2) {
      return function () {
        /* 先收起日历，再下一拍换日；顶栏文字不在弹层覆盖期间重排（P3.21） */
        view.date = dd2;
        closeCal();
        setTimeout(function () {
          render();
          scrollToNow(true);
        }, 0);
      };
    })(new Date(d.getFullYear(), d.getMonth(), d.getDate())));
    grid.appendChild(b);
  }
}

/* P3.23：日期整块可点，不只点文字 */
document.getElementById('dayhead').addEventListener('click', openCal);
document.getElementById('cal-ym').addEventListener('click', function () {
  calLevel = calLevel === 'year' ? 'month' : 'year';
  renderCal();
});
document.getElementById('cal-prev').addEventListener('click', function () {
  calM--; if (calM < 0) { calM = 11; calY--; }
  renderCal();
});
document.getElementById('cal-next').addEventListener('click', function () {
  calM++; if (calM > 11) { calM = 0; calY++; }
  renderCal();
});
document.getElementById('cal-today').addEventListener('click', function () {
  view.date = shiftDateOf(new Date());
  closeCal();
  setTimeout(function () {
    render();
    scrollToNow(true);
  }, 0);
});
calEl.addEventListener('click', function (e) { if (e.target === calEl) closeCal(); });

document.getElementById('go-now').addEventListener('click', function () {
  hideSheet();
  view.date = shiftDateOf(new Date());
  render();
  scrollToNow(true);
});
document.getElementById('gear').addEventListener('click', function () { renderSettings(); showSheet(settingsSheet); });
document.getElementById('sheet-close').addEventListener('click', hideSheet);
document.getElementById('chooser-close').addEventListener('click', dismissSheet);
document.getElementById('set-close').addEventListener('click', hideSheet);
document.getElementById('pool-close').addEventListener('click', hideSheet);
document.getElementById('pool-link').addEventListener('click', function () {
  renderPool();
  showSheet(poolSheet);
});
document.getElementById('log-link').addEventListener('click', openDiary);
document.getElementById('log-close').addEventListener('click', hideSheet);
backdrop.addEventListener('click', dismissSheet);
document.addEventListener('keydown', function (e) {
  /* Esc 与安卓侧边返回共用 backOne（P3.46）：逐层关，与系统返回手势行为一致 */
  if (e.key === 'Escape') backOne();
});
document.getElementById('storebar-retry').addEventListener('click', function () {
  saveData();
  if (storageOk) toast('已恢复保存');
});

function shiftDay(n) {
  var d = new Date(view.date);
  d.setDate(d.getDate() + n);
  view.date = d;
  var keep = isHoriz() ? wrap.scrollLeft : wrap.scrollTop;   // 换日不跳位置，方便对照同一时刻
  hideSheet();
  render();
  if (isHoriz()) wrap.scrollLeft = keep; else wrap.scrollTop = keep;
}

document.getElementById('orient').addEventListener('click', function () {
  cfg().orientation = isHoriz() ? 'v' : 'h';
  saveData();
  hideSheet();
  render();
  scrollToNow(false);
  haptic();
});

/* iOS 双指缩放（P3.36）：Safari 从 iOS 10 起忽略 user-scalable=no，
   只能拦它的专有手势事件；安卓 Chrome 认 viewport 限制，不需要这段。
   不影响 `#wrap` 滚动与滑条圆钮拖动（`.rail-knob` 自己的 touch-action:none 仍在）。 */
['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) {
  document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
});

document.getElementById('gseg').addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b || !ROW_H[+b.dataset.g] || +b.dataset.g === cfg().granularity) return;
  cfg().granularity = +b.dataset.g;
  saveData();
  render();
  scrollToNow(true);
});

document.getElementById('styleseg').addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b || !SHAPES[b.dataset.style] || b.dataset.style === cfg().trackStyle) return;
  cfg().trackStyle = b.dataset.style;
  saveData();
  render();
  haptic();
});

document.getElementById('startseg').addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.start === 'custom') {
    startCustomMode = true;
    syncStartUI();
    startCustom.focus();
    return;
  }
  startCustomMode = false;
  cfg().dayStart = +b.dataset.start;
  saveData();
  view.date = shiftDateOf(new Date());
  render();
  scrollToNow(true);
  renderSheet();
});

startCustom.addEventListener('change', function () {
  var t = timeVal(startCustom.value);
  if (t == null) { toast('时间格式不对'); return; }
  startCustomMode = false;
  cfg().dayStart = t;
  saveData();
  view.date = shiftDateOf(new Date());
  render();
  scrollToNow(true);
  renderSheet();
});

document.getElementById('themeseg').addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b) return;
  var t = b.getAttribute('data-th');
  if (t !== 'auto' && t !== 'dark' && t !== 'light') return;
  if (cfg().theme === t) return;
  cfg().theme = t;
  saveData();
  applyTheme();
  haptic();
});

shiftInput.addEventListener('input', function () {
  cfg().shiftName = shiftInput.value.trim();
  saveData();
  document.getElementById('sub-label').textContent =
    (cfg().shiftName || '常规日') + (isToday() ? ' · 现在 ' + fmt(nowMin()) : '');
});

document.getElementById('reset').addEventListener('click', function () {
  confirmBox('清空全部数据', '将删除所有日期的事项、小记、长文与全部设置，且不可恢复。', '全部清空', function () {
    data = defaultData();
    saveData();
    applyTheme();
    view.date = shiftDateOf(new Date());
    hideSheet();
    render();
    scrollToNow(false);
  }, settingsSheet);
});

addForm.addEventListener('submit', function (e) {
  e.preventDefault();
  var t = addInput.value.trim().slice(0, 40);
  if (!t) { addInput.focus(); return; }
  dayData(viewKey(), true).items.push({
    id: uid(),
    title: t,
    start: blockStartClock(view.block),
    duration: cfg().granularity,
    status: 'todo',
    note: '',
    createdAt: iso(),
    updatedAt: iso()
  });
  saveData();
  addInput.value = '';
  renderSheet();
  render();
  addInput.focus();
  haptic();
});

window.addEventListener('resize', function () { render(); });

/* ===== Toast ===== */
var toastEl = document.getElementById('toast');
var toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
}

/* ===== 5 步引导（P3.45：新增记录页与导入导出两步） ===== */
var onboardEl = document.getElementById('onboard');
var OB = [
  { t: '一天，一条微记',
    b: '曲线从这一天的起点铺开，每个节点是一段时间。点空白时段，就能加一件事。' },
  { t: '点圈打钩，一步完成',
    b: '点圆圈直接打钩；点事项右侧的「⋯」可以标为进行中、未完成、取消，还能改名和挪时段。' },
  { t: '没做完的，如实记下',
    b: '没做完就在「⋯」里标为未完成，旧日期的记录会完整保留，不会自动挪到第二天。想接着做，就在「⋯」里手动放入顺延池。' },
  { t: '想写就写，自动保存',
    b: '顶部滑条往右滑（或点底栏「记录」）进入记录页：上面写当天长文，下面速记一天的亮点与回顾。' },
  { t: '随时导出，换机不丢',
    b: '设置里可以把全部记录导出成文本，或备份成文件；换手机、换浏览器，导入就能恢复。' }
];
var obIdx = 0;
function obRender() {
  document.getElementById('ob-step').textContent = (obIdx + 1) + ' / ' + OB.length;
  document.getElementById('ob-title').textContent = OB[obIdx].t;
  document.getElementById('ob-body').textContent = OB[obIdx].b;
  var dots = document.getElementById('ob-dots').children;
  for (var i = 0; i < dots.length; i++) dots[i].className = i === obIdx ? 'on' : '';
  document.getElementById('ob-back').hidden = obIdx === 0;
  document.getElementById('ob-next').textContent = obIdx === OB.length - 1 ? '开始使用' : '下一步';
}
function showOnboarding() {
  if (!onboardEl.hidden) return;
  obIdx = 0;
  onboardEl.hidden = false;
  obRender();
  document.getElementById('ob-next').focus();
  navPush();
}
function closeOnboarding(remember) {
  var had = !onboardEl.hidden;
  onboardEl.hidden = true;
  if (remember && !data.settings.onboarded) {
    data.settings.onboarded = true;
    saveData();
  }
  if (had) navDrop();
}
document.getElementById('ob-next').addEventListener('click', function () {
  if (obIdx < OB.length - 1) { obIdx++; obRender(); return; }
  closeOnboarding(true);
  toast('开始记录你的第一天');
});
document.getElementById('ob-back').addEventListener('click', function () {
  if (obIdx > 0) { obIdx--; obRender(); }
});
document.getElementById('ob-skip').addEventListener('click', function () { closeOnboarding(true); });
document.getElementById('show-onboard').addEventListener('click', showOnboarding);

/* ===== 调试参数（?g=30&start=1200&demo=1 / demo=2） ===== */
function seedItems(key, rows) {
  var day = dayData(key, true);
  if (day.items.length) return;
  rows.forEach(function (r) {
    day.items.push({
      id: uid(),
      title: r[0],
      start: (((r[1] % 1440) + 1440) % 1440),
      duration: 30,
      status: r[2],
      note: '',
      createdAt: iso(),
      updatedAt: iso()
    });
  });
  saveData();
}
function seedDemo() {
  seedItems(todayKey(), [
    ['晨跑 5 公里', 450, 'missed'],
    ['吃早饭', 480, 'done'],
    ['写周报', 540, 'doing'],
    ['回复邮件', 630, 'todo'],
    ['整理桌面', 660, 'todo']
  ]);
}
/* 两天演示：昨天留两条未完成，并把它们直接预置进顺延池（不再自动搬运） */
function seedDemo2() {
  var base = shiftDateOf(new Date());
  var y = new Date(base);
  y.setDate(y.getDate() - 1);
  seedItems(ymd(y), [
    ['晨跑 5 公里', 450, 'missed'],
    ['写周报', 540, 'missed'],
    ['洗衣服', 630, 'done'],
    ['读 30 页书', 660, 'todo']
  ]);
  seedItems(todayKey(), [
    ['写周报（续）', 540, 'todo'],
    ['回复邮件', 480, 'doing']
  ]);
  [
    { id: 'pool_demo_1', title: '晨跑 5 公里' },
    { id: 'pool_demo_2', title: '写周报' }
  ].forEach(function (p) {
    var exists = data.pool.some(function (x) { return x.id === p.id; });
    if (!exists) data.pool.push({ id: p.id, title: p.title, fromDate: ymd(y), carriedTimes: 1 });
  });
  saveData();
}

var isDemo = false, forceOnboard = false;
(function devOverrides() {
  try {
    var q = new URLSearchParams(location.search);
    if (q.has('g') && ROW_H[+q.get('g')]) cfg().granularity = +q.get('g');
    if (q.has('start')) {
      var s = +q.get('start');
      if (s >= 0 && s < 1440) cfg().dayStart = s;
    }
    if (q.has('now')) {
      var n = +q.get('now');
      if (n >= 0 && n < 1440) fakeNow = n;
    }
    if (q.get('name')) cfg().shiftName = q.get('name').slice(0, 10);
    if (SHAPES[q.get('style')]) cfg().trackStyle = q.get('style');
    if (q.get('o') === 'h' || q.get('o') === 'v') cfg().orientation = q.get('o');
    if (q.get('onboard') === '1') forceOnboard = true;
    if (q.get('demo') === '1') { isDemo = true; seedDemo(); }
    else if (q.get('demo') === '2') { isDemo = true; seedDemo2(); }
  } catch (e) {}
})();

/* ===== 启动 ===== */
probeStorage();
applyTheme();          // 先按设置落主题，再渲染轨道
view.date = shiftDateOf(new Date());
render();
scrollToNow(false);   // 先同步定位一次，rAF 在后台标签/离屏 iframe 里可能被节流
requestAnimationFrame(function () { scrollToNow(false); });
if (loadNotice) setTimeout(function () { toast(loadNotice); }, 300);
/* 首访自动引导；?demo 会挡住截图，?onboard=1 可强制看 */
if (forceOnboard || (!data.settings.onboarded && !isDemo)) {
  setTimeout(showOnboarding, forceOnboard ? 400 : 700);
}
/* 30 秒重绘：紧跟"现在"线；切回前台立即重绘，不等计时器 */
setInterval(render, 30000);
document.addEventListener('visibilitychange', function () {
  if (!document.hidden) render();
});
/* 转屏/改窗宽后横向量宽会变，重算一次（防抖） */
var rzTimer = null;
window.addEventListener('resize', function () {
  clearTimeout(rzTimer);
  rzTimer = setTimeout(function () {
    render();
    scrollToNow(false);
  }, 120);
});

/* ===== PWA =====
 * Service Worker 只在 https / localhost 生效；用局域网 IP（http）打开时注册会失败，忽略即可。
 * 安装入口常驻：不依赖 beforeinstallprompt；拿不到 prompt 时给浏览器菜单引导，已装则显示「已安装」。
 */
var deferredInstall = null;
var installHint = document.getElementById('install-hint');

function isStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
}
function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}
function renderInstall() {
  if (isStandalone()) {
    installBtn.textContent = '已安装';
    installBtn.disabled = true;
    installHint.textContent = '已在桌面独立运行，数据和浏览器里是同一份。';
    return;
  }
  installBtn.textContent = '安装到桌面';
  installBtn.disabled = false;
  if (deferredInstall) {
    installHint.textContent = '点上面的按钮，确认后就会创建桌面图标，名称是「微记」。';
  } else if (isIOS()) {
    installHint.textContent = 'Safari 底部「分享」→「添加到主屏幕」，名称会自动用「微记」；旧图标要先删掉。';
  } else {
    installHint.textContent = 'Chrome 点右上角 ⋮ →「安装应用」；没有这一项时选「添加到主屏幕」。旧图标要先删掉再装。';
  }
}

window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredInstall = e;
  renderInstall();
});
window.addEventListener('appinstalled', function () {
  deferredInstall = null;
  renderInstall();
  toast('已安装到桌面');
});
installBtn.addEventListener('click', function () {
  if (isStandalone()) return;
  if (!deferredInstall) {
    renderInstall();
    toast(isIOS() ? '请用 Safari 分享 → 添加到主屏幕' : '请点浏览器右上角 ⋮ → 安装应用');
    return;
  }
  var p = deferredInstall;
  deferredInstall = null;
  p.prompt();
  if (p.userChoice) {
    p.userChoice.then(function () { renderInstall(); }, function () { renderInstall(); });
  } else {
    renderInstall();
  }
});
if (window.matchMedia) {
  var mqStandalone = window.matchMedia('(display-mode: standalone)');
  if (mqStandalone.addEventListener) mqStandalone.addEventListener('change', renderInstall);
  else if (mqStandalone.addListener) mqStandalone.addListener(renderInstall);
}
renderInstall();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
}

})();
