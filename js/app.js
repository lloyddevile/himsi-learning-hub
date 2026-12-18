        /**
         * DATA UTAMA MENU & QUICK ACCESS
         * - Tambah/edit objek di array HEXAGRAMS untuk menambah menu baru.
         * - lines: susunan garis dari bawah ke atas (1 = garis utuh, 0 = garis terputus).
         * - cardLayout: "rect" (persegi panjang), "square" (persegi 4x2), "schedule" (card jadwal).
         */
        let HEXAGRAMS = [
            {
                number: 1,
                name: "Menu Belajar",
                chinese: "",
                lines: [0, 0, 1],
                cardLayout: "rect",
                cards: [
                    { title: "Algoritma & Pemrograman", url: "https://roadmap.sh" },
                    { title: "Pengembangan Web", url: "https://developer.mozilla.org" },
                    { title: "Basis Data & SQL", url: "https://www.w3schools.com/sql/" },
                    { title: "UI/UX & Desain Sistem", url: "https://www.figma.com/resource-library/" },
                    { title: "Analisis Sistem Informasi", url: "https://www.coursera.org" },
                    { title: "Cloud & DevOps Dasar", url: "https://www.freecodecamp.org" }
                ],
                judgment: "",
                image: ""
            },
            {
                number: 2,
                name: "Sumber Pelajaran",
                chinese: "",
                lines: [1, 0, 1],
                cardLayout: "square",
                cards: [
                    { title: "Dicoding", url: "https://www.dicoding.com" },
                    { title: "freeCodeCamp", url: "https://www.freecodecamp.org" },
                    { title: "MDN Web Docs", url: "https://developer.mozilla.org" },
                    { title: "Coursera", url: "https://www.coursera.org" },
                    { title: "W3Schools", url: "https://www.w3schools.com" },
                    { title: "Roadmap.sh", url: "https://roadmap.sh" },
                    { title: "Kaggle Learn", url: "https://www.kaggle.com/learn" },
                    { title: "CS50 Harvard", url: "https://cs50.harvard.edu" }
                ],
                judgment: "",
                image: ""
            },
            {
                number: 3,
                name: "Dokumentasi",
                chinese: "",
                lines: [1, 0, 0],
                cardLayout: "media",
                // Edit 3 foto dokumentasi bertumpuk di bawah ini (ganti URL src sesuai foto kegiatan):
                mediaItems: [
                    {
                        src: "https://placehold.co/900x560/004b82/f4f7fa?text=Dokumentasi+Kegiatan+01",
                        caption: "Sesi Pertemuan Tatap Muka & Diskusi Algoritma",
                        date: "Pertemuan 01"
                    },
                    {
                        src: "https://placehold.co/900x560/003a66/f4f7fa?text=Workshop+Web+Dev+02",
                        caption: "Praktikum Pengembangan Web & UI Modern",
                        date: "Pertemuan 02"
                    },
                    {
                        src: "https://placehold.co/900x560/002b4d/f4f7fa?text=Sharing+Session+HIMSI+03",
                        caption: "Bedah Studi Kasus & Perancangan Sistem Informasi",
                        date: "Pertemuan 03"
                    }
                ],
                judgment: "",
                image: ""
            },
            {
                number: 4,
                name: "Jadwal",
                chinese: "",
                lines: [0, 1, 0],
                cardLayout: "schedule",
                cards: [
                    {
                        day: "Senin",
                        topic: "Logika Algoritma & Struktur Data",
                        time: "13:00 - 15:00 WITA",
                        duration: "Estimasi: 2 Jam"
                    },
                    {
                        day: "Rabu",
                        topic: "Pengembangan Web & UI Modern",
                        time: "15:30 - 17:30 WITA",
                        duration: "Estimasi: 2 Jam"
                    },
                    {
                        day: "Jumat",
                        topic: "Perancangan Basis Data & SQL",
                        time: "09:00 - 11:30 WITA",
                        duration: "Estimasi: 2 Jam 30 Menit"
                    }
                ],
                judgment: "",
                image: ""
            }
        ];

        function escapeHtml(value) {
            return String(value ?? '').replace(/[&<>"']/g, char => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
            })[char]);
        }

        function safeExternalUrl(value) {
            try {
                const url = new URL(String(value));
                return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
            } catch {
                return '';
            }
        }

        async function loadHexagramsFromApi() {
            try {
                const response = await fetch(window.himsiApiUrl('/api/menus'));
                if (!response.ok) return;
                const menus = await response.json();
                if (!Array.isArray(menus) || menus.length === 0) return;
                HEXAGRAMS = menus.map(menu => ({
                    number: menu.number,
                    name: menu.name,
                    chinese: menu.chinese || '',
                    lines: menu.lines,
                    cardLayout: menu.cardLayout,
                    cards: menu.cardLayout === 'schedule'
                        ? menu.schedule
                        : (menu.cards || []).map(card => ({ title: card.title, url: card.url })),
                    mediaItems: (menu.mediaItems || []).map(item => ({
                        src: item.src,
                        caption: item.caption,
                        date: item.date
                    })),
                    judgment: menu.judgment || '',
                    image: menu.image || ''
                }));
            } catch (error) {
                console.warn('Data backend belum tersedia. Menggunakan data awal.', error);
            }
        }

        loadHexagramsFromApi();

        // Variabel status animasi & referensi elemen HTML
        let isCasting = false;
        let currentHexagram = null;

        const introView = document.getElementById('intro-view');
        const introCastWrapper = document.getElementById('intro-cast-wrapper');
        const castingStage = document.getElementById('casting-stage');
        const symbolColumn = document.getElementById('symbol-column');
        const taijituStage = document.getElementById('taijitu-stage');
        const taijituIcon = document.getElementById('taijitu-icon');
        const linesContainer = document.getElementById('hexagram-lines-container');
        const textDetails = document.getElementById('hexagram-text-details');
        const hexCardsGrid = document.getElementById('hex-cards-grid');
        const hexJudgmentEl = document.getElementById('hex-judgment');
        const hexImageEl = document.getElementById('hex-image');
        const buttonsInitialSlot = document.getElementById('buttons-initial-slot');
        const buttonsTargetSlot = document.getElementById('buttons-target-slot');
        const actionButtonsDock = document.getElementById('action-buttons-dock');
        const copyFeedback = document.getElementById('copy-feedback');

        const btnCast = document.getElementById('btn-cast');
        const btnRecast = document.getElementById('btn-recast');
        const btnCopy = document.getElementById('btn-copy');

        /**
         * Efek tenggelam satu per satu untuk semua card sebelum pindah halaman
         * Ubah stepDelay (ms) untuk mempercepat/memperlambat jeda antar card
         */
        function sinkLearningCardsSequentially() {
            const cards = Array.from(hexCardsGrid.querySelectorAll('.learning-card-item'));
            if (cards.length === 0) return 0;

            const stepDelay = cards.length > 6 ? 115 : 140;
            // Tenggelamkan satu per satu dari card terakhir ke pertama
            cards.forEach((card, index) => {
                const reverseIndex = (cards.length - 1) - index;
                setTimeout(() => {
                    card.classList.remove('is-surfaced');
                }, reverseIndex * stepDelay);
            });

            return (cards.length * stepDelay) + 420;
        }

        /**
         * Memindahkan elemen secara visual halus dari satu parent ke parent lain menggunakan teknik FLIP
         */
        function smoothReparentWithFlip(element, targetParent) {
            const firstRect = element.getBoundingClientRect();
            targetParent.appendChild(element);
            const lastRect = element.getBoundingClientRect();

            const deltaX = firstRect.left - lastRect.left;
            const deltaY = firstRect.top - lastRect.top;

            element.style.transition = 'none';
            element.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0)`;

            // Paksa reflow agar browser mencatat posisi awal sebelum transisi berjalan
            element.getBoundingClientRect();

            element.style.transition = 'transform 1.35s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.9s cubic-bezier(0.22, 1, 0.36, 1)';
            element.style.transform = 'translate3d(0, 0, 0)';
        }

        /**
         * Mengembalikan ikon Taijitu ke ukuran 1x dan posisi atas dengan transisi halus (2.8s)
         */
        function returnTaijituToOrigin() {
            taijituStage.style.transition = 'transform 2.8s cubic-bezier(0.22, 1, 0.36, 1)';
            taijituStage.style.transform = 'translate3d(0, 0, 0) scale(1)';
            taijituIcon.classList.remove('is-casting');
        }

        /**
         * Mereset posisi layout ke tengah sebelum casting ulang
         */
        function resetStageBeforeCast() {
            castingStage.classList.remove('is-split');
            textDetails.classList.add('hidden');
            textDetails.classList.remove('is-surfaced');
            hexCardsGrid.classList.add('hidden');
            hexCardsGrid.innerHTML = '';
            symbolColumn.style.transition = 'none';
            symbolColumn.style.transform = 'translate3d(0, 0, 0)';

            // Kembalikan tombol ke slot awal & sembunyikan
            actionButtonsDock.classList.remove('is-visible');
            actionButtonsDock.style.transition = 'none';
            actionButtonsDock.style.transform = '';
            if (actionButtonsDock.parentElement !== buttonsInitialSlot) {
                buttonsInitialSlot.appendChild(actionButtonsDock);
            }
            copyFeedback.style.opacity = '0';
            if (copyFeedback.parentElement !== buttonsInitialSlot) {
                buttonsInitialSlot.appendChild(copyFeedback);
            }
        }

        /**
         * Menjalankan siklus inti Taijitu ke tengah -> membesar 3x -> kembali -> munculkan hasil baru
         */
        function executeCoreCastingCycle(nextHex) {
            // 1. Catat koordinat posisi aktual lingkaran SAAT INI (saat masih di samping kiri / intro) sebelum layout berubah
            const firstRect = taijituStage.getBoundingClientRect();
            const startCenterX = firstRect.left + (firstRect.width / 2);
            const startCenterY = firstRect.top + (firstRect.height / 2);

            // 2. Ubah struktur layout menjadi posisi tengah tujuan (end state)
            introView.classList.add('hidden');
            introCastWrapper.classList.add('hidden');
            resetStageBeforeCast();
            linesContainer.classList.remove('hidden');
            linesContainer.innerHTML = '';

            // 3. Hitung koordinat baru taijituStage di layout tengah (origin baru)
            taijituStage.style.transition = 'none';
            taijituStage.style.transform = 'translate3d(0, 0, 0) scale(1)';
            const naturalRect = taijituStage.getBoundingClientRect();
            const naturalCenterX = naturalRect.left + (naturalRect.width / 2);
            const naturalCenterY = naturalRect.top + (naturalRect.height / 2);

            // 4. Kunci sementara lingkaran di posisi lamanya (di samping kiri) agar tidak loncat ke tengah
            const initialOffsetX = startCenterX - naturalCenterX;
            const initialOffsetY = startCenterY - naturalCenterY;
            taijituStage.style.transform = `translate3d(${initialOffsetX}px, ${initialOffsetY}px, 0) scale(1)`;

            // Paksa browser merender frame awal ini (reflow)
            taijituStage.getBoundingClientRect();

            // 5. Aktifkan kembali transisi lambat & luncurkan lingkaran dari samping ke tengah layar sambil membesar 3x
            taijituStage.style.transition = 'transform 2.2s cubic-bezier(0.32, 0.04, 0.18, 1)';
            const targetCenterX = window.innerWidth / 2;
            const targetCenterY = window.innerHeight / 2;
            const finalDeltaX = targetCenterX - naturalCenterX;
            const finalDeltaY = targetCenterY - naturalCenterY;

            taijituStage.style.transform = `translate3d(${finalDeltaX}px, ${finalDeltaY}px, 0) scale(3)`;
            taijituIcon.classList.add('is-casting');

            // 6. Biarkan berputar tenang di tengah layar, lalu kembalikan perlahan ke ukuran 1x dan posisi atas
            setTimeout(() => {
                returnTaijituToOrigin();
            }, 3300);

            // 7. Setelah lingkaran benar-benar tiba di posisi atas dengan tenang (3300 + 2850ms), munculkan header/footer & garis-garis
            setTimeout(() => {
                document.body.classList.remove('casting-focus');
                linesContainer.style.opacity = '1';
                renderSequentialLines(nextHex);
            }, 6150);
        }

        /**
         * Merender garis-garis hexagram satu per satu dari bawah ke atas,
         * kemudian menggeser simbol ke kiri, memunculkan teks/card di kanan, dan memindahkan tombol ke bawah garis.
         */
        function renderSequentialLines(hex) {
            linesContainer.innerHTML = '';

            hex.lines.forEach((lineType, index) => {
                const wrapper = document.createElement('div');
                wrapper.className = 'hex-line-wrapper w-full flex items-center justify-between';

                if (lineType === 1) {
                    const bar = document.createElement('div');
                    bar.className = 'yang-bar w-full';
                    wrapper.appendChild(bar);
                } else {
                    const leftSeg = document.createElement('div');
                    leftSeg.className = 'yin-bar-segment';
                    const rightSeg = document.createElement('div');
                    rightSeg.className = 'yin-bar-segment';
                    wrapper.appendChild(leftSeg);
                    wrapper.appendChild(rightSeg);
                }

                linesContainer.appendChild(wrapper);

                // Munculkan garis secara berurutan dari bawah ke atas
                setTimeout(() => {
                    wrapper.classList.add('line-active');
                }, 150 + (index * 320));
            });

            // Setelah semua garis selesai muncul, jalankan koreografi split layout & teks/card
            const allLinesDoneTime = 150 + (hex.lines.length * 320) + 550;
            setTimeout(() => {
                revealHexagramDetails(hex);
            }, allLinesDoneTime);
        }

        /**
         * Merender tampilan kanan (Judul + Card Grid atau Teks) setelah garis selesai muncul
         * Edit struktur HTML di dalam hexCardsGrid.innerHTML jika ingin mengubah desain card
         */
        function revealHexagramDetails(hex) {
            document.getElementById('hex-number').textContent = `Hexagram ${String(hex.number).padStart(2, '0')}`;
            document.getElementById('hex-title').textContent = hex.name;
            document.getElementById('hex-chinese').textContent = hex.chinese;

            const hasCards = Array.isArray(hex.cards) && hex.cards.length > 0;
            const hasMedia = hex.cardLayout === 'media' && Array.isArray(hex.mediaItems) && hex.mediaItems.length > 0;
            const isSquareGrid = hex.cardLayout === 'square';
            const isScheduleGrid = hex.cardLayout === 'schedule';

            if (hasMedia) {
                hexJudgmentEl.classList.add('hidden');
                hexImageEl.classList.add('hidden');
                hexCardsGrid.classList.remove('hidden');

                // 3 Card Foto Besar Bertumpuk ke Belakang + Tombol Navigasi di Luar Kiri & Kanan Card
                hexCardsGrid.className = 'w-full pt-5';
                hexCardsGrid.innerHTML = `
                    <div class="learning-card-item border-0 hover:border-0 hover:bg-transparent w-full flex items-center justify-between gap-2.5 sm:gap-3.5">
                        <!-- Tombol Navigasi Luar Kiri -->
                        <button id="btn-stack-left" type="button" aria-label="Geser card ke kiri"
                            class="btn-yigua w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0 flex items-center justify-center">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" d="M15 19l-7-7 7-7"></path>
                            </svg>
                        </button>

                        <!-- Wadah Tumpukan 3 Card Foto Besar -->
                        <div id="doc-stack-wrapper" class="relative w-full aspect-[16/11] select-none">
                            ${hex.mediaItems.slice(0, 3).map((item, idx) => {
                                const src = safeExternalUrl(item.src);
                                const caption = item.caption || 'Dokumentasi HIMSI';
                                return `
                                    <div class="doc-stack-card flex flex-col" data-depth="${idx}" data-index="${idx}">
                                    <div class="w-full flex-1 overflow-hidden bg-[var(--bg-secondary)]">
                                            ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(caption)}"
                                             onerror="this.src='https://placehold.co/900x560/004b82/f4f7fa?text=Foto+Dokumentasi'"
                                                 class="w-full h-full object-cover pointer-events-none">` : ''}
                                    </div>
                                    <div class="px-3.5 py-2.5 bg-[var(--bg-primary)] border-t border-[var(--border-color)] flex items-center justify-between gap-2 text-left">
                                        <div class="min-w-0">
                                                <p class="text-xs font-normal text-[var(--text-primary)] truncate">${escapeHtml(item.caption || '')}</p>
                                                <span class="text-[10px] font-light text-[var(--text-secondary)]">${escapeHtml(item.date || '')}</span>
                                        </div>
                                        <span class="text-[10px] tracking-wider text-[var(--text-secondary)] shrink-0">0${idx + 1} / 03</span>
                                    </div>
                                </div>
                                `;
                            }).join('')}
                        </div>

                        <!-- Tombol Navigasi Luar Kanan -->
                        <button id="btn-stack-right" type="button" aria-label="Geser card ke kanan"
                            class="btn-yigua w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0 flex items-center justify-center">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" d="M9 5l7 7-7 7"></path>
                            </svg>
                        </button>
                    </div>
                `;

                let isStackAnimating = false;
                const stackCards = Array.from(document.querySelectorAll('#doc-stack-wrapper .doc-stack-card'));

                const rotateStackedDeck = (direction) => {
                    if (isStackAnimating || stackCards.length < 2) return;
                    isStackAnimating = true;

                    const frontCard = stackCards.find(c => Number(c.dataset.depth) === 0);
                    const flyClass = direction === 'left' ? 'fly-out-left' : 'fly-out-right';

                    // 1. Terbangkan card paling depan ke arah tombol yang ditekan (kiri atau kanan)
                    frontCard.classList.add(flyClass);

                    // 2. Majukan card di belakangnya satu tingkat ke depan
                    stackCards.forEach(card => {
                        const currentDepth = Number(card.dataset.depth);
                        if (currentDepth > 0) {
                            card.dataset.depth = String(currentDepth - 1);
                        }
                    });

                    // 3. Setelah card depan selesai meluncur keluar, selipkan ke tumpukan paling belakang
                    setTimeout(() => {
                        frontCard.style.transition = 'none';
                        frontCard.dataset.depth = String(stackCards.length - 1);
                        frontCard.classList.remove(flyClass);

                        // Paksa reflow sebelum mengembalikan transisi halus
                        frontCard.getBoundingClientRect();
                        frontCard.style.transition = '';
                        isStackAnimating = false;
                    }, 480);
                };

                document.getElementById('btn-stack-left').addEventListener('click', () => rotateStackedDeck('left'));
                document.getElementById('btn-stack-right').addEventListener('click', () => rotateStackedDeck('right'));
            } else if (hasCards) {
                hexJudgmentEl.classList.add('hidden');
                hexImageEl.classList.add('hidden');
                hexCardsGrid.classList.remove('hidden');

                if (isScheduleGrid) {
                    hexCardsGrid.className = 'grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1';
                    hexCardsGrid.innerHTML = hex.cards.map(card => `
                        <div class="learning-card-item aspect-square rounded-xl p-3.5 flex flex-col justify-between text-center">
                            <div class="w-full pt-0.5">
                                <span class="block text-xs sm:text-[13px] font-semibold tracking-wide text-[var(--text-primary)]">${escapeHtml(card.day)}</span>
                                <div class="w-full h-[1px] bg-[var(--border-color)] mt-2"></div>
                            </div>
                            <div class="my-auto px-1 py-1.5 flex items-center justify-center">
                                <p class="text-[11px] sm:text-xs font-light text-[var(--text-primary)] leading-snug">${escapeHtml(card.topic)}</p>
                            </div>
                            <div class="w-full pb-0.5 space-y-0.5">
                                <span class="block text-[10px] font-normal text-[var(--text-secondary)]">${escapeHtml(card.time)}</span>
                                <span class="block text-[9.5px] font-light text-[var(--text-secondary)] opacity-85">${escapeHtml(card.duration)}</span>
                            </div>
                        </div>
                    `).join('');
                } else if (isSquareGrid) {
                    hexCardsGrid.className = 'grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1';
                    hexCardsGrid.innerHTML = hex.cards.map(card => `
                        <a ${safeExternalUrl(card.url) ? `href="${escapeHtml(safeExternalUrl(card.url))}" target="_blank" rel="noopener noreferrer"` : 'aria-disabled="true"'}
                           class="learning-card-item group aspect-square rounded-xl p-3 flex flex-col items-center justify-center text-center relative">
                            <span class="text-xs font-normal text-[var(--text-primary)] leading-snug">${escapeHtml(card.title)}</span>
                            <svg class="w-3 h-3 absolute top-2 right-2 text-[var(--text-secondary)] opacity-60 group-hover:opacity-100 group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 17L17 7M17 7H8M17 7v9"></path>
                            </svg>
                        </a>
                    `).join('');
                } else {
                    hexCardsGrid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1';
                    hexCardsGrid.innerHTML = hex.cards.map(card => `
                        <a ${safeExternalUrl(card.url) ? `href="${escapeHtml(safeExternalUrl(card.url))}" target="_blank" rel="noopener noreferrer"` : 'aria-disabled="true"'}
                           class="learning-card-item group rounded-xl px-4 py-3 flex items-center justify-between gap-2 text-left">
                            <span class="text-xs sm:text-[13px] font-normal text-[var(--text-primary)] leading-snug">${escapeHtml(card.title)}</span>
                            <svg class="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5 transition-all" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 17L17 7M17 7H8M17 7v9"></path>
                            </svg>
                        </a>
                    `).join('');
                }
            } else {
                hexCardsGrid.classList.add('hidden');
                hexCardsGrid.innerHTML = '';
                hexJudgmentEl.classList.remove('hidden');
                hexImageEl.classList.remove('hidden');
                hexJudgmentEl.textContent = `"${hex.judgment}"`;
                hexImageEl.textContent = hex.image;
            }

            // 1. Geser kolom simbol (lingkaran + garis-garis) ke samping kiri secara halus menggunakan FLIP
            const firstRect = symbolColumn.getBoundingClientRect();
            castingStage.classList.add('is-split');
            textDetails.classList.remove('hidden');
            const lastRect = symbolColumn.getBoundingClientRect();

            const deltaX = firstRect.left - lastRect.left;
            const deltaY = firstRect.top - lastRect.top;

            symbolColumn.style.transition = 'none';
            symbolColumn.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0)`;
            symbolColumn.getBoundingClientRect();

            symbolColumn.style.transition = 'transform 1.4s cubic-bezier(0.22, 1, 0.36, 1)';
            symbolColumn.style.transform = 'translate3d(0, 0, 0)';

            // 2. Munculkan konten teks/header ke permukaan di sebelah kanan simbol
            const cardStaggerInterval = isSquareGrid ? 120 : (isScheduleGrid ? 180 : 150);
            const totalItemsCount = hasMedia ? 1 : (hasCards ? hex.cards.length : 0);
            setTimeout(() => {
                textDetails.classList.add('is-surfaced');

                // Jika menggunakan card-card (atau card media besar), munculkan keluar dari permukaan
                if (hasCards || hasMedia) {
                    const cardElements = hexCardsGrid.querySelectorAll('.learning-card-item');
                    cardElements.forEach((cardEl, idx) => {
                        setTimeout(() => {
                            cardEl.classList.add('is-surfaced');
                        }, 220 + (idx * cardStaggerInterval));
                    });
                }
            }, 300);

            const cardsRevealDuration = totalItemsCount > 0 ? (220 + (totalItemsCount * cardStaggerInterval)) : 0;

            // 3. Munculkan tombol Cast Again & Copy Text di bawah konten terlebih dahulu
            setTimeout(() => {
                actionButtonsDock.classList.add('is-visible');
            }, 850 + cardsRevealDuration);

            // 4. Pindahkan kedua tombol secara perlahan dan halus ke bawah garis-garis hexagram
            setTimeout(() => {
                smoothReparentWithFlip(actionButtonsDock, buttonsTargetSlot);
                buttonsTargetSlot.appendChild(copyFeedback);
                btnRecast.disabled = false;
                isCasting = false;
            }, 1700 + cardsRevealDuration);
        }

        /**
         * Menyalin teks hexagram ke clipboard menggunakan document.execCommand('copy')
         */
        function copyHexagramText() {
            if (!currentHexagram) return;

            const hasCards = Array.isArray(currentHexagram.cards) && currentHexagram.cards.length > 0;
            const hasMedia = currentHexagram.cardLayout === 'media' && Array.isArray(currentHexagram.mediaItems);
            let textToCopy;
            if (hasMedia) {
                textToCopy = `${currentHexagram.name}\n\n` + currentHexagram.mediaItems.map(m => `- ${m.date}: ${m.caption}`).join('\n');
            } else if (currentHexagram.cardLayout === 'schedule') {
                textToCopy = `${currentHexagram.name}\n\n` + currentHexagram.cards.map(c => `- ${c.day}: ${c.topic} (${c.time} | ${c.duration})`).join('\n');
            } else if (hasCards) {
                textToCopy = `${currentHexagram.name}\n\n` + currentHexagram.cards.map(c => `- ${c.title}: ${c.url}`).join('\n');
            } else {
                textToCopy = `Hexagram ${currentHexagram.number}: ${currentHexagram.name}\n\n"${currentHexagram.judgment}"\n\n${currentHexagram.image}`;
            }

            const tempTextArea = document.createElement('textarea');
            tempTextArea.value = textToCopy;
            tempTextArea.style.position = 'fixed';
            tempTextArea.style.opacity = '0';
            document.body.appendChild(tempTextArea);
            tempTextArea.select();

            try {
                document.execCommand('copy');
                copyFeedback.style.opacity = '1';
                setTimeout(() => {
                    copyFeedback.style.opacity = '0';
                }, 2200);
            } catch (err) {
                console.error('Failed to copy text:', err);
            } finally {
                document.body.removeChild(tempTextArea);
            }
        }

        /**
         * Menjalankan urutan elemen menghilang satu per satu sebelum casting ulang atau kembali ke home
         */
        function runExitSequence(onComplete) {
            const sinkDuration = sinkLearningCardsSequentially();

            // 1. Setelah card tenggelam satu per satu, tenggelamkan judul/teks utama
            setTimeout(() => {
                textDetails.classList.remove('is-surfaced');
            }, sinkDuration);

            // 2. Diikuti tombol Cast Again & Copy Text ikut tenggelam & menghilang
            const buttonsHideDelay = sinkDuration + 400;
            setTimeout(() => {
                actionButtonsDock.classList.remove('is-visible');
                copyFeedback.style.opacity = '0';
            }, buttonsHideDelay);

            // 3. Garis-garis di bawah lingkaran menghilang satu per satu dari atas ke bawah
            const existingLines = Array.from(linesContainer.querySelectorAll('.hex-line-wrapper'));
            const totalLines = existingLines.length;
            const lineStartDelay = buttonsHideDelay + 450;
            const lineStepInterval = 240;

            existingLines.forEach((lineEl, index) => {
                const reverseOrder = (totalLines - 1) - index;
                setTimeout(() => {
                    lineEl.classList.remove('line-active');
                }, lineStartDelay + (reverseOrder * lineStepInterval));
            });

            const linesFinishedTime = lineStartDelay + (totalLines * lineStepInterval) + 450;
            onComplete(linesFinishedTime);
        }

        /**
         * Fungsi Utama: Melakukan Casting Awal maupun Cast Again
         */
        function performCasting() {
            if (isCasting) return;
            isCasting = true;

            let nextHex;
            do {
                nextHex = HEXAGRAMS[Math.floor(Math.random() * HEXAGRAMS.length)];
            } while (currentHexagram && nextHex.number === currentHexagram.number && HEXAGRAMS.length > 1);
            
            const isRecast = Boolean(currentHexagram && !textDetails.classList.contains('hidden'));
            currentHexagram = nextHex;
            btnRecast.disabled = true;

            if (isRecast) {
                runExitSequence((linesFinishedTime) => {
                    setTimeout(() => {
                        document.body.classList.add('casting-focus');
                    }, Math.max(0, linesFinishedTime - 250));

                    setTimeout(() => {
                        executeCoreCastingCycle(currentHexagram);
                    }, linesFinishedTime + 350);
                });
            } else {
                document.body.classList.add('casting-focus');
                linesContainer.style.opacity = '0';

                setTimeout(() => {
                    executeCoreCastingCycle(currentHexagram);
                }, 600);
            }
        }

        /**
         * Mengembalikan halaman ke tampilan awal saat website pertama kali dibuka
         */
        function returnToInitialView() {
            if (isCasting) return;

            const isAlreadyHome = !introView.classList.contains('hidden') && textDetails.classList.contains('hidden');
            if (isAlreadyHome) return;

            isCasting = true;
            btnRecast.disabled = true;

            runExitSequence((linesFinishedTime) => {
                setTimeout(() => {
                    const firstRect = taijituStage.getBoundingClientRect();
                    const startCenterX = firstRect.left + (firstRect.width / 2);
                    const startCenterY = firstRect.top + (firstRect.height / 2);

                    currentHexagram = null;
                    resetStageBeforeCast();
                    linesContainer.classList.add('hidden');
                    linesContainer.innerHTML = '';

                    introView.classList.remove('is-visible');
                    introCastWrapper.classList.remove('is-visible');
                    introView.classList.remove('hidden');
                    introCastWrapper.classList.remove('hidden');

                    taijituStage.style.transition = 'none';
                    taijituStage.style.transform = 'translate3d(0, 0, 0) scale(1)';
                    const targetRect = taijituStage.getBoundingClientRect();
                    const targetCenterX = targetRect.left + (targetRect.width / 2);
                    const targetCenterY = targetRect.top + (targetRect.height / 2);

                    const deltaX = startCenterX - targetCenterX;
                    const deltaY = startCenterY - targetCenterY;

                    taijituStage.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0) scale(1)`;
                    taijituStage.getBoundingClientRect();

                    taijituStage.style.transition = 'transform 1.6s cubic-bezier(0.32, 0.04, 0.18, 1)';
                    taijituStage.style.transform = 'translate3d(0, 0, 0) scale(1)';

                    setTimeout(() => {
                        introView.classList.add('is-visible');
                    }, 900);

                    setTimeout(() => {
                        introCastWrapper.classList.add('is-visible');
                        isCasting = false;
                    }, 1350);
                }, linesFinishedTime + 50);
            });
        }

        /**
         * Pengaturan Skala Ukuran Teks (Text Size)
         */
        const scaleButtons = document.querySelectorAll('.scale-btn');
        scaleButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                const scale = btn.getAttribute('data-scale');
                document.documentElement.style.setProperty('--base-font-scale', scale);
                
                scaleButtons.forEach(b => {
                    b.classList.remove('font-medium', 'text-[var(--text-primary)]');
                    b.classList.add('text-[var(--text-secondary)]');
                });
                btn.classList.remove('text-[var(--text-secondary)]');
                btn.classList.add('font-medium', 'text-[var(--text-primary)]');
            });
        });

        /**
         * Toggle Tema Terang / Gelap (Light / Dark Zen Mode)
         */
        const btnThemeToggle = document.getElementById('btn-theme-toggle');
        const iconMoon = document.getElementById('icon-moon');
        const iconSun = document.getElementById('icon-sun');

        btnThemeToggle.addEventListener('click', () => {
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            if (isDark) {
                document.documentElement.removeAttribute('data-theme');
                iconMoon.classList.remove('hidden');
                iconSun.classList.add('hidden');
            } else {
                document.documentElement.setAttribute('data-theme', 'dark');
                iconMoon.classList.add('hidden');
                iconSun.classList.remove('hidden');
            }
        });

        /**
         * Kontrol Modal (Quick Access & Tentang)
         */
        const infoModal = document.getElementById('info-modal');
        const modalTitle = document.getElementById('modal-title');
        const modalBody = document.getElementById('modal-body');
        const btnCloseModal = document.getElementById('btn-close-modal');

        function openModal(title, htmlContent) {
            modalTitle.textContent = title;
            modalBody.innerHTML = htmlContent;
            infoModal.classList.add('open');
        }

        function closeModal() {
            infoModal.classList.remove('open');
        }

        /**
         * Isi konten popup modal "Tentang" — edit HTML di dalam openModal() untuk mengubah deskripsi
         */
        document.getElementById('btn-open-about').addEventListener('click', () => {
            openModal('HIMSI LEARNING HUB', `
                <p>Desain dan gerakan pada halaman ini mengadopsi estetika <strong>Zen Minimalism</strong> dari <em>yigua.art</em>:</p>
                <ul class="list-disc pl-5 space-y-2">
                    <li><strong>Focused Choreography:</strong> Saat tombol <em>Cast</em> ditekan, seluruh elemen antarmuka meredup agar fokus penuh tertuju pada putaran Taijitu di tengah layar.</li>
                    <li><strong>Sequential Line & Card Reveal:</strong> Garis-garis hexagram dan kartu referensi materi muncul ke permukaan satu per satu secara berurutan.</li>
                    <li><strong>Uncluttered Contemplation:</strong> Tampilan bersih dan terkurasi untuk memudahkan mahasiswa Sistem Informasi menemukan sumber belajar terbaik.</li>
                </ul>
            `);
        });

        document.getElementById('btn-open-archive').addEventListener('click', () => {
            const listHtml = HEXAGRAMS.map(hex => `
                <button onclick="selectHexagramFromArchive(${hex.number})" class="w-full text-left p-3 rounded-xl border border-[var(--border-color)] hover:bg-[var(--accent-hover)] transition-colors flex items-center justify-between">
                    <div>
                        <span class="text-xs text-[var(--text-secondary)] mr-2">#${hex.number}</span>
                        <span class="font-serif-classic text-lg text-[var(--text-primary)]">${escapeHtml(hex.name)}</span>
                    </div>
                    <span class="font-serif-classic text-sm text-[var(--text-secondary)]">${escapeHtml(hex.chinese)}</span>
                </button>
            `).join('');

            openModal('Quick Access', `
                <p class="text-xs mb-3">Silahkan pilih opsi di bawah ini untuk langsung ke menu yang anda inginkan:</p>
                <div class="space-y-2">${listHtml}</div>
            `);
        });

        // Fungsi global agar bisa dipanggil dari daftar Quick Access modal
        window.selectHexagramFromArchive = function(hexNumber) {
            const selected = HEXAGRAMS.find(h => h.number === hexNumber);
            if (!selected || isCasting) return;
            
            closeModal();
            const isRecast = Boolean(currentHexagram && !textDetails.classList.contains('hidden'));
            currentHexagram = selected;
            isCasting = true;
            btnRecast.disabled = true;

            if (isRecast) {
                runExitSequence((linesFinishedTime) => {
                    setTimeout(() => {
                        document.body.classList.add('casting-focus');
                    }, Math.max(0, linesFinishedTime - 250));

                    setTimeout(() => {
                        executeCoreCastingCycle(currentHexagram);
                    }, linesFinishedTime + 350);
                });
            } else {
                document.body.classList.add('casting-focus');
                linesContainer.style.opacity = '0';

                setTimeout(() => {
                    executeCoreCastingCycle(currentHexagram);
                }, 600);
            }
        };

        btnCloseModal.addEventListener('click', closeModal);
        infoModal.addEventListener('click', (e) => {
            if (e.target === infoModal) closeModal();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && infoModal.classList.contains('open')) {
                closeModal();
            }
        });

        document.getElementById('btn-home').addEventListener('click', returnToInitialView);
        btnCast.addEventListener('click', performCasting);
        btnRecast.addEventListener('click', performCasting);
        btnCopy.addEventListener('click', copyHexagramText);