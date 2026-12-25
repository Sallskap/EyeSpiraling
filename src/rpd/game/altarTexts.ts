/** The altars: one for each Patron, and one for Homecoming. What they look like and what is written on them. */
export const ALTARS = {
  'The Motherless Cradle': { icon: '1F95A', flavor: 'A cradle rocks with nobody near it. Whatever you lay inside comes back as two, and neither one looks at you.' },
  'The Drowned Font': { icon: '1F6B0', flavor: 'The basin is full and the water leans toward you. Something under it is saving you a seat.' },
  'The Blind Press': { icon: '1F5DC', flavor: 'A press with no operator and a very full tray of finished parts. It is calibrated to exactly your hand.' },
  'The Unlit Stage': { icon: '1F3AA', flavor: 'The seats are full and nobody is breathing. A script on the floor has your name in the second act.' },
  'The Tide Scale': { icon: '2696', flavor: 'Two iron pans hang over black water. One is already holding something the weight of you.' },
  'The Smiling Till': { icon: '1F9FE', flavor: 'The till opens before you touch it. The receipt is already printed, and the total is a drawing of a face.' },
  'The Long Table': { icon: '1F30C', flavor: 'Six chairs are taken and the seventh is warm. They have all been talking about you, fondly, for years.' },
} as const;
export type Altar = keyof typeof ALTARS;
export const ALTAR_NAMES = Object.keys(ALTARS) as Altar[];
export const isAltar = (name: string): name is Altar => name in ALTARS;
