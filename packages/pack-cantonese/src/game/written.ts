/**
 * Spoken Cantonese words and the standard written Chinese for them. People who subtitle
 * Cantonese slip into the written form all the time, since it is what they learned to write at
 * school, so this is the commonest mistake when editing subtitles people have made.
 *
 * The list was written for this pack. Each entry is a spoken form, then the written forms it
 * may turn into. Entries match whole words, so 係 in 關係 is left alone; longer words that hold
 * a common one (冇人) are listed too. Forms that need the words around them come last.
 */

/** Each spoken form with its written ones, separated by spaces, one entry a line. */
const list = (text: string): [string, string][] =>
  text
    .trim()
    .split("\n")
    .flatMap((line) => {
      const [spoken, ...written] = line.trim().split(/\s+/);
      return written.map((form): [string, string] => [spoken!, form]);
    });

export const WRITTEN: [string, string][] = list(`
  一齊 一起
  有啲 有點 有些
  冇 無 沒有
  冇人 沒有人 沒人
  冇事 沒事
  冇錯 沒錯
  冇問題 沒問題
  冇用 沒用
  冇嘢 沒事
  有冇 有沒有
  未 沒有
  係 是
  係咪 是不是
  唔係 不是
  唔 不
  唔同 不同
  唔好 不要 別
  唔使 不用
  唔得 不行
  唔會 不會
  唔可以 不可以
  唔知 不知道
  唔該 謝謝 麻煩
  唔該晒 謝謝
  唔錯 不錯
  唔緊要 沒關係
  唔好意思 不好意思
  唔記得 忘記
  對唔住 對不起
  嘅 的
  嘅嘢 的東西
  咗 了
  喺 在
  喺度 在這裏
  佢 他
  佢哋 他們
  我哋 我們
  你哋 你們
  人哋 別人 人家
  邊個 誰
  嘢 東西
  乜嘢 什麼
  乜 什麼
  咩 什麼
  咩事 什麼事
  做乜 幹嘛
  做咩 幹嘛
  點解 為什麼
  點樣 怎樣 怎麼樣
  點算 怎麼辦
  點知 誰知
  點會 怎會 怎麼會
  邊度 哪裏
  幾多 多少
  幾時 什麼時候
  呢個 這個
  呢度 這裏
  呢啲 這些
  呢次 這次
  今次 這次
  呢種 這種
  呢樣 這樣
  嗰個 那個
  嗰度 那裏
  嗰啲 那些
  嗰次 那次
  嗰陣 那時候
  嗰陣時 那時候
  噉樣 這樣
  係噉 是這樣
  咁多 這麼多
  咁樣 這樣
  咁大 這麼大
  咁好 這麼好
  而家 現在
  今日 今天
  聽日 明天
  尋日 昨天
  噚日 昨天
  前日 前天
  後日 後天
  朝早 早上
  晏晝 中午 下午
  夜晚 晚上
  頭先 剛才
  啱啱 剛剛
  即刻 立刻 馬上
  一陣 一會兒
  一陣間 一會兒
  成日 整天 經常
  第日 改天
  等陣 等一下
  好似 好像
  好多 很多
  好耐 很久
  好啲 好一點
  快啲 快點
  早啲 早點
  幾好 不錯
  真係 真的
  梗係 當然
  睇 看
  睇下 看看
  睇到 看到
  睇嚟 看來
  睇書 看書
  食 吃
  食飯 吃飯
  飲 喝
  講 說
  話 說
  傾偈 聊天
  瞓 睡
  瞓覺 睡覺
  返 回
  返嚟 回來
  返去 回去
  返學 上學
  返工 上班
  放工 下班
  嚟 來
  過嚟 過來
  出嚟 出來
  入嚟 進來
  入去 進去
  落嚟 下來
  落去 下去
  上嚟 上來
  起身 起床
  畀 給
  俾 給
  攞 拿
  揾 找
  搵 找
  揾到 找到
  諗 想
  諗住 打算
  鍾意 喜歡
  鐘意 喜歡
  識 會
  知 知道
  知唔知 知不知道
  得唔得 行不行
  好唔好 好不好
  係唔係 是不是
  搞掂 搞定
  幫手 幫忙
  整 弄
  執 收拾
  閂 關
  掉 丟
  擺 放
  呃 騙
  鬧 罵
  打交 打架
  慳 省
  驚 怕
  嬲 生氣
  攰 累
  靚 漂亮
  叻 厲害
  犀利 厲害
  得意 可愛
  細 小
  細個 小時候
  大個 長大
  凍 冷
  啱 對
  平 便宜
  肚餓 肚子餓
  同 和
  同埋 和
  定係 還是
  但係 但是
  即係 就是
  淨係 只是 只有
  只係 只是
  仲 還
  仲有 還有
  仲係 還是
  都 也
  都係 也是
  就係 就是
  又係 又是
  屋企 家 家裏
  老豆 爸爸
  老母 媽媽
  男仔 男孩
  女仔 女孩
  細路 小孩
  細佬 弟弟
  家姐 姐姐
  大佬 哥哥
  衫 衣服
  遮 雨傘
  單車 自行車
  巴士 公車
  的士 計程車
  雪櫃 冰箱
  電單車 摩托車
  早晨 早安
  早唞 晚安
`);

/**
 * Characters only spoken Cantonese uses, which mean the same inside a longer word: 冇錢 is 無錢,
 * and 過嚟 is 過來. A longer word with an entry of its own above goes by that one.
 */
export const INSIDE: [string, string][] = [
  ["冇", "無"],
  ["冇", "沒有"],
  ["唔", "不"],
  ["嚟", "來"],
  ["嘅", "的"],
  ["咗", "了"],
  ["喺", "在"],
  ["睇", "看"],
  ["瞓", "睡"],
  ["攞", "拿"],
];

/** 噉 opens a sentence as 那 does; inside one it is 這樣. */
export const OPENERS: [string, string][] = [["噉", "那"]];
export const MANNER: [string, string][] = [["噉", "這樣"]];

/** Measures of time, after a number: 三個鐘 is 三小時. */
export const HOURS: [string, string][] = [
  ["個鐘", "小時"],
  ["個鐘頭", "小時"],
];
