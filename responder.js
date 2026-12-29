/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Mesin tanya jawab & solusi nyata berbasis fakta cerita (gaya ChatGPT / Claude, Node.js & Browser) */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RuangDeepTalkResponder = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const PERSONA_STYLE = {
    cinta: {
      name: 'Carl Rogers',
      school: 'Humanistik',
      opener: 'Perasaanmu layak didengar tanpa dihakimi.',
      reflection: '**Refleksi (pendekatan Carl Rogers — Humanistik):** Ketika kamu menerima perasaanmu apa adanya hari ini tanpa memaksa diri cepat berubah, di sanalah ruang pemulihan sejati dimulai. Apa kebutuhan terdalam yang sebenarnya sedang ingin kamu akui?'
    },
    mimpi: {
      name: 'Viktor Frankl',
      school: 'Logoterapi',
      opener: 'Di balik situasi yang menantang, selalu ada ruang untuk memilih sikap.',
      reflection: '**Refleksi (pendekatan Viktor Frankl — Logoterapi):** Kita tidak selalu bisa memilih kejadian yang menimpa kita, tetapi kita selalu punya kebebasan memilih makna dan responsnya. Nilai apa yang paling ingin kamu jaga dari keputusanmu nanti?'
    },
    healing: {
      name: 'Carl Jung',
      school: 'Psikologi Analitis',
      opener: 'Apa yang paling mengganggu di luar sering kali mengajak kita melihat ke dalam.',
      reflection: '**Refleksi (pendekatan Carl Jung — Psikologi Analitis):** Luka atau emosi yang berulang biasanya bukan musuh, melainkan bagian diri (*shadow*) yang minta diakui dan dirawat. Apa yang sebenarnya sedang coba disampaikan batinmu lewat peristiwa ini?'
    },
    teman: {
      name: 'John Bowlby',
      school: 'Teori Kelekatan',
      opener: 'Pola relasi kita sering berakar dari kebutuhan dasar akan rasa aman.',
      reflection: '**Refleksi (pendekatan John Bowlby — Teori Kelekatan):** Di balik rasa takut, marah, atau ingin menjaga jarak, sering kali ada kerinduan akan hubungan yang aman dan dapat dipercaya. Rasa aman seperti apa yang paling kamu butuhkan dalam relasi ini?'
    },
    filosofi: {
      name: 'Aaron Beck',
      school: 'Terapi Kognitif (CBT)',
      opener: 'Mari kita pisahkan fakta yang nyata dari pikiran otomatis yang memperberat rasa.',
      reflection: '**Refleksi (pendekatan Aaron Beck — CBT):** Coba uji satu pikiran terberatmu hari ini: apa bukti nyata yang mendukungnya, dan adakah sudut pandang lain yang lebih seimbang serta realistis?'
    }
  };

  /* Basis pengetahuan Q&A langsung */
  const DIRECT_QA_TOPICS = [
    {
      tag: 'move on',
      regex: /\b(move\s*on|melupakan mantan|lupa(kan)? mantan|cara move|susah lupa)\b/i,
      answer: [
        '**Cara Move On yang Realistis & Sehat:**',
        '- **Berhenti mengecek kabar/sosmednya** sementara waktu supaya otakmu berhenti memicu harapan lama.',
        '- **Terima rasanya, jangan ditekan:** rindu dan sedih itu fase wajar, bukan tanda kamu gagal.',
        '- **Tulis alasan jujur kenapa berakhir** — pas kangen datang, baca lagi supaya ingatanmu tetap utuh.',
        '- **Isi ruang kosong dengan rutinitas baru:** olahraga ringan, hobi, atau nongkrong bareng teman yang bikin nyaman.',
        'Kalau mau, ceritakan sudah berapa lama berpisah dan hal apa yang paling berat — aku bantu susun langkah yang paling pas.'
      ].join('\n')
    },
    {
      tag: 'overthinking',
      regex: /\b(overthinking|terlalu banyak mikir|pikiran gak berhenti|pikiran tidak berhenti|cemas berlebihan|susah tenang)\b/i,
      answer: [
        '**Solusi Meredakan Overthinking:**',
        '- **Pisahkan fakta vs asumsi:** tulis apa yang *benar-benar terjadi* dan apa yang *baru dugaan* di kepalamu.',
        '- **Aturan 5-5-5:** apakah masalah ini masih penting 5 hari, 5 bulan, atau 5 tahun lagi?',
        '- **Teknik napas 4-4-4:** tarik 4 detik, tahan 4 detik, embuskan 4 detik — ulangi 4 kali.',
        '- **Tulis keluar dari kepala:** ceritakan di sini supaya pikiran nggak berputar di tempat yang sama.'
      ].join('\n')
    },
    {
      tag: 'pdkt / jatuh cinta',
      regex: /\b(pdkt|naksir|lagi suka|suka sama seseorang|cara mendekati|deketin|mendekati doi|mendekati crush|gebetan)\b/i,
      answer: [
        '**Cara Mendekati Seseorang dengan Natural & Nyaman:**',
        '- **Mulai dari obrolan ringan yang relevan:** komentari hal yang memang kalian punya kesamaan (hobi, kelas, tempat kerja, musik, atau cerita sosmednya).',
        '- **Tunjukkan rasa ingin tahu yang tulus:** tanyakan pendapat atau ceritanya, lalu dengarkan dengan penuh perhatian — orang selalu nyaman saat merasa didengar.',
        '- **Jaga ritme santai & tidak memaksa:** beri ruang agar komunikasi mengalir dua arah, dan perhatikan apakah ia juga ikut bertanya balik.',
        '- **Ajak ngobrol atau ketemu dengan ringan:** misalnya ngopi santai, makan bareng, atau melakukan aktivitas yang sama-sama kalian suka.',
        'Kalau mau aku bantu buatkan **kalimat chat pembuka** yang cocok dengan situasimu, ceritakan saja kenal di mana!'
      ].join('\n')
    },
    {
      tag: 'gombalan manis',
      regex: /\b(gombal|gombalan|kata kata romantis|kata-kata romantis|rayuan|puisi cinta|kata manis)\b/i,
      answer: [
        '**Beberapa Kata-Kata Gombalan Manis yang Bisa Kamu Pakai:**',
        '- *"Aku nggak butuh Google Maps lagi, soalnya tiap lihat kamu aku langsung tahu arah pulang."*',
        '- *"Kalau kamu jadi lagu, aku bakal pilih tombol repeat selamanya."*',
        '- *"Aneh ya, padahal kopi udah pahit, tapi tiap ngobrol sama kamu rasanya selalu manis."*',
        '- *"Aku nggak jago bikin puisi, tapi tiap kamu senyum, rasanya satu hari langsung kelihatan lebih cerah."*',
        '- *"Sinyal HP kadang naik turun, tapi perhatianku ke kamu selalu full bar."*',
        'Kalau mau yang lebih **lucu**, **puitis**, atau **spesifik sesuai panggilan/hobi dia**, bilang aja ya!'
      ].join('\n')
    },
    {
      tag: 'love language',
      regex: /\b(love\s*language|bahasa cinta)\b/i,
      answer: [
        '**5 Bahasa Cinta (Love Language):**',
        '- **Words of Affirmation:** merasa dicintai lewat kata-kata tulus, pujian, dan apresiasi.',
        '- **Quality Time:** kehadiran penuh tanpa distraksi HP saat ngobrol atau bareng.',
        '- **Receiving Gifts:** hadiah kecil yang penuh perhatian dan makna.',
        '- **Acts of Service:** dibantu atau diringankan bebannya lewat tindakan nyata.',
        '- **Physical Touch:** pelukan, genggaman tangan, atau sentuhan yang hangat dan aman.'
      ].join('\n')
    },
    {
      tag: 'red flag / green flag',
      regex: /\b(red\s*flag|green\s*flag|hubungan sehat|hubungan toxic|toxic relationship)\b/i,
      answer: [
        '**Perbedaan Red Flag vs Green Flag:**',
        '- **Red Flag:** meremehkan perasaanmu, tidak mau minta maaf, manipulatif (*gaslighting*), posesif berlebihan, atau komunikasi penuh ancaman.',
        '- **Green Flag:** mendengarkan dengan tenang, konsisten antara ucapan & tindakan, menghargai batasanmu, dan menyelesaikan masalah tanpa menjatuhkan.',
        'Patokan paling sederhana: **di dekat orang yang tepat, kamu merasa lebih tenang, bukan makin cemas.**'
      ].join('\n')
    },
    {
      tag: 'burnout',
      regex: /\b(burnout|stres kerja|lelah mental|capek mental|hilang semangat|kehabisan energi)\b/i,
      answer: [
        '**Solusi Pulih dari Burnout:**',
        '- **Turunkan standar "harus sempurna":** cukup kerjakan 1–2 prioritas terpenting hari ini.',
        '- **Buat batas jam istirahat:** matikan notifikasi kerja/tugas saat waktu pulang.',
        '- **Istirahat yang nyata:** tidur cukup, jalan kaki tanpa HP, atau diam sebentar tanpa merasa bersalah.',
        '- **Evaluasi beban:** kalau terasa sudah di luar batas, pertimbangkan bicara terbuka ke atasan atau cari lingkungan yang lebih sehat.'
      ].join('\n')
    },
    {
      tag: 'self love',
      regex: /\b(self\s*love|mencintai diri|insecure|kurang percaya diri|minder|gak pede|tidak pede)\b/i,
      answer: [
        '**Langkah Nyata Membangun Self-Love:**',
        '- **Ubah cara bicara ke diri sendiri:** perlakukan dirimu seperti sahabat terbaikmu.',
        '- **Berhenti membandingkan prosesmu** dengan cuplikan hidup orang lain di media sosial.',
        '- **Rayakan kemenangan kecil** setiap hari — sekecil berani bilang "tidak" atau melewati hari berat.',
        '- **Kenali kebutuhanmu:** istirahat saat lelah, bicara jujur saat terluka.'
      ].join('\n')
    },
    {
      tag: 'boundary / batasan',
      regex: /\b(boundary|boundaries|batasan sehat|people\s*pleaser|susah bilang tidak|susah menolak|gak enakan)\b/i,
      answer: [
        '**Cara Membuat Batasan Sehat Tanpa Merasa Bersalah:**',
        '- **Jelas dan singkat:** contoh *"Maaf ya, minggu ini aku lagi nggak sempat bantu, mungkin minggu depan."*',
        '- **Jangan beri alasan terlalu panjang:** itu justru membuka ruang untuk didebat.',
        '- **Ingat:** menolak satu permintaan bukan menolak orangnya — itu cara menjaga hubungan tetap sehat.'
      ].join('\n')
    },
    {
      tag: 'trust issue',
      regex: /\b(trust\s*issue|susah percaya|takut percaya|trauma kepercayaan)\b/i,
      answer: [
        '**Cara Menghadapi Trust Issues:**',
        '- Sadari bahwa itu bentuk perlindungan dirimu dari luka masa lalu.',
        '- **Bangun percaya bertahap:** nilai orang dari konsistensi kecil dalam waktu lama, bukan janji besar di awal.',
        '- **Komunikasikan ritmemu:** *"Aku butuh waktu untuk percaya"* — orang yang tulus akan menghargainya.'
      ].join('\n')
    },
    {
      tag: 'quarter life crisis',
      regex: /\b(quarter\s*life|bingung arah hidup|tujuan hidup|hilang arah|tidak tahu mau jadi apa|gak tahu mau ngapain|keputusan hidup)\b/i,
      answer: [
        '**Solusi Saat Bingung Arah Hidup / Keputusan Besar:**',
        '- **Fokus 1 langkah ke depan**, bukan memikirkan seluruh hidup 10 tahun sekaligus.',
        '- **Buat daftar pro & kontra realistis:** tulis skenario terburuk dan apakah kamu sanggup mengatasinya.',
        '- **Bedakan keinginanmu vs ekspektasi orang lain:** mana yang paling membuatmu merasa lega jika dipilih?'
      ].join('\n')
    },
    {
      tag: 'inner child',
      regex: /\b(inner\s*child|trauma masa kecil|luka masa kecil)\b/i,
      answer: [
        '**Memahami & Merawat Inner Child:**',
        '- **Inner child** adalah bagian dari diri kita yang menyimpan ingatan, emosi, dan kebutuhan masa kecil yang dulu mungkin belum terpenuhi.',
        '- **Cara merawatnya:** sadari saat reaksimu terasa jauh lebih besar dari situasi sekarang, lalu tenangkan dirimu: *"Sekarang aku sudah dewasa, dan aku aman."*'
      ].join('\n')
    },
    {
      tag: 'attachment style',
      regex: /\b(attachment\s*style|gaya kelekatan|anxious attachment|avoidant attachment|secure attachment)\b/i,
      answer: [
        '**3 Gaya Kelekatan (Attachment Style):**',
        '- **Secure (Aman):** nyaman dengan kedekatan maupun ruang pribadi, komunikasi terbuka.',
        '- **Anxious (Cemas):** takut ditinggalkan, gelisah saat balasan lambat, butuh kepastian.',
        '- **Avoidant (Menghindar):** merasa sesak saat terlalu dekat, cenderung menarik diri saat konflik.',
        'Kabar baiknya, gaya kelekatan **bisa berubah** ke arah aman lewat kesadaran diri & komunikasi sehat.'
      ].join('\n')
    },
    {
      tag: 'susah tidur',
      regex: /\b(insomnia|susah tidur|sulit tidur|cara cepat tidur|tidak bisa tidur|gak bisa tidur)\b/i,
      answer: [
        '**Solusi Supaya Lebih Mudah Tidur Malam Ini:**',
        '- **Jauhkan layar HP 20–30 menit** sebelum tidur atau aktifkan mode redup.',
        '- **Tulis 3 hal yang mengganggu pikiranmu** di catatan supaya otak berhenti menjaganya semalaman.',
        '- **Pernapasan 4-7-8:** tarik 4 detik, tahan 7 detik, embuskan perlahan 8 detik.'
      ].join('\n')
    },
    {
      tag: 'kalimat minta maaf / chat',
      regex: /\b(kalimat minta maaf|buatkan kalimat|bantu chat|cara minta maaf|cara memulai chat|kata-kata jujur|merangkai pesan)\b/i,
      answer: [
        '**Contoh Kalimat Jujur yang Bisa Langsung Kamu Pakai:**',
        '- **Minta maaf:** *"Aku minta maaf atas sikapku kemarin. Aku sadar itu bikin kamu nggak nyaman. Aku menghargai perasaanmu dan siap dengerin kalau kamu mau cerita."*',
        '- **Menyapa teman lama:** *"Hai! Tiba-tiba keingat kamu dan jadi kepikiran kabar. Gimana kabarmu belakangan ini?"*',
        '- **Butuh ruang sebentar:** *"Aku lagi sedikit penuh pikirannya hari ini, bukan karena marah sama kamu ya. Aku butuh istirahat sebentar, nanti aku kabari lagi."*',
        'Kalau mau aku sesuaikan dengan ceritamu, sebutkan saja siapa orangnya dan kejadiannya!'
      ].join('\n')
    },
    {
      tag: 'kesepian',
      regex: /\b(kenapa merasa kesepian|cara mengatasi kesepian|merasa sendiri|sepi banget)\b/i,
      answer: [
        '**Solusi Saat Merasa Kesepian:**',
        '- **Sapa 1 orang yang pernah membuatmu nyaman** — nggak perlu panjang, cukup tanya kabar.',
        '- **Ganti suasana sebentar:** keluar cari udara segar, jalan sore, atau duduk di tempat yang hangat.',
        '- **Ingat:** rasa sepi adalah sinyal kamu butuh koneksi tulus, bukan tanda ada yang salah dengan dirimu.'
      ].join('\n')
    },
    {
      tag: 'cara mendengarkan',
      regex: /\b(cara mendengarkan|teman curhat|cara menghibur|menemani teman sedih)\b/i,
      answer: [
        '**Cara Menjadi Pendengar yang Baik:**',
        '- **Dengarkan tanpa memotong** atau langsung menggurui.',
        '- **Validasi dulu:** *"Pantes banget kamu sedih, itu memang berat."*',
        '- **Tanyakan kebutuhannya:** *"Kamu sekarang mau didengerin dulu, atau mau cari solusi bareng?"*'
      ].join('\n')
    },
    {
      tag: 'keuangan / hutang',
      regex: /\b(keuangan|hutang|utang|gaji kurang|boros|nabung|tabungan|kepepet uang|masalah uang)\b/i,
      answer: [
        '**Langkah Realistis Mengatur Masalah Keuangan:**',
        '- **Catat semua pemasukan & pengeluaran wajib** (makan, tempat tinggal, transportasi, tagihan) untuk 1 bulan.',
        '- **Pisahkan kebutuhan vs keinginan:** rem pengeluaran impulsif selama 30 hari ke depan.',
        '- **Kalau ada hutang:** prioritaskan yang bunganya paling besar atau paling mendesak, dan komunikasikan jujur jadwal cicilan jika kepepet.',
        '- **Cari 1 sumber tambahan realistis** (freelance, lembur terukur, atau jual barang tidak terpakai).'
      ].join('\n')
    },
    {
      tag: 'selingkuh / dikhianati',
      regex: /\b(selingkuh|diselingkuhi|orang ketiga|dikhianati|bohong terus)\b/i,
      answer: [
        '**Langkah Bijak Menghadapi Pengkhianatan:**',
        '- **Jangan ambil keputusan impulsif saat emosi sedang memuncak** — beri dirimu waktu minimal 1–2 hari untuk jernih.',
        '- **Utamakan fakta, bukan janji:** lihat apakah ada kejujuran penuh dan perubahan nyata atau sekadar pembelaan.',
        '- **Tentukan batas dirimu:** hubungan tanpa rasa aman hanya akan terus menguras energimu.'
      ].join('\n')
    },
    {
      tag: 'ldr / jarak jauh',
      regex: /\b(ldr|jarak jauh|beda kota|jarang ketemu)\b/i,
      answer: [
        '**Tips Menjaga Hubungan LDR Tetap Kuat:**',
        '- **Sepakati ritme komunikasi yang realistis** (bukan harus balas detik itu juga, tapi konsisten).',
        '- **Selalu punya jadwal pertemuan berikutnya** supaya keduanya punya sesuatu yang dinanti.',
        '- **Selesaikan salah paham lewat telepon/VC**, bukan teks panjang yang rawan salah tafsir.'
      ].join('\n')
    },
    {
      tag: 'menunda / malas',
      regex: /\b(malas|prokrastinasi|suka menunda|susah fokus|kehilangan motivasi)\b/i,
      answer: [
        '**Cara Mengatasi Rasa Malas & Suka Menunda:**',
        '- **Aturan 5 menit:** mulai kerjakan cuma 5 menit saja — bagian tersulit selalu ada di awal.',
        '- **Pecah tugas jadi langkah super kecil** (misal bukan "bereskan skripsi", tapi "tulis 1 paragraf dulu").',
        '- **Jauhkan HP ke ruangan lain** selama 25 menit fokus (teknik Pomodoro).'
      ].join('\n')
    }
  ];

  const PEOPLE_PATTERNS = [
    { key: 'mantan', label: 'mantanmu', regex: /\b(mantan|ex)\b/i },
    { key: 'pacar', label: 'pasanganmu', regex: /\b(pacar|pasangan|doi|suami|istri|tunangan)\b/i },
    { key: 'gebetan', label: 'orang yang kamu suka', regex: /\b(gebetan|crush|suka sama|pdkt)\b/i },
    { key: 'sahabat', label: 'sahabatmu', regex: /\b(sahabat|bestie|teman dekat|temen dekat)\b/i },
    { key: 'teman', label: 'temanmu', regex: /\b(teman|temen|kawan|circle)\b/i },
    { key: 'orangtua', label: 'orang tuamu', regex: /\b(orang\s*tua|ortu|ibu|mama|bunda|umi|ayah|papa|bapak|abi)\b/i },
    { key: 'saudara', label: 'saudaramu', regex: /\b(kakak|adik|adek|abang|teteh|saudara|keluarga)\b/i },
    { key: 'kerja', label: 'rekan/atasanmu', regex: /\b(bos|atasan|manager|rekan kerja|temen kantor|client|klien)\b/i },
    { key: 'dia', label: 'dia', regex: /\b(dia|orangnya|seseorang)\b/i }
  ];

  const EMOTION_PATTERNS = [
    { key: 'lelah', label: 'capek', regex: /\b(capek|cape|lelah|letih|burnout|kewalahan|pusing|muak|jenuh)\b/i, validate: 'Wajar banget kalau kamu merasa capek menghadapi itu semua.' },
    { key: 'sedih', label: 'sedih', regex: /\b(sedih|nangis|menangis|nyesek|sakit hati|patah hati|hancur|pilu|terluka|down)\b/i, validate: 'Rasa sedih dan nyesek itu nyata banget, nggak perlu buru-buru ditahan.' },
    { key: 'kecewa', label: 'kecewa', regex: /\b(kecewa|khianat|dikhianati|bohong|dibohongi|php|digantung|diabaikan|dicuekin)\b/i, validate: 'Dikecewakan saat kamu sudah menaruh harap memang meninggalkan bekas yang dalam.' },
    { key: 'marah', label: 'marah', regex: /\b(marah|kesel|kesal|emosi|benci|jengkel|dongkol|geram)\b/i, validate: 'Rasa kesalmu bisa dimengerti, apalagi kalau hal itu terus terulang.' },
    { key: 'takut', label: 'takut', regex: /\b(takut|cemas|khawatir|overthinking|panik|was-was|deg-degan|trauma)\b/i, validate: 'Pikiran yang cemas biasanya muncul karena kamu sebenarnya peduli pada hasilnya.' },
    { key: 'kangen', label: 'kangen', regex: /\b(kangen|rindu|belum bisa move on|susah lupa|keingat|teringat|terbayang)\b/i, validate: 'Merindukan sesuatu yang pernah dekat memang nggak bisa hilang cuma dalam semalam.' },
    { key: 'sepi', label: 'sepi', regex: /\b(sepi|kesepian|sendirian|hampa|kosong|asing|nggak ada yang ngerti|tidak ada yang mengerti|tidak dipahami|gak dipahami)\b/i, validate: 'Merasa sendirian padahal sedang banyak yang dipikirkan itu berat sekali.' },
    { key: 'bingung', label: 'bingung', regex: /\b(bingung|ragu|bimbang|galau|tersesat|stuck|buntu|tidak tahu harus)\b/i, validate: 'Wajar kalau sekarang terasa buntu; kamu bisa mengurainya satu per satu.' },
    { key: 'menyesal', label: 'menyesal', regex: /\b(menyesal|nyesel|salahku|bersalah|harusnya dulu|seandainya)\b/i, validate: 'Menyesali masa lalu tandanya kamu sudah tumbuh dan belajar melihat dari sudut baru.' },
    { key: 'iri', label: 'iri', regex: /\b(iri|ketinggalan|tertinggal|insecure|minder|kurang|gagal|ditolak)\b/i, validate: 'Perasaan tertinggal sering muncul saat kita membandingkan proses sendiri dengan hasil orang lain.' },
    { key: 'senang', label: 'senang', regex: /\b(senang|bahagia|lega|bangga|bersyukur|berhasil|lulus|diterima|nyaman|tenang|suka)\b/i, validate: 'Ikut senang dengarnya! Hal baik sekecil apa pun layak kamu rayakan.' }
  ];

  const EVENT_PATTERNS = [
    {
      key: 'putus',
      label: 'berpisah/putus',
      regex: /\b(putus|pisah|berpisah|selesai|ditinggal|pergi|menjauh|lost contact|ghosting|blokir|blocked)\b/i,
      solutions: [
        'Beri **jeda komunikasi yang jelas** dulu agar emosimu tidak terus ditarik ulur.',
        'Catat alasan realistis kenapa hubungan/kedekatan ini berubah — ini membantu menjaga logika saat rasa kangen datang.',
        'Jika masih perlu kejelasan, kirim satu pesan singkat yang tenang; jika tidak direspons, anggap itu sudah merupakan jawaban.'
      ]
    },
    {
      key: 'komunikasi',
      label: 'pesan/komunikasi',
      regex: /\b(chat|wa|whatsapp|dm|pesan|telepon|telfon|draf|balas|dibalas|read|centang)\b/i,
      solutions: [
        'Tentukan dulu tujuanmu sebelum membalas: apakah kamu ingin **kejelasan**, **batas**, atau **cuma melepas rindu sesaat**.',
        'Gunakan kalimat yang jujur, tenang, dan pendek tanpa nada menyalahkan agar lebih mudah diterima.',
        'Jangan memaksa diri membalas saat emosi belum stabil — tunda 15–30 menit sampai pikiran lebih jernih.'
      ]
    },
    {
      key: 'kerja',
      label: 'pekerjaan/karier',
      regex: /\b(kerja|kantor|pekerjaan|resign|gaji|uang|bisnis|karir|karier|interview|lamar|proyek|deadline|lembur)\b/i,
      solutions: [
        'Jangan langsung mengambil keputusan resign/berhenti sebelum ada **rencana cadangan atau dana aman** minimal 3 bulan.',
        'Urai beban kerja jadi daftar prioritas harian: kerjakan 2 tugas paling penting dulu, sisanya negosiasikan tenggatnya.',
        'Sambil bertahan, mulai **eksplorasi peluang lain pelan-pelan** (perbarui CV/portofolio atau lamar 2–3 posisi seminggu).'
      ]
    },
    {
      key: 'studi',
      label: 'kuliah/sekolah',
      regex: /\b(kuliah|sekolah|skripsi|tesis|ujian|nilai|dosen|guru|jurusan|kampus|tugas|magang)\b/i,
      solutions: [
        'Pecah target besar menjadi potongan kecil yang selesai dalam **30 menit** (misal 1 subbab atau 5 soal).',
        'Kalau mentok, segera konsultasi ke dosen/teman sebelum masalah menumpuk mendekati tenggat.',
        'Sisipkan jeda istirahat teratur supaya fokus tetap terjaga tanpa *burnout*.'
      ]
    },
    {
      key: 'bertengkar',
      label: 'konflik/bertengkar',
      regex: /\b(berantem|bertengkar|ribut|debat|salah paham|marahan|diam-diaman|diem-dieman|nyalahin|dimarahin)\b/i,
      solutions: [
        'Tunggu suasana reda dulu sebelum membahas inti masalah agar tidak berubah jadi saling menyalahkan.',
        'Pakai pola kalimat **"Aku merasa… saat… karena…"** supaya pihak lain tidak langsung defensif.',
        'Fokus mencari solusi ke depan, bukan siapa yang paling menang dalam perdebatan.'
      ]
    },
    {
      key: 'keluarga',
      label: 'situasi rumah/keluarga',
      regex: /\b(rumah|pulang|pindah|merantau|kos|ekonomi keluarga|harapan orang tua|dituntut|tuntutan)\b/i,
      solutions: [
        'Komunikasikan kemampuan dan batas dirimu dengan **nada tenang & hormat**, bukan saat sedang emosi.',
        'Ingat bahwa membahagiakan keluarga bukan berarti mengorbankan seluruh kesehatan mentalmu.',
        'Cari satu dukungan di luar situasi rumah (sahabat/mentor) agar kamu tetap punya ruang bernapas.'
      ]
    },
    {
      key: 'mimpi',
      label: 'masa depan/pilihan hidup',
      regex: /\b(masa depan|mimpi|tujuan|rencana|pilihan|keputusan|berubah|mulai baru|tahun depan)\b/i,
      solutions: [
        'Bandingkan tiap pilihan dalam 2 kolom: **risiko terburuk** vs **potensi terbaik**.',
        'Pilih **1 eksperimen kecil selama 2 minggu** untuk menguji pilihanmu sebelum berkomitmen penuh.',
        'Kurangi membandingkan jalurmu dengan orang lain — setiap orang punya garis waktu sendiri.'
      ]
    },
    {
      key: 'tidur',
      label: 'malam/susah tidur',
      regex: /\b(tidur|insomnia|begadang|jam [0-9]|subuh|malam ini|tadi malam)\b/i,
      solutions: [
        'Tulis semua yang mengganjal di catatan malam ini agar otak berhenti mengulanginya.',
        'Jauhkan layar HP 20 menit dan lakukan napas perlahan (tarik 4 detik, tahan 4 detik, embuskan 6 detik).',
        'Tunda penyelesaian masalah berat ke pagi hari saat energi dan logikamu sudah pulih.'
      ]
    }
  ];

  function extractDuration(text) {
    const m = text.match(/(\d+|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|se|beberapa|berbulan-bulan|bertahun-tahun)\s*(tahun|bulan|minggu|hari|jam)/i);
    if (m) return m[0].trim();
    const m2 = text.match(/\b(dari dulu|sejak lama|sejak kecil|kemarin|tadi pagi|tadi malam|minggu lalu|bulan lalu|tahun lalu|belakangan ini)\b/i);
    return m2 ? m2[0].trim() : '';
  }

  function extractFocusSnippet(text) {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    const clauses = cleaned.split(/[.!?\n]+/).map((s) => s.trim()).filter((s) => s.length >= 6);
    if (!clauses.length) return cleaned.slice(0, 80);
    let best = clauses[0];
    for (const cl of clauses) {
      if (/\d/.test(cl) || cl.length > best.length) best = cl;
    }
    const words = best.split(' ');
    return words.length > 14 ? words.slice(0, 14).join(' ') + '…' : best;
  }

  function hasNonNegatedMatch(text, regex) {
    const m = regex.exec(text);
    if (!m) return false;
    const before = text.slice(Math.max(0, m.index - 18), m.index).toLowerCase();
    return !/\b(tanpa|tidak|tak|gak|nggak|ga|bukan|udah gak|sudah tidak|berhenti)\s+$/.test(before);
  }

  function detectFacts(message) {
    return {
      people: PEOPLE_PATTERNS.filter((p) => p.regex.test(message)),
      emotions: EMOTION_PATTERNS.filter((e) => hasNonNegatedMatch(message, e.regex)),
      events: EVENT_PATTERNS.filter((ev) => ev.regex.test(message)),
      duration: extractDuration(message),
      snippet: extractFocusSnippet(message),
      isShort: message.trim().split(/\s+/).length <= 3
    };
  }

  function isQuestionText(text) {
    return /\?|\b(apa|apakah|kenapa|mengapa|bagaimana|gimana|kapan|siapa|dimana|di mana|tips|cara|jelaskan|artinya|bedanya|contoh|buatkan|sarankan|solusi|ciri)\b/i.test(text);
  }

  function generateContextualReply({ compId, compName, message }) {
    const text = String(message || '').trim();
    const persona = PERSONA_STYLE[compId] || PERSONA_STYLE.cinta;
    const name = compName || persona.name;
    const facts = detectFacts(text);

    // 1. Direct Q&A match (like ChatGPT / Claude instant answers)
    const matchedQA = DIRECT_QA_TOPICS.find((t) => t.regex.test(text));
    if (matchedQA && (isQuestionText(text) || text.split(/\s+/).length <= 14)) {
      const tags = [matchedQA.tag, persona.school];
      if (facts.people[0]) tags.push(facts.people[0].label);
      return {
        reply: `${matchedQA.answer}\n\n${persona.reflection}`,
        detectedFacts: tags
      };
    }

    // 2. Greeting
    if (/^(halo|hai|hi|hey|hello|assalamualaikum|selamat\s+(pagi|siang|sore|malam))[\s!.?]*$/i.test(text)) {
      return {
        reply: `Halo, aku hadir dengan pendekatan **${name}** (${persona.school}). Silakan ceritakan masalahmu atau tanyakan apa saja — aku akan bantu memberi tanggapan, solusi realistis, dan refleksi mendalam.`,
        detectedFacts: [persona.school]
      };
    }

    // 3. Very short prompt
    if (facts.isShort) {
      return {
        reply: `Aku nangkep tentang "${text}". Supaya refleksi dan saranku tepat sasaran, coba ceritakan sedikit:\n- Apa yang sebenarnya terjadi?\n- Sudah berlangsung berapa lama?\n- Apa yang paling kamu rasakan atau harapkan sekarang?`,
        detectedFacts: [text]
      };
    }

    // 4. Structured story analysis + concrete realistic solutions
    const mainPerson = facts.people[0];
    const mainEvent = facts.events[0];
    const mainEmotion = facts.emotions[0];
    const tags = [persona.school];

    let reflection = '';
    if (mainPerson && facts.duration) {
      reflection = `Aku memahami situasimu soal ${mainPerson.label} (${facts.duration}), terutama bagian "${facts.snippet}".`;
      tags.push(mainPerson.label, facts.duration);
    } else if (mainPerson && mainEvent) {
      reflection = `Aku memahami ceritamu soal ${mainPerson.label} terkait ${mainEvent.label} — terutama "${facts.snippet}".`;
      tags.push(mainPerson.label, mainEvent.label);
    } else if (facts.duration) {
      reflection = `Situasi yang sudah berjalan ${facts.duration} ("${facts.snippet}") tentu nggak ringan.`;
      tags.push(facts.duration);
    } else if (mainEmotion && mainEmotion.key === 'senang') {
      reflection = `Dari ceritamu tentang "${facts.snippet}", terasa banget ada rasa hangat dan antusias di sana.`;
    } else {
      reflection = `Dari ceritamu tentang "${facts.snippet}", aku paham situasi yang sedang kamu alami.`;
    }

    if (mainEmotion) {
      reflection += ' ' + mainEmotion.validate;
      tags.push(`rasa ${mainEmotion.label}`);
    } else if (mainEvent) {
      tags.push(mainEvent.label);
    }

    // Choose tailored, realistic solution bullets
    let solutions = [];
    if (mainEvent && mainEvent.solutions) {
      solutions = mainEvent.solutions;
    } else if (mainEmotion && mainEmotion.key === 'senang') {
      solutions = [
        'Nikmati momen ini sejenak — catat hal apa saja yang membuat ini berhasil supaya bisa kamu ulangi nanti.',
        'Bagikan rasa syukur atau kabar baik ini kepada orang yang mendukungmu.',
        'Gunakan energi positif ini sebagai pijakan untuk langkah kecil berikutnya.'
      ];
    } else if (mainEmotion && mainEmotion.key === 'lelah') {
      solutions = [
        'Hentikan dulu tuntutan untuk menyelesaikan semuanya hari ini; pilih **1 hal paling penting** saja.',
        'Berikan jeda istirahat nyata (tidur, minum air, jauh dari layar minimal 30 menit).',
        'Evaluasi beban mana yang sebenarnya bisa ditunda atau dibagi ke orang lain.'
      ];
    } else if (mainEmotion && (mainEmotion.key === 'bingung' || mainEmotion.key === 'takut')) {
      solutions = [
        'Tulis **fakta yang benar-benar terjadi** dan pisahkan dari kekhawatiran yang belum tentu terjadi.',
        'Bandingkan pilihanmu: mana yang paling realistis dijalani dan mana yang paling membuatmu tenang?',
        'Mulai dari **1 langkah paling kecil** hari ini tanpa menunggu semuanya sempurna.'
      ];
    } else if (mainPerson) {
      solutions = [
        `Pikirkan kembali batasan yang sehat antara dirimu dan ${mainPerson.label}.`,
        `Kalau perlu bicara dengan ${mainPerson.label}, sampaikan dengan tenang fokus pada perasaanmu — bukan menyalahkan.`,
        'Jika situasinya terus menguras energi tanpa perubahan, sah banget buat kamu mengambil jarak sejenak.'
      ];
    } else {
      solutions = [
        '**Urai inti masalahnya:** bedakan mana hal yang bisa kamu kendalikan hari ini dan mana yang di luar kendalimu.',
        '**Ambil 1 tindakan kecil yang realistis** daripada memikirkan seluruh solusi sekaligus.',
        '**Ceritakan lebih detail** (siapa yang terlibat & apa pilihan yang kamu pertimbangkan) kalau kamu mau aku bantu susun langkah atau kalimat yang tepat.'
      ];
    }

    const lines = [
      reflection,
      '',
      '**Saran & Solusi Realistis untuk Situasimu:**',
      ...solutions.map((s) => `- ${s}`),
      '',
      persona.reflection
    ];

    return {
      reply: lines.join('\n'),
      detectedFacts: Array.from(new Set(tags)).slice(0, 4)
    };
  }

  return {
    detectFacts,
    generateContextualReply
  };
}));
