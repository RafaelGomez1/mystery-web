/* Placeholder covers for the catalogue mockups. Authored SVG, fictional cases. Static review artifact. */
const T = (t, y = 352, s = 40) =>
  `<text x="150" y="${y}" text-anchor="middle" font-family="League Gothic" font-size="${s}" fill="#e8e4d8" letter-spacing="2">${t}</text>`;
const grain = (id) =>
  `<filter id="g-${id}"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0"/></filter><rect width="300" height="400" filter="url(#g-${id})"/>`;

const covers = {
  blackwood: `
    <defs><linearGradient id="bw-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1720"/><stop offset=".7" stop-color="#29495a"/><stop offset="1" stop-color="#0d1a22"/></linearGradient></defs>
    <rect width="300" height="400" fill="url(#bw-sky)"/>
    <circle cx="222" cy="78" r="26" fill="#d9e3e6" opacity=".22"/>
    <path d="M40 290 V180 l30-26 30 26 V150 l50-46 50 46 v30 l30-26 30 26 v110z" fill="#070c10"/>
    <rect x="136" y="168" width="28" height="22" fill="#7fc4ff"/><rect x="136" y="168" width="28" height="22" fill="#cfe9ff" opacity=".35"/>
    <rect x="62" y="208" width="12" height="16" fill="#1d2f3a"/><rect x="226" y="208" width="12" height="16" fill="#1d2f3a"/>
    <g fill="#05080b"><path d="M70 70 q6-6 12 0 q6-6 12 0 q-6 3-12 1 q-6 2-12-1z"/><path d="M104 50 q5-5 10 0 q5-5 10 0 q-5 2-10 1 q-5 1-10-1z"/><path d="M48 104 q4-4 8 0 q4-4 8 0 q-4 2-8 1 q-4 1-8-1z"/></g>
    <rect y="290" width="300" height="110" fill="#05080b"/>
    ${T('BLACKWOOD', 350, 46)}<text x="150" y="374" text-anchor="middle" font-family="JetBrains Mono" font-size="11" fill="#8fa4ad" letter-spacing="3">MANOR</text>`,

  canfranc: `
    <rect width="300" height="400" fill="#1a1410"/>
    <rect width="300" height="230" fill="#2a1f17"/>
    <g fill="#0e0a07">${[0, 1, 2, 3, 4].map((i) => `<path d="M${10 + i * 58} 230 V120 a24 24 0 0 1 48 0 V230z" opacity="${0.55 + i * 0.05}"/>`).join('')}</g>
    <g fill="#e9b45c" opacity=".85">${[0, 1, 2, 3, 4].map((i) => `<rect x="${28 + i * 58}" y="128" width="12" height="40"/>`).join('')}</g>
    <circle cx="150" cy="60" r="10" fill="#ffd98a"/><path d="M150 70 L70 230 H230z" fill="#ffd98a" opacity=".08"/>
    <path d="M0 400 L140 230 H160 L300 400z" fill="#0b0806"/>
    <path d="M60 400 L146 230 M240 400 L154 230" stroke="#6d5a44" stroke-width="3"/>
    <g stroke="#3a2e22" stroke-width="3">${[250, 275, 305, 345, 392].map((y, i) => `<path d="M${140 - (y - 230) * 0.82} ${y} H${160 + (y - 230) * 0.82}"/>`).join('')}</g>
    ${T('EL ÚLTIMO TREN', 300, 40)}<text x="150" y="326" text-anchor="middle" font-family="JetBrains Mono" font-size="11" fill="#c9b08a" letter-spacing="3">A CANFRANC</text>`,

  niebla: `
    <defs><linearGradient id="nb-fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b4246"/><stop offset="1" stop-color="#151819"/></linearGradient></defs>
    <rect width="300" height="400" fill="url(#nb-fog)"/>
    <g fill="#0f1213" opacity=".9"><path d="M40 260 V90 h10 v170z M40 96 h120 v8 H40z M150 104 l-4 40 h8z"/><path d="M210 260 V130 h8 v130z M170 136 h90 v6 h-90z"/></g>
    <circle cx="216" cy="128" r="4" fill="#ff4a3a"/><circle cx="216" cy="128" r="16" fill="#ff4a3a" opacity=".18"/>
    <rect y="250" width="300" height="150" fill="#0c0e0f"/>
    <g fill="#d4dadc" opacity=".07"><rect y="200" width="300" height="26"/><rect y="236" width="300" height="18"/><rect y="150" width="300" height="20"/></g>
    <path d="M0 270 q75-10 150 0 t150 0" stroke="#2a3134" stroke-width="2" fill="none"/>
    ${T('NIEBLA', 334, 64)}<text x="150" y="362" text-anchor="middle" font-family="JetBrains Mono" font-size="11" fill="#9aa5a9" letter-spacing="3">EN EL PUERTO</text>`,

  hab313: `
    <rect width="300" height="400" fill="#2a1416"/>
    <path d="M0 0 L95 110 V330 L0 400z" fill="#1a0c0d"/><path d="M300 0 L205 110 V330 L300 400z" fill="#1a0c0d"/>
    <path d="M95 330 L0 400 H300 L205 330z" fill="#3a1d1f"/>
    <g stroke="#5a2c2e" stroke-width="2" opacity=".6"><path d="M95 330 L150 400 M205 330 L150 400 M150 330 V400"/></g>
    <rect x="120" y="150" width="60" height="180" fill="#120708"/><rect x="120" y="326" width="60" height="4" fill="#ffcf7a"/>
    <path d="M120 330 L90 400 H210 L180 330z" fill="#ffcf7a" opacity=".12"/>
    <rect x="137" y="168" width="26" height="12" fill="#b8954a"/><text x="150" y="178" text-anchor="middle" font-family="JetBrains Mono" font-size="9" fill="#1a0c0d">313</text>
    <circle cx="172" cy="248" r="3" fill="#b8954a"/>
    ${T('HABITACIÓN 313', 112, 40)}`,

  teatro: `
    <rect width="300" height="400" fill="#160607"/>
    <g>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${i * 25}" y="0" width="25" height="400" fill="${i % 2 ? '#5c0a0a' : '#4a0808'}"/><rect x="${275 - i * 25}" y="0" width="25" height="400" fill="${i % 2 ? '#5c0a0a' : '#4a0808'}"/>`).join('')}</g>
    <rect x="110" y="0" width="80" height="400" fill="#0b0304"/>
    <path d="M0 0 H300 V48 Q225 70 150 48 Q75 70 0 48z" fill="#3a0606"/>
    <ellipse cx="150" cy="300" rx="80" ry="18" fill="#fff1cf" opacity=".22"/><path d="M130 0 L70 300 H230 L170 0z" fill="#fff1cf" opacity=".06"/>
    <path d="M136 286 q14-20 28 0 q-6 10-14 10 q-8 0-14-10z" fill="#e8e4d8"/><circle cx="145" cy="286" r="2.5" fill="#160607"/><circle cx="155" cy="286" r="2.5" fill="#160607"/>
    ${T('TELÓN', 160, 70)}<text x="150" y="184" text-anchor="middle" font-family="JetBrains Mono" font-size="11" fill="#d8b0a8" letter-spacing="3">ÚLTIMA FUNCIÓN</text>`,
};

document.querySelectorAll('[data-cover]').forEach((el) => {
  const k = el.dataset.cover;
  el.innerHTML = `<svg viewBox="0 0 300 400" role="img" aria-label="${el.dataset.label || 'Portada'}">${covers[k]}${grain(k)}</svg>`;
});

/* One authored icon set, 1.75 stroke, 24 grid. */
const ICONS = {
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><path d="M16 5.3a3 3 0 0 1 0 5.4M18 14.3c1.6.7 2.7 2.3 3 4.7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  level: '<path d="M4 18h3v-4H4zM10.5 18h3V10h-3zM17 18h3V6h-3z"/>',
  logout: '<path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10"/><path d="M15 8l4 4-4 4M19 12H9"/>',
  back: '<path d="M14 6l-6 6 6 6"/>',
  next: '<path d="M10 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  screen: '<rect x="3" y="4.5" width="18" height="12" rx="1"/><path d="M9 20h6M12 16.5V20"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.2M12 17v.01"/>',
  folder: '<path d="M3.5 6.5A1.5 1.5 0 0 1 5 5h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M3.5 10h17"/>',
  shelf: '<path d="M3.5 20.5h17M5 20.5V5h3.5v15.5M8.5 20.5V8h3.5v12.5M13 20.5l2.6-13.2 3.4.7-2.6 13.2"/>',
  cabinet: '<rect x="4.5" y="3.5" width="15" height="17" rx="1"/><path d="M4.5 12h15M10 7.5h4M10 16h4"/>',
};
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(ICONS).map(([k, d]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${d}</symbol>`).join('')}</svg>`);

/* Mockup-only: switch states through the hash. */
const syncState = () => { document.body.dataset.state = location.hash.slice(1) || 'default';
  document.querySelectorAll('.mock-states a').forEach((a) => a.toggleAttribute('aria-current', a.getAttribute('href') === (location.hash || '#default'))); };
window.addEventListener('hashchange', syncState); syncState();

/* Phone navigation: a bottom tab bar on the section pages. The case page has its "← Catálogo" back link instead. */
const sections = document.querySelector('.sections');
if (sections && !document.querySelector('.ficha')) {
  const ic = { 'Mis casos': 'folder', 'Catálogo': 'shelf' };
  const links = [...sections.querySelectorAll('a')].map((a) =>
    `<a href="${a.getAttribute('href')}"${a.hasAttribute('aria-current') ? ' aria-current="page"' : ''}><svg class="icon" aria-hidden="true"><use href="#i-${ic[a.textContent]}"/></svg><span>${a.textContent}</span></a>`).join('');
  document.querySelector('.room').insertAdjacentHTML('beforeend', `<nav class="tabbar" aria-label="Secciones">${links}</nav>`);
}
