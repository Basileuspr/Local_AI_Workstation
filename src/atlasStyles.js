export const inks = {
  'Workstation colors': null,
  'Apricot milk': ['#fff1de', '#fffaf3', '#492411', '#943c13'],
  Celadon: ['#deede1', '#f3faf6', '#11372f', '#00624e'],
  'Blueprint blue': ['#062686', '#0c3197', '#f4fbff', '#9ce6ff'],
  'Mulled wine': ['#2e0b16', '#431627', '#fff0da', '#ffba72'],
  'Ink on flax': ['#ece6d4', '#f8f5eb', '#1e2736', '#3e478d'],
  Bubblegum: ['#ffddec', '#fff0f6', '#491535', '#922568'],
  Sulfur: ['#202410', '#303419', '#fbffda', '#e4fc42'],
  Ultramarine: ['#141344', '#25205c', '#f2edff', '#ffaad7'],
  Graphite: ['#202020', '#2c2c2c', '#fafafa', '#dedede'],
  Marine: ['#03242f', '#073847', '#eafcff', '#55efcf'],
  'Red clay': ['#3a1e17', '#502c21', '#fff5ea', '#ffa88c'],
  'Lavender fog': ['#ece6ff', '#f8f6ff', '#27184c', '#592da1'],
};

export function paint(ink) {
  if (!inks[ink]) return '';
  let [bg, card, fg, accent] = inks[ink],
    light = parseInt(bg.slice(1, 3), 16) > 150;
  return (
    '\n:root{color-scheme:' +
    (light ? 'light' : 'dark') +
    ';--bg-primary:' +
    bg +
    ';--bg-surface:' +
    card +
    ';--bg-card:' +
    card +
    ';--bg-input:' +
    bg +
    ';--bg-sidebar:' +
    bg +
    ';--text:' +
    fg +
    ';--text-dim:color-mix(in srgb,var(--text) 84%,var(--bg-card));--text-muted:var(--text-dim);--accent:' +
    accent +
    ';--on-accent:' +
    card +
    ';--accent-dim:color-mix(in srgb,var(--accent) 13%,var(--bg-card));--border:color-mix(in srgb,var(--text) 20%,var(--bg-card));--border-active:color-mix(in srgb,var(--text) 44%,var(--bg-card));--user-bubble:var(--accent-dim);--user-border:var(--border-active);--green:var(--accent);--green-dim:var(--accent-dim);--orange-dim:var(--bg-primary)}'
  );
}

export const sets = {
  Buttons: {
    'Offset print': 'box-shadow:4px 4px 0 var(--accent);border-color:var(--accent)',
    Pill: 'border-radius:99px;background:var(--accent);color:var(--on-accent)',
    'Corner cut':
      'clip-path:polygon(0 0,90% 0,100% 35%,100% 100%,0 100%);background:var(--accent);color:var(--on-accent)',
    'Double keyline': 'outline:1px solid var(--accent);outline-offset:3px',
    'Inset key':
      'box-shadow:inset 0 -5px 0 #0004,inset 0 2px #fff3;background:var(--accent);color:var(--on-accent)',
    Ghost:
      'background:transparent;border-color:transparent;color:var(--accent);text-decoration:underline;text-underline-offset:5px',
    'Soft tint': 'background:var(--accent-dim);color:var(--accent);border:0',
    Ticket: 'border:2px dashed var(--accent);border-radius:0;letter-spacing:2px',
    Indicator: 'border-left:7px solid var(--accent);border-radius:2px',
    'Gradient rim':
      'border:2px solid transparent;background:linear-gradient(var(--bg-card),var(--bg-card)) padding-box,linear-gradient(45deg,var(--accent),var(--orange)) border-box',
    Glow: 'box-shadow:0 0 20px color-mix(in srgb,var(--accent) 42%,transparent)',
    Caps: 'text-transform:uppercase;font:bold 13px var(--font-mono);letter-spacing:3px;border-radius:0',
  },
  Surfaces: {
    'Dot paper':
      'background:radial-gradient(var(--border-active) 1px,transparent 1px) 0 0/14px 14px var(--bg-card)',
    Grid: 'background:linear-gradient(var(--border) 1px,transparent 1px) 0 0/22px 22px,linear-gradient(90deg,var(--border) 1px,transparent 1px) 0 0/22px 22px var(--bg-card)',
    Frost:
      'background:color-mix(in srgb,var(--bg-card) 76%,transparent);backdrop-filter:blur(16px);border-color:#ffffff55',
    Aurora:
      'background:radial-gradient(at 90% 0,var(--accent-dim),transparent 65%),radial-gradient(at 0 100%,var(--green-dim),transparent 60%),var(--bg-card)',
    Hatching: 'background:repeating-linear-gradient(135deg,var(--bg-card) 0 8px,var(--border) 9px 10px)',
    Stack: 'box-shadow:0 7px var(--border-active),0 14px var(--accent-dim)',
    Editorial: 'border:0;border-block:3px double var(--text);border-radius:0;font-family:Georgia',
    Console:
      'font-family:var(--font-mono);border:1px solid var(--green);border-radius:0;box-shadow:inset 0 0 38px var(--green-dim)',
    Sunrise:
      'background:conic-gradient(from 270deg at 50% 100%,var(--accent-dim),var(--bg-card),var(--orange-dim))',
    Depth: 'box-shadow:0 16px 30px #0004,inset 0 1px #fff2;border:0',
  },
  Motion: {
    Lift: 'transform:translateY(-7px);box-shadow:0 12px 24px #0004',
    Spring: 'transform:scale(1.13);transition-timing-function:cubic-bezier(.3,2,.6,1)',
    Tilt: 'transform:perspective(220px) rotateY(-17deg)',
    Sweep: 'box-shadow:inset 200px 0 var(--accent-dim)',
    'Focus halo': 'box-shadow:0 0 0 5px var(--accent-dim),0 0 0 6px var(--accent)',
    Tracking: 'letter-spacing:4px',
    'Round over': 'border-radius:36px;background:var(--accent-dim)',
    Underline: 'box-shadow:inset 0 -5px var(--accent)',
    Press: 'transform:translateY(4px) scale(.96)',
    Bloom: 'box-shadow:0 0 35px var(--accent);color:var(--accent)',
  },
};
export const base = `
body{padding:clamp(14px,4vw,40px);margin:0;line-height:1.55;overflow-wrap:anywhere}
main{max-width:920px;margin:auto;container-type:inline-size}
article,details,form{border:1px solid var(--border-active);background:var(--bg-card);border-radius:var(--ui-radius);box-shadow:var(--ui-card-shadow);padding:var(--ui-space);margin:16px 0}
h1{font-size:clamp(26px,5vw,42px);letter-spacing:-.035em;margin:8px 0 22px}h2{margin:10px 0;font-size:20px}
small{font:12px var(--font-mono);letter-spacing:1.2px;color:var(--accent)}
label{margin:15px 0;font-size:14px}label:has(input[type=checkbox]){display:block}
input:not([type=checkbox]),textarea,progress{width:100%;accent-color:var(--accent)}textarea{min-height:90px}summary{cursor:pointer}
button[aria-pressed=true]{border-color:var(--accent);background:var(--accent-dim);color:var(--accent)}button:hover{filter:brightness(1.12)}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.bars{display:flex;align-items:end;gap:4px;height:132px}.bars i{background:var(--accent);border-radius:5px;flex:1}
pre{white-space:pre-wrap;font:14px/1.65 var(--font-mono)}
@container(max-width:530px){.grid{grid-template-columns:1fr;gap:0}}
@media(prefers-reduced-motion:reduce){.sample{transition:none!important;transform:none!important}}`;
