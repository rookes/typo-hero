/**
 * Pairs of characters that a person who reads Cantonese subtitles has judged, each either way round.
 * No measure of shape tells these apart: 貴 and 買 are mixed up, 負 and 買 are not, though both pairs
 * share 貝. So a judgement here decides, and the measures decide the rest.
 */
const pairs = (text: string) => text.trim().split(/\s+/);

export const JUDGED = {
  /** Easily taken for each other. */
  alike: pairs(`
    差着 看着 貴買 析拆 決快 爪瓜 季李 熟熱 夾來 午牛 矢失 貝具 幸辛 貨資 惑感 抵低
    拍伯 怕伯 抄炒 衷衰 梅海 永水 右石 羞差 徵微 爭淨 製裝 恕怒 怒恐 武式 被破 朋明
    朝期 拿掌 誰推 抱跑 獲護 紛粉 義美 背肯 肥把 偷倫 祖相 冇有 提捉 修條 精情 孝考
    狗夠 脈派 賞員 罪菲 拉位 梗便 是星 特時 碓確 責員 震雲 牲性 貨負 取敢 虎處 電雪
    雲電 志忘 撞鐘 賽寶 畫盡 算真 露靈 郁都 造追 擺攞 露霸 葉藥 選邊 敢散 敢敗 鬥門
    書盡 桃跳 恨眼 限跟 規現 粒拉 胎怡 硬梗 規親 狸理 狼根 待特 己已 圓圖 鎖鎮 大太
    成或 將漿 做故 搶倉 界畀 離雞 人入 買賣 鍾鐘 鳥烏 土士 貢質 員買 孤狐
  `),
  /** Well-known mix-ups, though they share only a radical. Nobody was asked about these. */
  wellKnown: pairs("貧貪 素索 綠緣 眼眠 直真"),
  /** Alike enough for a beginner's check, but never for a subtle one. */
  somewhat: pairs(`
    且目 刀力 田由 申由 吹次 活話 寺等 答合 角魚 冒目 首直 貝買 圖回 直自 講話 門關
    關問 眼根 男果 是定 果畀 着直 吧肥 葉棄 造進 讀請 園國 圖團 主生 貴寶 百目 讀謂
    常當 遲運 讀講 置買 圖國 普善 遲邊 速連 搶擔 速通 性住 臭棄 量童
  `),
  /** Not alike, or not in a way that anyone would mix up. */
  unlike: pairs(`
    唔嘈 夫天 找我 囚困 于千 也乜 閉開 鐵錢 幼幻 丸九 堅緊 鋼銀 孩該 具其 共其 各名 舍合
    杏香 達遠 迷送 喜善 某果 菜葉 兇鬼 許計 皮度 唯雖 爬把 給結 罪羅 且巨 任仔 件仲
    棄集 球珠 味妹 容客 習留 總絕 說設 閒闆 闆間 費實 買實 買真 闆開 負買 章草 質費
    賞負 閂聞 冒自 章竟 請話 買直 目直 肯有 買自 男畀 貴負 貪負 貝臭 閉聞 費員 冒員
    費負 貨費 組紀 貪員 震雷 置畫 實真 車事 置賣 遇通 吔地 這造 貴肯 寶買 這追 置責
    裏事 遇邊 軍事 土上 芙笑 黃貴 圍國 巴己 黃員 臭真 英芙 百巨 黃責 目巨 議講 雷置
    黃賣 通過 寶真 面而 寶直 雷重 價備 價傳 嘩嗱 議護 唱喂 靈重 業集 掌擊 寶齊 資寶
    遲連 還運 十卡 議請 退過 還道 證護 曾善 斬新 畫靈 何阿 殊妹 正王 幸執 靈晝 事寧
    邊遭 養疊
  `),
};
