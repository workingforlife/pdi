// Inline SVG diagrams that follow the site theme (CSS variables).
// Each returns <figure> with an SVG and an HTML legend (the legend is the accessible text).

const CAR = `<g class="dg-car">
<path d="M42 196V156q0-20 22-24l92-14 58-46q10-8 24-8h178q14 0 23 10l46 50 46 10q24 5 24 26v36z" class="dg-body"/>
<path d="M226 76h80v40H186zM318 76h96l40 40H318z" class="dg-glass"/>
<path d="M466 118l-36-40" class="dg-line"/>
<path d="M312 120v64M420 120v60" class="dg-line"/>
<path d="M480 132h76" class="dg-line"/>
<rect x="440" y="104" width="18" height="12" rx="3" class="dg-body"/>
<rect x="546" y="146" width="16" height="10" rx="3" class="dg-lamp"/>
<rect x="42" y="146" width="12" height="12" rx="3" class="dg-lamp dg-tail"/>
<circle cx="146" cy="196" r="40" class="dg-tyre"/><circle cx="146" cy="196" r="18" class="dg-rim"/>
<circle cx="470" cy="196" r="40" class="dg-tyre"/><circle cx="470" cy="196" r="18" class="dg-rim"/>
<path d="M34 238h548" class="dg-ground"/>
</g>`;

const BIKE = `<g class="dg-car">
<path d="M84 146q56-44 122-10" class="dg-line"/>
<path d="M140 186l110-30" class="dg-frame"/>
<path d="M252 118l128-34" class="dg-frame"/>
<path d="M382 78l78 108" class="dg-frame"/>
<path d="M366 70l36-6" class="dg-frame"/>
<path d="M304 198l-110 12" class="dg-frame"/>
<rect x="232" y="138" width="92" height="58" rx="12" class="dg-body"/>
<path d="M250 108q46-34 112-18l12 26-124 10z" class="dg-body"/>
<path d="M158 108l94 0v16l-104 4q-4-14 10-20z" class="dg-body"/>
<circle cx="400" cy="104" r="11" class="dg-lamp"/>
<circle cx="140" cy="186" r="48" class="dg-ring"/><circle cx="140" cy="186" r="9" class="dg-tyre"/>
<circle cx="460" cy="186" r="48" class="dg-ring"/><circle cx="460" cy="186" r="9" class="dg-tyre"/>
<path d="M24 244h552" class="dg-ground"/>
</g>`;

const SETS = {
  'vin-car': {
    base: CAR, vb: '0 0 600 260',
    caption: 'Where to find the VIN (chassis number) on a car',
    pins: [
      [1, 474, 96, 'Base of the windscreen, visible from outside on many cars'],
      [2, 312, 150, 'Driver’s door frame or pillar: a label or plate seen with the door open'],
      [3, 520, 118, 'Engine bay: stamped on the body or a plate near the bonnet hinges'],
      [4, 372, 170, 'Floor under the driver’s seat (common on Hyundai and Kia, 19 characters)'],
      [5, 82, 150, 'Boot floor or spare-wheel well'],
      [6, 584, 40, 'Also on the invoice, Form 21, Form 22, insurance and the RC', true]
    ]
  },
  'damage-car': {
    base: CAR, vb: '0 0 600 260',
    caption: 'Where transport and yard damage usually hides',
    pins: [
      [1, 320, 52, 'Roof: scratches from loading and covers (hold your phone up to check)'],
      [2, 556, 188, 'Lower edge of the front bumper: scrapes from ramps and trailers'],
      [3, 46, 188, 'Rear bumper corners and lower edge'],
      [4, 368, 142, 'Door edges and the area around handles'],
      [5, 470, 196, 'Alloy wheels: kerb rash and scuffs'],
      [6, 452, 90, 'Windscreen: stone chips'],
      [7, 428, 136, 'Mirrors and their covers'],
      [8, 300, 202, 'Side sills and underbody: dents from tie-down straps']
    ]
  },
  'vin-bike': {
    base: BIKE, vb: '0 0 600 260',
    caption: 'Where to find the numbers on a motorcycle or scooter',
    pins: [
      [1, 386, 88, 'Steering neck: the VIN is stamped here on most motorcycles (turn the handlebar fully)'],
      [2, 200, 140, 'Frame under the seat or behind a footboard panel on many scooters'],
      [3, 278, 168, 'Engine or motor number: stamped on the engine casing'],
      [4, 508, 168, 'Tyre date code: four digits after DOT on the sidewall'],
      [5, 584, 40, 'Also on the invoice, Form 21, Form 22, insurance and the RC', true]
    ]
  }
};

// arg: comma list of pin numbers to highlight (others are dimmed). Empty = all.
export function diagram(name, arg = '') {
  const d = SETS[name];
  if (!d) return null;
  const hi = arg ? arg.split(',').map(Number) : null;
  const on = n => !hi || hi.includes(n);
  const pins = d.pins.filter(p => !p[4]).map(([n, x, y]) => `<g class="dg-pin${on(n) ? '' : ' dim'}"><circle cx="${x}" cy="${y}" r="19"/><text x="${x}" y="${y + 6.5}">${n}</text></g>`).join('');
  const legend = d.pins.map(([n, , , t, doc]) => `<li class="${on(n) ? '' : 'dim'}">${doc ? '<span class="n doc">i</span>' : `<span class="n">${n}</span>`}${t}</li>`).join('');
  return `<figure class="diagram"><svg viewBox="${d.vb}" role="img" aria-label="${d.caption}">${d.base}${pins}</svg><figcaption><strong>${d.caption}</strong>${hi ? ' (highlighted: most common for this brand)' : ''}</figcaption><ol class="dg-legend">${legend}</ol></figure>`;
}
