// Small drawn icons (consistent stroke, rounded ends) instead of font glyphs,
// which render differently from system to system.
const NS = "http://www.w3.org/2000/svg";

function svg(tag: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function icon(size: number, strokeWidth: number, ...children: SVGElement[]): SVGElement {
  const root = svg("svg", {
    viewBox: "0 0 24 24",
    width: String(size),
    height: String(size),
    fill: "none",
    stroke: "currentColor",
    "stroke-width": String(strokeWidth),
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false",
  });
  root.append(...children);
  return root;
}

export function checkIcon(size = 18): SVGElement {
  return icon(size, 3, svg("path", { d: "M5 12.5l4.5 4.5L19 7" }));
}

export function crossIcon(size = 18): SVGElement {
  return icon(size, 3, svg("path", { d: "M6 6l12 12M18 6L6 18" }));
}

export function sunIcon(): SVGElement {
  const rays = [
    [12, 2, 12, 5],
    [12, 19, 12, 22],
    [2, 12, 5, 12],
    [19, 12, 22, 12],
    [4.9, 4.9, 7, 7],
    [17, 17, 19.1, 19.1],
    [4.9, 19.1, 7, 17],
    [17, 7, 19.1, 4.9],
  ];
  return icon(
    18,
    2,
    svg("circle", { cx: "12", cy: "12", r: "4" }),
    ...rays.map(([x1, y1, x2, y2]) => svg("line", { x1: String(x1), y1: String(y1), x2: String(x2), y2: String(y2) })),
  );
}

export function moonIcon(): SVGElement {
  return icon(18, 2, svg("path", { d: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" }));
}
