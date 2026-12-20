import React, { useId, useMemo } from 'react';

const SVG_TAG_MAP: Record<string, string> = {
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  clippath: 'clipPath',
  fedropshadow: 'feDropShadow',
  fegaussianblur: 'feGaussianBlur',
  feoffset: 'feOffset',
  feblend: 'feBlend',
  fecolormatrix: 'feColorMatrix',
  femerge: 'feMerge',
  femergenode: 'feMergeNode',
  feflood: 'feFlood',
  fecomposite: 'feComposite',
  textpath: 'textPath',
  foreignobject: 'foreignObject',
};

const SVG_ATTR_MAP: Record<string, string> = {
  'stroke-width': 'strokeWidth',
  'stroke-opacity': 'strokeOpacity',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-dashoffset': 'strokeDashoffset',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'fill-opacity': 'fillOpacity',
  'fill-rule': 'fillRule',
  'clip-rule': 'clipRule',
  'clip-path': 'clipPath',
  'text-anchor': 'textAnchor',
  'dominant-baseline': 'dominantBaseline',
  'font-family': 'fontFamily',
  'font-size': 'fontSize',
  'font-weight': 'fontWeight',
  'letter-spacing': 'letterSpacing',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity',
  'flood-color': 'floodColor',
  'flood-opacity': 'floodOpacity',
  stddeviation: 'stdDeviation',
  viewbox: 'viewBox',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  spreadmethod: 'spreadMethod',
  filterunits: 'filterUnits',
  clippathunits: 'clipPathUnits',
  patternunits: 'patternUnits',
  preserveaspectratio: 'preserveAspectRatio',
  class: 'className',
};

const KNOWN_IDS = ['bgGrad', 'accentStroke', 'accentGlow', 'centerVignette', 'crispShadow', 'softShadow', 'pOrb'];

function scopeSvgIds(svg: string, prefix: string): string {
  let out = svg;
  for (const id of KNOWN_IDS) {
    out = out
      .replaceAll(`id="${id}"`, `id="${prefix}_${id}"`)
      .replaceAll(`url(#${id})`, `url(#${prefix}_${id})`);
  }
  return out;
}

function domNodeToReact(node: ChildNode, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }
  const el = node as Element;
  const rawTag = el.tagName.toLowerCase();
  const tag = SVG_TAG_MAP[rawTag] || rawTag;
  const props: Record<string, unknown> = { key };

  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i];
    const mapped = SVG_ATTR_MAP[attr.name] || SVG_ATTR_MAP[attr.name.toLowerCase()] || attr.name;
    props[mapped] = attr.value;
  }

  const children: React.ReactNode[] = [];
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = domNodeToReact(el.childNodes[i], `${key}_${i}`);
    if (child !== null && child !== undefined) {
      children.push(child);
    }
  }
  return React.createElement(tag, props, children.length > 0 ? children : undefined);
}

interface SvgVectorLayerProps {
  svg: string;
  className?: string;
}

export const SvgVectorLayer: React.FC<SvgVectorLayerProps> = ({ svg, className = 'w-full h-full block' }) => {
  const rawId = useId();
  const prefix = useMemo(() => `dm_${rawId.replace(/[^a-zA-Z0-9]/g, '')}`, [rawId]);

  const element = useMemo(() => {
    const scoped = scopeSvgIds(svg, prefix);
    const parser = new DOMParser();
    const doc = parser.parseFromString(scoped, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'svg') {
      return null;
    }
    const props: Record<string, unknown> = {
      className,
      preserveAspectRatio: 'xMidYMid meet',
    };
    for (let i = 0; i < root.attributes.length; i++) {
      const attr = root.attributes[i];
      if (attr.name === 'xmlns' || attr.name === 'width' || attr.name === 'height') continue;
      const mapped = SVG_ATTR_MAP[attr.name] || SVG_ATTR_MAP[attr.name.toLowerCase()] || attr.name;
      props[mapped] = attr.value;
    }
    const children: React.ReactNode[] = [];
    for (let i = 0; i < root.childNodes.length; i++) {
      const child = domNodeToReact(root.childNodes[i], `${prefix}_c_${i}`);
      if (child !== null && child !== undefined) {
        children.push(child);
      }
    }
    return React.createElement('svg', props, children);
  }, [svg, prefix, className]);

  return <>{element}</>;
};
