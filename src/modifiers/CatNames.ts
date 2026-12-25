/** Nyarlathotep's stock is named by cats. Ids stay as they were, so saves and synergies never notice. */
export const CAT_NAMES: Readonly<Record<string, { readonly was: string; readonly now: string }>> = {
  NYA_RN_BALL: { was: 'Yarnball', now: 'Nyarnball' },
  NYA_RCOLEPTIC_SHOP: { was: 'Nya-rcoleptic Shop', now: 'Nyarcoleptic Shop' },
  RA_NYA_OMIZER_RUN: { was: 'Ra-nya-omizer Run', now: 'Ranyaomizer Run' },
  UNBLINKING_EYE: { was: 'The Unblinking Eye', now: 'The Unblinking Cat’s Eye' },
  VAULT_LOCK: { was: 'Vault Lock', now: 'Paws Off' },
  BAZAAR_EXPANSION: { was: 'Bazaar Expansion', now: 'Bigger Cat-alogue' },
  BLACK_PHARAOH_FAVOR: { was: 'Black Pharaoh Favor', now: 'Black Purraoh’s Favor' },
  DEMAND_OF_KAREN_S: { was: 'Demand of Karen\'s', now: 'Demeownd of Karen’s' },
  LUCID_ANCHOR: { was: 'Lucid Anchor', now: 'Lands on Its Feet' },
  GROUP_MENTALITY: { was: 'Group Mentality', now: 'Clowder Mentality' },
  OMEN_VARIETY: { was: 'Omen Variety', now: 'Omeown Variety' },
  THE_LAZING_CHAOS: { was: 'The Lazing Chaos', now: 'The Catnapping Chaos' },
  VOLATILE_DECK: { was: 'Volatile Deck', now: 'Cat-astrophic Deck' },
  FEVERED_WHISPERS: { was: 'Fevered Whispers', now: 'Fevered Whiskers' },
  HATE_SPEECH: { was: 'Hate Speech', now: 'Hiss Speech' },
  NARROWED_FATE: { was: 'Narrowed Fate', now: 'Narrowed Cat Flap' },
  SCARCITY_CLAUSE: { was: 'Scarcity Clause', now: 'Scarcity Claws' },
  // Not his, but he would sell it to you.
  SOUL_TITHE: { was: 'Soul Tithe', now: 'Meowny Tithe' },
};
/** Longest first, so a name inside another name is left for its own turn. */
const swaps = Object.values(CAT_NAMES).flatMap(({ was, now }) => was.startsWith('The ') ? [[was, now], [was.slice(4), now.slice(4)]] : [[was, now]]).sort((a, b) => b[0]!.length - a[0]!.length);
/** Any text a player reads, with the names they know. */
export const catText = (text: string): string => swaps.reduce((said, [was, now]) => said.replaceAll(was!, now!), text);
