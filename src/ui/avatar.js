// Pakhet Avatar Stüdyosu — Detaylı, katmanlı, gölgelendirmeli illüstrasyon avatar motoru
// + Samsung AR Emoji / iPhone Memoji / Galeri fotoğrafı aktarımı
// + Aktif ünvana ve baskın ürün/yemek grubuna göre detaylı kıyafet & aksesuar giydirme!
import { S, userOf, progressOf, saveMe } from '../lib/state.js';
import { frameOf } from '../lib/game.js';
import { squareAvatar } from '../lib/photo.js';
import { esc } from '../lib/text.js';

export const AVATAR_OPTS = {
  skins: [
    { id: 's1', base: '#FDE4CE', hi: '#FFF2E6', sh: '#E5B893', blush: '#F48FB1' },
    { id: 's2', base: '#F4C7A1', hi: '#FDE0C6', sh: '#D69A6B', blush: '#EC7C8C' },
    { id: 's3', base: '#E2A874', hi: '#F2C598', sh: '#BE7F4B', blush: '#D96B72' },
    { id: 's4', base: '#C5844E', hi: '#D99E6A', sh: '#9B5F2E', blush: '#BA5659' },
    { id: 's5', base: '#8F562C', hi: '#A86D40', sh: '#683A18', blush: '#993E43' },
    { id: 's6', base: '#FCECE2', hi: '#FFF7F2', sh: '#E2C3B2', blush: '#F29BB0' },
  ],
  hairs: [
    { id: 'modern', label: 'Modern' },
    { id: 'fade', label: 'Yanı Kısa' },
    { id: 'wavy', label: 'Dalgalı' },
    { id: 'bob', label: 'Küt' },
    { id: 'curly', label: 'Bukleli' },
    { id: 'ponytail', label: 'At Kuyruğu' },
    { id: 'bun', label: 'Topuz' },
    { id: 'buzz', label: 'Kısa' },
  ],
  hairColors: [
    { id: 'hc1', base: '#1E191C', hi: '#41383E' },
    { id: 'hc2', base: '#492B1B', hi: '#734832' },
    { id: 'hc3', base: '#8E4B23', hi: '#B96E3F' },
    { id: 'hc4', base: '#C78F2F', hi: '#E7B75B' },
    { id: 'hc5', base: '#8C1B26', hi: '#BE3542' },
    { id: 'hc6', base: '#555E6B', hi: '#828D9C' },
    { id: 'hc7', base: '#D8CFCB', hi: '#F5F0EE' },
  ],
  eyeColors: [
    { id: 'ec1', color: '#B57B10', label: 'Aslan Altını' },
    { id: 'ec2', color: '#4B2E1E', label: 'Kahve' },
    { id: 'ec3', color: '#3E6B48', label: 'Yeşil' },
    { id: 'ec4', color: '#2E6295', label: 'Mavi' },
    { id: 'ec5', color: '#6E5228', label: 'Ela' },
    { id: 'ec6', color: '#1F1A1D', label: 'Koyu' },
  ],
  eyes: [
    { id: 'bright', label: 'Canlı' },
    { id: 'focused', label: 'Keskin' },
    { id: 'warm', label: 'Sıcak' },
    { id: 'wink', label: 'Göz Kırp' },
    { id: 'cat', label: 'Avcı Bakış' },
  ],
  brows: [
    { id: 'natural', label: 'Doğal' },
    { id: 'sharp', label: 'Keskin' },
    { id: 'arched', label: 'Kavisli' },
    { id: 'thick', label: 'Kalın' },
  ],
  mouths: [
    { id: 'smile', label: 'Gülümse' },
    { id: 'grin', label: 'Neşeli' },
    { id: 'confident', label: 'Özgüvenli' },
    { id: 'cool', label: 'Havalı' },
    { id: 'curious', label: 'Meraklı' },
  ],
  beards: [
    { id: 'none', label: 'Yok' },
    { id: 'stubble', label: 'Kirli' },
    { id: 'full', label: 'Sakal' },
    { id: 'mustache', label: 'Bıyık' },
  ],
  glasses: [
    { id: 'none', label: 'Yok' },
    { id: 'gold', label: 'Altın Yuvarlak' },
    { id: 'madder', label: 'Bordo Kemik' },
    { id: 'shades', label: 'Güneş' },
  ],
  bgs: [
    { id: 'bg1', a: '#FDF0D5', b: '#F3D69A', ring: '#D59F0F' }, // Savanna Gold
    { id: 'bg2', a: '#FCE9EC', b: '#F2C6CD', ring: '#A31621' }, // Madder Blush
    { id: 'bg3', a: '#EAF4FA', b: '#C7E0F2', ring: '#2563EB' }, // Sky
    { id: 'bg4', a: '#E8F7EF', b: '#BDE8D1', ring: '#15803D' }, // Oasis
    { id: 'bg5', a: '#F3ECFA', b: '#DAC8F2', ring: '#7C3AED' }, // Royal Violet
    { id: 'bg6', a: '#331217', b: '#5A1922', ring: '#D59F0F' }, // Night Madder
  ],
};

export const DEFAULT_AVATAR_CFG = {
  skin: 's2',
  hair: 'modern',
  hairColor: 'hc1',
  eyeColor: 'ec1',
  eyes: 'bright',
  brows: 'natural',
  mouth: 'smile',
  beard: 'none',
  glasses: 'none',
  bg: 'bg1',
};

let uidSeq = 0;

function pickOpt(list, val, fallbackKey = 'id') {
  if (!val) return list[0];
  return list.find((x) => x[fallbackKey] === val || x.base === val || x.color === val) || list[0];
}

function costumeMeta(progress) {
  const dom = progress?.dominantDomain;
  const costume = dom?.costume || 'default';
  const rankName = progress?.level?.name || 'Çırak';

  const OUTFITS = {
    otomotiv: { style: 'overalls', suit: '#1E40AF', suitDark: '#172554', shirt: '#E2E8F0', trim: '#D59F0F', hat: 'cap', hatColor: '#1E40AF', prop: 'wrench', label: 'Otomotiv Ustası Tulumu' },
    hirdavat: { style: 'vest', suit: '#9A3412', suitDark: '#6C250B', shirt: '#FEF3C7', trim: '#F59E0B', hat: 'hardhat', hatColor: '#EAB308', prop: 'wrench', label: 'Yapı & Hırdavat Yeleği' },
    firin: { style: 'chef', suit: '#FFFFFF', suitDark: '#E5DCE0', shirt: '#A31621', trim: '#D59F0F', hat: 'chef', hatColor: '#FFFFFF', prop: 'whisk', label: 'Fırın Şefi Ceketi' },
    tatli: { style: 'chef', suit: '#FFF5F7', suitDark: '#F2D5DC', shirt: '#BE185D', trim: '#D59F0F', hat: 'chef', hatColor: '#FFFFFF', prop: 'whisk', label: 'Pastacı Şef Ceketi' },
    corba: { style: 'chef', suit: '#8B1520', suitDark: '#5D0D15', shirt: '#FCF7F8', trim: '#D59F0F', hat: 'chef', hatColor: '#FFFFFF', prop: 'ladle', label: 'Çorba Ustası Önlüğü' },
    et: { style: 'apron', suit: '#6D1119', suitDark: '#470A10', shirt: '#2A0D12', trim: '#D59F0F', hat: 'none', hatColor: '', prop: 'ladle', label: 'Ocakbaşı Önlüğü' },
    kahve: { style: 'apron', suit: '#4A2511', suitDark: '#2E1608', shirt: '#FCF7F8', trim: '#D59F0F', hat: 'beret', hatColor: '#5C3118', prop: 'cup', label: 'Barista Önlüğü' },
    kozmetik: { style: 'collar', suit: '#9D174D', suitDark: '#6B0F35', shirt: '#FCE7F3', trim: '#F5C451', hat: 'sparkle', hatColor: '#F472B6', prop: 'mirror', label: 'Stil & Bakım Kombini' },
    yayin: { style: 'blazer', suit: '#312E81', suitDark: '#1E1B4B', shirt: '#FCF7F8', trim: '#D59F0F', hat: 'beret', hatColor: '#3730A3', prop: 'book', label: 'Yayın & Okur Ceketi' },
    elektronik: { style: 'hoodie', suit: '#1E293B', suitDark: '#0F172A', shirt: '#38BDF8', trim: '#38BDF8', hat: 'headset', hatColor: '#0EA5E9', prop: 'bolt', label: 'Teknoloji Kombini' },
    saglik: { style: 'blazer', suit: '#FFFFFF', suitDark: '#DCEAE8', shirt: '#0F766E', trim: '#0D9488', hat: 'none', hatColor: '', prop: 'cross', label: 'Sağlık Rehberi Önlüğü' },
    spor: { style: 'hoodie', suit: '#047857', suitDark: '#064E3B', shirt: '#D1FAE5', trim: '#D59F0F', hat: 'headband', hatColor: '#D59F0F', prop: 'compass', label: 'Outdoor Avcı Kombini' },
    pazar: { style: 'apron', suit: '#166534', suitDark: '#14532D', shirt: '#FEFCE8', trim: '#D59F0F', hat: 'cap', hatColor: '#15803D', prop: 'compass', label: 'Pazar & Gurme Önlüğü' },
    tekstil: { style: 'collar', suit: '#5B21B6', suitDark: '#3B0764', shirt: '#F5F3FF', trim: '#D59F0F', hat: 'beret', hatColor: '#6D28D9', prop: 'compass', label: 'Stil & Tasarım Ceketi' },
    ev: { style: 'apron', suit: '#0F766E', suitDark: '#115E59', shirt: '#FCF7F8', trim: '#D59F0F', hat: 'none', hatColor: '', prop: 'compass', label: 'Atölye Önlüğü' },
    default: { style: 'scout', suit: '#A31621', suitDark: '#6E0E16', shirt: '#F4E5E7', trim: '#D59F0F', hat: 'none', hatColor: '', prop: 'compass', label: 'Pakhet Avcı Eşarbı' },
  };
  const base = OUTFITS[costume] || OUTFITS.default;

  const rankProp = (rankName === 'Dedektif' || rankName === 'Kaşif' || rankName === 'İzci' || rankName === 'Avcı')
    ? 'magnifier'
    : (rankName === 'Efsane' || rankName === 'Pir')
      ? 'crown'
      : base.prop;

  return { ...base, prop: rankProp, rankName, domainPrefix: dom?.prefix || '' };
}

function backHairSvg(style, hc) {
  if (style === 'wavy') {
    return `<path d="M30 58 C24 80 28 106 38 116 L102 116 C112 106 116 80 110 58 C108 32 90 20 70 20 C50 20 32 32 30 58 Z" fill="${hc.base}"/>
      <path d="M35 66 C32 82 35 98 42 110" stroke="${hc.hi}" stroke-width="3.5" fill="none" stroke-linecap="round" opacity="0.45"/>
      <path d="M105 66 C108 82 105 98 98 110" stroke="${hc.hi}" stroke-width="3.5" fill="none" stroke-linecap="round" opacity="0.45"/>`;
  }
  if (style === 'bob') {
    return `<path d="M31 56 C27 76 31 94 42 98 L98 98 C109 94 113 76 109 56 C106 31 90 21 70 21 C50 21 34 31 31 56 Z" fill="${hc.base}"/>`;
  }
  if (style === 'ponytail') {
    return `<path d="M96 42 C116 42 122 68 112 94 C105 84 102 68 96 58 Z" fill="${hc.base}"/>
      <circle cx="98" cy="46" r="5" fill="#D59F0F"/>`;
  }
  if (style === 'bun') {
    return `<circle cx="70" cy="20" r="16" fill="${hc.base}"/>
      <path d="M58 18 Q70 9 82 18" stroke="${hc.hi}" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.55"/>
      <path d="M55 28 Q70 24 85 28" stroke="#D59F0F" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
  }
  if (style === 'curly') {
    return `<g fill="${hc.base}">
      <circle cx="38" cy="46" r="14"/><circle cx="102" cy="46" r="14"/>
      <circle cx="36" cy="64" r="12"/><circle cx="104" cy="64" r="12"/>
    </g>`;
  }
  return '';
}

function frontHairSvg(style, hc) {
  switch (style) {
    case 'fade':
      return `<path d="M41 52 C41 31 53 23 70 23 C87 23 99 31 99 52 C95 40 85 37 70 38 C55 37 45 40 41 52 Z" fill="${hc.base}"/>
        <path d="M50 32 C60 26 80 26 90 32" stroke="${hc.hi}" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.5"/>`;
    case 'wavy':
      return `<path d="M36 58 C36 29 52 22 70 22 C88 22 104 29 104 58 C95 43 81 40 70 43 C58 38 45 43 36 58 Z" fill="${hc.base}"/>
        <path d="M46 34 C58 27 80 28 92 36" stroke="${hc.hi}" stroke-width="3.6" fill="none" stroke-linecap="round" opacity="0.5"/>`;
    case 'bob':
      return `<path d="M36 58 C36 28 53 22 70 22 C87 22 104 28 104 58 C95 45 83 39 70 40 C57 39 45 45 36 58 Z" fill="${hc.base}"/>
        <path d="M48 33 Q70 26 92 33" stroke="${hc.hi}" stroke-width="3.5" fill="none" stroke-linecap="round" opacity="0.45"/>`;
    case 'curly':
      return `<g fill="${hc.base}">
        <circle cx="46" cy="36" r="12"/><circle cx="60" cy="28" r="13"/><circle cx="77" cy="27" r="13"/>
        <circle cx="92" cy="35" r="12"/><circle cx="70" cy="34" r="10"/>
      </g>
      <path d="M54 25 Q66 20 78 24" stroke="${hc.hi}" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.55"/>`;
    case 'ponytail':
    case 'bun':
      return `<path d="M38 56 C38 29 53 23 70 23 C87 23 102 29 102 56 C94 42 82 37 70 37 C58 37 46 42 38 56 Z" fill="${hc.base}"/>
        <path d="M50 32 Q70 26 90 32" stroke="${hc.hi}" stroke-width="3.2" fill="none" stroke-linecap="round" opacity="0.48"/>`;
    case 'buzz':
      return `<path d="M41 53 C42 32 54 26 70 26 C86 26 98 32 99 53 C92 43 82 39 70 39 C58 39 48 43 41 53 Z" fill="${hc.base}" opacity="0.92"/>`;
    default: // modern
      return `<path d="M38 56 C37 31 52 20 72 21 C90 22 103 32 102 56 C96 42 87 38 74 37 C63 36 56 41 48 45 C44 47 41 51 38 56 Z" fill="${hc.base}"/>
        <path d="M51 30 C64 24 81 25 91 33" stroke="${hc.hi}" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.55"/>`;
  }
}

function outfitSvg(outfit) {
  const s = outfit.suit;
  const sd = outfit.suitDark;
  const sh = outfit.shirt;
  const tr = outfit.trim;

  if (outfit.style === 'overalls') {
    return `<g>
      <path d="M22 140 C24 111 43 101 70 101 C97 101 116 111 118 140 Z" fill="${sh}"/>
      <path d="M36 140 L40 106 L52 106 L52 117 L88 117 L88 106 L100 106 L104 140 Z" fill="${s}"/>
      <path d="M40 106 L52 106 L52 140 L36 140 Z" fill="${sd}" opacity="0.28"/>
      <rect x="44" y="114" width="6" height="5" rx="1.5" fill="${tr}"/>
      <rect x="90" y="114" width="6" height="5" rx="1.5" fill="${tr}"/>
      <rect x="60" y="122" width="20" height="13" rx="3" fill="${sd}" opacity="0.55"/>
      <line x1="60" y1="125" x2="80" y2="125" stroke="${tr}" stroke-width="1.5"/>
    </g>`;
  }
  if (outfit.style === 'chef') {
    return `<g>
      <path d="M22 140 C24 110 43 101 70 101 C97 101 116 110 118 140 Z" fill="${s}" stroke="${sd}" stroke-width="1.5"/>
      <path d="M56 101 L70 116 L84 101" fill="${sh}"/>
      <line x1="70" y1="114" x2="70" y2="140" stroke="${sd}" stroke-width="2"/>
      <circle cx="62" cy="122" r="2.6" fill="${tr}"/><circle cx="78" cy="122" r="2.6" fill="${tr}"/>
      <circle cx="62" cy="132" r="2.6" fill="${tr}"/><circle cx="78" cy="132" r="2.6" fill="${tr}"/>
    </g>`;
  }
  if (outfit.style === 'blazer') {
    return `<g>
      <path d="M22 140 C24 110 43 101 70 101 C97 101 116 110 118 140 Z" fill="${s}"/>
      <polygon points="56,101 70,124 84,101" fill="${sh}"/>
      <path d="M56 101 L65 123 L50 118 Z" fill="${sd}" opacity="0.65"/>
      <path d="M84 101 L75 123 L90 118 Z" fill="${sd}" opacity="0.65"/>
      <polygon points="67,108 73,108 71.5,123 70,126 68.5,123" fill="${tr}"/>
    </g>`;
  }
  if (outfit.style === 'apron' || outfit.style === 'vest') {
    return `<g>
      <path d="M22 140 C24 110 43 101 70 101 C97 101 116 110 118 140 Z" fill="${sh}"/>
      <path d="M40 140 L44 105 L54 105 L56 116 L84 116 L86 105 L96 105 L100 140 Z" fill="${s}"/>
      <path d="M44 105 L54 105 L54 140 L40 140 Z" fill="${sd}" opacity="0.25"/>
      <rect x="61" y="122" width="18" height="10" rx="2.5" fill="${sd}" opacity="0.45"/>
      <line x1="56" y1="116" x2="84" y2="116" stroke="${tr}" stroke-width="2"/>
    </g>`;
  }
  // Default Pakhet explorer outfit (crimson scout scarf + golden compass clasp!)
  return `<g>
    <path d="M22 140 C24 110 43 101 70 101 C97 101 116 110 118 140 Z" fill="${sh}"/>
    <path d="M38 106 Q70 123 102 106 L96 122 Q70 132 44 122 Z" fill="${s}"/>
    <path d="M62 117 L54 136 L67 128 Z" fill="${sd}"/>
    <path d="M78 117 L86 136 L73 128 Z" fill="${s}"/>
    <circle cx="70" cy="119" r="7" fill="${tr}" stroke="#7A4E0B" stroke-width="1.6"/>
    <circle cx="70" cy="119" r="4.5" fill="#FCF7F8"/>
    <polygon points="70,115.5 71.8,119 70,122.5 68.2,119" fill="#A31621"/>
  </g>`;
}

function eyesSvg(style, eyeCol) {
  const iris = eyeCol.color;
  const oneEye = (cx, cy) => `<g>
    <ellipse cx="${cx}" cy="${cy}" rx="6.2" ry="5.6" fill="#FFFFFF"/>
    <circle cx="${cx}" cy="${cy + 0.3}" r="4.2" fill="${iris}"/>
    <circle cx="${cx}" cy="${cy + 0.4}" r="2.2" fill="#181214"/>
    <circle cx="${cx + 1.5}" cy="${cy - 1.3}" r="1.4" fill="#FFFFFF"/>
    <circle cx="${cx - 1.4}" cy="${cy + 1.4}" r="0.7" fill="#FFFFFF" opacity="0.8"/>
    <path d="M${cx - 6.6} ${cy - 0.5} Q${cx} ${cy - 6.8} ${cx + 6.6} ${cy - 0.5}" fill="none" stroke="#23181B" stroke-width="2.2" stroke-linecap="round"/>
  </g>`;

  if (style === 'wink') {
    return `${oneEye(56, 67)}
      <path d="M77 67.5 Q84 62 91 67.5" fill="none" stroke="#23181B" stroke-width="2.8" stroke-linecap="round"/>`;
  }
  if (style === 'focused') {
    return `${oneEye(56, 68)}${oneEye(84, 68)}
      <path d="M49 63 L63 65 M91 63 L77 65" stroke="#23181B" stroke-width="2.3" stroke-linecap="round"/>`;
  }
  if (style === 'cat') {
    return `<g>
      <path d="M49 67 Q56 61 63 67 Q56 72.5 49 67 Z" fill="#FFFFFF"/>
      <circle cx="56" cy="67" r="3.9" fill="${iris}"/><circle cx="56" cy="67" r="2" fill="#181214"/>
      <circle cx="57.4" cy="65.7" r="1.3" fill="#FFFFFF"/>
      <path d="M47.5 65.8 Q56 60 63.5 67" fill="none" stroke="#23181B" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M77 67 Q84 61 91 67 Q84 72.5 77 67 Z" fill="#FFFFFF"/>
      <circle cx="84" cy="67" r="3.9" fill="${iris}"/><circle cx="84" cy="67" r="2" fill="#181214"/>
      <circle cx="85.4" cy="65.7" r="1.3" fill="#FFFFFF"/>
      <path d="M76.5 67 Q84 60 92.5 65.8" fill="none" stroke="#23181B" stroke-width="2.4" stroke-linecap="round"/>
    </g>`;
  }
  if (style === 'warm') {
    return `${oneEye(56, 67.5)}${oneEye(84, 67.5)}`;
  }
  return `${oneEye(56, 67)}${oneEye(84, 67)}`;
}

function browsSvg(style, hc) {
  const c = hc.base;
  if (style === 'sharp') {
    return `<path d="M49 58 L63 60.5" stroke="${c}" stroke-width="3" stroke-linecap="round"/>
      <path d="M91 58 L77 60.5" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (style === 'arched') {
    return `<path d="M48 60 Q56 54 63 58" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M77 58 Q84 54 92 60" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  if (style === 'thick') {
    return `<path d="M48 58 Q56 55 63 58" fill="none" stroke="${c}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M77 58 Q84 55 92 58" fill="none" stroke="${c}" stroke-width="4.2" stroke-linecap="round"/>`;
  }
  return `<path d="M49 59 Q56 55.5 63 58.5" fill="none" stroke="${c}" stroke-width="2.9" stroke-linecap="round"/>
    <path d="M77 58.5 Q84 55.5 91 59" fill="none" stroke="${c}" stroke-width="2.9" stroke-linecap="round"/>`;
}

function beardSvg(style, hc) {
  if (style === 'stubble') {
    return `<path d="M44 74 C45 93 56 101 70 101 C84 101 95 93 96 74 C92 84 82 90 70 90 C58 90 48 84 44 74 Z" fill="${hc.base}" opacity="0.22"/>`;
  }
  if (style === 'full') {
    return `<path d="M43 72 C43 94 55 104 70 104 C85 104 97 94 97 72 C92 81 84 84 78 82 C73 80 67 80 62 82 C56 84 48 81 43 72 Z" fill="${hc.base}" opacity="0.92"/>`;
  }
  if (style === 'mustache') {
    return `<path d="M58 82 Q64 77 70 80 Q76 77 82 82 Q75 84 70 82 Q65 84 58 82 Z" fill="${hc.base}"/>`;
  }
  return '';
}

function mouthSvg(style) {
  if (style === 'grin') {
    return `<path d="M58 82 Q70 94 82 82 Z" fill="#FFFFFF" stroke="#8C2F39" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M62 88 Q70 92 78 88" fill="#E87A88" opacity="0.7"/>`;
  }
  if (style === 'confident') {
    return `<path d="M60 84 Q71 87 81 81" fill="none" stroke="#8C2F39" stroke-width="2.8" stroke-linecap="round"/>`;
  }
  if (style === 'cool') {
    return `<path d="M61 84 L79 83" stroke="#8C2F39" stroke-width="2.8" stroke-linecap="round"/>`;
  }
  if (style === 'curious') {
    return `<ellipse cx="70" cy="84.5" rx="4.2" ry="5" fill="#8C2F39"/>`;
  }
  return `<path d="M59 82 Q70 91 81 82" fill="none" stroke="#8C2F39" stroke-width="2.9" stroke-linecap="round"/>`;
}

function glassesSvg(style) {
  if (style === 'gold') {
    return `<g stroke="#B8830B" stroke-width="2.5" fill="rgba(255,255,255,0.18)">
      <circle cx="56" cy="67" r="9.5"/><circle cx="84" cy="67" r="9.5"/>
      <path d="M65.5 67 Q70 64.5 74.5 67" fill="none"/>
      <line x1="42" y1="65" x2="46.5" y2="66.5"/><line x1="98" y1="65" x2="93.5" y2="66.5"/>
    </g>`;
  }
  if (style === 'madder') {
    return `<g stroke="#A31621" stroke-width="2.8" fill="rgba(255,255,255,0.16)">
      <rect x="45.5" y="59" width="21" height="15" rx="4.5"/>
      <rect x="73.5" y="59" width="21" height="15" rx="4.5"/>
      <line x1="66.5" y1="65.5" x2="73.5" y2="65.5"/>
    </g>`;
  }
  if (style === 'shades') {
    return `<g stroke="#2A0D12" stroke-width="2.4" fill="rgba(34,14,18,0.82)">
      <path d="M45 60 H66 L64 73 Q55 76 47 72 Z"/>
      <path d="M74 60 H95 L93 72 Q85 76 76 73 Z"/>
      <line x1="66" y1="63" x2="74" y2="63"/>
      <line x1="49" y1="63" x2="55" y2="69" stroke="#FFFFFF" stroke-width="1.4" opacity="0.35"/>
      <line x1="78" y1="63" x2="84" y2="69" stroke="#FFFFFF" stroke-width="1.4" opacity="0.35"/>
    </g>`;
  }
  return '';
}

function hatSvg(hat, color) {
  if (hat === 'chef') {
    return `<g>
      <path d="M44 35 C37 22 50 10 61 16 C66 8 81 10 83 18 C95 14 103 26 94 35 L92 43 L48 43 Z" fill="#FFFFFF" stroke="#D9CFD2" stroke-width="2"/>
      <path d="M61 20 L62 35 M78 20 L77 35" stroke="#E7DFE1" stroke-width="1.6" stroke-linecap="round"/>
      <rect x="47" y="38" width="46" height="6.5" rx="3" fill="#FCF7F8" stroke="#D59F0F" stroke-width="1.5"/>
    </g>`;
  }
  if (hat === 'hardhat') {
    return `<g>
      <path d="M39 45 C39 20 101 20 101 45 Z" fill="${color}" stroke="#92400E" stroke-width="2"/>
      <rect x="33" y="42" width="74" height="7" rx="3.5" fill="${color}" stroke="#92400E" stroke-width="1.8"/>
      <rect x="64" y="23" width="12" height="20" rx="3.5" fill="#FEF3C7"/>
    </g>`;
  }
  if (hat === 'cap') {
    return `<g>
      <path d="M40 45 C42 22 98 22 100 45 Z" fill="${color}" stroke="#1E293B" stroke-width="1.8"/>
      <path d="M39 43 Q70 36 112 46 Q92 51 40 48 Z" fill="${color}" stroke="#1E293B" stroke-width="1.7"/>
      <circle cx="70" cy="34" r="5" fill="#D59F0F"/>
    </g>`;
  }
  if (hat === 'beret') {
    return `<path d="M36 44 C34 22 98 16 104 39 C92 45 48 48 36 44 Z" fill="${color}" stroke="#1E1B4B" stroke-width="1.6"/>`;
  }
  if (hat === 'headset') {
    return `<g>
      <path d="M36 66 C36 24 104 24 104 66" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>
      <rect x="29" y="57" width="10" height="22" rx="5" fill="${color}" stroke="#0F172A" stroke-width="1.5"/>
      <rect x="101" y="57" width="10" height="22" rx="5" fill="${color}" stroke="#0F172A" stroke-width="1.5"/>
    </g>`;
  }
  if (hat === 'headband') {
    return `<path d="M41 47 Q70 38 99 47" fill="none" stroke="${color}" stroke-width="6.5" stroke-linecap="round"/>`;
  }
  if (hat === 'sparkle') {
    return `<g><path d="M42 44 Q70 32 98 44" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/>
      <polygon points="70,19 72.5,26 79.5,28.5 72.5,31 70,38 67.5,31 60.5,28.5 67.5,26" fill="#D59F0F" stroke="#A31621" stroke-width="1.2"/></g>`;
  }
  return '';
}

function propSvg(prop) {
  switch (prop) {
    case 'magnifier':
      return `<g transform="translate(105 97)">
        <line x1="9" y1="9" x2="21" y2="21" stroke="#5C2018" stroke-width="6" stroke-linecap="round"/>
        <line x1="9" y1="9" x2="21" y2="21" stroke="#D59F0F" stroke-width="2" stroke-linecap="round"/>
        <circle cx="0" cy="0" r="13" fill="#E0F2FE" stroke="#D59F0F" stroke-width="4"/>
        <circle cx="0" cy="0" r="10.5" fill="none" stroke="#A31621" stroke-width="1.5"/>
        <path d="M-5 -5 A7 7 0 0 1 4 -6" stroke="#FFFFFF" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      </g>`;
    case 'wrench':
      return `<g transform="translate(108 102) rotate(-28)">
        <rect x="-3.5" y="-14" width="7" height="28" rx="3.5" fill="#CBD5E1" stroke="#334155" stroke-width="1.8"/>
        <circle cx="0" cy="-14" r="8" fill="#CBD5E1" stroke="#334155" stroke-width="1.8"/>
        <rect x="-3.5" y="-22" width="7" height="8" fill="#FCF7F8"/>
      </g>`;
    case 'ladle':
      return `<g transform="translate(108 102) rotate(-18)">
        <rect x="-2.4" y="-16" width="4.8" height="24" rx="2.4" fill="#CBD5E1" stroke="#334155" stroke-width="1.5"/>
        <path d="M-9 7 A9 8 0 0 0 9 7 Z" fill="#D59F0F" stroke="#7A4E0B" stroke-width="1.8"/>
      </g>`;
    case 'whisk':
      return `<g transform="translate(108 102) rotate(-20)">
        <rect x="-3" y="2" width="6" height="16" rx="3" fill="#A31621"/>
        <ellipse cx="0" cy="-7" rx="7" ry="10.5" fill="none" stroke="#64748B" stroke-width="1.8"/>
        <line x1="0" y1="-17.5" x2="0" y2="2" stroke="#64748B" stroke-width="1.6"/>
      </g>`;
    case 'cup':
      return `<g transform="translate(106 102)">
        <rect x="-8" y="-7" width="16" height="16" rx="3.5" fill="#FFFFFF" stroke="#78350F" stroke-width="2"/>
        <path d="M8 -3 C14 -3 14 5 8 5" fill="none" stroke="#78350F" stroke-width="2"/>
        <path d="M-3 -11 Q-1 -16 -3 -20 M3 -11 Q5 -16 3 -20" stroke="#D59F0F" stroke-width="2" fill="none" stroke-linecap="round"/>
      </g>`;
    case 'book':
      return `<g transform="translate(106 104)">
        <rect x="-10" y="-9" width="20" height="16" rx="3" fill="#3730A3" stroke="#1E1B4B" stroke-width="1.8"/>
        <line x1="0" y1="-9" x2="0" y2="7" stroke="#D59F0F" stroke-width="2.2"/>
      </g>`;
    case 'bolt':
      return `<g transform="translate(108 102)"><polygon points="0,-14 -8,2 0,2 -2,14 9,-2 1,-2" fill="#D59F0F" stroke="#7A4E0B" stroke-width="1.6"/></g>`;
    case 'crown':
      return `<g transform="translate(107 100)"><polygon points="-10,7 -12,-7 -5,-1 0,-11 5,-1 12,-7 10,7" fill="#D59F0F" stroke="#7A4E0B" stroke-width="1.8"/></g>`;
    case 'mirror':
      return `<g transform="translate(107 102)"><circle cx="0" cy="-4" r="9.5" fill="#FCE7F3" stroke="#D59F0F" stroke-width="2.8"/><rect x="-2.2" y="5.5" width="4.4" height="11" rx="2.2" fill="#A31621"/></g>`;
    case 'cross':
      return `<g transform="translate(107 102)"><circle cx="0" cy="0" r="11" fill="#FFFFFF" stroke="#0D9488" stroke-width="2.4"/><path d="M0 -6 V6 M-6 0 H6" stroke="#0D9488" stroke-width="3.2" stroke-linecap="round"/></g>`;
    default:
      return `<g transform="translate(107 102)">
        <circle cx="0" cy="0" r="11.5" fill="#FCF7F8" stroke="#D59F0F" stroke-width="3"/>
        <polygon points="0,-7.5 3.6,0 0,7.5 -3.6,0" fill="#A31621"/>
        <circle cx="0" cy="0" r="2" fill="#D59F0F"/>
      </g>`;
  }
}

/**
 * Katmanlı, gölgeli ve ünvan kostümlü stüdyo kalitesinde SVG avatar üretir.
 */
export function buildCharacterSvg(cfg, progress) {
  const c = { ...DEFAULT_AVATAR_CFG, ...(cfg || {}) };
  const skin = pickOpt(AVATAR_OPTS.skins, c.skin);
  const hc = pickOpt(AVATAR_OPTS.hairColors, c.hairColor);
  const ec = pickOpt(AVATAR_OPTS.eyeColors, c.eyeColor);
  const bg = pickOpt(AVATAR_OPTS.bgs, c.bg);
  const outfit = costumeMeta(progress);
  const hasHat = outfit.hat && outfit.hat !== 'none';
  const id = `av${++uidSeq}`;

  return `<svg viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg" class="av-svg" aria-hidden="true">
    <defs>
      <linearGradient id="${id}_bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg.a}"/>
        <stop offset="100%" stop-color="${bg.b}"/>
      </linearGradient>
      <radialGradient id="${id}_skin" cx="42%" cy="35%" r="68%">
        <stop offset="0%" stop-color="${skin.hi}"/>
        <stop offset="68%" stop-color="${skin.base}"/>
        <stop offset="100%" stop-color="${skin.sh}"/>
      </radialGradient>
      <clipPath id="${id}_clip"><circle cx="70" cy="70" r="70"/></clipPath>
    </defs>
    <g clip-path="url(#${id}_clip)">
      <rect width="140" height="140" fill="url(#${id}_bg)"/>
      <circle cx="70" cy="70" r="56" fill="none" stroke="${bg.ring}" stroke-width="1.2" opacity="0.22" stroke-dasharray="4 6"/>
      ${backHairSvg(c.hair, hc)}
      ${outfitSvg(outfit)}
      <!-- Boyun + çene gölgesi -->
      <rect x="59" y="88" width="22" height="22" rx="10" fill="${skin.base}"/>
      <ellipse cx="70" cy="96" rx="12" ry="6" fill="${skin.sh}" opacity="0.55"/>
      <!-- Kulaklar -->
      <circle cx="40" cy="69" r="7.5" fill="${skin.base}"/>
      <circle cx="41" cy="69.5" r="4" fill="${skin.sh}" opacity="0.45"/>
      <circle cx="100" cy="69" r="7.5" fill="${skin.base}"/>
      <circle cx="99" cy="69.5" r="4" fill="${skin.sh}" opacity="0.45"/>
      <!-- Şekilli yüz konturu -->
      <path d="M41 64 C41 42 54 34 70 34 C86 34 99 42 99 64 C99 84 87 98 70 98 C53 98 41 84 41 64 Z" fill="url(#${id}_skin)"/>
      <!-- Yanak sıcaklığı -->
      <ellipse cx="49" cy="75" rx="6" ry="3.6" fill="${skin.blush}" opacity="0.32"/>
      <ellipse cx="91" cy="75" rx="6" ry="3.6" fill="${skin.blush}" opacity="0.32"/>
      <!-- Burun gölgesi -->
      <path d="M70 67 L68 74.5 Q70 76.5 72.5 74.5" fill="none" stroke="${skin.sh}" stroke-width="2.1" stroke-linecap="round"/>
      ${beardSvg(c.beard, hc)}
      ${frontHairSvg(c.hair, hc)}
      ${browsSvg(c.brows, hc)}
      ${eyesSvg(c.eyes, ec)}
      ${glassesSvg(c.glasses)}
      ${mouthSvg(c.mouth)}
      ${hasHat ? hatSvg(outfit.hat, outfit.hatColor) : ''}
      ${propSvg(outfit.prop)}
    </g>
  </svg>`;
}

function buildPhotoCostumeHtml(imgUrl, progress) {
  const outfit = costumeMeta(progress);
  return `<div class="av-photo-wrap">
    <img src="${imgUrl}" alt="" />
    <svg viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg" class="av-overlay-svg" aria-hidden="true">
      <path d="M16 128 Q70 104 124 128 L136 144 L4 144 Z" fill="${outfit.suit}" opacity="0.94"/>
      <path d="M42 119 L49 140 M98 119 L91 140" stroke="${outfit.trim}" stroke-width="4" stroke-linecap="round"/>
      ${outfit.hat && outfit.hat !== 'none' ? `<g transform="translate(0 -5) scale(0.92) translate(6 0)">${hatSvg(outfit.hat, outfit.hatColor)}</g>` : ''}
      ${propSvg(outfit.prop)}
    </svg>
  </div>`;
}

export function renderAvatarHtml(uid, size = '') {
  const u = userOf(uid);
  const p = progressOf(uid);
  const fr = frameOf(p.level.n);
  let inner;
  if (u.avatar) {
    inner = buildPhotoCostumeHtml(u.avatar, p);
  } else if (uid === 'me' || u.avatarConfig) {
    inner = buildCharacterSvg(u.avatarConfig || DEFAULT_AVATAR_CFG, p);
  } else {
    const idx = Math.abs(String(uid).split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
    const autoCfg = {
      skin: AVATAR_OPTS.skins[idx % AVATAR_OPTS.skins.length].id,
      hair: AVATAR_OPTS.hairs[(idx >> 2) % AVATAR_OPTS.hairs.length].id,
      hairColor: AVATAR_OPTS.hairColors[(idx >> 3) % AVATAR_OPTS.hairColors.length].id,
      eyeColor: AVATAR_OPTS.eyeColors[(idx >> 4) % AVATAR_OPTS.eyeColors.length].id,
      eyes: AVATAR_OPTS.eyes[(idx >> 5) % AVATAR_OPTS.eyes.length].id,
      brows: AVATAR_OPTS.brows[(idx >> 2) % AVATAR_OPTS.brows.length].id,
      mouth: AVATAR_OPTS.mouths[(idx >> 6) % AVATAR_OPTS.mouths.length].id,
      beard: idx % 7 === 0 ? 'stubble' : 'none',
      glasses: idx % 5 === 0 ? 'gold' : 'none',
      bg: AVATAR_OPTS.bgs[idx % AVATAR_OPTS.bgs.length].id,
    };
    inner = buildCharacterSvg(autoCfg, p);
  }
  return `<span class="av ${size} ${fr}">${inner}</span>`;
}

/**
 * Sekmeli, zengin Pakhet Avatar Stüdyosu + Rastgele Tasarla + Samsung/iPhone Avatar Aktarma
 */
export function openAvatarStudio(openPage, icons, toast, goBack, onSaved) {
  const p = progressOf('me');
  const outfit = costumeMeta(p);
  let mode = S.me?.avatar ? 'photo' : 'builder';
  let tab = 'face'; // 'face' | 'hair' | 'eyes' | 'style'
  let photoData = S.me?.avatar || null;
  let cfg = { ...DEFAULT_AVATAR_CFG, ...(S.me?.avatarConfig || {}) };

  const randomize = () => {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)].id;
    cfg = {
      skin: pick(AVATAR_OPTS.skins),
      hair: pick(AVATAR_OPTS.hairs),
      hairColor: pick(AVATAR_OPTS.hairColors),
      eyeColor: pick(AVATAR_OPTS.eyeColors),
      eyes: pick(AVATAR_OPTS.eyes),
      brows: pick(AVATAR_OPTS.brows),
      mouth: pick(AVATAR_OPTS.mouths),
      beard: Math.random() < 0.35 ? pick(AVATAR_OPTS.beards) : 'none',
      glasses: Math.random() < 0.35 ? pick(AVATAR_OPTS.glasses) : 'none',
      bg: pick(AVATAR_OPTS.bgs),
    };
  };

  const tabBody = () => {
    if (tab === 'hair') {
      return `<div class="av-group"><label>Saç Modeli</label><div class="av-chip-grid">${AVATAR_OPTS.hairs.map((h) => `<button type="button" data-hair="${h.id}" class="av-pill ${cfg.hair === h.id ? 'on' : ''}">${h.label}</button>`).join('')}</div></div>
        <div class="av-group"><label>Saç Rengi</label><div class="swatches">${AVATAR_OPTS.hairColors.map((col) => `<button type="button" class="sw ${cfg.hairColor === col.id ? 'on' : ''}" data-hcol="${col.id}" style="background:linear-gradient(135deg,${col.hi},${col.base})"></button>`).join('')}</div></div>
        <div class="av-group"><label>Sakal & Bıyık</label><div class="av-chip-grid">${AVATAR_OPTS.beards.map((b) => `<button type="button" data-beard="${b.id}" class="av-pill ${cfg.beard === b.id ? 'on' : ''}">${b.label}</button>`).join('')}</div></div>`;
    }
    if (tab === 'eyes') {
      return `<div class="av-group"><label>Bakış Stili</label><div class="av-chip-grid">${AVATAR_OPTS.eyes.map((e) => `<button type="button" data-eyes="${e.id}" class="av-pill ${cfg.eyes === e.id ? 'on' : ''}">${e.label}</button>`).join('')}</div></div>
        <div class="av-group"><label>Göz Rengi</label><div class="swatches">${AVATAR_OPTS.eyeColors.map((ec) => `<button type="button" class="sw ${cfg.eyeColor === ec.id ? 'on' : ''}" data-ecol="${ec.id}" style="background:${ec.color}"></button>`).join('')}</div></div>
        <div class="av-group"><label>Kaş Şekli</label><div class="av-chip-grid">${AVATAR_OPTS.brows.map((b) => `<button type="button" data-brows="${b.id}" class="av-pill ${cfg.brows === b.id ? 'on' : ''}">${b.label}</button>`).join('')}</div></div>`;
    }
    if (tab === 'style') {
      return `<div class="av-group"><label>Gözlük</label><div class="av-chip-grid">${AVATAR_OPTS.glasses.map((g) => `<button type="button" data-glasses="${g.id}" class="av-pill ${cfg.glasses === g.id ? 'on' : ''}">${g.label}</button>`).join('')}</div></div>
        <div class="av-group"><label>Arka Plan</label><div class="swatches">${AVATAR_OPTS.bgs.map((col) => `<button type="button" class="sw ${cfg.bg === col.id ? 'on' : ''}" data-bg="${col.id}" style="background:linear-gradient(135deg,${col.a},${col.b})"></button>`).join('')}</div></div>`;
    }
    return `<div class="av-group"><label>Ten Rengi</label><div class="swatches">${AVATAR_OPTS.skins.map((s) => `<button type="button" class="sw ${cfg.skin === s.id ? 'on' : ''}" data-skin="${s.id}" style="background:radial-gradient(circle at 35% 35%,${s.hi},${s.base})"></button>`).join('')}</div></div>
      <div class="av-group"><label>Yüz İfadesi</label><div class="av-chip-grid">${AVATAR_OPTS.mouths.map((m) => `<button type="button" data-mouth="${m.id}" class="av-pill ${cfg.mouth === m.id ? 'on' : ''}">${m.label}</button>`).join('')}</div></div>`;
  };

  const bodyHtml = () => {
    const fr = frameOf(p.level.n);
    const inner = mode === 'photo' && photoData ? buildPhotoCostumeHtml(photoData, p) : buildCharacterSvg(cfg, p);
    return `<div class="av-stage">
      <div class="av-stage-top">
        <span class="pill gold-pill">${esc(outfit.label)}</span>
        ${mode === 'builder' ? '<button type="button" class="btn small ghost" id="randAv" style="height:34px;padding:0 12px;font-size:12.5px">🎲 Rastgele</button>' : ''}
      </div>
      <span class="av xl ${fr}">${inner}</span>
      <div class="av-stage-meta">
        <b>${esc(p.combinedTitle)}</b>
        <small>Ünvanın değiştikçe kıyafet ve el aksesuarın da güncellenir</small>
      </div>
    </div>
    <div class="seg" style="justify-content:center;margin-top:12px">
      <button type="button" data-amode="builder" class="${mode === 'builder' ? 'on' : ''}">✨ Karakter Tasarla</button>
      <button type="button" data-amode="photo" class="${mode === 'photo' ? 'on' : ''}">📱 Telefon Avatarı Aktar</button>
    </div>
    ${mode === 'photo' ? `
      <div class="card" style="text-align:center">
        <p class="muted" style="margin-top:0;font-size:14px;line-height:1.5">Samsung AR Emoji, iPhone Memoji veya galerinden bir avatar/fotoğraf seç. Ünvanına uygun kıyafet ve aksesuar otomatik giydirilir!</p>
        <button type="button" class="btn primary block" id="pickOsAvatar">📱 Galeriden / Telefon Avatarından Seç</button>
        ${photoData ? `<button type="button" class="btn ghost block" id="clearOsAvatar" style="margin-top:8px">Fotoğrafı kaldır</button>` : ''}
      </div>
    ` : `
      <div class="av-subtabs">
        <button type="button" data-atab="face" class="${tab === 'face' ? 'on' : ''}">Yüz</button>
        <button type="button" data-atab="hair" class="${tab === 'hair' ? 'on' : ''}">Saç</button>
        <button type="button" data-atab="eyes" class="${tab === 'eyes' ? 'on' : ''}">Göz & Kaş</button>
        <button type="button" data-atab="style" class="${tab === 'style' ? 'on' : ''}">Stil</button>
      </div>
      <div class="card av-controls">${tabBody()}</div>
    `}
    <button type="button" class="btn primary block" id="saveAvatar" style="margin-top:12px">Avatarı Kaydet</button>`;
  };

  const pg = openPage('Avatar Stüdyosu', bodyHtml());
  const rerender = () => {
    pg.querySelector('.page-body').innerHTML = bodyHtml();
    icons(pg);
    wire();
  };
  const wire = () => {
    const rb = pg.querySelector('#randAv');
    if (rb) rb.onclick = () => { randomize(); rerender(); };
    pg.querySelectorAll('[data-amode]').forEach((b) => (b.onclick = () => { mode = b.dataset.amode; rerender(); }));
    pg.querySelectorAll('[data-atab]').forEach((b) => (b.onclick = () => { tab = b.dataset.atab; rerender(); }));
    pg.querySelectorAll('[data-skin]').forEach((b) => (b.onclick = () => { cfg.skin = b.dataset.skin; rerender(); }));
    pg.querySelectorAll('[data-hair]').forEach((b) => (b.onclick = () => { cfg.hair = b.dataset.hair; rerender(); }));
    pg.querySelectorAll('[data-hcol]').forEach((b) => (b.onclick = () => { cfg.hairColor = b.dataset.hcol; rerender(); }));
    pg.querySelectorAll('[data-eyes]').forEach((b) => (b.onclick = () => { cfg.eyes = b.dataset.eyes; rerender(); }));
    pg.querySelectorAll('[data-ecol]').forEach((b) => (b.onclick = () => { cfg.eyeColor = b.dataset.ecol; rerender(); }));
    pg.querySelectorAll('[data-brows]').forEach((b) => (b.onclick = () => { cfg.brows = b.dataset.brows; rerender(); }));
    pg.querySelectorAll('[data-mouth]').forEach((b) => (b.onclick = () => { cfg.mouth = b.dataset.mouth; rerender(); }));
    pg.querySelectorAll('[data-beard]').forEach((b) => (b.onclick = () => { cfg.beard = b.dataset.beard; rerender(); }));
    pg.querySelectorAll('[data-glasses]').forEach((b) => (b.onclick = () => { cfg.glasses = b.dataset.glasses; rerender(); }));
    pg.querySelectorAll('[data-bg]').forEach((b) => (b.onclick = () => { cfg.bg = b.dataset.bg; rerender(); }));

    const pickBtn = pg.querySelector('#pickOsAvatar');
    if (pickBtn) pickBtn.onclick = () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = async () => {
        if (!inp.files[0]) return;
        photoData = await squareAvatar(inp.files[0]);
        mode = 'photo';
        rerender();
      };
      inp.click();
    };
    const clearBtn = pg.querySelector('#clearOsAvatar');
    if (clearBtn) clearBtn.onclick = () => { photoData = null; mode = 'builder'; rerender(); };

    pg.querySelector('#saveAvatar').onclick = async () => {
      await saveMe({
        avatar: mode === 'photo' ? photoData : null,
        avatarConfig: cfg,
      });
      goBack();
      toast('Avatarın kaydedildi!');
      onSaved?.();
    };
  };
  wire();
}
