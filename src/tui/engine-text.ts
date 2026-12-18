/**
 * Terminal-UI strings (English + Simplified Chinese) for the WASM-engine client.
 * Game text itself comes from the engine (`lang: "zh" | "en"`); this file only
 * covers the chrome we draw around it.
 */

export type Locale = 'zh' | 'en';

const DICT: Record<string, [zh: string, en: string] | string> = {
  'app.title': ['杀戮尖塔2 · 文字版', 'Slay the Spire 2 · Text Edition'],
  'boot.loading': ['正在加载引擎（WASM）…', 'Loading engine (WASM)…'],
  'boot.failed': ['引擎加载失败：{msg}', 'Engine failed to load: {msg}'],

  'setup.title': ['新的征程', 'New Run'],
  'setup.character': ['角色', 'Character'],
  'setup.seed': ['种子', 'Seed'],
  'setup.ascension': ['进阶', 'Ascension'],
  'setup.start': ['按 Enter 或输入 start 开始', 'Press Enter or type start to begin'],
  'setup.hint': ['切换角色：1-5 或 char <名字> · 改种子：seed <文本> · 进阶：asc <0-20> · 帮助：help', 'Character: 1-5 or char <name> · Seed: seed <text> · Ascension: asc <0-20> · Help: help'],
  'setup.started': ['冒险开始：{character} · 种子 {seed} · 进阶 {asc}', 'Run started: {character} · seed {seed} · asc {asc}'],
  'setup.backHome': ['返回主页面（输入 home 或点击这里）', 'Back to home (type home or click here)'],
  'setup.saveHint': ['检测到存档：{summary}。输入 home 可返回主页面继续；开始新的一局会覆盖该存档。', 'Saved run found: {summary}. Type home to return and continue; starting a new run overwrites it.'],

  'menu.title': ['主页面', 'Home'],
  'menu.welcome': ['欢迎回来！检测到未完成的冒险：', 'Welcome back! An unfinished run was found:'],
  'menu.saveTitle': ['存档进度', 'Saved run'],
  'menu.continue': ['继续之前的对局', 'Continue previous run'],
  'menu.newRun': ['新开一局', 'Start a new run'],
  'menu.hint': ['1 / Enter 继续 · 2 / new 新开一局 · lang zh|en 切换语言', '1 / Enter to continue · 2 / new for a new run · lang zh|en to switch language'],
  'menu.turnResetNote': ['当前在战斗中：继续将回到本回合开始（可重新出牌）。', 'You are in combat: continuing restarts the current turn.'],
  'menu.inCombatNote': ['当前在战斗中：继续将恢复战斗进度。', 'You are in combat: continuing resumes the fight.'],
  'save.summary': ['{character} · 第 {floor} 层 · ♥ {hp}/{maxHp} · 种子 {seed}{asc}', '{character} · Floor {floor} · ♥ {hp}/{maxHp} · seed {seed}{asc}'],

  'char.ironclad': ['铁甲战士', 'Ironclad'],
  'char.silent': ['静默猎手', 'Silent'],
  'char.defect': ['故障机器人', 'Defect'],
  'char.regent': ['储君', 'Regent'],
  'char.necro': ['亡灵契约师', 'Necrobinder'],

  'room.combat': ['战斗', 'Combat'],
  'room.map': ['地图', 'Map'],
  'room.reward': ['胜利！奖励', 'Victory! Rewards'],
  'room.event': ['事件', 'Event'],
  'room.rest': ['篝火', 'Rest Site'],
  'room.shop': ['商店', 'Merchant'],
  'room.cardSelect': ['选择卡牌', 'Choose Cards'],
  'room.bundle': ['选择卡包', 'Choose a Pack'],
  'room.rewards': ['宝箱', 'Chest'],
  'room.gameOver': ['游戏结束', 'Game Over'],
  'room.victory': ['胜利', 'Victory'],
  'room.pick': ['选牌', 'Pick'],
  'room.over': ['结局', 'Result'],
  'over.titleWin': ['胜利！', 'Victory!'],
  'over.titleLose': ['你倒下了……', 'You have fallen…'],
  'bundle.prompt': ['选择一包卡牌', 'Choose a pack'],
  'room.relicReward': ['遗物', 'Relic'],
  'room.bossRelic': ['首领遗物', 'Boss Relic'],

  'floor.label': ['第 {floor} 层 · {act}', 'Floor {floor} · {act}'],
  'combat.round': ['第 {round} 回合', 'Turn {round}'],
  'combat.enemies': ['敌人', 'Enemies'],
  'combat.intent': ['意图', 'Intent'],
  'combat.you': ['你', 'You'],
  'combat.piles': ['抽牌堆 {draw} · 弃牌堆 {discard} · 消耗堆 {exhaust}', 'Draw {draw} · Discard {discard} · Exhaust {exhaust}'],
  'combat.hand': ['手牌', 'Hand'],
  'combat.block': ['格挡', 'Block'],
  'combat.unplayable': ['不可用', 'unplayable'],
  'combat.cannotAfford': ['费用不足', 'not enough energy'],
  'combat.targetPrompt': ['选择目标：{targets}（输入 0 或 esc 取消）', 'Choose a target: {targets} (0 or esc to cancel)'],
  'combat.potionTargetPrompt': ['选择药水目标：{targets}（输入 0 或 esc 取消）', 'Choose a potion target: {targets} (0 or esc to cancel)'],
  'combat.hint': ['出牌：编号 · 结束回合：end · 药水：use N · 查看：deck / relics · help', 'Play: number · End turn: end · Potion: use N · View: deck / relics · help'],
  'combat.hintTarget': ['选择敌人目标编号 · 0 取消', 'Pick an enemy number · 0 to cancel'],
  'combat.relics': ['遗物', 'Relics'],
  'combat.orbs': ['充能球 {n}/{slots}', 'Orbs {n}/{slots}'],
  'combat.orbStats': ['被动{p}·激发{e}', 'passive {p} · evoke {e}'],
  'combat.orbEmpty': ['空', 'empty'],
  'combat.osty': ['奥斯提', 'Osty'],
  'combat.ostyDown': ['奥斯提（已倒下）', 'Osty (down)'],
  'combat.damageByTarget': ['（实际伤害：{list}）', ' (actual damage: {list})'],

  'map.choose': ['选择前进的道路', 'Choose your path'],
  'map.hint': ['输入编号选择路径 · deck / relics · help', 'Type a number to pick a path · deck / relics · help'],
  'map.legend': [
    '图例：⚔敌人 ☠精英 ♨篝火 $商店 ✦宝箱 ?未知 ◆先古 ♛首领 · 数字=可选 · [ ]=当前位置',
    'Legend: ⚔ enemy  ☠ elite  ♨ rest  $ shop  ✦ treasure  ? unknown  ◆ ancient  ♛ boss · number = option · [ ] = here',
  ],
  'map.flowHorizontal': ['楼层从左到右', 'floors left to right'],
  'map.orderHint': ['分栏阅读：从左到右，栏内自下而上', 'Panels: left to right, bottom to top'],
  'map.range': ['第{from}–{to}层', 'Floors {from}–{to}'],
  'map.rangeFromStart': ['起始–第{to}层', 'Start–Floor {to}'],
  'map.singleFloor': ['第{row}层', 'Floor {row}'],
  'map.bossSuffix': ['（含首领）', ' (boss)'],
  'map.noPath': ['（无路可走）', '(no path available)'],
  'map.unavailable': ['（地图暂不可用）', '(map not available yet)'],
  'reward.hint': ['输入编号选择卡牌{skip} · deck · help', 'Type a number to take a card{skip} · deck · help'],
  'reward.skipAllowed': [' · skip 跳过', ' · skip to skip'],
  'reward.subtitle': ['选择一张牌加入你的牌组', 'Choose a card to add to your deck'],
  'event.hint': ['输入编号选择选项 · deck / relics · help', 'Type a number to choose · deck / relics · help'],
  'rest.hint': ['输入编号选择 · deck / relics · help', 'Type a number to choose · deck / relics · help'],
  'shop.hint': ['buy N 购买 · remove 移除卡牌 · leave 离开 · help', 'buy N to purchase · remove to remove a card · leave · help'],
  'cardSelect.hint': ['输入编号选择卡牌{skip} · help', 'Type a number to pick a card{skip} · help'],
  'cardSelect.skip': [' · skip 跳过', ' · skip to skip'],
  'cardSelect.pickMany': ['需选 {min}-{max} 张', 'Pick {min}-{max} cards'],
  'pager.list': [
    '第 {page}/{pages} 页 · {from}-{to}/{total}',
    'Page {page}/{pages} · {from}-{to} of {total}',
  ],
  'pager.prev': ['‹ 上一页', '‹ Prev'],
  'pager.next': ['下一页 ›', 'Next ›'],
  'pager.pageOnly': ['第 {page}/{pages} 页', 'Page {page}/{pages}'],
  'pager.inline': [' · n/p/pgdn 翻页', ' · n/p/pgdn pages'],
  'btn.endTurn': ['结束回合', 'End Turn'],
  'btn.cancel': ['取消', 'Cancel'],
  'btn.skip': ['跳过', 'Skip'],
  'btn.newRun': ['新的一局', 'New Run'],
  'btn.continue': ['继续对局', 'Continue'],
  'btn.start': ['开始游戏', 'Start Run'],
  'btn.close': ['关闭', 'Close'],
  'bar.map': ['地图', 'Map'],
  'bar.deck': ['牌组', 'Deck'],
  'bar.relics': ['遗物', 'Relics'],
  'bar.log': ['记录', 'Log'],
  'bar.help': ['帮助', 'Help'],
  'bar.home': ['主页', 'Home'],
  'bar.input': ['输入', 'Type'],
  'bar.lang': ['中/EN', '中/EN'],
  'bundle.hint': ['输入编号选择卡包 · help', 'Type a number to choose a pack · help'],
  'gameOver.hint': ['Enter 或 new 开始新的一局 · deck · help', 'Enter or new for a new run · deck · help'],
  'generic.hint': ['输入编号选择 · help', 'Type a number to choose · help'],

  'ctx.upgrade': ['选择一张牌升级', 'Choose a card to upgrade'],
  'ctx.remove': ['选择一张牌移除', 'Choose a card to remove'],
  'ctx.transform': ['选择一张牌变化', 'Choose a card to transform'],
  'ctx.enchant': ['选择一张牌附魔', 'Choose a card to enchant'],
  'ctx.grant': ['选择要加入牌组的牌', 'Choose cards to add'],
  'ctx.discard_from_hand': ['选择手牌丢弃', 'Choose cards to discard'],
  'ctx.exhaust_from_hand': ['选择手牌消耗', 'Choose cards to exhaust'],
  'ctx.add_from_discard_to_hand': ['选择弃牌堆中的牌拿回手牌', 'Choose cards to return from discard'],
  'ctx.add_from_draw_to_hand': ['选择抽牌堆中的牌加入手牌', 'Choose cards from your draw pile'],
  'ctx.put_back': ['选择要放回的牌', 'Choose cards to put back'],
  'ctx.upgrade_in_hand': ['选择手牌中的牌升级', 'Choose a card in hand to upgrade'],

  'label.upgraded': ['已升级', 'upgraded'],
  'label.sold': ['已售出', 'sold'],
  'label.unaffordable': ['金币不足', 'too expensive'],
  'label.sale': ['特价', 'sale'],
  'label.locked': ['不可选', 'locked'],
  'label.cost': ['{n}费', '{n} energy'],
  'label.price': ['{n}金', '{n}g'],
  'shop.remove': ['移除一张牌：{n}金（输入 remove）', 'Card removal: {n}g (type remove)'],
  'shop.leave': ['离开商店：leave', 'Leave shop: leave'],
  'shop.gold': ['金币：{gold}', 'Gold: {gold}'],

  'rest.subtitle': ['在火边休整：恢复生命，或锻造升级一张牌。', 'Rest by the fire: heal up, or smith (upgrade) a card.'],
  'rest.hp': ['当前生命：{hp}/{max}', 'HP: {hp}/{max}'],
  'reward.goldLine': ['当前金币：{gold}', 'Gold: {gold}'],

  'over.deckTitle': ['牌组（{n} 张）', 'Deck ({n} cards)'],
  'over.relicsTitle': ['遗物（{n} 件）', 'Relics ({n})'],
  'over.potionsTitle': ['药水', 'Potions'],
  'over.helpTitle': ['帮助', 'Help'],
  'over.logTitle': ['行动记录', 'Action Log'],
  'over.mapTitle': ['地图', 'Map'],
  'over.page': ['第 {page}/{pages} 页 · 关闭', 'Page {page}/{pages} · close'],

  'log.title': ['行动记录', 'Action Log'],
  'log.empty': ['（暂无记录）', '(no entries yet)'],

  'msg.unknownCommand': ['未知命令：{cmd}（输入 help 查看帮助）', 'Unknown command: {cmd} (type help)'],
  'msg.outOfRange': ['编号超出范围', 'Number out of range'],
  'msg.disabled': ['该选项当前不可用', 'That option is not available'],
  'msg.noTarget': ['没有可选目标', 'No target available'],
  'msg.noMoreCards': ['这里没有可选的牌', 'Nothing to pick here'],
  'msg.cardUnavailable': ['这张牌现在无法打出', 'That card cannot be played now'],
  'msg.engineError': ['引擎拒绝：{msg}', 'Engine rejected: {msg}'],
  'msg.unknownChar': ['未知角色：{name}', 'Unknown character: {name}'],
  'msg.noPotion': ['没有这瓶药水', 'No such potion'],
  'msg.needTarget': ['需要选择一个目标', 'This needs a target'],
  'msg.pressEsc': ['输入编号选择目标，或 0 / esc 取消', 'Type a target number, or 0 / esc to cancel'],
  'msg.cancelled': ['已取消', 'Cancelled'],
  'msg.saved': ['已保存', 'Saved'],
  'msg.langChanged': ['界面语言：{lang}', 'Language: {lang}'],
  'msg.restored': ['已读取上次的进度', 'Resumed from your last run'],
  'msg.turnReset': ['已回到本回合开始，可重新出牌', 'Back to the start of this turn'],
  'msg.newRun': ['输入 new 开始新的一局', 'Type new to start a fresh run'],
  'msg.shopRemoval': ['选择一张牌移除', 'Choose a card to remove'],
  'msg.roomRevealGold': ['宝箱：+{gold} 金币', 'Chest: +{gold} gold'],
  'msg.roomRevealRelic': ['宝箱：+{gold} 金币，获得遗物「{relic}」', 'Chest: +{gold} gold, found {relic}'],
  'msg.roomRevealEmpty': ['宝箱：+{gold} 金币（空空如也）', 'Chest: +{gold} gold (nothing else inside)'],

  'intent.unknown': ['未知', 'Unknown'],

  'help.lines': [
    '通用命令',
    '  鼠标              点击卡牌 / 选项 / 敌人 / 按钮即可操作，悬停会变手型',
    '  help / ?          显示本帮助',
    '  deck / d          查看牌组',
    '  relics / r        查看遗物',
    '  log               查看行动记录（宽屏时右侧常驻）',
    '  map / m           随时查看当前幕的地图',
    '  home / menu       退回主页面（有存档时可继续或新开一局）',
    '  lang zh|en        切换界面与游戏语言',
    '  new / enter(结束) 开始新的一局',
    '  Esc               取消待选目标 / 关闭面板',
    '',
    '战斗',
    '  1-9 / 10          打出手牌（需要目标时再输入敌人编号）',
    '  end / e           结束回合',
    '  use N [目标]      使用第 N 瓶药水',
    '',
    '地图 / 事件 / 篝火 / 奖励',
    '  1-N               选择对应编号的选项或卡牌',
    '  skip              跳过（奖励或选牌界面可用时）',
    '',
    '商店',
    '  buy N             购买列表中第 N 项',
    '  remove            使用移除卡牌服务',
    '  leave             离开商店',
    '',
    '进度会自动保存到浏览器；刷新或回到主页面后可选择「继续之前的对局」。',
    '战斗中每个回合开始时都会记录回合存档：退出到主页面再继续，会回到本回合开始。',
  ].join('\n'),
};

export function ui(locale: Locale, key: string, params: Record<string, string | number> = {}): string {
  const pair = DICT[key];
  const raw = pair ? (Array.isArray(pair) ? pair[locale === 'en' ? 1 : 0] : pair) : key;
  return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

export interface CharacterChoice {
  /** Value sent to the engine (`live/start`). */
  id: string;
  /** UI string key. */
  labelKey: string;
}

export const CHARACTERS: CharacterChoice[] = [
  { id: 'Ironclad', labelKey: 'char.ironclad' },
  { id: 'Silent', labelKey: 'char.silent' },
  { id: 'Defect', labelKey: 'char.defect' },
  { id: 'Regent', labelKey: 'char.regent' },
  { id: 'Necrobinder', labelKey: 'char.necro' },
];

export const CHARACTER_ALIASES: Record<string, string> = {
  ironclad: 'Ironclad',
  warrior: 'Ironclad',
  silent: 'Silent',
  defect: 'Defect',
  regent: 'Regent',
  necrobinder: 'Necrobinder',
};

/** Map an engine character id/name to a short localized display name. */
export function characterLabel(locale: Locale, id: string): string {
  const found = CHARACTERS.find((c) => c.id.toLowerCase() === String(id).toLowerCase());
  return found ? ui(locale, found.labelKey) : String(id);
}

const CARD_TYPE_GLYPH: Record<string, string> = {
  Attack: '⚔',
  Skill: '✦',
  Power: '✧',
  Status: '◇',
  Curse: '☠',
};

const CARD_TYPE_FALLBACK: [zh: string, en: string] = ['卡牌', 'Card'];
const TYPE_NAMES: Record<string, [zh: string, en: string]> = {
  Attack: ['攻击', 'Attack'],
  Skill: ['技能', 'Skill'],
  Power: ['能力', 'Power'],
  Status: ['状态', 'Status'],
  Curse: ['诅咒', 'Curse'],
  Quest: ['任务', 'Quest'],
};

const RARITY_NAMES: Record<string, [zh: string, en: string]> = {
  Basic: ['基础', 'Basic'],
  Common: ['普通', 'Common'],
  Uncommon: ['罕见', 'Uncommon'],
  Rare: ['稀有', 'Rare'],
  Special: ['特殊', 'Special'],
  Curse: ['诅咒', 'Curse'],
  Status: ['状态', 'Status'],
  Event: ['事件', 'Event'],
  Quest: ['任务', 'Quest'],
};

export function cardGlyph(type: unknown): string {
  return CARD_TYPE_GLYPH[String(type)] ?? '•';
}

export function cardTypeName(card: Record<string, any>, locale: Locale): string {
  if (typeof card.type_name === 'string' && card.type_name) return card.type_name;
  const t = TYPE_NAMES[String(card.type)];
  if (t) return t[locale === 'en' ? 1 : 0];
  return CARD_TYPE_FALLBACK[locale === 'en' ? 1 : 0];
}

export function rarityName(card: Record<string, any>, locale: Locale): string {
  if (typeof card.rarity_name === 'string' && card.rarity_name) return card.rarity_name;
  const r = RARITY_NAMES[String(card.rarity)];
  return r ? r[locale === 'en' ? 1 : 0] : '';
}

export function cardCost(card: Record<string, any>): string {
  const v = card.cost;
  if (v === undefined || v === null || v === '') return '?';
  return String(v);
}

export function cardTitle(card: Record<string, any>): string {
  const name = card.name ?? card.id ?? '?';
  return card.upgraded ? `${name}+` : name;
}

/** Normalize an enchantment id/wire name (`GLAM`, `Glam`, `Royally Approved`, `SOULS_POWER`). */
export function normalizeEnchantmentId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/\.(title|description)$/i, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

const ENCHANTMENTS: Record<string, { name: [zh: string, en: string]; desc: [zh: string, en: string] }> = {
  ADROIT: { name: ['伶俐', 'Adroit'], desc: ['获得{block}点格挡。', 'Gain {block} Block.'] },
  CLONE: { name: ['克隆', 'Clone'], desc: ['这张牌能在休息处被复制。', 'This card can be duplicated at Rest Sites.'] },
  CORRUPTED: { name: ['腐化', 'Corrupted'], desc: ['造成的伤害增加50%，但会失去2生命。', 'Deal 50% more damage, but lose 2 HP.'] },
  DEPRECATED_ENCHANTMENT: {
    name: ['弃用', 'Deprecated'],
    desc: ['这个附魔已经从游戏中被移除。', 'This enchantment has been removed from the game.'],
  },
  GLAM: { name: ['华彩', 'Glam'], desc: ['这张牌每场战斗能够重放一次。', 'This card has Replay once per combat.'] },
  GOOPY: {
    name: ['黏糊', 'Goopy'],
    desc: [
      '这张牌获得消耗。当被打出时，这张牌的格挡值永久增加1点。',
      "This card gains Exhaust. When played, permanently increase this card's Block by 1.",
    ],
  },
  IMBUED: {
    name: ['注能', 'Imbued'],
    desc: ['这张牌在每场战斗开始时自动打出。', 'This card is played automatically at the start of each combat.'],
  },
  INKY: {
    name: ['墨影', 'Inky'],
    desc: ['这张牌造成{amount}层虚弱。', 'This card deals {damage} additional damage and applies {amount} Weak.'],
  },
  INSTINCT: { name: ['本能', 'Instinct'], desc: ['这张牌的攻击伤害翻倍。', "This card's attack damage is doubled."] },
  MOCK_FREE_ENCHANTMENT: { name: ['临时免费附魔', 'Mock Free Enchantment'], desc: ['', ''] },
  MOMENTUM: {
    name: ['动量', 'Momentum'],
    desc: [
      '在本场战斗中，每次打出就增加这张牌的攻击伤害{amount}点。',
      "Increase this card's attack damage by {amount} this combat when played.",
    ],
  },
  NIMBLE: {
    name: ['灵巧', 'Nimble'],
    desc: ['这张牌获得的格挡值增加{amount}点。', 'Increases Block gained from this card by {amount}.'],
  },
  PERFECT_FIT: {
    name: ['完美契合', 'Perfect Fit'],
    desc: [
      '每当这张牌要被洗入抽牌堆时，将其放在抽牌堆顶。',
      'Whenever this would be shuffled into your Draw Pile, place it on the top instead.',
    ],
  },
  ROYALLY_APPROVED: {
    name: ['王室认证', 'Royally Approved'],
    desc: ['这张牌拥有固有和保留。', 'This card has Innate and Retain.'],
  },
  SHARP: { name: ['锋利', 'Sharp'], desc: ['这张牌上的伤害值增加{amount}点。', 'Increases damage on this card by {amount}.'] },
  SLITHER: {
    name: ['蛇行', 'Slither'],
    desc: [
      '当你抽到这张牌时，使其耗能在0到3之间随机变化。',
      'When you draw this card, randomize its cost from 0 to 3.',
    ],
  },
  SLUMBERING_ESSENCE: {
    name: ['沉眠精华', 'Slumbering Essence'],
    desc: [
      '回合结束时，如果这张牌在你的手牌中，则将其耗能降低1点，直到其被打出。',
      'If this card is in your hand at the end of turn, reduce its cost by 1 until it is played.',
    ],
  },
  SOULS_POWER: { name: ['灵魂之力', "Soul's Power"], desc: ['这张牌失去消耗。', 'This card loses Exhaust.'] },
  SOWN: {
    name: ['播种', 'Sown'],
    desc: [
      '你在每场战斗中第一次打出这张牌时，获得{energy}。',
      'The first time you play this card each combat, gain {energy}.',
    ],
  },
  SPIRAL: { name: ['涡旋', 'Spiral'], desc: ['这张牌获得重放1。', 'This card gains Replay 1.'] },
  STEADY: { name: ['稳定', 'Steady'], desc: ['这张牌获得保留。', 'This card gains Retain.'] },
  SWIFT: {
    name: ['迅速', 'Swift'],
    desc: ['你第一次打出这张牌时，抽{amount}张牌。', 'The first time you play this card, draw {amount} {cardWord}.'],
  },
  TEZCATARAS_EMBER: {
    name: ['特兹卡塔拉的余烬', "Tezcatara's Ember"],
    desc: [
      '耗能为0，造成{damage}点额外伤害，且获得永恒。',
      'Costs 0, deals {damage} additional damage, and gains Eternal.',
    ],
  },
  VIGOROUS: {
    name: ['活力', 'Vigorous'],
    desc: [
      '第一次打出这张牌时，造成{amount}点额外伤害。',
      'The first time this card is played, it deals {amount} additional damage.',
    ],
  },
};

/** Localized enchantment name for a card (`华彩` / `Glam`), or ''. */
export function enchantmentName(card: Record<string, any> | null | undefined, locale: Locale): string {
  if (!card) return '';
  const id = normalizeEnchantmentId(card.enchantment);
  if (!id) return '';
  if (locale !== 'en' && typeof card.enchantment_name === 'string' && card.enchantment_name.trim()) {
    return card.enchantment_name.trim();
  }
  const entry = ENCHANTMENTS[id];
  if (entry) return entry.name[locale === 'en' ? 1 : 0];
  return prettyLocKey(id);
}

/** Localized, placeholder-resolved enchantment effect text for a card. */
export function enchantmentEffect(card: Record<string, any> | null | undefined, locale: Locale): string {
  if (!card) return '';
  const id = normalizeEnchantmentId(card.enchantment);
  const entry = id ? ENCHANTMENTS[id] : undefined;
  if (!entry) return '';
  const rawAmount = Number(card.enchantment_amount);
  const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.floor(rawAmount) : 1;
  const blockRaw = Number(card.block_preview ?? card.stats?.block);
  const block = Number.isFinite(blockRaw) && blockRaw > 0 ? blockRaw : amount;
  let damage = amount;
  const dp = card.damage_preview;
  if (dp && typeof dp === 'object') {
    const vals = [...new Set(Object.values(dp as Record<string, unknown>).map(Number).filter(Number.isFinite))];
    if (vals.length === 1) damage = vals[0]!;
  } else if (Number.isFinite(Number(card.stats?.damage)) && Number(card.stats?.damage) > 0) {
    damage = Number(card.stats.damage);
  }
  const en = locale === 'en';
  let text = entry.desc[en ? 1 : 0];
  if (!text) return '';
  text = text
    .replace(/\{energy\}/g, en ? `${amount} Energy` : `${amount}点能量`)
    .replace(/\{cardWord\}/g, amount === 1 ? 'card' : 'cards')
    .replace(/\{amount\}/g, String(amount))
    .replace(/\{block\}/g, String(block))
    .replace(/\{damage\}/g, String(damage))
    .replace(/\{[^}]*\}/g, '');
  return text.replace(/\s+/g, ' ').replace(/\s+([.,。，])/g, '$1').trim();
}

/** One-line enchantment note: `✦ 华彩：这张牌每场战斗能够重放一次。` (or ''). */
export function enchantmentNote(card: Record<string, any> | null | undefined, locale: Locale): string {
  const name = enchantmentName(card, locale);
  if (!name) return '';
  const eff = enchantmentEffect(card, locale);
  if (!eff) return `✦ ${name}`;
  return locale === 'en' ? `✦ ${name}: ${eff}` : `✦ ${name}：${eff}`;
}

const INTENT_NAMES: Record<string, [zh: string, en: string]> = {
  attack: ['攻击', 'Attack'],
  attackbuff: ['攻击并强化', 'Attack & Buff'],
  attackdebuff: ['攻击并削弱', 'Attack & Debuff'],
  attackdefend: ['攻击并防御', 'Attack & Defend'],
  defend: ['防御', 'Defend'],
  buff: ['强化', 'Buff'],
  debuff: ['削弱', 'Debuff'],
  strongdebuff: ['强力削弱', 'Strong Debuff'],
  status: ['状态', 'Status'],
  sleep: ['睡眠', 'Sleep'],
  stun: ['眩晕', 'Stun'],
  heal: ['治疗', 'Heal'],
  summon: ['召唤', 'Summon'],
  escape: ['逃跑', 'Escape'],
  unknown: ['未知', 'Unknown'],
};

export interface IntentLike {
  type?: string;
  damage?: number;
  hits?: number;
  display_name?: string;
  description?: string;
}

export function intentText(intent: IntentLike, locale: Locale): string {
  const rawType = String(intent.type ?? '').toLowerCase();
  const name = intent.display_name ?? INTENT_NAMES[rawType]?.[locale === 'en' ? 1 : 0] ?? intent.type ?? ui(locale, 'intent.unknown');
  const dmg = typeof intent.damage === 'number' ? intent.damage : undefined;
  if (dmg !== undefined) {
    const hits = typeof intent.hits === 'number' && intent.hits > 1 ? intent.hits : 1;
    return `${name} ${dmg}${hits > 1 ? `×${hits}` : ''}`;
  }
  return String(name);
}

export interface PowerLike {
  name?: string;
  display_name?: string;
  amount?: number;
  description?: string;
}

export function powerListText(powers: PowerLike[] | undefined, locale: Locale): string {
  if (!powers || powers.length === 0) return '';
  return powers
    .filter((p) => p && (p.amount === undefined || p.amount !== 0 || p.name))
    .map((p) => {
      const n = p.display_name ?? p.name ?? '';
      if (p.amount === undefined || p.amount === null || p.amount === 0) return n;
      return `${n} ${p.amount}`;
    })
    .join(' · ');
}

export function mapTypeName(type: string | null | undefined, locale: Locale): string {
  const t = String(type ?? '').toLowerCase();
  const names: Record<string, [zh: string, en: string]> = {
    monster: ['敌人', 'Enemy'],
    elite: ['精英', 'Elite'],
    boss: ['首领', 'Boss'],
    restsit: ['休息处', 'Rest Site'],
    restsite: ['休息处', 'Rest Site'],
    shop: ['商店', 'Shop'],
    merchant: ['商店', 'Merchant'],
    treasure: ['宝箱', 'Treasure'],
    event: ['事件', 'Event'],
    ancient: ['先古', 'Ancient'],
    unknown: ['未知', 'Unknown'],
  };
  const pair = names[t];
  return pair ? pair[locale === 'en' ? 1 : 0] : String(type ?? '');
}

/** Turn an unresolved loc key (`FOO_BAR.title`) into something readable. */
export function prettyLocKey(raw: string): string {
  const cleaned = raw.replace(/\.(title|description)$/i, '').replace(/_/g, ' ');
  return cleaned.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** True when a title still looks like an engine loc key we should prettify. */
export function looksLikeLocKey(s: string): boolean {
  return /^[A-Z0-9_]+\.(title|description)$/.test(s) || /^[A-Z][A-Z0-9_]{2,}$/.test(s);
}
