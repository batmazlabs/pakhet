// Lazım Görsel Kullanım Rehberi (? butonu ile açılan adım adım görselli popup)
import { modal, icons } from './dom.js';

const SLIDES = [
  {
    title: '1. Dükkanı değil, ürünü ara',
    desc: 'Arama kutusuna “Lahmacun”, “Zeytinli poğaça” veya “12’lik cıvata” yaz. Haritada yalnızca o ürünün olduğu yerler kalır; uzaklaştırıp İstanbul’un ya da yakınlaştırıp mahallenin en yüksek puanlılarını canlı sırala.',
    svg: `<svg viewBox="0 0 260 150" xmlns="http://www.w3.org/2000/svg" class="guide-svg">
      <rect width="260" height="150" rx="18" fill="#F8ECEE"/>
      <path d="M18 120 Q80 88 145 104 T245 78" stroke="#E5CDD1" stroke-width="10" fill="none" stroke-linecap="round"/>
      <path d="M40 28 L95 135 M165 20 L215 135" stroke="#EED8DC" stroke-width="7" stroke-linecap="round"/>
      <rect x="26" y="16" width="208" height="30" rx="15" fill="#FFFFFF" stroke="#A31621" stroke-width="2"/>
      <circle cx="44" cy="31" r="6" fill="none" stroke="#A31621" stroke-width="2.2"/>
      <line x1="48.5" y1="35.5" x2="53" y2="40" stroke="#A31621" stroke-width="2.2" stroke-linecap="round"/>
      <text x="60" y="36" fill="#2A0D12" font-size="13" font-weight="700" font-family="sans-serif">Lahmacun</text>
      <g transform="translate(86 82)"><circle r="15" fill="#A31621"/><text x="0" y="5" text-anchor="middle" fill="#FCF7F8" font-size="12" font-weight="700">4,9★</text></g>
      <g transform="translate(154 96)"><circle r="13" fill="#C92A37"/><text x="0" y="4" text-anchor="middle" fill="#FCF7F8" font-size="11" font-weight="700">4,7★</text></g>
      <g transform="translate(206 72)"><circle r="12" fill="#E14956"/><text x="0" y="4" text-anchor="middle" fill="#FCF7F8" font-size="10" font-weight="700">4,5★</text></g>
    </svg>`,
  },
  {
    title: '2. Bulamadın mı? Çağrı aç, XP katlansın',
    desc: 'Aradığın şey haritada yoksa çağrı aç. Aynı bölgede aynı ürünü arayanlar tek çağrıda birikir; bekleyen kişi arttıkça bulan kaşifin kazanacağı XP ödülü büyür!',
    svg: `<svg viewBox="0 0 260 150" xmlns="http://www.w3.org/2000/svg" class="guide-svg">
      <rect width="260" height="150" rx="18" fill="#F8ECEE"/>
      <rect x="24" y="24" width="212" height="102" rx="18" fill="#FFFFFF" stroke="#E5CDD1" stroke-width="2"/>
      <rect x="38" y="38" width="96" height="22" rx="11" fill="#A31621"/>
      <text x="86" y="53" text-anchor="middle" fill="#FCF7F8" font-size="11" font-weight="700" font-family="sans-serif">13 kişi bekliyor</text>
      <rect x="156" y="38" width="66" height="22" rx="11" fill="#FEF3C7"/>
      <text x="189" y="53" text-anchor="middle" fill="#92400E" font-size="11" font-weight="700" font-family="sans-serif">+120 XP</text>
      <text x="38" y="84" fill="#2A0D12" font-size="14" font-weight="700" font-family="sans-serif">Rossmann Advent Calendar</text>
      <text x="38" y="106" fill="#6B4C52" font-size="11.5" font-family="sans-serif">Başka bir semtte gördüysen bile önerebilirsin!</text>
    </svg>`,
  },
  {
    title: '3. Yol tarifi al, varınca AR ile kapıyı bul',
    desc: 'Yol tarifi tercih ettiğin harita uygulamasını açar. Hedefe yaklaştığında Pakhet arka planda algılar ve bildirim gönderir; tek dokunuşla AR kamerayı açıp dükkanı tam karşında gör!',
    svg: `<svg viewBox="0 0 260 150" xmlns="http://www.w3.org/2000/svg" class="guide-svg">
      <rect width="260" height="150" rx="18" fill="#2A0D12"/>
      <rect x="74" y="14" width="112" height="122" rx="16" fill="#3D1720" stroke="#A31621" stroke-width="2.5"/>
      <circle cx="130" cy="60" r="20" fill="#A31621" stroke="#FCF7F8" stroke-width="3"/>
      <text x="130" y="66" text-anchor="middle" fill="#FCF7F8" font-size="16">📍</text>
      <line x1="130" y1="80" x2="130" y2="112" stroke="#FF204E" stroke-width="4" stroke-linecap="round"/>
      <rect x="92" y="114" width="76" height="14" rx="7" fill="#FCF7F8"/>
      <text x="130" y="124" text-anchor="middle" fill="#A31621" font-size="9.5" font-weight="700" font-family="sans-serif">AR · 18 m</text>
    </svg>`,
  },
  {
    title: '4. Fırına girdin mi? Stok gir & puanla',
    desc: 'Çağrı beklemeden de bir dükkana girip aldığın simit, poğaça veya ürünün stoğunu ve puanını saniyeler içinde ekle. Kütüphane seninle büyüsün, gizli rozetler açılsın!',
    svg: `<svg viewBox="0 0 260 150" xmlns="http://www.w3.org/2000/svg" class="guide-svg">
      <rect width="260" height="150" rx="18" fill="#F8ECEE"/>
      <rect x="26" y="20" width="208" height="110" rx="18" fill="#FFFFFF" stroke="#E5CDD1" stroke-width="2"/>
      <text x="44" y="48" fill="#2A0D12" font-size="14" font-weight="700" font-family="sans-serif">🥖 Mahalle Fırını</text>
      <rect x="44" y="58" width="84" height="24" rx="12" fill="#DCFCE7"/>
      <text x="86" y="74" text-anchor="middle" fill="#166534" font-size="11" font-weight="700" font-family="sans-serif">Simit · 8 adet</text>
      <rect x="134" y="58" width="86" height="24" rx="12" fill="#FEF3C7"/>
      <text x="177" y="74" text-anchor="middle" fill="#92400E" font-size="11" font-weight="700" font-family="sans-serif">Poğaça · 4 adet</text>
      <text x="44" y="110" fill="#A31621" font-size="18" font-weight="700">★★★★★</text>
      <text x="150" y="108" fill="#6B4C52" font-size="11.5" font-family="sans-serif">Esnaf: 2/5</text>
    </svg>`,
  },
  {
    title: '5. Tek seviye, dinamik ünvan & kostümlü avatar',
    desc: 'Tüm katkıların tek seviyede (1–100) birleşir. En aktif olduğun alanla rütben birleşip “Otomotiv Dedektifi” ya da “Çorba Kaşifi” olur — avatarın da ünvanına göre giyinir!',
    svg: `<svg viewBox="0 0 260 150" xmlns="http://www.w3.org/2000/svg" class="guide-svg">
      <rect width="260" height="150" rx="18" fill="#F8ECEE"/>
      <circle cx="80" cy="75" r="42" fill="#FFFFFF" stroke="#A31621" stroke-width="3.5"/>
      <circle cx="80" cy="68" r="18" fill="#F5CBA7"/>
      <path d="M54 106 Q80 86 106 106" fill="#1D4ED8"/>
      <circle cx="106" cy="90" r="9" fill="#E0F2FE" stroke="#A31621" stroke-width="2.5"/>
      <line x1="112" y1="96" x2="119" y2="103" stroke="#4A1D24" stroke-width="3.5" stroke-linecap="round"/>
      <text x="136" y="64" fill="#A31621" font-size="14" font-weight="700" font-family="sans-serif">Otomotiv Dedektifi</text>
      <text x="136" y="84" fill="#2A0D12" font-size="12" font-family="sans-serif">Seviye 32 · Tek rütbe</text>
      <rect x="136" y="96" width="96" height="8" rx="4" fill="#E5CDD1"/>
      <rect x="136" y="96" width="66" height="8" rx="4" fill="#A31621"/>
    </svg>`,
  },
];

export function openHowToGuide() {
  let idx = 0;
  const render = () => {
    const s = SLIDES[idx];
    return `<div class="guide-modal">
      <div class="guide-head">
        <span class="pill gold-pill">🦁 Pakhet Nasıl Kullanılır?</span>
        <span class="muted" style="font-size:13px">${idx + 1} / ${SLIDES.length}</span>
      </div>
      <div class="guide-art">${s.svg}</div>
      <h3>${s.title}</h3>
      <p>${s.desc}</p>
      <div class="guide-dots">${SLIDES.map((_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('')}</div>
      <div class="guide-nav">
        <button type="button" class="btn small ghost" id="gPrev" ${idx === 0 ? 'disabled' : ''}>Geri</button>
        ${idx < SLIDES.length - 1
          ? '<button type="button" class="btn small primary" id="gNext" style="flex:1">Sonraki</button>'
          : '<button type="button" class="btn small primary" data-close style="flex:1">Anladım, başlayalım!</button>'}
      </div>
    </div>`;
  };

  const m = modal(render());
  const wire = () => {
    const box = m.el.querySelector('.modal');
    const prev = box.querySelector('#gPrev');
    const next = box.querySelector('#gNext');
    if (prev) prev.onclick = () => { idx = Math.max(0, idx - 1); box.innerHTML = render(); icons(box); wire(); };
    if (next) next.onclick = () => { idx = Math.min(SLIDES.length - 1, idx + 1); box.innerHTML = render(); icons(box); wire(); };
  };
  wire();
}
