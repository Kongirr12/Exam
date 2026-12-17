/**
 * ExamGuard v2.0 — Student Exam Runner
 * รองรับ: ปรนัย (MultipleChoice), จับคู่ (Matching), เติมคำสั้น (ShortAnswer), อัตนัยเขียนตอบ (Essay)
 * พร้อม Auto-Save (localStorage + Server), Heartbeat คุมสอบสด, ปักหมุดทบทวน, และซูมภาพประกอบ
 */
window.ExamRunner = {
    sessionId: null,
    exam: null,
    student: null,
    questions: [],
    currentQIndex: 0,
    answers: {},
    flagged: {},
    timerInterval: null,
    heartbeatInterval: null,
    timeLeft: 0,
    isSubmitting: false,
    _inputSaveTimer: null,

    start(sessionPayload) {
        this.cleanupTimers();
        this.sessionId = sessionPayload.sessionId;
        this.exam = sessionPayload.exam;
        this.student = sessionPayload.student;
        this.questions = sessionPayload.questions || [];
        this.currentQIndex = 0;
        this.timeLeft = Number(sessionPayload.timeRemainingSec) || (Number(this.exam.duration) * 60);
        this.flagged = {};
        this.isSubmitting = false;

        // ผสานคำตอบจาก Server draft และ localStorage (กู้คืนคำตอบหากเน็ตหลุด/รีเฟรช)
        const localKey = this.getDraftStorageKey();
        let localDraft = {};
        try {
            localDraft = JSON.parse(localStorage.getItem(localKey) || '{}');
        } catch (e) {
            localDraft = {};
        }
        this.answers = Object.assign({}, sessionPayload.draftAnswers || {}, localDraft);

        this.renderLayout();
        this.startTimer();
        this.startHeartbeat(sessionPayload.heartbeatSec || 30);
        this.preloadImages();

        // เริ่มระบบกันโกง (Anti-Cheat)
        if (window.AntiCheat) {
            window.AntiCheat.init({
                maxQuota: this.exam.maxCheatStrikes || 3,
                initialCount: sessionPayload.cheatCount || 0,
                initialLogs: sessionPayload.cheatLogs || [],
                watermarkText: `${this.student.name} • ${this.student.gradeRoom} เลขที่ ${this.student.seatNo}`,
                onViolation: (count, logs) => {
                    this.updateCheatBadge(count);
                    this.sendHeartbeat(); // แจ้งเตือนครูบนหน้าคุมสอบสดทันที
                },
                onForceSubmit: (reason) => {
                    this.submitExam(true, reason);
                }
            });
            this.updateCheatBadge(sessionPayload.cheatCount || 0);
        }

        // เตือนหากเด็กเผลอกดปิดแท็บระหว่างสอบ
        this._beforeUnloadHandler = (e) => {
            if (!this.isSubmitting) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', this._beforeUnloadHandler);
    },

    getDraftStorageKey() {
        return 'examguard_draft_' + this.sessionId;
    },

    preloadImages() {
        // โหลดภาพประกอบล่วงหน้าแบบค่อยเป็นค่อยไป เพื่อให้เปิดข้อถัดไปเห็นภาพทันทีไม่กระพริบ
        const urls = this.questions.map(q => q.imageUrl).filter(Boolean);
        urls.forEach((url, idx) => {
            setTimeout(() => {
                const img = new Image();
                img.src = url;
            }, idx * 120);
        });
    },

    cleanupTimers() {
        clearInterval(this.timerInterval);
        clearInterval(this.heartbeatInterval);
        clearTimeout(this._hbStartTimer);
        clearTimeout(this._inputSaveTimer);
        if (this._beforeUnloadHandler) {
            window.removeEventListener('beforeunload', this._beforeUnloadHandler);
            this._beforeUnloadHandler = null;
        }
    },

    renderLayout() {
        const stu = this.student;
        // ใช้ fixed inset-0 เพียว ๆ (ไม่ใส่ h-screen) เพื่อไม่ให้ Safari iOS ดันแถบล่างหลุดจอ
        App.container.className = 'fixed inset-0 w-full z-40 bg-slate-50 flex flex-col overflow-hidden exam-no-select';

        App.container.innerHTML = `
            <!-- Exam Header (Responsive: Compact & Clear on Phones) -->
            <header class="bg-white border-b border-slate-200 px-3 sm:px-6 py-2 sm:py-2.5 safe-top shrink-0 z-20 shadow-sm">
                <div class="flex items-center justify-between gap-2 sm:gap-3">
                    <div class="min-w-0 flex-1">
                        <h1 class="text-xs sm:text-base font-bold text-slate-800 truncate">${App.escapeHtml(this.exam.name)}</h1>
                        <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-500">
                            <span class="font-medium text-primary-700 truncate max-w-[140px] sm:max-w-none">${App.escapeHtml(stu.name)}</span>
                            <span class="shrink-0">• ${App.escapeHtml(stu.gradeRoom)} เลขที่ ${App.escapeHtml(stu.seatNo)}</span>
                            <span id="autosave-status" class="text-emerald-600 hidden md:inline">• บันทึกอัตโนมัติพร้อม</span>
                            <span id="cheat-badge" class="hidden px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px] sm:text-xs"></span>
                        </div>
                    </div>

                    <div class="flex items-center gap-2 sm:gap-4 shrink-0">
                        <div class="text-right bg-slate-50 sm:bg-transparent px-2.5 py-1 sm:p-0 rounded-xl border border-slate-200/80 sm:border-0">
                            <span class="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400 font-semibold block leading-none">เวลาเหลือ</span>
                            <div id="exam-timer" class="text-sm sm:text-2xl font-mono font-bold text-slate-800 tabular-nums leading-tight">--:--</div>
                        </div>

                        <button onclick="ExamRunner.openReviewModal()" class="bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-emerald-500/20 transition-all active:scale-95 whitespace-nowrap">
                            ส่งข้อสอบ
                        </button>
                    </div>
                </div>
            </header>

            <!-- Thin Live Progress Bar (Always Visible on Mobile) -->
            <div class="w-full bg-slate-200/70 h-1 shrink-0">
                <div id="top-progress-bar" class="bg-gradient-to-r from-primary-500 to-indigo-600 h-1 transition-all duration-300" style="width:0%"></div>
            </div>

            <!-- Body -->
            <div class="flex flex-1 overflow-hidden relative">
                <!-- Question Main Panel -->
                <main class="flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:p-8" id="question-container"></main>

                <!-- Desktop Palette Sidebar -->
                <aside class="hidden lg:flex w-72 bg-white border-l border-slate-200 flex-col shrink-0">
                    ${this.buildPaletteInnerHtml('desktop')}
                </aside>

                <!-- Mobile Palette Drawer -->
                <div id="mobile-palette-modal" class="fixed inset-0 z-50 hidden lg:hidden">
                    <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onclick="ExamRunner.toggleMobilePalette()"></div>
                    <div class="absolute right-0 top-0 bottom-0 w-80 max-w-[90vw] bg-white shadow-2xl flex flex-col">
                        <div class="p-4 safe-top border-b border-slate-100 flex justify-between items-center">
                            <h3 class="font-bold text-slate-800">ผังข้อสอบทั้งหมด</h3>
                            <button onclick="ExamRunner.toggleMobilePalette()" class="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 font-bold flex items-center justify-center">✕</button>
                        </div>
                        ${this.buildPaletteInnerHtml('mobile')}
                    </div>
                </div>
            </div>

            <!-- Mobile Thumb-Friendly Sticky Bottom Navigation Bar -->
            <footer class="lg:hidden bg-white border-t border-slate-200 px-3 pt-2.5 safe-bottom shrink-0 z-20 shadow-[0_-4px_12px_-4px_rgba(15,23,42,0.08)]">
                <div class="grid grid-cols-3 items-center gap-2 max-w-xl mx-auto">
                    <button
                        id="mob-prev-btn"
                        onclick="ExamRunner.goToQuestion(ExamRunner.currentQIndex - 1)"
                        class="premium-btn-outline py-2.5 px-2 text-xs sm:text-sm font-bold"
                    >← ก่อนหน้า</button>

                    <button
                        onclick="ExamRunner.toggleMobilePalette()"
                        class="flex flex-col items-center justify-center py-1.5 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 transition-all min-h-[42px]"
                    >
                        <span id="mob-q-indicator" class="text-xs font-bold text-slate-800 leading-tight">ข้อ 1/${this.questions.length}</span>
                        <span id="mob-ans-indicator" class="text-[10px] font-semibold text-primary-600 leading-tight">ตอบแล้ว 0 ข้อ ▾</span>
                    </button>

                    <button
                        id="mob-next-btn"
                        onclick="ExamRunner.handleMobileNext()"
                        class="premium-btn py-2.5 px-2 text-xs sm:text-sm font-bold"
                    >ถัดไป →</button>
                </div>
            </footer>

            <!-- Pre-Submit Review Modal -->
            <div id="review-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-3 sm:p-4">
                <div class="absolute inset-0 bg-slate-900/55 backdrop-blur-sm" onclick="ExamRunner.closeReviewModal()"></div>
                <div class="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 relative z-10 shadow-2xl animate-fade-in max-h-[88dvh] overflow-y-auto" id="review-modal-body"></div>
            </div>
        `;

        this.refreshAllPaletteButtons();
        this.goToQuestion(0);
    },

    handleMobileNext() {
        if (this.currentQIndex >= this.questions.length - 1) {
            this.openReviewModal();
        } else {
            this.goToQuestion(this.currentQIndex + 1);
        }
    },

    updateMobileBottomBar() {
        const prevBtn = document.getElementById('mob-prev-btn');
        const nextBtn = document.getElementById('mob-next-btn');
        const qInd = document.getElementById('mob-q-indicator');
        const aInd = document.getElementById('mob-ans-indicator');
        const isLast = this.currentQIndex >= this.questions.length - 1;
        if (prevBtn) prevBtn.disabled = this.currentQIndex === 0;
        if (qInd) qInd.textContent = `ข้อ ${this.currentQIndex + 1}/${this.questions.length}`;
        if (aInd) aInd.textContent = `ตอบแล้ว ${this.getAnsweredCount()} ข้อ ▾`;
        if (nextBtn) {
            if (isLast) {
                nextBtn.textContent = 'ส่งข้อสอบ ✓';
                nextBtn.className = 'inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-2 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md active:scale-95 min-h-[42px]';
            } else {
                nextBtn.textContent = 'ถัดไป →';
                nextBtn.className = 'premium-btn py-2.5 px-2 text-xs sm:text-sm font-bold';
            }
        }
    },

    buildPaletteInnerHtml(prefix) {
        return `
            <div class="p-4 border-b border-slate-100">
                <div class="flex justify-between items-center mb-2">
                    <h3 class="font-bold text-slate-700 text-sm">ผังข้อสอบ</h3>
                    <span class="text-xs font-bold text-primary-600" id="${prefix}-answered-counter">0 / ${this.questions.length}</span>
                </div>
                <div class="w-full bg-slate-100 rounded-full h-2 mb-3 overflow-hidden">
                    <div id="${prefix}-progress-bar" class="bg-primary-600 h-2 rounded-full transition-all duration-300" style="width:0%"></div>
                </div>
                <div class="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-primary-600 inline-block"></span> ตอบแล้ว</span>
                    <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block"></span> ปักหมุด</span>
                    <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm border border-slate-300 bg-white inline-block"></span> ยังไม่ตอบ</span>
                </div>
            </div>
            <div class="flex-1 overflow-y-auto p-4">
                <div class="grid grid-cols-5 gap-2">
                    ${this.questions.map((_, i) => `
                        <button
                            id="${prefix}-nav-btn-${i}"
                            onclick="ExamRunner.goToQuestion(${i}); if('${prefix}'==='mobile') ExamRunner.toggleMobilePalette();"
                            class="h-10 rounded-lg text-xs font-bold transition-all border border-slate-200 bg-white text-slate-600 hover:border-primary-400"
                        >${i + 1}</button>
                    `).join('')}
                </div>
            </div>
            <div class="p-4 safe-bottom border-t border-slate-100">
                <button onclick="if('${prefix}'==='mobile') ExamRunner.toggleMobilePalette(); ExamRunner.openReviewModal();" class="premium-btn w-full py-2.5 text-sm">
                    ตรวจสอบและส่งข้อสอบ
                </button>
            </div>
        `;
    },

    toggleMobilePalette() {
        const m = document.getElementById('mobile-palette-modal');
        if (m) m.classList.toggle('hidden');
    },

    updateCheatBadge(count) {
        const el = document.getElementById('cheat-badge');
        if (!el) return;
        if (count > 0) {
            el.textContent = `เตือน ${count}/${this.exam.maxCheatStrikes || 3}`;
            el.classList.remove('hidden');
        } else {
            el.classList.add('hidden');
        }
    },

    isQuestionAnswered(qId) {
        const v = this.answers[qId];
        return v !== undefined && v !== null && String(v).trim() !== '';
    },

    getAnsweredCount() {
        return this.questions.filter(q => this.isQuestionAnswered(q.id)).length;
    },

    refreshAllPaletteButtons() {
        const answered = this.getAnsweredCount();
        const total = this.questions.length || 1;
        const pct = Math.round((answered / total) * 100);

        const topBar = document.getElementById('top-progress-bar');
        if (topBar) topBar.style.width = `${pct}%`;

        ['desktop', 'mobile'].forEach(prefix => {
            const cEl = document.getElementById(`${prefix}-answered-counter`);
            const bEl = document.getElementById(`${prefix}-progress-bar`);
            if (cEl) cEl.textContent = `${answered} / ${this.questions.length} ข้อ`;
            if (bEl) bEl.style.width = `${pct}%`;

            this.questions.forEach((q, i) => {
                const btn = document.getElementById(`${prefix}-nav-btn-${i}`);
                if (!btn) return;
                const isDone = this.isQuestionAnswered(q.id);
                const isFlag = !!this.flagged[q.id];
                const isCurr = i === this.currentQIndex;

                let cls = 'h-11 rounded-lg text-xs font-bold transition-all border ';
                if (isFlag) {
                    cls += 'bg-amber-400 text-slate-900 border-amber-500 ';
                } else if (isDone) {
                    cls += 'bg-primary-600 text-white border-primary-600 ';
                } else {
                    cls += 'bg-white text-slate-600 border-slate-200 hover:border-primary-400 ';
                }
                if (isCurr) {
                    cls += 'ring-2 ring-indigo-500 ring-offset-2 scale-105 ';
                }
                btn.className = cls;
            });
        });
        this.updateMobileBottomBar();
    },

    toggleFlag(qId) {
        this.flagged[qId] = !this.flagged[qId];
        this.refreshAllPaletteButtons();
        this.goToQuestion(this.currentQIndex);
    },

    goToQuestion(index) {
        if (index < 0 || index >= this.questions.length) return;
        this.currentQIndex = index;
        const q = this.questions[index];
        const container = document.getElementById('question-container');
        const currentAns = this.answers[q.id] || '';
        const isFlagged = !!this.flagged[q.id];

        const thaiLabels = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ'];
        let inputHtml = '';

        if (q.type === 'MultipleChoice' || q.type === 'TrueFalse') {
            const opts = Array.isArray(q.options) && q.options.length > 0
                ? q.options
                : (q.type === 'TrueFalse' ? ['ถูก (True)', 'ผิด (False)'] : []);

            inputHtml = `
                <div class="space-y-3">
                    ${opts.map((opt, idx) => {
                        const selected = String(currentAns) === String(opt);
                        const letter = thaiLabels[idx] || String(idx + 1);
                        return `
                            <label
                                onclick="ExamRunner.selectChoice('${q.id}', ${idx})"
                                class="flex items-start gap-3 p-3.5 sm:p-4 rounded-2xl border-2 cursor-pointer transition-all active:scale-[0.99] ${selected ? 'border-primary-600 bg-primary-50/70 shadow-sm' : 'border-slate-200 bg-white hover:border-primary-300 hover:bg-slate-50/70'}"
                            >
                                <span class="w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${selected ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600'}">
                                    ${letter}
                                </span>
                                <span class="pt-1 text-sm sm:text-base font-medium text-slate-800 leading-relaxed break-words latex-content flex-1 min-w-0">${App.escapeHtml(opt)}</span>
                                ${selected ? '<span class="text-primary-600 font-bold pt-1 shrink-0">✓</span>' : ''}
                            </label>
                        `;
                    }).join('')}
                </div>
            `;
        } else if (q.type === 'Matching') {
            const opts = Array.isArray(q.options) ? q.options : [];
            inputHtml = `
                <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <label class="block text-sm font-semibold text-slate-700">เลือกคำตอบที่ตรงกับโจทย์ข้อนี้:</label>
                    <select
                        id="match-select-${q.id}"
                        class="premium-input bg-slate-50 font-medium text-slate-800"
                        onchange="ExamRunner.saveAnswer('${q.id}', this.value)"
                    >
                        <option value="">-- กรุณาเลือกคำตอบ --</option>
                        ${opts.map(opt => `
                            <option value="${App.escapeHtml(opt)}" ${String(currentAns) === String(opt) ? 'selected' : ''}>${App.escapeHtml(opt)}</option>
                        `).join('')}
                    </select>
                    <div class="pt-2 border-t border-slate-100">
                        <p class="text-xs font-semibold text-slate-400 mb-2">รายการตัวเลือกทั้งหมด:</p>
                        <div class="flex flex-wrap gap-2">
                            ${opts.map(opt => `<span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs">${App.escapeHtml(opt)}</span>`).join('')}
                        </div>
                    </div>
                </div>
            `;
        } else if (q.type === 'ShortAnswer') {
            inputHtml = `
                <div class="bg-white rounded-2xl border border-slate-200 p-5">
                    <label class="block text-sm font-semibold text-slate-700 mb-2">พิมพ์คำตอบสั้น ๆ ของนักเรียน:</label>
                    <input
                        type="text"
                        id="short-input-${q.id}"
                        value="${App.escapeHtml(currentAns)}"
                        oninput="ExamRunner.handleTextInput('${q.id}', this.value)"
                        class="premium-input font-mono text-base"
                        placeholder="พิมพ์คำตอบที่นี่..."
                        autocomplete="off"
                    >
                    <p class="text-xs text-slate-400 mt-2">ระบบบันทึกคำตอบให้อัตโนมัติทันทีที่พิมพ์</p>
                </div>
            `;
        } else {
            // Essay
            inputHtml = `
                <div class="bg-white rounded-2xl border border-slate-200 p-5">
                    <label class="block text-sm font-semibold text-slate-700 mb-2">เขียนคำตอบของนักเรียนให้ชัดเจน:</label>
                    <textarea
                        rows="7"
                        id="essay-input-${q.id}"
                        oninput="ExamRunner.handleTextInput('${q.id}', this.value)"
                        class="premium-input resize-y text-sm sm:text-base leading-relaxed"
                        placeholder="พิมพ์คำตอบที่นี่..."
                    >${App.escapeHtml(currentAns)}</textarea>
                    <div class="flex justify-between text-xs text-slate-400 mt-2">
                        <span>ระบบบันทึกคำตอบอัตโนมัติขณะพิมพ์</span>
                        <span id="char-count-${q.id}">${String(currentAns).length} ตัวอักษร</span>
                    </div>
                </div>
            `;
        }

        const imageBlock = q.imageUrl ? `
            <div class="mb-4 sm:mb-6 bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-4 text-center shadow-xs">
                <img
                    src="${App.escapeHtml(q.imageUrl)}"
                    alt="ภาพประกอบข้อที่ ${index + 1}"
                    onclick="openImageLightbox('${App.escapeHtml(q.imageUrl)}')"
                    class="max-w-full max-h-[40vh] sm:max-h-[380px] mx-auto rounded-xl object-contain cursor-zoom-in hover:opacity-95 transition-opacity"
                    loading="eager"
                >
                <p class="text-[11px] text-slate-400 mt-1.5">🔍 แตะที่ภาพเพื่อขยายใหญ่</p>
            </div>
        ` : '';

        container.innerHTML = `
            <div class="max-w-3xl mx-auto pb-10 lg:pb-16 animate-fade-in">
                <!-- Section & Metadata -->
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3.5 sm:mb-4">
                    <span class="px-2.5 sm:px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-[11px] sm:text-xs font-bold">
                        ${App.escapeHtml(q.section || 'ข้อสอบ')}
                    </span>
                    <div class="flex items-center gap-1.5 sm:gap-2">
                        <span class="px-2.5 sm:px-3 py-1 rounded-full bg-primary-50 text-primary-700 text-[11px] sm:text-xs font-bold">
                            ข้อที่ ${index + 1}/${this.questions.length} • ${q.score} คะแนน
                        </span>
                        <button
                            onclick="ExamRunner.toggleFlag('${q.id}')"
                            class="px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold border transition-colors ${isFlagged ? 'bg-amber-400 border-amber-500 text-slate-900' : 'bg-white border-slate-200 text-slate-600 hover:border-amber-400'}"
                        >
                            ${isFlagged ? '★ ปักหมุดแล้ว' : '☆ ปักหมุด'}
                        </button>
                    </div>
                </div>

                ${imageBlock}

                <!-- Question Stem -->
                <div class="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 mb-4 sm:mb-5 shadow-xs">
                    <h2 class="text-base sm:text-xl font-semibold text-slate-800 leading-relaxed whitespace-pre-line break-words latex-content">${App.escapeHtml(q.content)}</h2>
                </div>

                <!-- Answer Area -->
                <div class="mb-6 sm:mb-8">${inputHtml}</div>

                <!-- Navigation Controls (แสดงชัดเจนใต้ตัวเลือกทุกหน้าจอ ทั้งมือถือและคอม) -->
                <div class="flex items-center justify-between gap-2.5 sm:gap-3 pt-4 sm:pt-5 border-t border-slate-200">
                    <button
                        onclick="ExamRunner.goToQuestion(${index - 1})"
                        class="premium-btn-outline flex-1 sm:flex-initial px-4 sm:px-5 py-2.5"
                        ${index === 0 ? 'disabled' : ''}
                    >← ข้อก่อนหน้า</button>

                    ${index === this.questions.length - 1
                        ? `<button onclick="ExamRunner.openReviewModal()" class="flex-1 sm:flex-initial bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white px-5 sm:px-6 py-2.5 rounded-xl font-bold text-sm shadow-md min-h-[42px]">ตรวจสอบและส่งข้อสอบ ✓</button>`
                        : `<button onclick="ExamRunner.goToQuestion(${index + 1})" class="premium-btn flex-1 sm:flex-initial px-5 sm:px-6 py-2.5">ข้อถัดไป →</button>`
                    }
                </div>
            </div>
        `;

        this.refreshAllPaletteButtons();
        container.scrollTop = 0;

        if (window.renderMathInElement) {
            renderMathInElement(container, {
                delimiters: [
                    { left: '$$', right: '$$', display: true },
                    { left: '$', right: '$', display: false }
                ]
            });
        }
    },

    selectChoice(qId, optIndex) {
        const q = this.questions[this.currentQIndex];
        if (!q || q.id !== qId || !Array.isArray(q.options)) return;
        const val = q.options[optIndex];
        this.saveAnswer(qId, val);
        this.goToQuestion(this.currentQIndex);
    },

    handleTextInput(qId, val) {
        this.answers[qId] = val;
        const cc = document.getElementById(`char-count-${qId}`);
        if (cc) cc.textContent = `${val.length} ตัวอักษร`;
        clearTimeout(this._inputSaveTimer);
        this._inputSaveTimer = setTimeout(() => {
            this.persistLocalDraft();
            this.refreshAllPaletteButtons();
        }, 250);
    },

    saveAnswer(qId, val) {
        this.answers[qId] = val;
        this.persistLocalDraft();
        this.refreshAllPaletteButtons();
    },

    persistLocalDraft() {
        try {
            localStorage.setItem(this.getDraftStorageKey(), JSON.stringify(this.answers));
            const st = document.getElementById('autosave-status');
            if (st) {
                st.textContent = '• บันทึกแล้ว ' + new Date().toLocaleTimeString('th-TH', { hour12: false });
            }
        } catch (e) {
            // Ignore quota errors
        }
    },

    startTimer() {
        const renderClock = () => {
            const el = document.getElementById('exam-timer');
            if (!el) return;
            const sec = Math.max(0, this.timeLeft);
            const h = Math.floor(sec / 3600);
            const m = Math.floor((sec % 3600) / 60);
            const s = sec % 60;
            const pad = n => String(n).padStart(2, '0');
            el.textContent = h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
            if (sec <= 300) {
                el.classList.remove('text-slate-800');
                el.classList.add('text-rose-600', 'animate-pulse');
            }
        };

        renderClock();
        this.timerInterval = setInterval(() => {
            if (this.timeLeft <= 0) {
                clearInterval(this.timerInterval);
                this.submitExam(true, 'หมดเวลาทำข้อสอบ');
                return;
            }
            this.timeLeft--;
            renderClock();
        }, 1000);
    },

    startHeartbeat(sec) {
        const ms = Math.max(20, Number(sec) || 35) * 1000;
        // สุ่มหน่วงเริ่มต้น 0–12 วินาที เพื่อกระจายโหลดไม่ให้เด็กทั้งห้อง 40 คนยิง Heartbeat ชนกันวินาทีเดียวกัน
        const initialJitter = Math.floor(Math.random() * 12000);
        this._hbStartTimer = setTimeout(() => {
            if (this.isSubmitting) return;
            this.heartbeatInterval = setInterval(() => {
                if (!this.isSubmitting) this.sendHeartbeat();
            }, ms);
        }, initialJitter);
    },

    async sendHeartbeat() {
        if (!this.sessionId || this.isSubmitting) return;
        try {
            const res = await API.post('heartbeat', {
                sessionId: this.sessionId,
                answeredCount: this.getAnsweredCount(),
                timeRemainingSec: this.timeLeft,
                cheatCount: window.AntiCheat ? window.AntiCheat.cheatCount : 0,
                cheatLogs: window.AntiCheat ? window.AntiCheat.cheatLogs : [],
                draftAnswers: this.answers
            }, { retries: 0 });

            if (res && res.forceSubmit && !this.isSubmitting) {
                this.submitExam(true, 'ครูผู้คุมสอบสั่งปิดและส่งข้อสอบ');
            }
        } catch (e) {
            // เงียบไว้หาก heartbeat สะดุด (คำตอบยังปลอดภัยใน localStorage)
        }
    },

    openReviewModal() {
        const modal = document.getElementById('review-modal');
        const body = document.getElementById('review-modal-body');
        if (!modal || !body) return;

        const unansweredIdx = [];
        const flaggedIdx = [];
        this.questions.forEach((q, i) => {
            if (!this.isQuestionAnswered(q.id)) unansweredIdx.push(i);
            if (this.flagged[q.id]) flaggedIdx.push(i);
        });
        const answeredCount = this.questions.length - unansweredIdx.length;

        body.innerHTML = `
            <h3 class="text-xl font-bold text-slate-800 mb-1">ตรวจสอบความเรียบร้อยก่อนส่งข้อสอบ</h3>
            <p class="text-xs text-slate-500 mb-5">เมื่อกดส่งแล้วจะไม่สามารถกลับมาแก้ไขคำตอบได้</p>

            <div class="grid grid-cols-3 gap-3 mb-5 text-center">
                <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                    <p class="text-xs text-emerald-700">ตอบแล้ว</p>
                    <p class="text-2xl font-bold text-emerald-700">${answeredCount}</p>
                </div>
                <div class="p-3 rounded-xl ${unansweredIdx.length > 0 ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-100'} border">
                    <p class="text-xs ${unansweredIdx.length > 0 ? 'text-rose-700' : 'text-slate-500'}">ยังไม่ตอบ</p>
                    <p class="text-2xl font-bold ${unansweredIdx.length > 0 ? 'text-rose-600' : 'text-slate-700'}">${unansweredIdx.length}</p>
                </div>
                <div class="p-3 rounded-xl bg-amber-50 border border-amber-100">
                    <p class="text-xs text-amber-700">ปักหมุดไว้</p>
                    <p class="text-2xl font-bold text-amber-700">${flaggedIdx.length}</p>
                </div>
            </div>

            ${unansweredIdx.length > 0 ? `
                <div class="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-100">
                    <p class="text-xs font-bold text-rose-700 mb-2">ข้อที่ยังไม่ได้ตอบ (คลิกเพื่อกลับไปทำ):</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${unansweredIdx.map(i => `<button onclick="ExamRunner.closeReviewModal(); ExamRunner.goToQuestion(${i});" class="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100">ข้อ ${i + 1}</button>`).join('')}
                    </div>
                </div>
            ` : ''}

            ${flaggedIdx.length > 0 ? `
                <div class="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-100">
                    <p class="text-xs font-bold text-amber-800 mb-2">ข้อที่ปักหมุดทบทวนไว้:</p>
                    <div class="flex flex-wrap gap-1.5">
                        ${flaggedIdx.map(i => `<button onclick="ExamRunner.closeReviewModal(); ExamRunner.goToQuestion(${i});" class="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 text-xs font-bold hover:bg-amber-100">ข้อ ${i + 1}</button>`).join('')}
                    </div>
                </div>
            ` : ''}

            <div id="submit-error-box" class="hidden mb-4 p-3 rounded-xl bg-rose-100 text-rose-800 text-xs font-medium"></div>

            <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button onclick="ExamRunner.closeReviewModal()" class="premium-btn-outline">กลับไปตรวจทาน</button>
                <button id="finalSubmitBtn" onclick="ExamRunner.submitExam(false, 'นักเรียนกดส่งข้อสอบเอง')" class="bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-md">
                    ยืนยันส่งข้อสอบทันที
                </button>
            </div>
        `;

        modal.classList.remove('hidden');
        modal.classList.add('flex');
    },

    closeReviewModal() {
        const modal = document.getElementById('review-modal');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    },

    async submitExam(isAuto = false, reason = '') {
        if (this.isSubmitting) return;
        this.isSubmitting = true;
        this.persistLocalDraft();

        const btn = document.getElementById('finalSubmitBtn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = 'กำลังส่งคำตอบไปยังระบบ...';
        }

        if (isAuto) {
            // แสดงหน้าจอกำลังส่งอัตโนมัติ
            App.container.innerHTML = `
                <div class="flex flex-col justify-center items-center h-screen bg-slate-50 p-6 text-center">
                    <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mb-4"></div>
                    <h2 class="text-xl font-bold text-slate-800">กำลังบันทึกคำตอบส่งไปยังเซิร์ฟเวอร์...</h2>
                    <p class="text-sm text-slate-500 mt-1">${App.escapeHtml(reason || 'กรุณาอย่าเพิ่งปิดหน้าต่าง')}</p>
                </div>
            `;
        }

        try {
            const receipt = await API.post('submitStudentExam', {
                sessionId: this.sessionId,
                examId: this.exam.id,
                studentName: this.student.name,
                gradeRoom: this.student.gradeRoom,
                seatNo: this.student.seatNo,
                answers: this.answers,
                isAutoSubmit: isAuto,
                submitReason: reason || (isAuto ? 'ส่งอัตโนมัติ' : 'นักเรียนกดส่งข้อสอบเอง'),
                cheatCount: window.AntiCheat ? window.AntiCheat.cheatCount : 0,
                cheatLogs: window.AntiCheat ? window.AntiCheat.cheatLogs : []
            }, { retries: 3 });

            // สำเร็จ! หยุดตัวจับเวลา + ปิด Anti-Cheat + ล้าง draft ในเครื่อง
            this.cleanupTimers();
            if (window.AntiCheat) window.AntiCheat.unbindEvents();
            localStorage.removeItem(this.getDraftStorageKey());

            this.renderReceipt(receipt);
        } catch (err) {
            this.isSubmitting = false;
            const errBox = document.getElementById('submit-error-box');
            if (errBox) {
                errBox.textContent = 'ส่งคำตอบไม่สำเร็จ (อินเทอร์เน็ตอาจสะดุด): ' + err.message + ' — คำตอบยังอยู่ครบ กรุณากดยืนยันส่งอีกครั้ง';
                errBox.classList.remove('hidden');
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = 'ลองส่งข้อสอบอีกครั้ง';
                }
            } else {
                // กรณี Auto-submit แล้วเน็ตหลุด ให้ปุ่ม Retry ตรงกลางหน้าจอ
                App.container.innerHTML = `
                    <div class="flex flex-col justify-center items-center h-screen bg-slate-50 p-6 text-center">
                        <div class="max-w-md bg-white rounded-2xl p-6 shadow-xl border border-rose-200">
                            <h2 class="text-xl font-bold text-rose-600 mb-2">ส่งคำตอบไม่สำเร็จ (เน็ตสะดุด)</h2>
                            <p class="text-sm text-slate-600 mb-5">คำตอบของคุณยังถูกเก็บไว้ในเครื่องครบทุกข้อ กรุณาเชื่อมต่ออินเทอร์เน็ตแล้วกดปุ่มด้านล่างเพื่อส่งใหม่อีกครั้ง</p>
                            <button onclick="ExamRunner.submitExam(true, '${App.escapeHtml(reason)}')" class="premium-btn w-full py-3">ส่งคำตอบใหม่อีกครั้ง</button>
                        </div>
                    </div>
                `;
            }
        }
    },

    renderReceipt(receipt) {
        const timeStr = receipt.submittedAt
            ? new Date(receipt.submittedAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'medium' })
            : '';

        const scoreBlock = receipt.showResultImmediately ? `
            <div class="my-5 p-4 rounded-2xl bg-primary-50 border border-primary-100">
                <p class="text-xs font-semibold text-primary-600">คะแนนตรวจอัตโนมัติเบื้องต้น</p>
                <p class="text-3xl font-bold text-primary-700 mt-1">${receipt.totalScore} <span class="text-base font-normal text-slate-500">/ ${receipt.maxScore} คะแนน</span></p>
                ${receipt.gradingStatus === 'Pending' ? '<p class="text-xs text-amber-700 mt-1">*ยังไม่รวมคะแนนข้อสอบอัตนัยที่รอครูผู้สอนตรวจ</p>' : ''}
            </div>
        ` : `
            <div class="my-5 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-600">
                ครูผู้สอนตั้งค่าปิดการแสดงคะแนนทันทีหลังสอบ จะประกาศคะแนนให้ทราบหลังจากสอบครบทุกห้องครับ
            </div>
        `;

        App.container.innerHTML = `
            <div class="flex flex-col justify-center items-center min-h-screen bg-gradient-to-br from-slate-50 to-emerald-50/40 p-4 overflow-y-auto">
                <div class="bg-white rounded-3xl p-6 sm:p-9 max-w-md w-full shadow-2xl border border-slate-100 text-center animate-fade-in">
                    <div class="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4 text-emerald-600">
                        <svg class="w-9 h-9" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>
                    </div>
                    <h1 class="text-2xl font-bold text-slate-800">ส่งข้อสอบเรียบร้อยแล้ว!</h1>
                    <p class="text-xs sm:text-sm text-slate-500 mt-1">${App.escapeHtml(receipt.examName)}</p>

                    <div class="mt-5 text-left bg-slate-50 rounded-2xl p-4 text-xs sm:text-sm space-y-1.5 border border-slate-100">
                        <div class="flex justify-between"><span class="text-slate-500">ผู้เข้าสอบ:</span><span class="font-semibold text-slate-800">${App.escapeHtml(receipt.studentName)}</span></div>
                        <div class="flex justify-between"><span class="text-slate-500">ห้อง / เลขที่:</span><span class="font-semibold text-slate-800">${App.escapeHtml(receipt.gradeRoom)} เลขที่ ${App.escapeHtml(receipt.seatNo)}</span></div>
                        <div class="flex justify-between"><span class="text-slate-500">เวลาที่ส่ง:</span><span class="font-medium text-slate-700">${App.escapeHtml(timeStr)}</span></div>
                        <div class="flex justify-between"><span class="text-slate-500">รหัสยืนยัน:</span><span class="font-mono text-xs text-slate-600">${App.escapeHtml(receipt.submissionId)}</span></div>
                    </div>

                    ${scoreBlock}

                    <button onclick="ExamRunner.exitExam()" class="premium-btn w-full py-3 mt-2">
                        กลับหน้าหลัก
                    </button>
                </div>
            </div>
        `;
    },

    exitExam() {
        this.cleanupTimers();
        if (window.AntiCheat) window.AntiCheat.unbindEvents();
        App.navigate('student_entry');
    }
};
