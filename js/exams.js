/**
 * ExamGuard v2.0 — Exam Management Module (100% Real Backend)
 */
window.ExamsModule = {
    state: {
        exams: [],
        editingExam: null
    },

    async render() {
        App.container.innerHTML = `
            <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4 animate-fade-in">
                <div class="flex items-center gap-3">
                    <button onclick="App.navigate('dashboard')" class="p-2 rounded-xl hover:bg-slate-200/70 transition-colors">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    </button>
                    <div>
                        <h1 class="text-2xl sm:text-3xl font-bold text-slate-800">จัดการชุดข้อสอบ & รหัสห้องสอบ</h1>
                        <p class="text-slate-500 text-xs sm:text-sm">เปิด-ปิดรอบสอบ คัดลอกรหัสหรือลิงก์ให้นักเรียนเข้าสอบได้ทันที</p>
                    </div>
                </div>
                <button class="premium-btn gap-2 w-full sm:w-auto" onclick="ExamsModule.openFormModal()">
                    + สร้างชุดข้อสอบใหม่
                </button>
            </div>

            <div id="exams-loader" class="flex justify-center items-center py-16">
                <div class="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-600"></div>
            </div>

            <div id="exams-grid" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 hidden"></div>

            <!-- Modal สร้าง / แก้ไขชุดข้อสอบ -->
            <div id="exam-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-4">
                <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onclick="ExamsModule.closeFormModal()"></div>
                <div class="bg-white w-full max-w-xl rounded-2xl p-6 relative z-10 shadow-2xl max-h-[90vh] overflow-y-auto animate-fade-in">
                    <h3 id="exam-modal-title" class="text-xl font-bold text-slate-800 mb-4">สร้างชุดข้อสอบใหม่</h3>
                    <form id="examForm" onsubmit="ExamsModule.saveExam(event)" class="space-y-4">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div class="sm:col-span-2">
                                <label class="block text-xs font-semibold text-slate-600 mb-1">ชื่อชุดข้อสอบ</label>
                                <input type="text" id="ef-name" class="premium-input" placeholder="เช่น ข้อสอบกลางภาค 2/2569 วิชา Scratch ม.2" required>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">รหัสห้องสอบ (Exam Code)</label>
                                <input type="text" id="ef-code" class="premium-input uppercase font-mono font-bold" placeholder="เช่น SCRATCH2" required>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">รายวิชา</label>
                                <input type="text" id="ef-subject" class="premium-input" placeholder="เช่น การใช้โปรแกรม Scratch" required>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">ระดับชั้น (ตัวเลข เช่น 2, 3, 5)</label>
                                <input type="text" id="ef-grade" class="premium-input" placeholder="เช่น 2">
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">สถานะ</label>
                                <select id="ef-status" class="premium-input bg-white">
                                    <option value="Active">เปิดสอบ (Active)</option>
                                    <option value="Draft">ฉบับร่าง/ปิดสอบ (Draft)</option>
                                    <option value="Closed">ปิดรับคำตอบ (Closed)</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">เวลาสอบ (นาที)</label>
                                <input type="number" id="ef-duration" class="premium-input" value="60" min="5" required>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">คะแนนเต็ม</label>
                                <input type="number" id="ef-totalScore" class="premium-input" value="20" min="1" step="0.5" required>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">เกณฑ์ผ่าน (%)</label>
                                <input type="number" id="ef-passing" class="premium-input" value="50" min="1" max="100" required>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">เตือนสลับแท็บสูงสุด (ครั้ง)</label>
                                <input type="number" id="ef-strikes" class="premium-input" value="3" min="1" max="10" required>
                            </div>
                            <div class="sm:col-span-2">
                                <label class="block text-xs font-semibold text-slate-600 mb-1">คำชี้แจงชุดข้อสอบ</label>
                                <textarea id="ef-desc" rows="2" class="premium-input"></textarea>
                            </div>
                            <div class="sm:col-span-2 space-y-2 pt-1 text-sm">
                                <label class="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" id="ef-shuffleQ" class="w-4 h-4 rounded text-primary-600" checked>
                                    <span>สุ่มลำดับข้อสอบตอนที่ 1 (ภาพประกอบติดกับข้อไม่หลุด)</span>
                                </label>
                                <label class="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" id="ef-shuffleOpt" class="w-4 h-4 rounded text-primary-600" checked>
                                    <span>สุ่มลำดับตัวเลือก ก–ง</span>
                                </label>
                                <label class="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" id="ef-showResult" class="w-4 h-4 rounded text-primary-600">
                                    <span>แสดงคะแนนเบื้องต้นให้นักเรียนเห็นทันทีหลังส่ง</span>
                                </label>
                            </div>
                        </div>
                        <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
                            <button type="button" class="premium-btn-outline" onclick="ExamsModule.closeFormModal()">ยกเลิก</button>
                            <button type="submit" id="ef-submit" class="premium-btn">บันทึกชุดข้อสอบ</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        await this.loadExams();
    },

    async loadExams() {
        const paint = (list) => {
            this.state.exams = list;
            const loader = document.getElementById('exams-loader');
            const grid = document.getElementById('exams-grid');
            if (!grid) return;
            if (loader) loader.classList.add('hidden');
            grid.classList.remove('hidden');

            if (this.state.exams.length === 0) {
                grid.innerHTML = `<div class="col-span-full glass-panel rounded-2xl p-12 text-center text-slate-500">ยังไม่มีชุดข้อสอบ กดปุ่ม "+ สร้างชุดข้อสอบใหม่" หรือรันฟังก์ชัน reseedAllMidtermExams_2_69() ใน Apps Script</div>`;
                return;
            }

            grid.innerHTML = this.state.exams.map(e => {
                const isActive = String(e.status) === 'Active';
                const showRes = e.showResultImmediately === true || String(e.showResultImmediately).toLowerCase() === 'true';
                return `
                    <div class="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col border-t-4 ${isActive ? 'border-t-emerald-500' : 'border-t-slate-300'} hover-lift">
                        <div class="flex justify-between items-start gap-2 mb-3">
                            <div class="min-w-0">
                                <span class="inline-block px-2.5 py-0.5 rounded-lg bg-primary-50 text-primary-700 font-mono font-bold text-xs tracking-wider mb-1.5">
                                    รหัส: ${App.escapeHtml(e.examCode || '-')}
                                </span>
                                <h3 class="text-base font-bold text-slate-800 leading-snug break-words">${App.escapeHtml(e.name)}</h3>
                                <p class="text-xs text-slate-500 mt-0.5">${App.escapeHtml(e.subject)} ${e.grade ? '• ม.' + App.escapeHtml(e.grade) : ''}</p>
                            </div>
                            <span class="px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">
                                ${isActive ? 'เปิดสอบอยู่' : App.escapeHtml(e.status)}
                            </span>
                        </div>

                        <div class="grid grid-cols-3 gap-2 my-3 p-3 rounded-xl bg-slate-50 text-center text-xs">
                            <div><span class="text-slate-400 block">เวลา</span><strong class="text-slate-700">${e.duration} นาที</strong></div>
                            <div><span class="text-slate-400 block">เต็ม</span><strong class="text-slate-700">${e.totalScore || 20} คะแนน</strong></div>
                            <div><span class="text-slate-400 block">โชว์คะแนน</span><strong class="${showRes ? 'text-emerald-600' : 'text-slate-500'}">${showRes ? 'เปิด' : 'ซ่อนไว้'}</strong></div>
                        </div>

                        <!-- ปุ่มคัดลอกลิงก์เข้าสอบตรง -->
                        <div class="flex flex-wrap gap-2 mb-3">
                            <button onclick="ExamsModule.copyDirectLink('${App.escapeHtml(e.examCode)}')" class="flex-1 min-w-[140px] text-xs font-semibold py-2.5 px-3 rounded-xl bg-primary-50 text-primary-700 hover:bg-primary-100 transition-colors">
                                🔗 คัดลอกลิงก์เข้าสอบ
                            </button>
                            <button onclick="ExamsModule.toggleStatus('${e.id}', '${isActive ? 'Closed' : 'Active'}')" class="text-xs font-semibold py-2.5 px-3 rounded-xl border transition-colors ${isActive ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100' : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}">
                                ${isActive ? 'ปิดรอบสอบ' : 'เปิดสอบ'}
                            </button>
                        </div>

                        <div class="mt-auto pt-3 border-t border-slate-100 flex items-center gap-2 text-xs">
                            <button onclick="App.navigate('questions', { examId: '${e.id}' })" class="premium-btn-outline flex-1 py-2 text-xs">ดูข้อสอบ</button>
                            <button onclick="ExamsModule.openFormModal('${e.id}')" class="premium-btn-outline py-2 px-3 text-xs">ตั้งค่า</button>
                            <button onclick="ExamsModule.deleteExam('${e.id}', '${App.escapeHtml(e.name)}')" class="text-rose-500 hover:bg-rose-50 px-2.5 py-2 rounded-lg font-medium">ลบ</button>
                        </div>
                    </div>
                `;
            }).join('');
        };

        const cached = App.cache.get('exams', 180000);
        if (Array.isArray(cached)) paint(cached);
        try {
            const fresh = await App.getExamsCached(true);
            paint(fresh);
        } catch (err) {
            if (!cached) App.toast('โหลดชุดข้อสอบไม่สำเร็จ: ' + err.message, 'error');
        }
    },

    copyDirectLink(code) {
        const base = window.location.origin + window.location.pathname;
        const url = `${base}?code=${encodeURIComponent(code)}`;
        navigator.clipboard.writeText(url).then(() => {
            App.toast(`คัดลอกลิงก์เข้าสอบ (รหัส ${code}) แล้ว ส่งให้เด็กในกลุ่มได้ทันที!`, 'success');
        }).catch(() => {
            prompt('คัดลอกลิงก์เข้าสอบนี้:', url);
        });
    },

    async toggleStatus(id, newStatus) {
        try {
            await API.post('updateExam', { id, status: newStatus });
            App.invalidateExamsCache();
            App.toast(newStatus === 'Active' ? 'เปิดห้องสอบเรียบร้อยแล้ว' : 'ปิดรอบสอบเรียบร้อยแล้ว', 'success');
            await this.loadExams();
        } catch (err) {
            App.toast('อัปเดตสถานะไม่สำเร็จ: ' + err.message, 'error');
        }
    },

    openFormModal(examId = null) {
        const modal = document.getElementById('exam-modal');
        const exam = examId ? this.state.exams.find(x => x.id === examId) : null;
        this.state.editingExam = exam;

        document.getElementById('exam-modal-title').textContent = exam ? 'แก้ไขการตั้งค่าชุดข้อสอบ' : 'สร้างชุดข้อสอบใหม่';
        document.getElementById('ef-name').value = exam ? exam.name : '';
        document.getElementById('ef-code').value = exam ? (exam.examCode || '') : '';
        document.getElementById('ef-subject').value = exam ? exam.subject : '';
        document.getElementById('ef-grade').value = exam ? (exam.grade || '') : '';
        document.getElementById('ef-status').value = exam ? exam.status : 'Active';
        document.getElementById('ef-duration').value = exam ? exam.duration : 60;
        document.getElementById('ef-totalScore').value = exam ? (exam.totalScore || 20) : 20;
        document.getElementById('ef-passing').value = exam ? (exam.passing || 50) : 50;
        document.getElementById('ef-strikes').value = exam ? (exam.maxCheatStrikes || 3) : 3;
        document.getElementById('ef-desc').value = exam ? (exam.description || '') : '';
        document.getElementById('ef-shuffleQ').checked = exam ? (exam.shuffleQuestions === true || String(exam.shuffleQuestions) === 'true') : true;
        document.getElementById('ef-shuffleOpt').checked = exam ? (exam.shuffleOptions === true || String(exam.shuffleOptions) === 'true') : true;
        document.getElementById('ef-showResult').checked = exam ? (exam.showResultImmediately === true || String(exam.showResultImmediately) === 'true') : false;

        modal.classList.remove('hidden');
        modal.classList.add('flex');
    },

    closeFormModal() {
        const modal = document.getElementById('exam-modal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    },

    async saveExam(e) {
        e.preventDefault();
        const btn = document.getElementById('ef-submit');
        btn.disabled = true;
        btn.textContent = 'กำลังบันทึก...';

        const payload = {
            name: document.getElementById('ef-name').value.trim(),
            examCode: document.getElementById('ef-code').value.trim().toUpperCase(),
            subject: document.getElementById('ef-subject').value.trim(),
            grade: document.getElementById('ef-grade').value.trim(),
            status: document.getElementById('ef-status').value,
            duration: Number(document.getElementById('ef-duration').value),
            totalScore: Number(document.getElementById('ef-totalScore').value),
            passing: Number(document.getElementById('ef-passing').value),
            maxCheatStrikes: Number(document.getElementById('ef-strikes').value),
            description: document.getElementById('ef-desc').value.trim(),
            shuffleQuestions: document.getElementById('ef-shuffleQ').checked,
            shuffleOptions: document.getElementById('ef-shuffleOpt').checked,
            showResultImmediately: document.getElementById('ef-showResult').checked
        };

        try {
            if (this.state.editingExam) {
                payload.id = this.state.editingExam.id;
                await API.post('updateExam', payload);
                App.toast('อัปเดตชุดข้อสอบเรียบร้อย', 'success');
            } else {
                await API.post('createExam', payload);
                App.toast('สร้างชุดข้อสอบใหม่เรียบร้อย', 'success');
            }
            App.invalidateExamsCache();
            this.closeFormModal();
            await this.loadExams();
        } catch (err) {
            App.toast('บันทึกไม่สำเร็จ: ' + err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'บันทึกชุดข้อสอบ';
        }
    },

    async deleteExam(id, name) {
        if (!confirm(`ยืนยันการลบชุดข้อสอบ "${name}" ?`)) return;
        try {
            await API.post('deleteExam', { id });
            App.invalidateExamsCache();
            App.toast('ลบชุดข้อสอบแล้ว', 'info');
            await this.loadExams();
        } catch (err) {
            App.toast('ลบไม่สำเร็จ: ' + err.message, 'error');
        }
    }
};
