/* v3 mockups: sample cast (synthetic case data), placeholder portraits and the mockup state bar.
   The real app loads portrait photos from the case API; these drawn silhouettes only stand in for them. */
const CAST = [
  { id: 'ada', name: 'Ada Blackwood', bg: '#8ea3b5', skin: '#e2bfa5', hair: '#efe8dc', top: '#5f86b3' },
  { id: 'bob', name: 'Bob Harlow', bg: '#9a8b78', skin: '#c99c7c', hair: '#3a2a1e', top: '#3d4654' },
  { id: 'clara', name: 'Clara Finch', bg: '#c9c4bd', skin: '#8a5a3e', hair: '#1f1712', top: '#b8703c' },
  { id: 'desmond', name: 'Desmond Hale', bg: '#b9bcb6', skin: '#dcb59c', hair: '#d9d6d0', top: '#3f5266' },
  { id: 'eleanor', name: 'Eleanor Voss', bg: '#a7b0ab', skin: '#e0b79b', hair: '#ece9e3', top: '#6e6a62' },
  { id: 'felix', name: 'Felix Moreau', bg: '#9fa6ad', skin: '#d8ad92', hair: '#cfcac2', top: '#3c4f6e' },
  { id: 'grace', name: 'Grace Whitlock', bg: '#b4c2cc', skin: '#d9b096', hair: '#c9c6c1', top: '#9bb7d6' },
  { id: 'henry', name: 'Henry Ashby', bg: '#7fa6bd', skin: '#d6a98c', hair: '#18120e', top: '#f1f1ef' },
  { id: 'iris', name: 'Iris Kemp', bg: '#8c8f86', skin: '#e0b597', hair: '#7b5236', top: '#e8dfd2' },
]
const BY_ID = Object.fromEntries(CAST.map((c) => [c.id, c]))

function portrait(c) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 100" preserveAspectRatio="xMidYMid slice">
  <defs><radialGradient id="g" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="${c.bg}"/><stop offset="1" stop-color="#2c2c2c"/></radialGradient></defs>
  <rect width="80" height="100" fill="url(#g)"/>
  <path d="M6 100 C8 76 24 68 40 68 C56 68 72 76 74 100Z" fill="${c.top}"/>
  <rect x="34" y="56" width="12" height="14" rx="4" fill="${c.skin}"/>
  <ellipse cx="40" cy="44" rx="14.5" ry="17.5" fill="${c.skin}"/>
  <path d="M25 42 C24 26 33 22 40 22 C49 22 57 27 55 42 C53 33 48 30 40 30 C32 30 27 34 25 42Z" fill="${c.hair}"/>
  </svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

function fillPortraits(root = document) {
  root.querySelectorAll('img[data-portrait]').forEach((img) => {
    const c = BY_ID[img.dataset.portrait]
    img.src = portrait(c)
    if (!img.hasAttribute('alt')) img.alt = ''
  })
}

/* State bar: <button data-set="key:value"> sets body[data-key]=value; H toggles the bar. */
function initMockBar() {
  const buttons = [...document.querySelectorAll('.mock-bar [data-set]')]
  const sync = () => buttons.forEach((b) => {
    const [k, v] = b.dataset.set.split(':')
    b.setAttribute('aria-pressed', String(document.body.dataset[k] === v))
  })
  buttons.forEach((b) => b.addEventListener('click', () => {
    const [k, v] = b.dataset.set.split(':')
    document.body.dataset[k] = v
    sync()
  }))
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h' && !e.target.closest('input, textarea')) document.body.classList.toggle('hide-mock')
  })
  sync()
}

document.addEventListener('DOMContentLoaded', () => { fillPortraits(); initMockBar() })
