/**
 * Character definitions. Alpha: Ironclad is playable; the other five STS2 characters are
 * listed in the UI as not yet implemented (their card pools are not ported yet).
 */

import { registerCharacter } from '../registry';
import { IRONCLAD_CARD_POOL } from './cards';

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

export const ALL_CHARACTER_IDS = ['ironclad', 'silent', 'defect', 'necrobinder', 'regent', 'fool'] as const;
