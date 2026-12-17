import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { LOCALES, getLocale, normalizeLocale, setLocale, t } from '../src/i18n';
import {
  cardFormatCtx,
  cardName,
  cardText,
  officialCardTemplate,
  potionDesc,
  powerDesc,
  relicDesc,
} from '../src/i18n/describe';
import { formatOfficial, selectPlural, stripMarkup } from '../src/i18n/smart';
import {
  OFFICIAL_CARDS,
  OFFICIAL_ENCOUNTERS,
  OFFICIAL_MONSTERS,
  OFFICIAL_POTIONS,
  OFFICIAL_POWERS,
  OFFICIAL_RELICS,
  officialGet,
} from '../src/i18n/official';
import { getCardDef } from '../src/game/registry';

const CARD_IDS = Object.keys(OFFICIAL_CARDS);

describe('SmartFormat-style interpreter', () => {
  it('fills variables, abs(), percentMore() and energy icons', () => {
    expect(formatOfficial('Deal {Damage:diff()} damage.', { Damage: 9 })).toBe('Deal 9 damage.');
    expect(formatOfficial('{Amount:cond:<0?Decreases|Increases} attack damage by {Amount:abs()}.', { Amount: -2 })).toBe(
      'Decreases attack damage by 2.',
    );
    expect(formatOfficial('{Amount:cond:<0?Decreases|Increases} attack damage by {Amount:abs()}.', { Amount: 3 })).toBe(
      'Increases attack damage by 3.',
    );
    expect(formatOfficial('Receive {DamageIncrease:percentMore()}% more damage.', { DamageIncrease: 0.5 })).toBe(
      'Receive 50% more damage.',
    );
    expect(formatOfficial('Gain {Energy:energyIcons()}.', { Energy: 2 })).toBe('Gain ⚡⚡.');
    expect(formatOfficial('costs 0 {energyPrefix:energyIcons(1)}.', { energyPrefix: 1 })).toBe('costs 0 ⚡.');
  });

  it('handles show / shorthand conditionals, nested braces and keywords', () => {
    expect(formatOfficial('{IfUpgraded:show:ALL cards|a card}', { IfUpgraded: true })).toBe('ALL cards');
    expect(formatOfficial('{IfUpgraded:show:ALL cards|a card}', { IfUpgraded: false })).toBe('a card');
    expect(formatOfficial('Deal damage.{InCombat: (Deals {Calc:diff()} damage)|}', { InCombat: false })).toBe('Deal damage.');
    expect(formatOfficial('Deal damage.{InCombat: (Deals {Calc:diff()} damage)|}', { InCombat: true, Calc: 12 })).toBe(
      'Deal damage. (Deals 12 damage)',
    );
    expect(
      formatOfficial('{Amount:cond:==1? next turn|>1? for the next {Amount} turns|}', { Amount: 3 }),
    ).toBe('for the next 3 turns');
    expect(
      formatOfficial('{ApplierName:cond:While {} is alive, your|{OwnerName} Attacks} deal less damage', {
        ApplierName: 'Gremlin',
        OwnerName: 'Player',
      }),
    ).toBe('While Gremlin is alive, your deal less damage');
    expect(
      formatOfficial('{ApplierName:cond:While {} is alive, your|{OwnerName} Attacks} deal less damage', {
        ApplierName: '',
        OwnerName: 'Player',
      }),
    ).toBe('Player Attacks deal less damage');
    expect(stripMarkup('Gain [gold]Block[/gold] and [blue]2[/blue] [purple]X[/purple].')).toBe('Gain Block and 2 X.');
  });

  it('picks plural forms per language', () => {
    // English: 1 vs n
    expect(selectPlural(1, 2, 'en')).toBe(0);
    expect(selectPlural(2, 2, 'en')).toBe(1);
    // Polish / Russian: one | few (2-4) | many
    expect(selectPlural(1, 3, 'pl')).toBe(0);
    expect(selectPlural(2, 3, 'pl')).toBe(1);
    expect(selectPlural(4, 3, 'pl')).toBe(1);
    expect(selectPlural(5, 3, 'pl')).toBe(2);
    expect(selectPlural(12, 3, 'ru')).toBe(2);
    expect(selectPlural(21, 3, 'ru')).toBe(0);
    expect(selectPlural(23, 3, 'ru')).toBe(1);
    expect(
      formatOfficial('Draw {Cards:diff()} {Cards:plural:card|cards}.', { Cards: 1 }),
    ).toBe('Draw 1 card.');
    expect(
      formatOfficial('Draw {Cards:diff()} {Cards:plural:card|cards}.', { Cards: 2 }),
    ).toBe('Draw 2 cards.');
    expect(
      formatOfficial('Your next {Amount:plural:Attack costs|{Amount} Attacks cost} 0 energy.', { Amount: 2 }),
    ).toBe('Your next 2 Attacks cost 0 energy.');
  });

  it('returns null for templates it cannot resolve', () => {
    expect(formatOfficial('Deal {Damage:diff()} damage.', {})).toBeNull();
    expect(formatOfficial('{Something:weird:abc}', { Something: 1 })).toBeNull();
  });
});

describe('official localization data', () => {
  it('ships 16 locales including Traditional Chinese and Indonesian', () => {
    expect(LOCALES.map((l) => l.code)).toEqual([
      'en', 'zh-CN', 'zh-TW', 'fr', 'it', 'de', 'es-ES', 'es-419', 'ja', 'ko', 'pl', 'pt-BR', 'ru', 'th', 'tr', 'id',
    ]);
    expect(normalizeLocale('zh-Hant')).toBe('zh-TW');
    expect(normalizeLocale('zh-TW')).toBe('zh-TW');
    expect(normalizeLocale('id')).toBe('id');
    expect(normalizeLocale('in')).toBe('id');
  });

  it('resolves every implemented card in every locale from official templates', () => {
    const failures: string[] = [];
    const orig = getLocale();
    try {
      for (const l of LOCALES) {
        setLocale(l.code);
        for (const id of CARD_IDS) {
          const def = getCardDef(id);
          // Keyword-only cards (curses/statuses like Ascender's Bane) have an official empty description.
          // Mad Science's v0.111.1 template contains an unfillable "???" placeholder in every
          // locale; its text comes from the local fx wording instead (see describe.ts).
          if (id === 'mad_science') continue;
          const raw = officialGet(l.code, `${OFFICIAL_CARDS[id]}.description`);
          if (raw === undefined) {
            failures.push(`${l.code} ${id}: no official template`);
            continue;
          }
          if (raw === '') continue;
          const tpl = officialCardTemplate(id);
          if (!tpl) {
            failures.push(`${l.code} ${id}: no official template`);
            continue;
          }
          for (const up of [false, true]) {
            const vals = { ...def.base };
            if (up && def.upgrade) def.upgrade(vals);
            const text = formatOfficial(tpl, cardFormatCtx({ defId: id, upgraded: up, vals }, null), {
              locale: l.code,
              newline: ' ',
            });
            if (text === null || text.length === 0 || /[{}]/.test(text)) {
              failures.push(`${l.code} ${id}${up ? '+' : ''}: ${tpl}`);
            }
          }
        }
      }
    } finally {
      setLocale(orig);
    }
    expect(failures).toEqual([]);
  });

  it('uses official names for cards, monsters, encounters, powers, relics and potions', () => {
    setLocale('zh-CN');
    expect(t('card.bash')).toBe('痛击');
    expect(cardName({ defId: 'strike_ironclad', upgraded: false })).toBe('打击');
    expect(cardName({ defId: 'bash', upgraded: true })).toBe('痛击+');
    expect(t('monster.shrinker_beetle')).toBe('缩小甲虫');
    expect(t('encounter.nibbits')).toBe('两只小啃兽');
    expect(t('power.vulnerable')).toBe('易伤');
    expect(t('relic.burning_blood')).toBe('燃烧之血');
    expect(t('potion.fire_potion')).toBe('火焰药水');
    expect(t('kw.Exhaust')).toBe('消耗');

    setLocale('zh-TW');
    expect(t('card.bash')).toBe('猛擊');
    expect(t('monster.nibbit')).toBe('啃咬獸');
    expect(t('card.strike_ironclad')).toBe('打擊');

    setLocale('ja');
    expect(t('card.bash')).toBe('強打');
    expect(t('power.vulnerable')).toBe('弱体');

    setLocale('de');
    expect(t('card.bash')).toBe('Schmettern');

    setLocale('id');
    expect(t('card.bash')).toBe('Remuk');
    expect(t('power.vulnerable')).toBe('Rentan');
    setLocale('en');
  });

  it('renders official card descriptions with live placeholder values', () => {
    setLocale('en');
    const pommel = getCardDef('pommel_strike');
    expect(cardText({ defId: 'pommel_strike', upgraded: false, vals: { ...pommel.base } }, { withKeywords: true })).toBe(
      'Deal 9 damage. Draw 1 card.',
    );
    const up = { ...pommel.base };
    pommel.upgrade!(up);
    expect(cardText({ defId: 'pommel_strike', upgraded: true, vals: up }, { withKeywords: true })).toBe(
      'Deal 10 damage. Draw 2 cards.',
    );
    expect(cardText({ defId: 'body_slam', upgraded: false, vals: {} }, { withKeywords: true })).toBe(
      'Deal damage equal to your Block.',
    );
    expect(cardText({ defId: 'true_grit', upgraded: true, vals: { block: 9 } }, { withKeywords: true })).toBe(
      'Gain 9 Block. Exhaust 1 card.',
    );
    expect(cardText({ defId: 'tremble', upgraded: false, vals: { vulnerable: 3 } }, { withKeywords: true })).toBe(
      'Apply 3 Vulnerable. Exhaust',
    );

    setLocale('zh-CN');
    expect(cardText({ defId: 'bash', upgraded: false, vals: { damage: 8, vulnerable: 2 } }, { withKeywords: true })).toBe(
      '造成8点伤害。 给予2层易伤。',
    );
    expect(
      cardText({ defId: 'armaments', upgraded: false, vals: { block: 5 } }, { withKeywords: true }),
    ).toBe('获得5点格挡。 升级你手牌中的一张牌。');
    expect(cardText({ defId: 'armaments', upgraded: true, vals: { block: 5 } }, { withKeywords: true })).toBe(
      '获得5点格挡。 升级你手牌中的所有牌。',
    );
    expect(cardText({ defId: 'pommel_strike', upgraded: true, vals: { damage: 10, cards: 2 } })).toBe(
      '造成10点伤害。 抽2张牌。',
    );

    setLocale('ru');
    expect(cardText({ defId: 'pommel_strike', upgraded: false, vals: { damage: 9, cards: 1 } })).toContain('карту');
    expect(cardText({ defId: 'pommel_strike', upgraded: true, vals: { damage: 10, cards: 2 } })).toContain('карты');

    setLocale('pl');
    expect(cardText({ defId: 'pommel_strike', upgraded: false, vals: { damage: 9, cards: 1 } })).toContain('kartę');
    expect(cardText({ defId: 'pommel_strike', upgraded: true, vals: { damage: 10, cards: 2 } })).toContain('karty');
    setLocale('en');
  });

  it('resolves power / relic / potion descriptions without left-over markup', () => {
    const orig = getLocale();
    try {
      for (const l of LOCALES) {
        setLocale(l.code);
        for (const p of Object.keys(OFFICIAL_POWERS)) {
          const text = powerDesc(p, 2);
          expect(text.length, `${l.code} power ${p}`).toBeGreaterThan(0);
          expect(/[{}[\]]/.test(text), `${l.code} power ${p}: ${text}`).toBe(false);
        }
        for (const r of Object.keys(OFFICIAL_RELICS)) {
          const text = relicDesc(r);
          expect(text.length, `${l.code} relic ${r}`).toBeGreaterThan(0);
          expect(/[{}[\]]/.test(text), `${l.code} relic ${r}: ${text}`).toBe(false);
        }
        for (const p of Object.keys(OFFICIAL_POTIONS)) {
          const text = potionDesc(p);
          expect(text.length, `${l.code} potion ${p}`).toBeGreaterThan(0);
          expect(/[{}]/.test(text), `${l.code} potion ${p}: ${text}`).toBe(false);
        }
        for (const m of Object.keys(OFFICIAL_MONSTERS)) {
          const name = t(`monster.${m}`);
          expect(name, `${l.code} monster ${m}`).not.toMatch(/^monster\./);
          expect(name, `${l.code} monster ${m}`).toBe(officialGet(l.code, `${OFFICIAL_MONSTERS[m]}.name`) ?? name);
        }
        for (const e of Object.keys(OFFICIAL_ENCOUNTERS)) {
          if (!OFFICIAL_ENCOUNTERS[e]) continue;
          expect(t(`encounter.${e}`), `${l.code} encounter ${e}`).toBe(
            officialGet(l.code, `${OFFICIAL_ENCOUNTERS[e]}.title`) ?? t(`encounter.${e}`),
          );
        }
      }
    } finally {
      setLocale(orig);
    }
    setLocale('en');
    expect(relicDesc('burning_blood')).toBe('At the end of combat, heal 6 HP.');
    expect(relicDesc('anchor')).toBe('Start each combat with 10 Block.');
    expect(potionDesc('fire_potion')).toBe('Deal 20 damage.');
    expect(potionDesc('swift_potion')).toBe('Draw 3 cards.');
    expect(potionDesc('energy_potion')).toBe('Gain ⚡⚡.');
    setLocale('zh-CN');
    expect(relicDesc('burning_blood')).toBe('在战斗结束时，回复6点生命。');
    expect(potionDesc('strength_potion')).toBe('获得2点力量。');
    setLocale('en');
  });
});
