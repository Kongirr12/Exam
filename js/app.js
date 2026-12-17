/**
 * ExamGuard v2.0 — Main Application Router, Student Quick Entry & Teacher Dashboard
 */
const App = {
    state: {
        currentUser: null,       // สำหรับครู / ผู้ดูแลระบบเท่านั้น
        currentRoute: 'student_entry',
        verifiedExam: null,      // ข้อมูลชุดข้อสอบหลังนักเรียนกรอกรหัสห้องสอบ
        examsCache: null,        // Cache รายชื่อชุดข้อสอบฝั่งครู ลดการยิง API ซ้ำ
        loadedModules: {}
    },

    // Fast Client-Side SWR Cache (Memory + sessionStorage) เพื่อเปิดทุกเมนูทันทีใน 0ms
    cache: {
        _mem: {},
        get(key, maxAgeMs = 120000) {
            const now = Date.now();
            const m = this._mem[key];
            if (m && (now - m.ts) < maxAgeMs) return m.data;
            try {
                const raw = sessionStorage.getItem('eg_c_' + key);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && (now - parsed.ts) < maxAgeMs) {
                        this._mem[key] = parsed;
                        return parsed.data;
                    }
                }
            } catch (e) {}
            return null;
        },
        set(key, data) {
            const entry = { ts: Date.now(), data };
            this._mem[key] = entry;
            try {
                sessionStorage.setItem('eg_c_' + key, JSON.stringify(entry));
            } catch (e) {}
        },
        invalidate(prefix = '') {
            Object.keys(this._mem).forEach(k => {
                if (!prefix || k.startsWith(prefix)) delete this._mem[k];
            });
            try {
                for (let i = sessionStorage.length - 1; i >= 0; i--) {
                    const k = sessionStorage.key(i);
                    if (k && k.startsWith('eg_c_' + prefix)) sessionStorage.removeItem(k);
                }
            } catch (e) {}
        }
    },

    async getExamsCached(force = false) {
        if (!force && Array.isArray(this.state.examsCache)) {
            return this.state.examsCache;
        }
        if (!force) {
            const cached = this.cache.get('exams', 180000);
            if (Array.isArray(cached)) {
                this.state.examsCache = cached;
                return cached;
            }
        }
        const list = await API.post('getExams');
        this.state.examsCache = list;
        this.cache.set('exams', list);
        return list;
    },

    invalidateExamsCache() {
        this.state.examsCache = null;
        this.cache.invalidate('exams');
        this.cache.invalidate('dashboard');
    },

    init() {
        this.container = document.getElementById('app-container');
        this.navActions = document.getElementById('nav-actions');

        // ตรวจ URL query เช่น ?code=SCRATCH2 สำหรับลิงก์เข้าสอบตรง
        const params = new URLSearchParams(window.location.search);
        const urlCode = params.get('code');

        const savedUser = localStorage.getItem('examguard_user');
        const savedToken = API.getToken();

        if (urlCode) {
            this.navigate('student_entry', { prefillCode: urlCode.toUpperCase() });
        } else if (savedUser && savedToken) {
            try {
                this.state.currentUser = JSON.parse(savedUser);
                this.navigate('dashboard');
            } catch (e) {
                this.navigate('student_entry');
            }
        } else {
            this.navigate('student_entry');
            // ปลุกเซิร์ฟเวอร์ GAS แบบเงียบในพื้นหลังระหว่างที่ผู้ใช้กำลังกรอกรหัสห้องสอบ/รหัสผ่าน
            setTimeout(() => {
                API.post('ping', {}, { retries: 0 }).catch(() => {});
            }, 150);
        }
    },

    goHome() {
        if (this.state.currentRoute === 'take_exam') return;
        if (this.state.currentUser) {
            this.navigate('dashboard');
        } else {
            this.navigate('student_entry');
        }
    },

    toast(message, type = 'info') {
        const colors = {
            success: 'bg-emerald-600 text-white',
            error: 'bg-rose-600 text-white',
            warning: 'bg-amber-500 text-white',
            info: 'bg-slate-800 text-white'
        };
        const wrap = document.getElementById('toast-container');
        if (!wrap) return;
        const el = document.createElement('div');
        el.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-sm font-medium animate-fade-in max-w-sm ${colors[type] || colors.info}`;
        el.textContent = message;
        wrap.appendChild(el);
        setTimeout(() => {
            el.style.opacity = '0';
            el.style.transition = 'opacity 0.25s';
            setTimeout(() => el.remove(), 260);
        }, 3200);
    },

    escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    navigate(route, data = null) {
        // ยกเลิก polling ของหน้า proctoring หากย้ายออก
        if (window.ProctoringModule && window.ProctoringModule.stopPolling) {
            window.ProctoringModule.stopPolling();
        }

        this.state.currentRoute = route;
        this.updateNav();

        if (route !== 'take_exam') {
            document.getElementById('navbar').style.display = 'block';
            this.container.className = 'flex-grow w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 relative';
        }

        this.renderRoute(route, data);
        window.scrollTo({ top: 0, behavior: 'instant' });
    },

    updateNav() {
        if (this.state.currentUser) {
            this.navActions.innerHTML = `
                <div class="flex items-center gap-1.5 sm:gap-3">
                    <span class="text-sm font-medium text-slate-600 hidden md:inline-flex items-center gap-2">
                        ${this.escapeHtml(this.state.currentUser.name)}
                        <span class="px-2 py-0.5 rounded-full bg-primary-100 text-primary-700 text-xs font-bold">${this.escapeHtml(this.state.currentUser.role)}</span>
                    </span>
                    <button onclick="App.navigate('student_entry')" class="text-xs sm:text-sm text-primary-600 hover:text-primary-700 font-medium px-2.5 sm:px-3 py-1.5 rounded-lg hover:bg-primary-50 transition-colors whitespace-nowrap">
                        <span class="sm:hidden">หน้าสอบ</span><span class="hidden sm:inline">หน้าเด็กเข้าสอบ</span>
                    </button>
                    <button onclick="App.logout()" class="text-xs sm:text-sm text-slate-500 hover:text-danger-600 font-medium px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-rose-50 transition-colors whitespace-nowrap">
                        ออกจากระบบ
                    </button>
                </div>
            `;
        } else if (this.state.currentRoute === 'teacher_login') {
            this.navActions.innerHTML = `
                <button onclick="App.navigate('student_entry')" class="premium-btn-outline text-xs sm:text-sm py-2 px-3 min-h-[38px] whitespace-nowrap">
                    ← หน้าเข้าสอบ
                </button>
            `;
        } else {
            this.navActions.innerHTML = `
                <button onclick="App.navigate('teacher_login')" class="premium-btn-outline text-xs sm:text-sm py-2 px-3 min-h-[38px] gap-1.5 whitespace-nowrap">
                    <svg class="w-4 h-4 text-slate-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                    <span class="sm:hidden">สำหรับครู</span><span class="hidden sm:inline">สำหรับครู / ผู้คุมสอบ</span>
                </button>
            `;
        }
    },

    async logout(silent = false) {
        const token = API.getToken();
        this.state.currentUser = null;
        localStorage.removeItem('examguard_user');
        API.setToken('');
        if (token && !silent) {
            API.post('logout', { token }).catch(() => {});
        }
        if (silent) {
            this.toast('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'warning');
            this.navigate('teacher_login');
        } else {
            this.navigate('student_entry');
        }
    },

    loadScriptOnce(src, globalName, callback, attempt = 0) {
        if (window[globalName]) {
            callback();
            return;
        }
        // ลบแท็กที่เคยโหลดล้มเหลวทิ้งก่อน (กันค้างหมุนตลอดกาล)
        const basePath = src.split('?')[0];
        const existing = Array.from(document.querySelectorAll('script[src]')).find(s => {
            const raw = s.getAttribute('src') || '';
            return raw === basePath || raw.startsWith(basePath + '?');
        });
        if (existing && !existing.dataset.loadFailed && existing.dataset.loading === '1') {
            existing.addEventListener('load', () => {
                if (window[globalName]) callback();
                else this.loadScriptOnce(basePath, globalName, callback, attempt + 1);
            }, { once: true });
            return;
        }
        if (existing && !window[globalName]) {
            existing.remove();
        }

        const script = document.createElement('script');
        script.dataset.loading = '1';
        const cacheBust = attempt > 0 ? `?v=2.5&r=${Date.now()}` : '?v=2.5';
        script.src = basePath + cacheBust;
        script.onload = () => {
            script.dataset.loading = '0';
            if (window[globalName]) {
                callback();
            } else if (attempt < 2) {
                script.dataset.loadFailed = '1';
                script.remove();
                setTimeout(() => this.loadScriptOnce(basePath, globalName, callback, attempt + 1), 500 * (attempt + 1));
            } else {
                this.renderModuleLoadError(basePath, globalName, callback);
            }
        };
        script.onerror = () => {
            script.dataset.loading = '0';
            script.dataset.loadFailed = '1';
            script.remove();
            if (attempt < 2) {
                setTimeout(() => this.loadScriptOnce(basePath, globalName, callback, attempt + 1), 600 * (attempt + 1));
            } else {
                this.renderModuleLoadError(basePath, globalName, callback);
            }
        };
        document.body.appendChild(script);
    },

    renderModuleLoadError(src, globalName, callback) {
        this._lastFailedModule = { src, globalName, callback };
        this.container.innerHTML = `
            <div class="glass-panel p-8 rounded-2xl text-center max-w-md mx-auto">
                <p class="text-rose-600 font-semibold mb-2">โหลดโมดูล ${this.escapeHtml(src)} ไม่สำเร็จ</p>
                <p class="text-slate-500 text-sm mb-5">อาจเกิดจากสัญญาณอินเทอร์เน็ตสะดุดชั่วคราวหรือแคชเบราว์เซอร์</p>
                <div class="flex justify-center gap-3">
                    <button onclick="App.retryLastModule()" class="premium-btn">ลองโหลดใหม่อีกครั้ง</button>
                    <button onclick="App.navigate('dashboard')" class="premium-btn-outline">กลับหน้าหลัก</button>
                </div>
            </div>
        `;
    },

    retryLastModule() {
        if (!this._lastFailedModule) return location.reload();
        const { src, globalName, callback } = this._lastFailedModule;
        this.container.innerHTML = `
            <div class="glass-panel rounded-2xl flex justify-center items-center h-64">
                <div class="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-600"></div>
                <span class="ml-3 text-slate-500 text-sm">กำลังลองโหลดใหม่...</span>
            </div>
        `;
        this.loadScriptOnce(src, globalName, callback, 1);
    },

    renderRoute(route, data) {
        switch (route) {
            case 'student_entry':
                this.renderStudentQuickEntry(data);
                break;
            case 'teacher_login':
                this.renderTeacherLogin();
                break;
            case 'dashboard':
                if (!this.state.currentUser) return this.navigate('teacher_login');
                this.renderAdminDashboard();
                break;
            case 'take_exam':
                this.renderTakeExam(data);
                break;
            case 'users':
                this.loadModuleView('จัดการผู้ใช้งาน', 'js/users.js', 'UsersModule');
                break;
            case 'exams':
                this.loadModuleView('จัดการชุดข้อสอบ', 'js/exams.js', 'ExamsModule');
                break;
            case 'images':
                this.loadModuleView('คลังรูปภาพ', 'js/images.js', 'ImagesModule');
                break;
            case 'questions':
                this.loadModuleView('คลังข้อสอบ', 'js/questions.js', 'QuestionsModule', data);
                break;
            case 'proctoring':
                this.loadModuleView('คุมสอบสด (Live Proctoring)', 'js/proctoring.js', 'ProctoringModule');
                break;
            case 'grading':
                this.loadModuleView('ตรวจข้อสอบอัตนัย', 'js/grading.js', 'GradingModule');
                break;
            case 'results':
                this.loadModuleView('ผลสอบและวิเคราะห์ข้อสอบ', 'js/results.js', 'ResultsModule');
                break;
            default:
                this.navigate('student_entry');
        }
    },

    loadModuleView(title, scriptSrc, globalName, data = null) {
        if (!this.state.currentUser) return this.navigate('teacher_login');
        this.container.innerHTML = `
            <div class="flex items-center gap-3 mb-6">
                <button onclick="App.navigate('dashboard')" class="p-2 rounded-xl hover:bg-slate-200/70 transition-colors">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                </button>
                <h1 class="text-2xl font-bold text-slate-800">${title}</h1>
            </div>
            <div class="glass-panel rounded-2xl flex justify-center items-center h-64">
                <div class="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-600"></div>
                <span class="ml-3 text-slate-500 text-sm">กำลังโหลดข้อมูล...</span>
            </div>
        `;
        this.loadScriptOnce(scriptSrc, globalName, () => {
            window[globalName].render(data);
        });
    },

    // =========================================================================
    // 1) STUDENT QUICK-ENTRY VIEW (เข้าห้องสอบด่วนด้วย รหัสห้องสอบ + ชื่อ/ห้อง/เลขที่)
    // =========================================================================
    renderStudentQuickEntry(opts = null) {
        this.state.verifiedExam = null;
        const prefill = opts && opts.prefillCode ? opts.prefillCode : '';

        this.container.innerHTML = `
            <div class="max-w-2xl mx-auto animate-fade-in py-2 sm:py-6">
                <div class="text-center mb-7">
                    <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary-50 border border-primary-100 text-primary-700 text-xs font-semibold mb-3">
                        <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        ระบบสอบออนไลน์ โรงเรียนมหาชัยพิทยาคาร
                    </div>
                    <h1 class="text-2xl sm:text-3xl font-bold text-slate-800">เข้าห้องสอบออนไลน์</h1>
                    <p class="text-slate-500 text-sm mt-1.5">กรอกรหัสห้องสอบที่ได้รับจากครูผู้คุมสอบเพื่อเริ่มต้นทำข้อสอบ</p>
                </div>

                <!-- Step 1: ตรวจสอบรหัสห้องสอบ -->
                <div class="glass-panel rounded-2xl p-5 sm:p-7 mb-5">
                    <label class="block text-sm font-semibold text-slate-700 mb-2">
                        ขั้นตอนที่ 1: รหัสห้องสอบ (Exam Code)
                    </label>
                    <form id="verifyCodeForm" onsubmit="App.handleVerifyCode(event)" class="flex flex-col sm:flex-row gap-3">
                        <input
                            type="text"
                            id="examCodeInput"
                            value="${this.escapeHtml(prefill)}"
                            class="premium-input flex-1 uppercase font-mono font-bold tracking-widest text-center sm:text-left text-lg"
                            placeholder="เช่น OFFICE1, SCRATCH2, PYTHON3"
                            autocomplete="off"
                            autocapitalize="characters"
                            enterkeyhint="go"
                            required
                        >
                        <button type="submit" id="verifyCodeBtn" class="premium-btn w-full sm:w-44 py-3 text-base">
                            ตรวจสอบรหัส
                        </button>
                    </form>
                    <p id="verifyCodeError" class="text-rose-600 text-sm mt-2.5 hidden"></p>
                </div>

                <!-- Step 2: แสดงข้อมูลชุดข้อสอบ + กรอกชื่อ-ห้อง-เลขที่ (แสดงเมื่อรหัสถูกต้อง) -->
                <div id="studentInfoSection" class="hidden animate-fade-in space-y-5">
                    <div id="examSummaryCard" class="rounded-2xl bg-gradient-to-br from-primary-600 to-indigo-700 text-white p-5 sm:p-6 shadow-xl shadow-primary-600/20"></div>

                    <div class="glass-panel rounded-2xl p-5 sm:p-7">
                        <h2 class="text-base font-bold text-slate-800 mb-4 flex items-center gap-2">
                            <span class="w-6 h-6 rounded-full bg-primary-100 text-primary-700 text-xs flex items-center justify-center font-bold">2</span>
                            กรอกข้อมูลนักเรียนผู้เข้าสอบ
                        </h2>
                        <form id="startExamForm" onsubmit="App.handleStartStudentExam(event)" class="space-y-4">
                            <div>
                                <label class="block text-sm font-medium text-slate-700 mb-1.5">ชื่อ - นามสกุล (ใส่คำนำหน้าชื่อ)</label>
                                <input type="text" id="stuName" class="premium-input" placeholder="เช่น ด.ช.สมชาย ใจดี หรือ น.ส.สมหญิง รักเรียน" required>
                            </div>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label class="block text-sm font-medium text-slate-700 mb-1.5">ชั้น / ห้องเรียน</label>
                                    <select id="stuRoom" class="premium-input bg-white" required></select>
                                </div>
                                <div>
                                    <label class="block text-sm font-medium text-slate-700 mb-1.5">เลขที่</label>
                                    <input type="number" inputmode="numeric" pattern="[0-9]*" id="stuSeat" class="premium-input" min="1" max="65" placeholder="กรอกตัวเลข เช่น 12" required>
                                </div>
                            </div>

                            <!-- กติกาการสอบ -->
                            <div class="rounded-xl bg-amber-50 border border-amber-200/80 p-4 text-xs sm:text-sm text-amber-900 space-y-1.5">
                                <p class="font-bold text-amber-800">กติกาการเข้าสอบออนไลน์:</p>
                                <ul class="list-disc pl-5 space-y-1 text-amber-900/90">
                                    <li>ระบบจะบันทึกคำตอบอัตโนมัติทุกข้อ หากเน็ตหลุดสามารถกรอกชื่อ-ห้อง-เลขที่เดิมเพื่อทำต่อได้</li>
                                    <li>ห้ามสลับแท็บ ออกนอกหน้าต่างข้อสอบ หรือคัดลอกข้อความ (เตือนครบ <strong id="ruleStrikes">3</strong> ครั้งระบบส่งข้อสอบอัตโนมัติ)</li>
                                    <li>ตรวจสอบคำตอบให้ครบก่อนกดปุ่ม <strong>ส่งข้อสอบ</strong> เมื่อส่งแล้วจะไม่สามารถเข้าทำซ้ำได้</li>
                                </ul>
                            </div>

                            <label class="flex items-start gap-2.5 cursor-pointer pt-1">
                                <input type="checkbox" id="agreeRules" class="mt-1 w-4 h-4 rounded text-primary-600 focus:ring-primary-500" required>
                                <span class="text-sm text-slate-600">ข้าพเจ้ารับทราบกติกาการสอบ และตรวจสอบชื่อ-ห้อง-เลขที่ของตนเองถูกต้องแล้ว</span>
                            </label>

                            <p id="startExamError" class="text-rose-600 text-sm hidden"></p>

                            <button type="submit" id="startExamBtn" class="premium-btn w-full py-3.5 text-base shadow-lg">
                                เริ่มทำข้อสอบทันที →
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        `;

        if (prefill) {
            this.handleVerifyCode({ preventDefault() {} });
        }
        // Preload exam_runner.js ล่วงหน้าระหว่างที่เด็กกรอกรหัส/ชื่อ เพื่อเปิดห้องสอบได้ทันที
        setTimeout(() => this.loadScriptOnce('js/exam_runner.js', 'ExamRunner', () => {}), 400);
    },

    async handleVerifyCode(e) {
        e.preventDefault();
        const input = document.getElementById('examCodeInput');
        const btn = document.getElementById('verifyCodeBtn');
        const errEl = document.getElementById('verifyCodeError');
        const code = (input.value || '').trim().toUpperCase();
        if (!code) return;

        errEl.classList.add('hidden');
        btn.disabled = true;
        btn.innerHTML = `<div class="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>`;

        try {
            const exam = await API.post('verifyExamCode', { examCode: code });
            this.state.verifiedExam = exam;

            const card = document.getElementById('examSummaryCard');
            card.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span class="px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-bold tracking-wider">รหัสห้องสอบ: ${this.escapeHtml(exam.examCode)}</span>
                    <span class="px-2.5 py-0.5 rounded-full bg-emerald-400/25 border border-emerald-300/40 text-emerald-100 text-xs font-semibold">กำลังเปิดสอบ</span>
                </div>
                <h2 class="text-lg sm:text-xl font-bold leading-snug">${this.escapeHtml(exam.name)}</h2>
                <p class="text-primary-100 text-xs sm:text-sm mt-1">${this.escapeHtml(exam.description || exam.subject)}</p>
                <div class="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-white/15 text-center">
                    <div>
                        <p class="text-[11px] text-primary-100">จำนวนข้อ</p>
                        <p class="text-base sm:text-lg font-bold">${exam.questionCount} ข้อ</p>
                    </div>
                    <div>
                        <p class="text-[11px] text-primary-100">เวลาทำข้อสอบ</p>
                        <p class="text-base sm:text-lg font-bold">${exam.duration} นาที</p>
                    </div>
                    <div>
                        <p class="text-[11px] text-primary-100">คะแนนเต็ม</p>
                        <p class="text-base sm:text-lg font-bold">${exam.totalScore} คะแนน</p>
                    </div>
                </div>
            `;

            // สร้างตัวเลือกห้องเรียนตามระดับชั้นของชุดข้อสอบ
            const roomSel = document.getElementById('stuRoom');
            const g = exam.grade ? String(exam.grade) : '';
            const rooms = [];
            if (g) {
                for (let r = 1; r <= 12; r++) rooms.push(`ม.${g}/${r}`);
            } else {
                ['1', '2', '3', '4', '5', '6'].forEach(lv => {
                    for (let r = 1; r <= 10; r++) rooms.push(`ม.${lv}/${r}`);
                });
            }
            roomSel.innerHTML = `<option value="">-- เลือกชั้น / ห้อง --</option>` +
                rooms.map(r => `<option value="${r}">${r}</option>`).join('');

            // เติมข้อมูลเดิมของนักเรียนถ้าเคยกรอกไว้ในเครื่องนี้
            const lastStu = JSON.parse(localStorage.getItem('examguard_last_student') || 'null');
            if (lastStu) {
                if (lastStu.name) document.getElementById('stuName').value = lastStu.name;
                if (lastStu.seatNo) document.getElementById('stuSeat').value = lastStu.seatNo;
                if (lastStu.gradeRoom && rooms.includes(lastStu.gradeRoom)) roomSel.value = lastStu.gradeRoom;
            }

            document.getElementById('ruleStrikes').textContent = exam.maxCheatStrikes || 3;
            document.getElementById('studentInfoSection').classList.remove('hidden');
            this.toast('พบชุดข้อสอบแล้ว กรุณากรอกข้อมูลเพื่อเริ่มทำข้อสอบ', 'success');
        } catch (err) {
            document.getElementById('studentInfoSection').classList.add('hidden');
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
        } finally {
            btn.disabled = false;
            btn.textContent = 'ตรวจสอบรหัส';
        }
    },

    async handleStartStudentExam(e) {
        e.preventDefault();
        if (!this.state.verifiedExam) return;

        const btn = document.getElementById('startExamBtn');
        const errEl = document.getElementById('startExamError');
        errEl.classList.add('hidden');

        const studentName = document.getElementById('stuName').value.trim();
        const gradeRoom = document.getElementById('stuRoom').value.trim();
        const seatNo = document.getElementById('stuSeat').value.trim();

        btn.disabled = true;
        btn.innerHTML = `<div class="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div> กำลังเตรียมห้องสอบ...`;

        try {
            localStorage.setItem('examguard_last_student', JSON.stringify({ name: studentName, gradeRoom, seatNo }));

            const sessionPayload = await API.post('startStudentExam', {
                examCode: this.state.verifiedExam.examCode,
                studentName,
                gradeRoom,
                seatNo
            });

            if (sessionPayload.isResumed) {
                this.toast('กู้คืนคำตอบเดิมจากระบบเรียบร้อย ทำต่อจากที่ค้างไว้ได้เลยครับ', 'info');
            }

            this.navigate('take_exam', sessionPayload);
        } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
            btn.disabled = false;
            btn.textContent = 'เริ่มทำข้อสอบทันที →';
        }
    },

    renderTakeExam(sessionPayload) {
        document.getElementById('navbar').style.display = 'none';
        this.container.className = 'w-full h-screen fixed inset-0 z-40 bg-slate-50 flex flex-col overflow-hidden';
        this.container.innerHTML = `
            <div class="flex flex-col justify-center items-center h-full">
                <div class="animate-spin rounded-full h-11 w-11 border-b-2 border-primary-600 mb-3"></div>
                <p class="text-slate-600 font-medium">กำลังเปิดห้องสอบออนไลน์...</p>
            </div>
        `;
        this.loadScriptOnce('js/exam_runner.js', 'ExamRunner', () => {
            window.ExamRunner.start(sessionPayload);
        });
    },

    // =========================================================================
    // 2) TEACHER / ADMIN LOGIN VIEW
    // =========================================================================
    renderTeacherLogin() {
        this.container.innerHTML = `
            <div class="flex min-h-[75vh] items-center justify-center animate-fade-in">
                <div class="glass-panel w-full max-w-md rounded-2xl p-7 sm:p-8 shadow-xl">
                    <div class="text-center mb-6">
                        <div class="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-primary-600 to-indigo-600 flex items-center justify-center text-white font-bold text-2xl shadow-lg shadow-primary-500/25 mb-3">
                            E
                        </div>
                        <h1 class="text-xl font-bold text-slate-800">เข้าสู่ระบบสำหรับครู / ผู้คุมสอบ</h1>
                        <p class="text-slate-500 text-xs sm:text-sm mt-1">จัดการชุดข้อสอบ คุมสอบสด ตรวจอัตนัย และดูคะแนน</p>
                    </div>

                    <form id="teacherLoginForm" onsubmit="App.handleTeacherLogin(event)" class="space-y-4">
                        <div>
                            <label class="block text-sm font-medium text-slate-700 mb-1">ชื่อผู้ใช้ หรือ อีเมล</label>
                            <input type="text" id="loginId" class="premium-input" placeholder="admin" required>
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-slate-700 mb-1">รหัสผ่าน</label>
                            <input type="password" id="loginPassword" class="premium-input" placeholder="••••••••" required>
                        </div>
                        <p id="loginError" class="text-rose-600 text-sm hidden"></p>
                        <button type="submit" id="loginBtn" class="premium-btn w-full py-3 text-base">
                            เข้าสู่ระบบ
                        </button>
                    </form>

                    <!-- ตั้งค่า Backend URL ขั้นสูง (พับเก็บไว้) -->
                    <details class="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
                        <summary class="cursor-pointer hover:text-slate-700 font-medium">ตั้งค่า Apps Script API URL (ขั้นสูง)</summary>
                        <div class="mt-3 space-y-2">
                            <input type="url" id="customApiUrl" value="${this.escapeHtml(API.getBaseUrl())}" class="premium-input text-xs py-2 font-mono">
                            <div class="flex gap-2">
                                <button type="button" onclick="API.setBaseUrl(document.getElementById('customApiUrl').value); App.toast('บันทึก API URL แล้ว', 'success');" class="premium-btn-outline text-xs py-1.5 flex-1">บันทึก URL</button>
                                <button type="button" onclick="API.setBaseUrl(''); document.getElementById('customApiUrl').value = API.DEFAULT_URL; App.toast('คืนค่า URL เริ่มต้นแล้ว', 'info');" class="premium-btn-outline text-xs py-1.5">ค่าเริ่มต้น</button>
                            </div>
                        </div>
                    </details>
                </div>
            </div>
        `;
    },

    async handleTeacherLogin(e) {
        e.preventDefault();
        const btn = document.getElementById('loginBtn');
        const errEl = document.getElementById('loginError');
        errEl.classList.add('hidden');
        btn.disabled = true;
        btn.innerHTML = `<div class="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>`;

        try {
            const data = await API.post('login', {
                id: document.getElementById('loginId').value.trim(),
                password: document.getElementById('loginPassword').value
            });
            this.state.currentUser = data.user;
            localStorage.setItem('examguard_user', JSON.stringify(data.user));
            API.setToken(data.token);
            this.toast('เข้าสู่ระบบสำเร็จ ยินดีต้อนรับ ' + data.user.name, 'success');
            this.navigate('dashboard');
        } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
            btn.disabled = false;
            btn.textContent = 'เข้าสู่ระบบ';
        }
    },

    // =========================================================================
    // 3) TEACHER / ADMIN DASHBOARD (ดึงข้อมูลจริง 100%)
    // =========================================================================
    async renderAdminDashboard(force = false) {
        this.container.innerHTML = `
            <div class="mb-7 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 animate-fade-in">
                <div>
                    <h1 class="text-2xl sm:text-3xl font-bold text-slate-800 tracking-tight">แดชบอร์ดครูผู้สอน</h1>
                    <p class="text-slate-500 text-sm mt-1">ภาพรวมการสอบออนไลน์ โรงเรียนมหาชัยพิทยาคาร</p>
                </div>
                <button onclick="App.renderAdminDashboard(true)" class="premium-btn-outline text-xs py-2 gap-1.5">
                    ↻ รีเฟรชข้อมูล
                </button>
            </div>

            <!-- Real Stats Cards -->
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-7" id="dash-stats-grid">
                ${[1,2,3,4].map(() => `<div class="glass-panel p-5 rounded-2xl animate-pulse h-24"></div>`).join('')}
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <!-- Quick Actions -->
                <div class="lg:col-span-2 glass-panel rounded-2xl p-6">
                    <h3 class="text-base font-bold text-slate-800 mb-4">เมนูจัดการระบบสอบ</h3>
                    <div class="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                        <button onclick="App.navigate('exams')" class="flex flex-col items-center justify-center gap-2.5 p-4 rounded-xl border border-slate-100 bg-white hover:border-primary-300 hover:shadow-md transition-all group">
                            <div class="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>
                            </div>
                            <span class="text-sm font-semibold text-slate-700">ชุดข้อสอบ & รหัสห้อง</span>
                        </button>

                        <button onclick="App.navigate('proctoring')" class="flex flex-col items-center justify-center gap-2.5 p-4 rounded-xl border border-slate-100 bg-white hover:border-rose-300 hover:shadow-md transition-all group">
                            <div class="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                            </div>
                            <span class="text-sm font-semibold text-slate-700">คุมสอบสด (Live)</span>
                        </button>

                        <button onclick="App.navigate('grading')" class="flex flex-col items-center justify-center gap-2.5 p-4 rounded-xl border border-slate-100 bg-white hover:border-emerald-300 hover:shadow-md transition-all group">
                            <div class="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                            </div>
                            <span class="text-sm font-semibold text-slate-700">ตรวจอัตนัย</span>
                        </button>

                        <button onclick="App.navigate('results')" class="flex flex-col items-center justify-center gap-2.5 p-4 rounded-xl border border-slate-100 bg-white hover:border-indigo-300 hover:shadow-md transition-all group">
                            <div class="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>
                            </div>
                            <span class="text-sm font-semibold text-slate-700">ผลสอบ & Export CSV</span>
                        </button>

                        <button onclick="App.navigate('questions')" class="flex flex-col items-center justify-center gap-2.5 p-4 rounded-xl border border-slate-100 bg-white hover:border-blue-300 hover:shadow-md transition-all group">
                            <div class="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                            </div>
                            <span class="text-sm font-semibold text-slate-700">คลังข้อสอบ</span>
                        </button>

                        <button onclick="App.navigate('images')" class="flex flex-col items-center justify-center gap-2.5 p-4 rounded-xl border border-slate-100 bg-white hover:border-amber-300 hover:shadow-md transition-all group">
                            <div class="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                            </div>
                            <span class="text-sm font-semibold text-slate-700">คลังรูปภาพ</span>
                        </button>

                        <button onclick="App.navigate('users')" class="flex flex-col items-center justify-center gap-2.5 p-4 rounded-xl border border-slate-100 bg-white hover:border-slate-300 hover:shadow-md transition-all group col-span-2 sm:col-span-3">
                            <span class="text-xs sm:text-sm font-semibold text-slate-600">จัดการบัญชีครูผู้สอน / ผู้ดูแลระบบ (Users)</span>
                        </button>
                    </div>
                </div>

                <!-- Real Live Activity -->
                <div class="glass-panel rounded-2xl p-6">
                    <h3 class="text-base font-bold text-slate-800 mb-4">ความเคลื่อนไหวล่าสุด</h3>
                    <div id="dash-activity" class="space-y-3 text-sm text-slate-500">
                        <p>กำลังโหลด...</p>
                    </div>
                </div>
            </div>
        `;

        const paintStats = (stats) => {
            if (this.state.currentRoute !== 'dashboard') return;
            const gridEl = document.getElementById('dash-stats-grid');
            const actEl = document.getElementById('dash-activity');
            if (!gridEl || !actEl) return;
            if (Array.isArray(stats.exams)) {
                this.state.examsCache = stats.exams;
                this.cache.set('exams', stats.exams);
            }
            gridEl.innerHTML = `
                <div class="glass-panel p-5 rounded-2xl hover-lift cursor-pointer" onclick="App.navigate('exams')">
                    <p class="text-xs font-medium text-slate-500">ชุดข้อสอบที่เปิดสอบ</p>
                    <p class="text-2xl sm:text-3xl font-bold text-purple-600 mt-1">${stats.activeExamsCount} <span class="text-sm font-normal text-slate-400">/ ${stats.totalExamsCount}</span></p>
                </div>
                <div class="glass-panel p-5 rounded-2xl hover-lift cursor-pointer" onclick="App.navigate('proctoring')">
                    <p class="text-xs font-medium text-slate-500">กำลังสอบออนไลน์ขณะนี้</p>
                    <p class="text-2xl sm:text-3xl font-bold text-primary-600 mt-1">${stats.onlineStudentsCount} <span class="text-sm font-normal text-slate-400">คน</span></p>
                </div>
                <div class="glass-panel p-5 rounded-2xl hover-lift cursor-pointer" onclick="App.navigate('results')">
                    <p class="text-xs font-medium text-slate-500">ส่งข้อสอบแล้วทั้งหมด</p>
                    <p class="text-2xl sm:text-3xl font-bold text-emerald-600 mt-1">${stats.totalSubmissionsCount} <span class="text-sm font-normal text-slate-400">ฉบับ</span></p>
                </div>
                <div class="glass-panel p-5 rounded-2xl hover-lift cursor-pointer" onclick="App.navigate('grading')">
                    <p class="text-xs font-medium text-slate-500">ข้ออัตนัยรอครูตรวจ</p>
                    <p class="text-2xl sm:text-3xl font-bold ${stats.pendingGradesCount > 0 ? 'text-amber-600' : 'text-slate-700'} mt-1">${stats.pendingGradesCount} <span class="text-sm font-normal text-slate-400">ข้อ</span></p>
                </div>
            `;

            if (!stats.recentActivities || stats.recentActivities.length === 0) {
                actEl.innerHTML = `<p class="text-slate-400 text-center py-8">ยังไม่มีการส่งข้อสอบในขณะนี้</p>`;
            } else {
                actEl.innerHTML = stats.recentActivities.map(a => {
                    const dot = a.type === 'cheat' ? 'bg-rose-500' : 'bg-emerald-500';
                    const t = a.time ? new Date(a.time).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : '';
                    return `
                        <div class="flex items-start gap-2.5 pb-2.5 border-b border-slate-100 last:border-0">
                            <span class="w-2 h-2 rounded-full ${dot} mt-2 shrink-0"></span>
                            <p class="text-xs sm:text-sm text-slate-700 flex-1">${this.escapeHtml(a.text)}</p>
                            <span class="text-[11px] text-slate-400 shrink-0">${t}</span>
                        </div>
                    `;
                }).join('');
            }
        };

        // SWR: แสดงข้อมูลจาก Cache ทันที (0ms) แล้วอัปเดตสดในพื้นหลัง
        const cachedDash = !force ? this.cache.get('dashboard', 180000) : null;
        if (cachedDash) {
            paintStats(cachedDash);
        }

        try {
            const stats = await API.post('getDashboardStats', { forceRefresh: !!force });
            this.cache.set('dashboard', stats);
            paintStats(stats);
        } catch (err) {
            if (!cachedDash) {
                App.toast('โหลดข้อมูลแดชบอร์ดไม่สำเร็จ: ' + err.message, 'error');
            }
        }
    }
};

window.App = App;

document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
