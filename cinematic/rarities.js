/* The look of each rarity. How it moves is in choreography.js and how it sounds is in audio.js. */
export const RARITIES = [
  {
    name: 'Common', symbol: '●', deep: '#141a24', main: '#9aa4b2', hot: '#f3f7ff', accent: '#6f86a8',
    foil: { metalness: .45, roughness: .42, clearcoat: .25, holo: .04 }, metal: '#b9c2cf', trim: '#aeb8c6', gem: '#dfe7f5',
    light: { key: .95, keyColor: '#ffffff', rim: 5, rimA: '#9fb4d8', rimB: '#d8dfec', fill: .32 },
    post: { bloom: .45, vignette: .8, edge: .35 }, ambient: { kind: 'dust', rate: 14 }, burst: 34,
  },
  {
    name: 'Uncommon', symbol: '◆', deep: '#04281a', main: '#3ecf6b', hot: '#d8ffe0', accent: '#b8f34a',
    foil: { metalness: .6, roughness: .34, clearcoat: .45, holo: .08 }, metal: '#4fbf78', trim: '#5fe08c', gem: '#c9ff7a',
    light: { key: .95, keyColor: '#f4ffe9', rim: 9, rimA: '#3ecf6b', rimB: '#b8f34a', fill: .3 },
    post: { bloom: .6, vignette: .85, edge: .5 }, ambient: { kind: 'leaves', rate: 16 }, burst: 60,
  },
  {
    name: 'Rare', symbol: '▲', deep: '#041c42', main: '#3aa8ff', hot: '#e2f6ff', accent: '#7ff0ff',
    foil: { metalness: .7, roughness: .22, clearcoat: .8, holo: .16 }, metal: '#7cc4ff', trim: '#8fd2ff', gem: '#c6f6ff',
    light: { key: .9, keyColor: '#e4f2ff', rim: 12, rimA: '#3aa8ff', rimB: '#7ff0ff', fill: .26 },
    post: { bloom: .7, vignette: .9, edge: .55 }, ambient: { kind: 'snow', rate: 26 }, burst: 90,
  },
  {
    name: 'Epic', symbol: '★', deep: '#1d0638', main: '#c77dff', hot: '#f6e4ff', accent: '#ff5fd2',
    foil: { metalness: .75, roughness: .26, clearcoat: .7, holo: .22 }, metal: '#7a3fc4', trim: '#c08bff', gem: '#ff8be4',
    light: { key: .8, keyColor: '#f0dcff', rim: 16, rimA: '#a13dff', rimB: '#ff5fd2', fill: .2 },
    post: { bloom: .85, vignette: .95, edge: .75 }, ambient: { kind: 'void', rate: 34 }, burst: 130,
  },
  {
    name: 'Legendary', symbol: '♛', deep: '#3a1c00', main: '#ffb300', hot: '#fff3cf', accent: '#ff7a1a',
    foil: { metalness: .85, roughness: .24, clearcoat: .8, holo: .14 }, metal: '#e0a02a', trim: '#ffd070', gem: '#ff5a36',
    light: { key: 1.05, keyColor: '#ffe9c0', rim: 10, rimA: '#ff9a1f', rimB: '#ffd76a', fill: .24 },
    post: { bloom: .75, vignette: .95, edge: .55 }, ambient: { kind: 'embers', rate: 30 }, burst: 170,
  },
  {
    name: 'ARCADIUM', symbol: '✺', deep: '#17003f', main: '#ff4fd8', hot: '#ffffff', accent: '#3ee6ff',
    foil: { metalness: .8, roughness: .16, clearcoat: 1, holo: .5 }, metal: '#cfd6ff', trim: '#ffd9f6', gem: '#7ff4ff',
    light: { key: .8, keyColor: '#ffffff', rim: 11, rimA: '#ff4fd8', rimB: '#3ee6ff', fill: .22 },
    post: { bloom: .8, vignette: 1, edge: .5 }, ambient: { kind: 'galaxy', rate: 46 }, burst: 240,
  },
];
