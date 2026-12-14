// Génère psycho/bates-motel.svg : le calendrier de contributions dessiné comme
// le Bates Motel une nuit d'orage. Chaque fenêtre du motel est un jour de l'année ;
// plus il y a de contributions ce jour-là, plus la fenêtre est éclairée.
//
// Utilisation : GITHUB_TOKEN=... USERNAME=... node .github/scripts/bates-motel.mjs
// Pour tester sans réseau : MOCK=chemin/vers/donnees.json (même forme que la réponse GraphQL).

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const OUT = 'psycho/bates-motel.svg';

async function loadCalendar() {
  if (process.env.MOCK) return JSON.parse(readFileSync(process.env.MOCK, 'utf8'));
  const query = `query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel weekday } }
        }
      }
    }
  }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: process.env.USERNAME } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  return json.data.user.contributionsCollection.contributionCalendar;
}

// Générateur pseudo-aléatoire stable : le dessin (pluie, scintillements) ne change pas d'un jour à l'autre.
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const MONTHS = ['JANV', 'FÉVR', 'MARS', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC'];
const fmt = n => n.toLocaleString('fr-FR').replace(/ | /g, ' ');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function stats(days) {
  let best = 0, run = 0;
  for (const d of days) { run = d.contributionCount ? run + 1 : 0; best = Math.max(best, run); }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].contributionCount) current++;
    else if (i === days.length - 1) continue; // aujourd'hui n'est pas fini
    else break;
  }
  return { best, current };
}

function render(cal) {
  const W = 900, H = 450;
  const weeks = cal.weeks;
  const days = weeks.flatMap(w => w.contributionDays);
  const { best, current } = stats(days);
  const rand = rng(1960);

  // Grille des fenêtres
  const left = 52, gridW = 796;
  const pitch = Math.min(15, gridW / weeks.length);
  const cw = pitch - 3, ch = 10, rowPitch = 15, top = 262;
  const fills = ['#141414', '#5a5a5a', '#9a9a9a', '#d6d6d6', '#ffffff'];

  let windows = '', months = '', lastMonth = -1;
  const today = days[days.length - 1]?.date;
  weeks.forEach((w, col) => {
    const x = left + col * pitch;
    const first = w.contributionDays[0];
    const m = +first.date.slice(5, 7) - 1;
    if (m !== lastMonth && first.weekday === 0 || col === 0) {
      if (m !== lastMonth && col < weeks.length - 2) months += `<text x="${x.toFixed(1)}" y="398">${MONTHS[m]}</text>`;
      lastMonth = m;
    }
    for (const d of w.contributionDays) {
      const lv = LEVEL[d.contributionLevel] ?? 0;
      const y = top + d.weekday * rowPitch;
      const delay = (col * 30 + d.weekday * 40) / 1000;
      const flick = lv >= 2 && rand() < 0.07 ? ` flick f${Math.floor(rand() * 3)}` : '';
      const glow = lv >= 3 ? ' filter="url(#glow)"' : '';
      windows += `<rect class="w l${lv}${flick}" style="animation-delay:${delay.toFixed(2)}s${flick ? `,${(3 + rand() * 6).toFixed(1)}s` : ''}" x="${x.toFixed(1)}" y="${y}" width="${cw.toFixed(1)}" height="${ch}" fill="${fills[lv]}"${glow}/>`;
      if (d.date === today) windows += `<rect class="today" x="${(x - 1.5).toFixed(1)}" y="${y - 1.5}" width="${(cw + 3).toFixed(1)}" height="${ch + 3}"/>`;
    }
  });

  // Pluie : un motif qu'on fait défiler d'exactement une tuile pour une boucle sans à-coup
  let rain = '';
  for (let i = 0; i < 14; i++) {
    const x = rand() * 80, y = rand() * 80, l = 8 + rand() * 10;
    rain += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x - 2).toFixed(1)}" y2="${(y + l).toFixed(1)}"/>`;
  }

  const motelRight = left + weeks.length * pitch + 10;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Calendrier de contributions : ${fmt(cal.totalContributions)} contributions">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1c1c"/><stop offset="1" stop-color="#000"/></linearGradient>
  <radialGradient id="moon" cx=".5" cy=".5" r=".5"><stop offset=".55" stop-color="#e6e6e6"/><stop offset="1" stop-color="#e6e6e6" stop-opacity="0"/></radialGradient>
  <filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="neon" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <pattern id="rain" width="80" height="80" patternUnits="userSpaceOnUse"><g stroke="#ffffff" stroke-opacity=".22" stroke-width="1">${rain}</g></pattern>
</defs>
<style>
  text{font-family:"Courier New",Courier,monospace;fill:#bfbfbf}
  .w{opacity:0;animation:on .5s ease forwards}
  .l0{stroke:#262626;stroke-width:.6}
  @keyframes on{to{opacity:1}}
  .flick{animation:on .5s ease forwards,flick 7s steps(1) infinite}
  @keyframes flick{0%,100%{opacity:1}91%{opacity:.25}93%{opacity:1}95%{opacity:.4}97%{opacity:1}}
  .today{fill:none;stroke:#fff;stroke-width:1;animation:blink 1.4s steps(1) infinite}
  @keyframes blink{50%{stroke-opacity:0}}
  .rain{animation:fall .5s linear infinite}
  @keyframes fall{from{transform:translate(0,-80px)}to{transform:translate(0,0)}}
  .bolt{opacity:0;animation:bolt 11s linear infinite}
  @keyframes bolt{0%,88%,100%{opacity:0}89%{opacity:.35}90%{opacity:0}91%{opacity:.6}93%{opacity:0}}
  .mother{animation:mother 9s ease-in-out infinite}
  @keyframes mother{0%,40%{transform:translateX(0)}50%,85%{transform:translateX(9px)}95%,100%{transform:translateX(0)}}
  .vac{animation:vac 2.6s steps(1) infinite}
  @keyframes vac{0%,60%{opacity:1}61%,63%{opacity:.15}64%,100%{opacity:1}}
  .no{animation:no 2.6s steps(1) infinite}
  @keyframes no{0%,49%{opacity:.08}50%,100%{opacity:1}}
  @media (prefers-reduced-motion:reduce){*{animation:none!important}.w{opacity:1}}
</style>

<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="150" cy="70" r="34" fill="url(#moon)" opacity=".55"/>
<path d="M60 78 q40 -22 90 -6 q30 -16 70 0 q-40 16 -160 6z" fill="#000" opacity=".8"/>

<!-- La colline et la maison -->
<path d="M470 236 C560 210 600 150 680 140 C760 132 820 160 900 150 L900 236 Z" fill="#0b0b0b"/>
<g fill="#050505" stroke="#2a2a2a" stroke-width="1">
  <rect x="660" y="92" width="96" height="52"/>
  <path d="M652 94 L708 64 L764 94 Z"/>
  <rect x="728" y="56" width="22" height="40"/>
  <path d="M724 58 L739 36 L754 58 Z"/>
  <rect x="646" y="140" width="124" height="6"/>
</g>
<rect x="672" y="104" width="12" height="16" fill="#1a1a1a"/>
<rect x="732" y="104" width="12" height="16" fill="#1a1a1a"/>
<rect x="734" y="66" width="10" height="16" fill="#e6e6e6" filter="url(#glow)" opacity=".9"/>
<g class="mother" fill="#000"><circle cx="738" cy="73.5" r="2.4"/><circle cx="739.6" cy="71.2" r="1.2"/><path d="M733.6 82 q0 -5.2 4.4 -5.8 q4.4 .6 4.4 5.8 z"/></g>

<!-- Le motel -->
<path d="M30 248 L${motelRight + 12} 248 L${motelRight} 236 L42 236 Z" fill="#1a1a1a" stroke="#333" stroke-width="1"/>
<rect x="40" y="248" width="${motelRight - 40}" height="124" fill="#0a0a0a" stroke="#222"/>
<rect x="0" y="372" width="${W}" height="78" fill="#000"/>
<line x1="0" y1="372" x2="${W}" y2="372" stroke="#2a2a2a"/>
${windows}

<!-- Enseigne au néon -->
<g>
  <line x1="120" y1="236" x2="120" y2="214" stroke="#333" stroke-width="3"/>
  <line x1="230" y1="236" x2="230" y2="214" stroke="#333" stroke-width="3"/>
  <rect x="62" y="166" width="226" height="48" rx="4" fill="#050505" stroke="#2a2a2a"/>
  <text x="175" y="194" text-anchor="middle" font-size="22" font-weight="700" letter-spacing="3" fill="#fff" style="fill:#fff" filter="url(#neon)">BATES MOTEL</text>
  <text class="no" x="128" y="209" text-anchor="middle" font-size="11" letter-spacing="2" style="fill:#fff" filter="url(#neon)">NO</text>
  <text class="vac" x="183" y="209" text-anchor="middle" font-size="11" letter-spacing="2" style="fill:#fff" filter="url(#neon)">VACANCY</text>
</g>

<g font-size="10">${months}</g>
<text x="${W / 2}" y="428" text-anchor="middle" font-size="13">${esc(fmt(cal.totalContributions))} contributions en 12 mois  ·  plus longue série : ${best} nuit${best > 1 ? 's' : ''}  ·  série en cours : ${current} nuit${current > 1 ? 's' : ''}</text>

<rect class="rain" x="0" y="0" width="${W}" height="${H + 80}" fill="url(#rain)"/>
<rect class="bolt" width="${W}" height="${H}" fill="#fff"/>
</svg>
`;
}

const cal = await loadCalendar();
mkdirSync('psycho', { recursive: true });
writeFileSync(OUT, render(cal));
console.log(`${OUT} : ${cal.totalContributions} contributions`);
