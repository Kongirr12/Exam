/**
 * ExamGuard v2.0 — Live Proctoring Module (Real Heartbeat + Force Submit + Reset Attempt)
 */
window.ProctoringModule = {
    state: {
        sessions: [],
        exams: [],
        interval: null
    },

    stopPolling() {
        clearInterval(this.state.interval);
        this.state.interval = null;
    },

    async render() {
        this.stopPolling();
        App.container.innerHTML = `
            <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 animate-fade-in">
                <div class="flex items-center gap-3">
                    <button onclick="App.navigate('dashboard')" class="p-2 rounded-xl hover:bg-slate-200/70 transition-colors">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    </button>
                    <div>
                        <h1 class="text-2xl sm:text-3xl font-bold text-slate-800">คุมสอบสด (Live Proctoring)</h1>
                        <p class="text-slate-500 text-xs sm:text-sm">ติดตามความคืบหน้า แจ้งเตือนสลับแท็บ สั่งส่งทันที หรือปลดล็อกให้สอบใหม่</p>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
                    <span class="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-full text-xs font-bold border border-emerald-200">
                        <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        อัปเดตทุก 10 วิ
                    </span>
                    <button onclick="ProctoringModule.loadSessions(false)" class="premium-btn-outline text-xs py-2 ml-auto md:ml-0">↻ รีเฟรช</button>
                </div>
            </div>

            <div class="glass-panel p-4 rounded-2xl flex flex-col sm:flex-row gap-3 mb-6">
                <select id="proc-exam-filter" class="premium-input bg-white sm:w-72" onchange="ProctoringModule.loadSessions(false)">
                    <option value="">ทุกชุดข้อสอบ</option>
                </select>
                <input type="text" id="proc-search" oninput="ProctoringModule.renderGrid()" placeholder="ค้นหาชื่อนักเรียน, ห้อง, หรือเลขที่..." class="premium-input flex-1">
            </div>

            <div id="proctor-loader" class="flex justify-center items-center py-12">
                <div class="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-600"></div>
            </div>

            <div id="proctor-grid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 hidden"></div>
        `;

        const [examsRes] = await Promise.all([
            App.getExamsCached().catch(() => []),
            this.loadSessions(false)
        ]);
        this.state.exams = examsRes;
        const sel = document.getElementById('proc-exam-filter');
        if (sel) {
            sel.innerHTML = `<option value="">ทุกชุดข้อสอบ</option>` +
                this.state.exams.map(e => `<option value="${e.id}">${App.escapeHtml(e.examCode)} — ${App.escapeHtml(e.subject)}</option>`).join('');
        }
        this.state.interval = setInterval(() => {
            if (App.state.currentRoute === 'proctoring') {
                this.loadSessions(true);
            } else {
                this.stopPolling();
            }
        }, 10000);
    },

    async loadSessions(silent = false) {
        try {
            const examId = document.getElementById('proc-exam-filter') ? document.getElementById('proc-exam-filter').value : '';
            this.state.sessions = await API.post('getLiveSessions', { examId }, { retries: 0 });
            if (!silent) {
                const ldr = document.getElementById('proctor-loader');
                const grd = document.getElementById('proctor-grid');
                if (ldr) ldr.classList.add('hidden');
                if (grd) grd.classList.remove('hidden');
            }
            this.renderGrid();
        } catch (err) {
            if (!silent) App.toast('โหลดข้อมูลคุมสอบสดไม่สำเร็จ: ' + err.message, 'error');
        }
    },

    formatSec(sec) {
        const s = Math.max(0, Number(sec) || 0);
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')} นาที`;
    },

    renderGrid() {
        const grid = document.getElementById('proctor-grid');
        if (!grid) return;

        const q = (document.getElementById('proc-search')?.value || '').trim().toLowerCase();
        const list = this.state.sessions.filter(s => {
            if (!q) return true;
            return `${s.studentName} ${s.gradeRoom} ${s.seatNo} ${s.examCode}`.toLowerCase().includes(q);
        });

        if (list.length === 0) {
            grid.innerHTML = `<div class="col-span-full glass-panel rounded-2xl p-12 text-center text-slate-400">ยังไม่มีนักเรียนเข้าห้องสอบในขณะนี้</div>`;
            return;
        }

        grid.innerHTML = list.map(s => {
            const isSub = s.status === 'Submitted';
            const isOnline = s.status === 'Online';
            const isDanger = s.cheatCount >= 2;
            const statusBadge = isSub
                ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">ส่งแล้ว</span>`
                : (isOnline
                    ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-700">กำลังสอบ</span>`
                    : `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-600">ขาดการติดต่อ</span>`);

            return `
                <div class="glass-panel p-5 rounded-2xl border-l-4 ${isDanger ? 'border-l-rose-500' : (isSub ? 'border-l-emerald-500' : 'border-l-primary-500')} flex flex-col">
                    <div class="flex justify-between items-start gap-2 mb-2">
                        <div>
                            <h3 class="font-bold text-slate-800 text-sm sm:text-base">${App.escapeHtml(s.studentName)}</h3>
                            <p class="text-xs text-slate-500">${App.escapeHtml(s.gradeRoom)} เลขที่ ${App.escapeHtml(s.seatNo)} • <span class="font-mono font-semibold">${App.escapeHtml(s.examCode)}</span></p>
                        </div>
                        ${statusBadge}
                    </div>

                    <div class="flex items-center justify-between text-xs mt-2 mb-1">
                        <span class="text-slate-500">ความคืบหน้า (${s.answeredCount}/${s.totalQuestions} ข้อ)</span>
                        <span class="font-bold text-primary-600">${s.progress}%</span>
                    </div>
                    <div class="w-full bg-slate-100 rounded-full h-2 mb-3">
                        <div class="${isSub ? 'bg-emerald-500' : 'bg-primary-600'} h-2 rounded-full transition-all" style="width:${s.progress}%"></div>
                    </div>

                    <div class="flex items-center justify-between text-xs mb-3">
                        <span class="text-slate-500">⏱ ${isSub ? 'เสร็จสิ้น' : this.formatSec(s.timeRemainingSec)}</span>
                        <button onclick="ProctoringModule.showCheatLogs('${s.id}')" class="px-2.5 py-0.5 rounded-full font-bold ${s.cheatCount > 0 ? 'bg-rose-100 text-rose-700 hover:bg-rose-200' : 'bg-slate-100 text-slate-500'}">
                            เตือนสลับแท็บ: ${s.cheatCount} ครั้ง
                        </button>
                    </div>

                    <div class="mt-auto pt-3 border-t border-slate-100 flex flex-wrap justify-between items-center gap-2 text-xs">
                        ${!isSub ? `
                            <button onclick="ProctoringModule.forceSubmit('${s.id}', '${App.escapeHtml(s.studentName)}')" class="text-rose-600 bg-rose-50 hover:bg-rose-100 px-3 py-2 rounded-lg font-bold">
                                สั่งส่งทันที
                            </button>
                        ` : `<span class="text-emerald-600 font-medium">✓ บันทึกแล้ว</span>`}
                        <button onclick="ProctoringModule.resetAttempt('${s.examId}', '${App.escapeHtml(s.gradeRoom)}', '${App.escapeHtml(s.seatNo)}', '${App.escapeHtml(s.studentName)}')" class="text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-lg font-medium">
                            ↻ ปลดล็อกสอบใหม่
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    },

    showCheatLogs(sessionId) {
        const s = this.state.sessions.find(x => x.id === sessionId);
        if (!s) return;
        const logs = s.cheatLogs || [];
        if (logs.length === 0) {
            App.toast(`${s.studentName} ยังไม่มีประวัติการสลับแท็บหรือฝ่าฝืนกติกา`, 'info');
            return;
        }
        const text = logs.map((l, i) => `${i + 1}. [${l.time}] ${l.reason}`).join('\n');
        alert(`ประวัติการแจ้งเตือนของ ${s.studentName} (${s.gradeRoom} เลขที่ ${s.seatNo}):\n\n${text}`);
    },

    async forceSubmit(sessionId, studentName) {
        if (!confirm(`ยืนยันสั่งปิดและส่งข้อสอบทันทีสำหรับ "${studentName}" ?`)) return;
        try {
            await API.post('forceSubmitSession', { sessionId });
            App.toast(`ส่งคำสั่งปิดข้อสอบให้ ${studentName} แล้ว (จะมีผลภายใน ~25 วิ)`, 'warning');
            await this.loadSessions(true);
        } catch (err) {
            App.toast('ส่งคำสั่งไม่สำเร็จ: ' + err.message, 'error');
        }
    },

    async resetAttempt(examId, gradeRoom, seatNo, studentName) {
        if (!confirm(`ต้องการ "ปลดล็อกให้สอบใหม่" สำหรับ ${studentName} (${gradeRoom} เลขที่ ${seatNo})?\n\nคำตอบและการส่งเดิมของนักเรียนคนนี้ในวิชานี้จะถูกลบออก`)) return;
        try {
            await API.post('resetStudentAttempt', { examId, gradeRoom, seatNo });
            App.toast(`ปลดล็อกให้ ${studentName} เข้าสอบใหม่ได้แล้ว`, 'success');
            await this.loadSessions(false);
        } catch (err) {
            App.toast('ปลดล็อกไม่สำเร็จ: ' + err.message, 'error');
        }
    }
};
