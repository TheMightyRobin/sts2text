/**
 * Character definitions. Alpha: Ironclad is playable; the other five STS2 characters are
 * listed in the UI as not yet implemented (their card pools are not ported yet).
 */

import { registerCharacter } from '../registry';
import { IRONCLAD_CARD_POOL } from './cards';
import { SILENT_CARD_POOL } from './cards_silent';

registerCharacter({
  id: 'ironclad',
  startingHp: 80,
  startingGold: 99,
  maxEnergy: 3,
  startingDeck: [
    'strike_ironclad', 'strike_ironclad', 'strike_ironclad', 'strike_ironclad', 'strike_ironclad',
    'defend_ironclad', 'defend_ironclad', 'defend_ironclad', 'defend_ironclad',
    'bash',
  ],
  startingRelics: ['burning_blood'],
  cardPool: IRONCLAD_CARD_POOL,
  color: 'red',
});

registerCharacter({
  id: 'silent',
  startingHp: 70,
  startingGold: 99,
  maxEnergy: 3,
  startingDeck: [
    'strike_silent', 'strike_silent', 'strike_silent', 'strike_silent', 'strike_silent',
    'defend_silent', 'defend_silent', 'defend_silent', 'defend_silent', 'defend_silent',
    'neutralize', 'survivor',
  ],
  startingRelics: ['ring_of_the_snake'],
  cardPool: SILENT_CARD_POOL,
  color: 'green',
});

export const ALL_CHARACTER_IDS = ['ironclad', 'silent', 'defect', 'necrobinder', 'regent', 'fool'] as const;
