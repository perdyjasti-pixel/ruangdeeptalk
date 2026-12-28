/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Data teman cerita, pixel SVG sprites, dan bank kartu deep talk */

const COMPANIONS = [
  {
    id: 'cinta',
    name: 'Carl Rogers',
    topic: 'Cinta & Penerimaan',
    roomTitle: 'Pendekatan Carl Rogers · Humanistik',
    vibe: 'Terinspirasi dari Carl Rogers — ruang aman tanpa menghakimi untuk memahami perasaan, cinta, dan penerimaan diri.',
    greeting: 'Selamat datang. Di sini tidak ada yang menghakimi ceritamu. Ceritakan saja apa yang sedang kamu rasakan — kita pahami pelan-pelan bersama.',
    tint: '#ffe5e5',
    accentBtn: '#d9485f',
    shirt: '#d95b70',
    hair: '#cbd5e1',
    skin: '#f4c7a1',
    prop: 'heart',
    quickReplies: [
      'Bantu aku move on',
      'Apa itu love language?',
      'Ciri red flag / green flag',
      'Buat kalimat minta maaf'
    ],
    cards: []
  },
  {
    id: 'mimpi',
    name: 'Viktor Frankl',
    topic: 'Mimpi & Makna Hidup',
    roomTitle: 'Pendekatan Viktor Frankl · Logoterapi',
    vibe: 'Terinspirasi dari Viktor Frankl — menemukan makna di balik kesulitan, arah hidup, dan keberanian memilih sikap.',
    greeting: 'Halo. Ketika situasi terasa berat, sering kali yang kita cari bukan sekadar jawaban cepat, melainkan makna di baliknya. Apa yang sedang kamu hadapi?',
    tint: '#fff3cc',
    accentBtn: '#c98a0c',
    shirt: '#d49a1a',
    hair: '#64748b',
    skin: '#ebc09b',
    prop: 'star',
    quickReplies: [
      'Aku bingung arah hidup',
      'Cara atasi burnout kerja',
      'Cara atasi quarter life crisis',
      'Beri saran keputusan hidup'
    ],
    cards: []
  },
  {
    id: 'healing',
    name: 'Carl Jung',
    topic: 'Refleksi Batin & Healing',
    roomTitle: 'Pendekatan Carl Jung · Psikologi Analitis',
    vibe: 'Terinspirasi dari Carl Jung — mengenali sisi terdalam diri (shadow), luka batin, dan proses menjadi pribadi utuh.',
    greeting: 'Selamat datang di ruang tenang ini. Sering kali hal yang paling mengganggu justru sedang mengajak kita mengenal diri lebih jujur. Mau mulai dari mana?',
    tint: '#dff7eb',
    accentBtn: '#1f8a5b',
    shirt: '#2eb872',
    hair: '#e2e8f0',
    skin: '#f5cfa9',
    prop: 'leaf',
    quickReplies: [
      'Apa itu inner child?',
      'Cara bangun self love',
      'Cara atasi rasa kesepian',
      'Tips supaya mudah tidur'
    ],
    cards: []
  },
  {
    id: 'teman',
    name: 'John Bowlby',
    topic: 'Hubungan & Kelekatan',
    roomTitle: 'Pendekatan John Bowlby · Teori Kelekatan',
    vibe: 'Terinspirasi dari John Bowlby — memahami ikatan keluarga, pertemanan, trust issue, dan batas hubungan yang sehat.',
    greeting: 'Halo, senang kamu mampir. Cara kita mencintai, percaya, dan menjaga jarak sering berakar dari pengalaman relasi kita. Cerita apa yang ingin kamu urai?',
    tint: '#dfeeff',
    accentBtn: '#2c6fb8',
    shirt: '#3b82c4',
    hair: '#475569',
    skin: '#e5b890',
    prop: 'photo',
    quickReplies: [
      'Apa itu attachment style?',
      'Cara hadapi trust issue',
      'Cara bikin batasan sehat',
      'Cara jadi pendengar yang baik'
    ],
    cards: []
  },
  {
    id: 'filosofi',
    name: 'Aaron Beck',
    topic: 'Overthinking & Solusi',
    roomTitle: 'Pendekatan Aaron Beck · Terapi Kognitif (CBT)',
    vibe: 'Terinspirasi dari Aaron Beck — memilah fakta nyata vs pikiran otomatis agar kepala jernih dan siap bertindak.',
    greeting: 'Selamat datang. Mari kita periksa pelan-pelan apa yang ada di pikiranmu: mana yang benar-benar fakta, dan mana yang hanya kekhawatiran. Ceritakan saja.',
    tint: '#ffe9d6',
    accentBtn: '#b85c2c',
    shirt: '#d97236',
    hair: '#cbd5e1',
    skin: '#f2c8a2',
    prop: 'book',
    quickReplies: [
      'Cara meredakan overthinking',
      'Cara atasi malas & menunda',
      'Cara atur masalah keuangan',
      'Solusi hadapi pengkhianatan'
    ],
    cards: []
  }
];

const CALM_QUOTES = [
  '“Paradoks yang aneh adalah ketika aku menerima diriku apa adanya, saat itulah aku mulai bisa berubah.” — Carl Rogers',
  '“Di antara stimulus dan respons terdapat sebuah ruang. Di ruang itulah terletak kebebasan kita untuk memilih.” — Viktor Frankl',
  '“Sampai kamu menyadari apa yang ada di bawah sadar, hal itu akan mengarahkan hidupmu dan kamu akan menyebutnya takdir.” — Carl Jung',
  '“Apa yang tidak bisa dikomunikasikan kepada ibu/keluarga, sering kali sulit kita pahami dalam diri sendiri.” — John Bowlby',
  '“Jika pikiran kita berubah menjadi lebih jernih dan realistis, perasaan kita pun akan ikut membaik.” — Aaron Beck'
];

const EMPATHY_REPLIES = [
  'Terima kasih sudah mau jujur dan menuliskannya di sini. Kedengarannya perasaan itu cukup lama kamu simpan sendiri, ya?',
  'Aku dengerin. Nggak gampang lho merangkai isi pikiran jadi kalimat. Kalau mau, simpan ini di Catatan biar nanti bisa kamu lihat lagi.',
  'Pelan-pelan aja. Ceritamu valid, dan kamu nggak harus langsung punya semua jawabannya malam ini.',
  'Kalimatmu hangat sekaligus jujur banget. Menurutku itu langkah kecil yang berarti buat memahami dirimu sendiri.',
  'Wah, aku suka caramu melihat hal itu. Semoga setelah dikeluarkan, pundakmu terasa sedikit lebih ringan ya.'
];

/**
 * Generates a crisp pixel-art SVG sprite for each companion
 */
function renderPixelCharacter(comp, size = 64) {
  const propMap = {
    heart: '<rect x="13" y="13" width="2" height="1" fill="#ff6b81"/><rect x="16" y="13" width="2" height="1" fill="#ff6b81"/><rect x="12" y="14" width="7" height="2" fill="#ff6b81"/><rect x="13" y="16" width="5" height="1" fill="#ff6b81"/><rect x="14" y="17" width="3" height="1" fill="#ff6b81"/><rect x="15" y="18" width="1" height="1" fill="#ff6b81"/>',
    star: '<rect x="14" y="12" width="1" height="4" fill="#ffe58a"/><rect x="12" y="14" width="5" height="1" fill="#ffe58a"/><rect x="13" y="13" width="3" height="3" fill="#f4c430"/>',
    leaf: '<rect x="13" y="13" width="3" height="2" fill="#7ee2a8"/><rect x="12" y="15" width="4" height="2" fill="#2eb872"/><rect x="15" y="12" width="2" height="2" fill="#a7f3d0"/>',
    photo: '<rect x="12" y="13" width="6" height="5" fill="#f6f1e3"/><rect x="13" y="14" width="4" height="3" fill="#3b82c4"/><rect x="12" y="13" width="6" height="5" fill="none" stroke="#0e1628" stroke-width="0.6"/>',
    book: '<rect x="12" y="13" width="6" height="5" fill="#f4c430"/><rect x="13" y="14" width="4" height="3" fill="#f6f1e3"/><rect x="15" y="14" width="1" height="3" fill="#0e1628"/>'
  };

  return `
  <svg width="${size}" height="${Math.round(size * 1.15)}" viewBox="0 0 20 23" shape-rendering="crispEdges" aria-hidden="true">
    <!-- Hair top -->
    <rect x="6" y="1" width="8" height="2" fill="${comp.hair}"/>
    <rect x="5" y="2" width="10" height="4" fill="${comp.hair}"/>
    <!-- Head / Face -->
    <rect x="6" y="4" width="8" height="6" fill="${comp.skin}"/>
    <!-- Bangs -->
    <rect x="6" y="4" width="3" height="1" fill="${comp.hair}"/>
    <rect x="11" y="4" width="3" height="1" fill="${comp.hair}"/>
    <!-- Eyes -->
    <rect x="7" y="6" width="1" height="2" fill="#0e1628"/>
    <rect x="12" y="6" width="1" height="2" fill="#0e1628"/>
    <!-- Blush -->
    <rect x="6" y="8" width="1" height="1" fill="#f29ea0"/>
    <rect x="13" y="8" width="1" height="1" fill="#f29ea0"/>
    <!-- Smile -->
    <rect x="9" y="8" width="2" height="1" fill="#7c4a3a"/>
    <!-- Shirt / Body -->
    <rect x="5" y="10" width="10" height="7" fill="${comp.shirt}"/>
    <rect x="5" y="10" width="10" height="1" fill="rgba(255,255,255,0.28)"/>
    <!-- Arms -->
    <rect x="3" y="11" width="2" height="5" fill="${comp.shirt}"/>
    <rect x="3" y="15" width="2" height="2" fill="${comp.skin}"/>
    <rect x="15" y="11" width="2" height="5" fill="${comp.shirt}"/>
    <rect x="15" y="15" width="2" height="2" fill="${comp.skin}"/>
    <!-- Legs / Pants -->
    <rect x="6" y="17" width="3" height="4" fill="#1e293b"/>
    <rect x="11" y="17" width="3" height="4" fill="#1e293b"/>
    <!-- Shoes -->
    <rect x="5" y="21" width="4" height="2" fill="#0e1628"/>
    <rect x="11" y="21" width="4" height="2" fill="#0e1628"/>
    <!-- Prop -->
    ${propMap[comp.prop] || ''}
  </svg>`;
}
