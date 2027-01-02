/**
 * Mengubah logo SVG menjadi VectorDrawable Android, supaya ikon dan layar pembuka selalu tajam
 * dan hanya ada satu sumber gambar: public/assets/logo.svg.
 *
 * Mendukung bentuk yang dipakai logo ini saja: rect, circle, path (M L C Z), linearGradient, dan translate.
 */

type Attrs = Record<string, string>;
type Box = { x1: number; y1: number; x2: number; y2: number };
interface Stop {
  offset: number;
  color: string;
}
interface Gradient {
  userSpace: boolean;
  from: [number, number];
  to: [number, number];
  stops: Stop[];
}

const attributes = (source: string): Attrs =>
  Object.fromEntries(
    [...source.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [
      name,
      value,
    ]),
  );

/** Persen menjadi pecahan, selain itu angka biasa. */
const ratio = (value: string) =>
  value.endsWith('%') ? parseFloat(value) / 100 : parseFloat(value);

const round = (value: number) => String(Math.round(value * 100) / 100);

function readGradients(svg: string): Map<string, Gradient> {
  const gradients = new Map<string, Gradient>();
  for (const [, head, body] of svg.matchAll(
    /<linearGradient\b([^>]*)>([\s\S]*?)<\/linearGradient>/g,
  )) {
    const a = attributes(head);
    gradients.set(a.id, {
      userSpace: a.gradientUnits === 'userSpaceOnUse',
      from: [ratio(a.x1), ratio(a.y1)],
      to: [ratio(a.x2), ratio(a.y2)],
      stops: [...body.matchAll(/<stop\b([^>]*)\/>/g)].map(([, stop]) => {
        const s = attributes(stop);
        return { offset: ratio(s.offset), color: s['stop-color'] };
      }),
    });
  }
  return gradients;
}

/** Batas satu kurva Bezier kubik pada satu sumbu: ujungnya dan titik baliknya. */
function cubicRange(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  const roots: number[] = [];
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) > 1e-9) roots.push(-c / b);
  } else {
    const d = b * b - 4 * a * c;
    if (d >= 0)
      roots.push((-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a));
  }
  const at = (t: number) =>
    (1 - t) ** 3 * p0 +
    3 * (1 - t) ** 2 * t * p1 +
    3 * (1 - t) * t * t * p2 +
    t ** 3 * p3;
  return [p0, p3, ...roots.filter((t) => t > 0 && t < 1).map(at)];
}

export function pathBox(data: string): Box {
  const xs: number[] = [];
  const ys: number[] = [];
  let [x, y] = [0, 0];
  for (const [, command, rest] of data.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (command === 'Z') continue;
    const size = { M: 2, L: 2, C: 6 }[command];
    if (!size || n.length % size)
      throw new Error(`Perintah path "${command}" belum didukung.`);
    for (let i = 0; i < n.length; i += size) {
      const [ex, ey] = [n[i + size - 2], n[i + size - 1]];
      if (command === 'C') {
        xs.push(...cubicRange(x, n[i], n[i + 2], ex));
        ys.push(...cubicRange(y, n[i + 1], n[i + 3], ey));
      }
      xs.push(ex);
      ys.push(ey);
      [x, y] = [ex, ey];
    }
  }
  return {
    x1: Math.min(...xs),
    y1: Math.min(...ys),
    x2: Math.max(...xs),
    y2: Math.max(...ys),
  };
}

function rectPath(a: Attrs): string {
  const [x, y, w, h, r] = [a.x, a.y, a.width, a.height, a.rx ?? '0'].map(
    Number,
  );
  // Busur A memakai radius yang sama di kedua sumbu.
  return `M ${x + r} ${y} H ${x + w - r} A ${r} ${r} 0 0 1 ${x + w} ${y + r} V ${y + h - r} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} H ${x + r} A ${r} ${r} 0 0 1 ${x} ${y + h - r} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`;
}

function circlePath(a: Attrs): string {
  const [cx, cy, r] = [a.cx, a.cy, a.r].map(Number);
  return `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy} Z`;
}

function fillTag(
  fill: string,
  box: Box,
  gradients: Map<string, Gradient>,
): { attr: string; child: string } {
  if (fill === 'none') return { attr: '', child: '' };
  const id = /^url\(#(.+)\)$/.exec(fill)?.[1];
  if (!id) return { attr: ` android:fillColor="${fill}"`, child: '' };
  const gradient = gradients.get(id);
  if (!gradient) throw new Error(`Gradien ${id} tidak ditemukan.`);
  const point = ([px, py]: [number, number]): [number, number] =>
    gradient.userSpace
      ? [px, py]
      : [box.x1 + px * (box.x2 - box.x1), box.y1 + py * (box.y2 - box.y1)];
  const [x1, y1] = point(gradient.from);
  const [x2, y2] = point(gradient.to);
  const stops = gradient.stops
    .map(
      (s) =>
        `<item android:offset="${round(s.offset)}" android:color="${s.color}" />`,
    )
    .join('');
  return {
    attr: '',
    child: `<aapt:attr name="android:fillColor"><gradient android:type="linear" android:startX="${round(x1)}" android:startY="${round(y1)}" android:endX="${round(x2)}" android:endY="${round(y2)}">${stops}</gradient></aapt:attr>`,
  };
}

/** Semua bentuk di dalam logo, berurutan dari yang paling belakang. */
function shapes(svg: string): string[] {
  const gradients = readGradients(svg);
  const body = svg.replace(/<defs>[\s\S]*?<\/defs>/, '');
  const groups: Attrs[] = [];
  const result: string[] = [];
  for (const [, closing, tag, source] of body.matchAll(
    /<(\/?)(g|rect|circle|path)\b([^>]*)>/g,
  )) {
    if (tag === 'g') {
      if (closing) groups.pop();
      else groups.push(attributes(source));
      continue;
    }
    const inherited = Object.assign(
      {},
      ...groups.map(({ fill }) => (fill ? { fill } : {})),
    ) as Attrs;
    const a = { ...inherited, ...attributes(source) };
    const data =
      tag === 'path'
        ? a.d.replace(/\s+/g, ' ').trim()
        : tag === 'rect'
          ? rectPath(a)
          : circlePath(a);
    const box =
      tag === 'path'
        ? pathBox(data)
        : tag === 'rect'
          ? { x1: +a.x, y1: +a.y, x2: +a.x + +a.width, y2: +a.y + +a.height }
          : {
              x1: +a.cx - +a.r,
              y1: +a.cy - +a.r,
              x2: +a.cx + +a.r,
              y2: +a.cy + +a.r,
            };
    const fill = fillTag(a.fill ?? '#000000', box, gradients);
    const stroke =
      a.stroke && a.stroke !== 'none'
        ? ` android:strokeColor="${a.stroke}" android:strokeWidth="${a['stroke-width'] ?? 1}"` +
          (a['stroke-linejoin']
            ? ` android:strokeLineJoin="${a['stroke-linejoin']}"`
            : '') +
          (a['stroke-linecap']
            ? ` android:strokeLineCap="${a['stroke-linecap']}"`
            : '')
        : '';
    const rule =
      a['fill-rule'] === 'evenodd' ? ' android:fillType="evenOdd"' : '';
    let xml = `<path android:pathData="${data}"${fill.attr}${stroke}${rule}${fill.child ? `>${fill.child}</path>` : ' />'}`;
    for (const { transform } of groups) {
      if (!transform) continue;
      const move = /^translate\(([-\d.]+),\s*([-\d.]+)\)$/.exec(transform);
      if (!move) throw new Error(`Transform "${transform}" belum didukung.`);
      xml = `<group android:translateX="${move[1]}" android:translateY="${move[2]}">${xml}</group>`;
    }
    result.push(xml);
  }
  return result;
}

/** `span` = lebar kanvas dalam satuan logo; titik tengahnya pusat logo kecuali diminta lain. */
function vector(
  sizeDp: number,
  span: number,
  content: string[],
  [cx, cy] = [300, 300],
): string {
  const moveX = round(span / 2 - cx);
  const moveY = round(span / 2 - cy);
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt"
    android:width="${sizeDp}dp" android:height="${sizeDp}dp"
    android:viewportWidth="${round(span)}" android:viewportHeight="${round(span)}">
  <group android:translateX="${moveX}" android:translateY="${moveY}">
    ${content.join('\n    ')}
  </group>
</vector>
`;
}

/** Mahkota, wajah, dan sayap berwarna putih polos: Android hanya memakai bentuknya. */
const LOGAM_DAN_KULIT =
  /^(url\(#(goldMain|goldShade|skinLight)\)|#(FFE866|E3A468|D48E50|E8AE74))$/;

function silhouette(svg: string): string[] {
  const figure = svg.slice(0, svg.indexOf('<g id="tetuko-logo-text"'));
  return [...figure.matchAll(/<path\b([^>]*)>/g)]
    .map(([, source]) => attributes(source))
    .filter((a) => LOGAM_DAN_KULIT.test(a.fill ?? ''))
    .map(
      (a) =>
        `<path android:pathData="${a.d.replace(/\s+/g, ' ').trim()}" android:fillColor="#FFFFFF" />`,
    );
}

export function androidDrawables(svg: string): Record<string, string> {
  const all = shapes(svg);
  // Dua bentuk pertama adalah bingkai dan latar lencana; di ikon adaptif bentuknya ditentukan peluncur.
  const [frame, background, ...figure] = all;
  // Potongan lencana di SVG, supaya latar tulisan tidak keluar dari sudut membulatnya.
  const badge = /<clipPath id="badgeClip">\s*<rect\b([^>]*)\/>/.exec(svg);
  if (!badge) throw new Error('clipPath badgeClip tidak ditemukan di logo.');
  const clip = rectPath(attributes(badge[1]));
  const fullBleed = background.replace(
    /android:pathData="[^"]*"/,
    'android:pathData="M -200 -200 H 800 V 800 H -200 Z"',
  );
  return {
    tetuko_icon_background: vector(108, 766, [fullBleed]),
    tetuko_icon_foreground: vector(108, 766, figure),
    tetuko_icon_monochrome: vector(108, 766, silhouette(svg)),
    ic_tetuko_notif: vector(24, 350, silhouette(svg), [324, 264]),
    // Lencana 132dp di tengah kanvas 288dp: sama persis dengan logo di index.html.
    tetuko_splash: vector(288, (288 / 132) * 436, [
      frame,
      `<group><clip-path android:pathData="${clip}" />${[background, ...figure].join('')}</group>`,
    ]),
  };
}
