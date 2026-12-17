import { describe, expect, it } from 'vitest';
import '../src/game/content';
import { VP, cardHasTag, makeCard, type CardInst, type Combat } from '../src/game/combat';
import { RunState } from '../src/game/run';
import { allCards, getCardDef } from '../src/game/registry';
import { IRONCLAD_CARD_POOL, MULTIPLAYER_CARD_IDS } from '../src/game/content/cards';
import { OFFICIAL_CARDS } from '../src/i18n/official';
import { cardText, cardName } from '../src/i18n/describe';
import { setLocale } from '../src/i18n';

function firstCombat(seed = 'IRON1', asc = 0): { run: RunState; combat: Combat } {
  const run = RunState.newRun({ seed, ascension: asc, characterId: 'ironclad' });
  run.room = null;
  const room = run.enter(run.selectable()[0]!.id);
  if (room.type !== 'combat') throw new Error('expected combat room');
  return { run, combat: room.combat };
}

async function setup(seed = 'IRON1'): Promise<{ run: RunState; c: Combat; enemy: any }> {
  const { run, combat } = firstCombat(seed);
  await combat.start();
  const enemy = combat.hittableEnemies()[0]!;
  enemy.powers = [];
  enemy.block = 0;
  enemy.hp = 500;
  enemy.maxHp = 500;
  combat.playerCreature.powers = [];
  combat.playerCreature.hp = 80;
  combat.playerCreature.maxHp = 80;
  combat.playerCreature.block = 0;
  combat.drawPile = [];
  combat.discardPile = [];
  combat.exhaustPile = [];
  combat.hand = [];
  combat.energy = 10;
  return { run, c: combat, enemy };
}

function put(c: Combat, defId: string, upgraded = false): CardInst {
  const card = makeCard(defId, upgraded);
  card.pile = 'hand';
  card.uid = Math.floor(Math.random() * 1e9);
  c.hand.push(card);
  return card;
}

describe('Ironclad full card pool', () => {
  it('ships the complete single-player pool and all official cards resolve', () => {
    expect(IRONCLAD_CARD_POOL.length).toBe(85);
    expect(new Set(IRONCLAD_CARD_POOL).size).toBe(85);
    for (const id of IRONCLAD_CARD_POOL) {
      const def = getCardDef(id);
      expect(def.multiplayerOnly, id).toBeFalsy();
      expect(def.rarity === 'Status' || def.rarity === 'Curse', id).toBe(false);
    }
    for (const mp of MULTIPLAYER_CARD_IDS) {
      expect(getCardDef(mp).multiplayerOnly, mp).toBe(true);
      expect(IRONCLAD_CARD_POOL.includes(mp), mp).toBe(false);
    }
    // Every mapped official card exists in the registry (plus curse/status/token cards).
    for (const id of Object.keys(OFFICIAL_CARDS)) {
      expect(() => getCardDef(id), id).not.toThrow();
    }
    // No extra non-official cards leaked in.
    const known = new Set([...Object.keys(OFFICIAL_CARDS)]);
    // Cards only present in newer builds than the extracted v0.111.1 localization tables.
    known.add('divine_shot');
    known.add('dingy_dagger');
    known.add('mighty_weapon');
    known.add('mighty_shield');
    for (const def of allCards()) {
      if (def.id === 'strike_ironclad') continue;
      if (def.rarity === 'Basic') continue;
      // Event-rarity cards granted by map-point events live outside the Ironclad pool.
      if (def.rarity === 'Event' || def.rarity === 'Quest' || def.rarity === 'Curse' || def.rarity === 'Status' || def.rarity === 'Special') continue;
      expect(known.has(def.id), def.id).toBe(true);
    }
  });

  it('tags new cards correctly (Strike tag, Innate upgrade, Exhaust removal)', () => {
    const ashen = makeCard('ashen_strike');
    expect(cardHasTag(ashen, 'Strike')).toBe(true);
    expect(cardHasTag(makeCard('setup_strike'), 'Strike')).toBe(true);
    // Aggression / Juggling gain Innate only when upgraded.
    const r1 = makeCard('aggression');
    expect(r1.pile).toBe('none');
    const aggPlus = makeCard('aggression', true);
    expect(getCardDef('aggression').upgradeAddKeywords).toEqual(['Innate']);
    const def = makeCard('demonic_shield');
    expect(def.cost).toBe(0);
    void aggPlus;
  });

  it('renders new card names and descriptions in zh-CN from official text', () => {
    const orig = 'en';
    try {
      setLocale('zh-CN');
      expect(cardName({ defId: 'expect_a_fight', upgraded: false })).toBe('跃跃欲试');
      expect(cardName({ defId: 'break', upgraded: false })).toBeTruthy();
      const v = { ...getCardDef('expect_a_fight').base };
      const txt = cardText({ defId: 'expect_a_fight', upgraded: false, vals: v }, { withKeywords: true });
      expect(txt).toContain('15');
      expect(txt).toContain('5');
      const up = { ...getCardDef('expect_a_fight').base };
      getCardDef('expect_a_fight').upgrade!(up);
      const txtUp = cardText({ defId: 'expect_a_fight', upgraded: true, vals: up }, { withKeywords: true });
      expect(txtUp).toContain('16');
      expect(txtUp).toContain('8');
      setLocale('en');
      const c = makeCard('brand');
      expect(cardText({ defId: 'brand', upgraded: false, vals: c.vals }, { withKeywords: true })).toBe(
        'Lose 1 HP. Exhaust 1 card. Gain 1 Strength.',
      );
      const ag = makeCard('aggression', true);
      expect(cardText(ag as any, { withKeywords: true })).toContain('Innate');
      const dsPlus = makeCard('demonic_shield', true);
      expect(cardText(dsPlus as any, { withKeywords: true })).not.toContain('Exhaust');
    } finally {
      setLocale(orig);
    }
  });
});

describe('Ironclad new card effects', () => {
  it('Expect a Fight gains Block plus per-Strength bonus (v0.111.1)', async () => {
    const { c } = await setup();
    await c.applyPower(c.playerCreature, 'strength', 3, c.playerCreature, null);
    const card = put(c, 'expect_a_fight');
    c.energy = 3;
    expect(await c.playCard(card, null)).toBe(true);
    expect(c.playerCreature.block).toBe(15 + 5 * 3);
    // Upgraded: 16 + 8 per Strength
    const { c: c2 } = await setup('IRON2');
    await c2.applyPower(c2.playerCreature, 'strength', 3, c2.playerCreature, null);
    const up = put(c2, 'expect_a_fight', true);
    c2.energy = 3;
    expect(await c2.playCard(up, null)).toBe(true);
    expect(c2.playerCreature.block).toBe(16 + 8 * 3);
  });

  it('Ashen Strike scales with the Exhaust Pile and Bully scales with Vulnerable', async () => {
    const { c, enemy } = await setup();
    for (let i = 0; i < 2; i++) {
      const x = makeCard('defend_ironclad');
      x.pile = 'exhaust';
      c.exhaustPile.push(x);
    }
    const ashen = put(c, 'ashen_strike');
    expect(await c.playCard(ashen, enemy)).toBe(true);
    expect(enemy.hp).toBe(500 - (6 + 3 * 2));

    const { c: c2, enemy: e2 } = await setup('IRON3');
    await c2.applyPower(e2, 'vulnerable', 2, c2.playerCreature, null);
    const bully = put(c2, 'bully');
    expect(await c2.playCard(bully, e2)).toBe(true);
    // (4 + 2*2 stacks) * 1.5 vulnerable = 12
    expect(e2.hp).toBe(500 - 12);
  });

  it('Rampage increases its own damage after each play', async () => {
    const { c, enemy } = await setup();
    const rampage = put(c, 'rampage');
    expect(await c.playCard(rampage, enemy)).toBe(true);
    expect(enemy.hp).toBe(500 - 10);
    expect(rampage.vals.damage).toBe(15);
    // return it to hand from the discard pile and play again
    c.discardPile.splice(c.discardPile.indexOf(rampage), 1);
    rampage.pile = 'hand';
    c.hand.push(rampage);
    expect(await c.playCard(rampage, enemy)).toBe(true);
    expect(enemy.hp).toBe(500 - 10 - 15);
  });

  it('Howl from Beyond replays itself from the Exhaust Pile at end of turn', async () => {
    const { c, enemy } = await setup();
    const howl = makeCard('howl_from_beyond');
    howl.pile = 'exhaust';
    c.exhaustPile.push(howl);
    await c.endTurn();
    expect(enemy.hp).toBeLessThan(500);
    expect(howl.pile).not.toBe('exhaust');
  });

  it('Corruption makes Skills cost 0 and Exhaust them; Drum of Battle grants Energy when Exhausted', async () => {
    const { c } = await setup();
    const corr = put(c, 'corruption');
    c.energy = 3;
    expect(await c.playCard(corr, null)).toBe(true);
    const defend = put(c, 'defend_ironclad');
    const strike = put(c, 'strike_ironclad');
    c.energy = 1;
    expect(c.effectiveCost(defend)).toBe(0);
    expect(c.effectiveCost(strike)).toBe(1);
    expect(await c.playCard(defend, null)).toBe(true);
    expect(defend.pile).toBe('exhaust');
    expect(c.energy).toBe(1);
    expect(await c.playCard(strike, c.hittableEnemies()[0])).toBe(true);
    expect(strike.pile).toBe('discard');

    const drum = makeCard('drum_of_battle');
    drum.pile = 'hand';
    c.hand.push(drum);
    c.energy = 0;
    await c.exhaustCard(drum, false);
    expect(c.energy).toBe(2);
  });

  it('Unmovable doubles the first card Block gain each turn only', async () => {
    const { c } = await setup();
    await c.applyPower(c.playerCreature, 'unmovable', 1, c.playerCreature, null);
    const d1 = put(c, 'defend_ironclad');
    const d2 = put(c, 'defend_ironclad');
    expect(await c.playCard(d1, null)).toBe(true);
    expect(c.playerCreature.block).toBe(10);
    expect(await c.playCard(d2, null)).toBe(true);
    expect(c.playerCreature.block).toBe(15);
  });

  it('Vicious draws when applying Vulnerable', async () => {
    const { c, enemy } = await setup();
    const vicious = put(c, 'vicious');
    expect(await c.playCard(vicious, null)).toBe(true);
    expect(c.hand.length).toBe(0);
    const drawn = makeCard('defend_ironclad');
    drawn.pile = 'draw';
    c.drawPile.push(drawn);
    const bash = put(c, 'bash');
    expect(await c.playCard(bash, enemy)).toBe(true);
    expect(c.hand.map((x) => x.defId)).toContain('defend_ironclad');
  });

  it('Dominate gains Strength from the enemy Vulnerable; Dismantle hits twice vs Vulnerable', async () => {
    const { c, enemy } = await setup();
    const dom = put(c, 'dominate');
    expect(await c.playCard(dom, enemy)).toBe(true);
    expect(c.playerCreature.powerAmount('strength')).toBe(1);
    // Dismantle vs Vulnerable enemy: 2 hits of 8 base (strength +1 => 9 each) x1.5 vulnerable
    const dis = put(c, 'dismantle');
    expect(await c.playCard(dis, enemy)).toBe(true);
    // (8+1)*1.5 = 13.5 -> 13 per hit, twice = 26
    expect(enemy.hp).toBe(500 - 26);
  });

  it('Spite and Tear Asunder react to HP lost this turn / this combat', async () => {
    const { c, enemy } = await setup();
    const spite = put(c, 'spite');
    expect(await c.playCard(spite, enemy)).toBe(true);
    expect(enemy.hp).toBe(500 - 5);

    const { c: c2, enemy: e2 } = await setup('IRON4');
    const bl = put(c2, 'bloodletting');
    expect(await c2.playCard(bl, null)).toBe(true);
    expect(c2.playerCreature.hp).toBe(77);
    const spite2 = put(c2, 'spite');
    expect(await c2.playCard(spite2, e2)).toBe(true);
    expect(e2.hp).toBe(500 - 10);
    const tear = put(c2, 'tear_asunder');
    expect(await c2.playCard(tear, e2)).toBe(true);
    expect(e2.hp).toBe(500 - 10 - 10); // 2 hits of 5
  });

  it('Second Wind exhausts non-Attacks for Block; Stoke replaces the hand', async () => {
    const { c } = await setup();
    put(c, 'strike_ironclad');
    put(c, 'defend_ironclad');
    const sw = put(c, 'second_wind');
    expect(await c.playCard(sw, null)).toBe(true);
    expect(c.playerCreature.block).toBe(5);
    expect(c.hand.map((x) => x.defId)).toEqual(['strike_ironclad']);
    expect(c.exhaustPile.length).toBe(1);

    const { c: c2 } = await setup('IRON5');
    put(c2, 'defend_ironclad');
    put(c2, 'strike_ironclad');
    const stoke = put(c2, 'stoke');
    expect(await c2.playCard(stoke, null)).toBe(true);
    expect(c2.hand.length).toBe(2);
    expect(c2.exhaustPile.length).toBe(2);
  });

  it('Primal Force transforms Attacks in hand into Giant Rocks', async () => {
    const { c } = await setup();
    const strike = put(c, 'strike_ironclad');
    const defend = put(c, 'defend_ironclad');
    const pf = put(c, 'primal_force');
    expect(await c.playCard(pf, null)).toBe(true);
    expect(strike.defId).toBe('giant_rock');
    expect(strike.vals.damage).toBe(20);
    expect(defend.defId).toBe('defend_ironclad');
  });

  it('Stomp and Midnight reduce their cost dynamically', async () => {
    const { c, enemy } = await setup();
    const stomp = put(c, 'stomp');
    c.energy = 10;
    expect(c.effectiveCost(stomp)).toBe(3);
    const strike = put(c, 'strike_ironclad');
    expect(await c.playCard(strike, enemy)).toBe(true);
    expect(c.effectiveCost(stomp)).toBe(2);

    const midnight = makeCard('midnight');
    midnight.pile = 'hand';
    c.hand.push(midnight);
    c.cardsExhaustedThisCombat = 4;
    expect(c.effectiveCost(midnight)).toBe(8);
  });

  it('Juggling copies the third Attack played each turn; One-Two Punch replays an Attack', async () => {
    const { c, enemy } = await setup();
    const jug = put(c, 'juggling');
    expect(await c.playCard(jug, null)).toBe(true);
    for (let i = 0; i < 3; i++) {
      const s = put(c, 'strike_ironclad');
      expect(await c.playCard(s, enemy)).toBe(true);
    }
    expect(c.hand.filter((x) => x.defId === 'strike_ironclad').length).toBe(1);

    const { c: c2, enemy: e2 } = await setup('IRON6');
    const otp = put(c2, 'one_two_punch');
    expect(await c2.playCard(otp, null)).toBe(true);
    const s2 = put(c2, 'strike_ironclad');
    expect(await c2.playCard(s2, e2)).toBe(true);
    expect(e2.hp).toBe(500 - 12);
  });

  it('Brand, Infernal Blade, Evil Eye and Forgotten Ritual behaviour', async () => {
    const { c } = await setup();
    const spare = put(c, 'defend_ironclad');
    const brand = put(c, 'brand');
    expect(await c.playCard(brand, null)).toBe(true);
    expect(c.playerCreature.hp).toBe(79);
    expect(c.playerCreature.powerAmount('strength')).toBe(1);
    expect(c.exhaustPile.length).toBe(1);
    void spare;

    const { c: c2 } = await setup('IRON7');
    const ib = put(c2, 'infernal_blade');
    expect(await c2.playCard(ib, null)).toBe(true);
    expect(c2.hand.length).toBe(1);
    expect(c2.hand[0]!.pile).toBe('hand');
    expect(c2.effectiveCost(c2.hand[0]!)).toBe(0);

    const { c: c3 } = await setup('IRON8');
    const x = put(c3, 'defend_ironclad');
    await c3.exhaustCard(x, false);
    const ee = put(c3, 'evil_eye');
    expect(await c3.playCard(ee, null)).toBe(true);
    expect(c3.playerCreature.block).toBe(16);
    const fr = put(c3, 'forgotten_ritual');
    c3.energy = 1;
    expect(await c3.playCard(fr, null)).toBe(true);
    expect(c3.energy).toBe(3);

    const { c: c4 } = await setup('IRON9');
    const fr2 = put(c4, 'forgotten_ritual');
    c4.energy = 1;
    expect(await c4.playCard(fr2, null)).toBe(true);
    expect(c4.energy).toBe(0);
  });

  it('Colossus halves damage from Vulnerable enemies; Vicious preview works', async () => {
    const { c, enemy } = await setup();
    await c.applyPower(c.playerCreature, 'colossus', 1, c.playerCreature, null);
    await c.applyPower(enemy, 'vulnerable', 1, c.playerCreature, null);
    expect(c.previewDamage(c.playerCreature, enemy, 10, VP.Move | VP.FromArrow, null)).toBe(5);
    expect(c.previewDamage(c.playerCreature, enemy, 10, VP.Unpowered, null)).toBe(10);
  });
});
