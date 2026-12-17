/**
 * ExamGuard v2.0 — Manual Grading Module (Real Grading + Model Answers + Rubrics)
 */
window.GradingModule = {
    state: {
        pending: [],
        exams: []
    },

    async render() {
        App.container.innerHTML = `
            <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 animate-fade-in">
                <div class="flex items-center gap-3">
                    <button onclick="App.navigate('dashboard')" class="p-2 rounded-xl hover:bg-slate-200/70 transition-colors">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    </button>
                    <div>
                        <h1 class="text-2xl sm:text-3xl font-bold text-slate-800">ตรวจข้อสอบอัตนัย</h1>
                        <p class="text-slate-500 text-xs sm:text-sm">ตรวจคำตอบข้อเขียนพร้อมแนวเฉลยและ Rubrics (คะแนนรวมจะอัปเดตอัตโนมัติ)</p>
                    </div>
                </div>
                <select id="grade-exam-filter" class="premium-input bg-white w-full sm:w-72" onchange="GradingModule.loadPending()">
                    <option value="">ทุกชุดข้อสอบ</option>
                </select>
            </div>

            <div id="grading-loader" class="flex justify-center items-center py-12">
                <div class="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-600"></div>
            </div>

            <div id="grading-list" class="space-y-5 hidden"></div>
        `;

        const [examsRes] = await Promise.all([
            App.getExamsCached().catch(() => []),
            this.loadPending()
        ]);
        this.state.exams = examsRes;
        const sel = document.getElementById('grade-exam-filter');
        if (sel) {
            sel.innerHTML = `<option value="">ทุกชุดข้อสอบ</option>` +
                this.state.exams.map(e => `<option value="${e.id}">${App.escapeHtml(e.examCode)} — ${App.escapeHtml(e.subject)}</option>`).join('');
        }
    },

    async loadPending() {
        const loader = document.getElementById('grading-loader');
        const listEl = document.getElementById('grading-list');
        loader.classList.remove('hidden');
        listEl.classList.add('hidden');

        try {
            const examId = document.getElementById('grade-exam-filter')?.value || '';
            this.state.pending = await API.post('getPendingGrades', { examId, includeGraded: false });
            loader.classList.add('hidden');
            listEl.classList.remove('hidden');
            this.renderList();
        } catch (err) {
            loader.innerHTML = `<p class="text-rose-600">โหลดข้อมูลไม่สำเร็จ: ${App.escapeHtml(err.message)}</p>`;
        }
    },

    buildQuickScores(maxScore) {
        const max = Number(maxScore) || 1;
        const vals = [];
        for (let s = 0; s <= max + 0.001; s += 0.5) {
            vals.push(Math.round(s * 10) / 10);
        }
        return vals;
    },

    renderList() {
        const listEl = document.getElementById('grading-list');
        if (this.state.pending.length === 0) {
            listEl.innerHTML = `
                <div class="glass-panel p-14 rounded-2xl text-center">
                    <p class="text-lg font-bold text-emerald-700">🎉 ตรวจครบหมดแล้ว!</p>
                    <p class="text-sm text-slate-500 mt-1">ไม่มีข้อสอบอัตนัยค้างตรวจในขณะนี้</p>
                </div>
            `;
            return;
        }

        listEl.innerHTML = this.state.pending.map((p, idx) => {
            const quickScores = this.buildQuickScores(p.maxScore);
            return `
                <div class="glass-panel p-5 sm:p-6 rounded-2xl border-l-4 border-l-amber-400" id="grade-card-${idx}">
                    <div class="flex flex-wrap justify-between items-start gap-2 pb-3 mb-4 border-b border-slate-100">
                        <div>
                            <span class="text-xs font-bold text-primary-600">${App.escapeHtml(p.examName)} • ${App.escapeHtml(p.questionNo)}</span>
                            <h3 class="text-lg font-bold text-slate-800">${App.escapeHtml(p.studentName)} <span class="text-sm font-medium text-slate-500">(${App.escapeHtml(p.gradeRoom)} เลขที่ ${App.escapeHtml(p.seatNo)})</span></h3>
                        </div>
                        <span class="px-3 py-1 rounded-full bg-amber-50 text-amber-800 font-bold text-xs">คะแนนเต็ม ${p.maxScore}</span>
                    </div>

                    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
                        <div>
                            <p class="text-xs font-bold text-slate-500 mb-1.5">โจทย์คำถาม:</p>
                            <div class="bg-slate-50 p-3.5 rounded-xl text-xs sm:text-sm text-slate-700 whitespace-pre-line border border-slate-100">${App.escapeHtml(p.questionContent)}</div>
                        </div>
                        <div>
                            <p class="text-xs font-bold text-emerald-700 mb-1.5">แนวคำตอบ & เกณฑ์ตรวจ (สำหรับครู):</p>
                            <div class="bg-emerald-50/60 p-3.5 rounded-xl text-xs sm:text-sm text-emerald-950 whitespace-pre-line border border-emerald-100">${App.escapeHtml(p.modelAnswer || '-')}</div>
                        </div>
                    </div>

                    <div class="mb-5">
                        <p class="text-xs font-bold text-slate-600 mb-1.5">คำตอบของนักเรียน:</p>
                        <div class="bg-white p-4 rounded-xl text-sm sm:text-base text-slate-800 whitespace-pre-wrap border-2 border-primary-100 font-medium">${App.escapeHtml(p.studentAnswer)}</div>
                    </div>

                    <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="text-xs font-bold text-slate-600 mr-1">ให้คะแนนด่วน:</span>
                            ${quickScores.map(val => `
                                <button type="button" onclick="document.getElementById('score-input-${idx}').value = '${val}'" class="min-w-[44px] h-10 px-3 rounded-lg bg-white border border-slate-200 hover:border-primary-500 hover:text-primary-700 active:scale-95 text-xs font-bold transition-all">
                                    ${val}
                                </button>
                            `).join('')}
                        </div>
                        <div class="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
                            <input type="number" inputmode="decimal" id="score-input-${idx}" min="0" max="${p.maxScore}" step="0.5" placeholder="0–${p.maxScore}" class="premium-input w-24 py-2 text-center font-bold text-primary-700">
                            <button id="grade-btn-${idx}" onclick="GradingModule.saveGrade(${idx}, '${p.id}')" class="premium-btn flex-1 sm:flex-initial py-2.5 px-5">บันทึกคะแนน</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    },

    async saveGrade(idx, pendingId) {
        const input = document.getElementById(`score-input-${idx}`);
        const btn = document.getElementById(`grade-btn-${idx}`);
        const val = input.value;
        if (val === '') {
            App.toast('กรุณาเลือกหรือกรอกคะแนนก่อนบันทึก', 'warning');
            return;
        }

        btn.disabled = true;
        btn.textContent = 'กำลังบันทึก...';

        try {
            await API.post('saveManualGrade', { id: pendingId, score: Number(val) });
            const card = document.getElementById(`grade-card-${idx}`);
            card.innerHTML = `<div class="py-8 text-center text-emerald-600 font-bold">✓ บันทึกคะแนนเรียบร้อยแล้ว (${val} คะแนน)</div>`;
            App.toast('บันทึกคะแนนและคำนวณยอดรวมใหม่เรียบร้อย', 'success');
            setTimeout(() => card.remove(), 1200);
        } catch (err) {
            App.toast('บันทึกไม่สำเร็จ: ' + err.message, 'error');
            btn.disabled = false;
            btn.textContent = 'บันทึกคะแนน';
        }
    }
};
