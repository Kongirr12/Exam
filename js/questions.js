/**
 * ExamGuard v2.0 — Question Bank Module (All 4 Types + Drive Image Upload + Filter by Exam)
 */
window.QuestionsModule = {
    state: {
        questions: [],
        exams: [],
        selectedExamId: '',
        editingId: null
    },

    async render(opts = null) {
        this.state.selectedExamId = (opts && opts.examId) ? opts.examId : (this.state.selectedExamId || '');
        this.state.editingId = null;

        App.container.innerHTML = `
            <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 animate-fade-in">
                <div class="flex items-center gap-3">
                    <button onclick="App.navigate('dashboard')" class="p-2 rounded-xl hover:bg-slate-200/70 transition-colors">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    </button>
                    <div>
                        <h1 class="text-2xl sm:text-3xl font-bold text-slate-800">คลังข้อสอบ (Question Bank)</h1>
                        <p class="text-slate-500 text-xs sm:text-sm">สร้าง แก้ไข และจัดการข้อสอบทั้งปรนัย จับคู่ เติมคำสั้น และอัตนัย</p>
                    </div>
                </div>
                <button class="premium-btn gap-2" onclick="QuestionsModule.showEditor()">+ เพิ่มข้อสอบใหม่</button>
            </div>

            <div class="glass-panel p-4 rounded-2xl grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
                <select id="qb-exam-filter" class="premium-input bg-white" onchange="QuestionsModule.onExamChange()">
                    <option value="">ทุกชุดข้อสอบ</option>
                </select>
                <select id="qb-type-filter" class="premium-input bg-white" onchange="QuestionsModule.renderList()">
                    <option value="">ทุกประเภทข้อสอบ</option>
                    <option value="MultipleChoice">ปรนัย (MultipleChoice)</option>
                    <option value="Matching">จับคู่ (Matching)</option>
                    <option value="ShortAnswer">เติมคำสั้น (ShortAnswer)</option>
                    <option value="Essay">อัตนัยเขียนตอบ (Essay)</option>
                </select>
                <input type="text" id="qb-search" oninput="QuestionsModule.renderList()" placeholder="ค้นหาคำในโจทย์..." class="premium-input">
            </div>

            <div id="questions-loader" class="flex justify-center items-center py-12">
                <div class="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-600"></div>
            </div>

            <div id="questions-list" class="space-y-3.5 hidden"></div>
        `;

        const [examsRes] = await Promise.all([
            App.getExamsCached().catch(() => []),
            this.loadQuestions()
        ]);
        this.state.exams = examsRes;
        const sel = document.getElementById('qb-exam-filter');
        if (sel) {
            sel.innerHTML = `<option value="">ทุกชุดข้อสอบ</option>` +
                this.state.exams.map(e => `<option value="${e.id}" ${e.id === this.state.selectedExamId ? 'selected' : ''}>${App.escapeHtml(e.examCode)} — ${App.escapeHtml(e.subject)}</option>`).join('');
        }
    },

    async onExamChange() {
        this.state.selectedExamId = document.getElementById('qb-exam-filter')?.value || '';
        await this.loadQuestions();
    },

    async loadQuestions(force = false) {
        const loader = document.getElementById('questions-loader');
        const listEl = document.getElementById('questions-list');
        const cacheKey = 'questions_' + (this.state.selectedExamId || 'ALL');
        const cached = !force ? App.cache.get(cacheKey, 180000) : null;
        if (cached) {
            this.state.questions = cached;
            if (loader) loader.classList.add('hidden');
            if (listEl) listEl.classList.remove('hidden');
            this.renderList();
        } else {
            if (loader) loader.classList.remove('hidden');
            if (listEl) listEl.classList.add('hidden');
        }
        try {
            this.state.questions = await API.post('getQuestions', { examId: this.state.selectedExamId });
            App.cache.set(cacheKey, this.state.questions);
            if (loader) loader.classList.add('hidden');
            if (listEl) listEl.classList.remove('hidden');
            this.renderList();
        } catch (err) {
            if (!cached && loader) {
                loader.innerHTML = `<p class="text-rose-600">โหลดคลังข้อสอบไม่สำเร็จ: ${App.escapeHtml(err.message)}</p>`;
            }
        }
    },

    renderList() {
        const listEl = document.getElementById('questions-list');
        if (!listEl) return;

        const typeFilter = document.getElementById('qb-type-filter')?.value || '';
        const qText = (document.getElementById('qb-search')?.value || '').trim().toLowerCase();

        const filtered = this.state.questions.filter(q => {
            if (typeFilter && q.type !== typeFilter) return false;
            if (qText && !String(q.content || '').toLowerCase().includes(qText)) return false;
            return true;
        });

        if (filtered.length === 0) {
            listEl.innerHTML = `<div class="glass-panel p-10 rounded-2xl text-center text-slate-400">ไม่พบข้อคำถามในเงื่อนไขที่เลือก</div>`;
            return;
        }

        listEl.innerHTML = filtered.map(q => `
            <div class="glass-panel p-4 sm:p-5 rounded-2xl border-l-4 border-l-primary-500 flex flex-col sm:flex-row gap-4">
                ${q.imageUrl ? `<img src="${App.escapeHtml(q.imageUrl)}" onclick="openImageLightbox('${App.escapeHtml(q.imageUrl)}')" class="w-28 h-24 object-contain rounded-xl bg-white border border-slate-200 cursor-zoom-in shrink-0">` : ''}
                <div class="flex-1 min-w-0">
                    <div class="flex flex-wrap items-center gap-2 mb-1.5">
                        <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">ข้อ ${q.orderNo || '-'}</span>
                        <span class="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-bold">${App.escapeHtml(q.type)}</span>
                        <span class="text-xs text-slate-400 truncate">${App.escapeHtml(q.section || '')}</span>
                        <span class="ml-auto text-xs font-bold text-primary-600">${q.score} คะแนน</span>
                    </div>
                    <p class="text-sm font-medium text-slate-800 whitespace-pre-line line-clamp-3">${App.escapeHtml(q.content)}</p>
                    <p class="text-xs text-emerald-700 mt-2 truncate"><strong>เฉลย:</strong> ${App.escapeHtml(q.correctAnswer || '-')}</p>
                </div>
                <div class="flex sm:flex-col gap-2 justify-end shrink-0">
                    <button onclick="QuestionsModule.editQuestion('${q.id}')" class="premium-btn-outline py-1.5 px-3 text-xs">แก้ไข</button>
                    <button onclick="QuestionsModule.deleteQuestion('${q.id}')" class="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-3 py-1.5 rounded-xl">ลบ</button>
                </div>
            </div>
        `).join('');
    },

    editQuestion(id) {
        const q = this.state.questions.find(x => x.id === id);
        if (!q) return;
        this.state.editingId = id;
        this.showEditor(q);
    },

    showEditor(existing = null) {
        if (!existing) this.state.editingId = null;
        const examOpts = this.state.exams.map(e =>
            `<option value="${e.id}" ${(existing ? existing.examId : this.state.selectedExamId) === e.id ? 'selected' : ''}>${App.escapeHtml(e.examCode)} — ${App.escapeHtml(e.name)}</option>`
        ).join('');

        const existingOpts = existing && Array.isArray(existing.options) ? existing.options : [];

        App.container.innerHTML = `
            <div class="flex items-center gap-3 mb-6 animate-fade-in">
                <button onclick="QuestionsModule.render()" class="p-2 rounded-xl hover:bg-slate-200/70">←</button>
                <h1 class="text-2xl font-bold text-slate-800">${existing ? 'แก้ไขข้อคำถาม' : 'เพิ่มข้อคำถามใหม่'}</h1>
            </div>

            <div class="max-w-3xl mx-auto glass-panel p-6 rounded-2xl">
                <form onsubmit="QuestionsModule.saveQuestion(event)" class="space-y-4">
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div class="sm:col-span-2">
                            <label class="block text-xs font-semibold text-slate-600 mb-1">ชุดข้อสอบ</label>
                            <select id="qe-examId" class="premium-input bg-white" required>
                                <option value="">-- เลือกชุดข้อสอบ --</option>
                                ${examOpts}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 mb-1">ประเภทคำถาม</label>
                            <select id="qe-type" class="premium-input bg-white" onchange="QuestionsModule.renderTypeFields()">
                                <option value="MultipleChoice">ปรนัย 4 ตัวเลือก (MultipleChoice)</option>
                                <option value="Matching">จับคู่แบบ Dropdown (Matching)</option>
                                <option value="ShortAnswer">เติมคำสั้น (ShortAnswer)</option>
                                <option value="Essay">อัตนัยเขียนตอบ (Essay)</option>
                            </select>
                        </div>
                        <div class="grid grid-cols-2 gap-2">
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">ลำดับข้อ</label>
                                <input type="number" id="qe-orderNo" class="premium-input" value="${existing ? (existing.orderNo || 1) : (this.state.questions.length + 1)}" min="1">
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">คะแนน</label>
                                <input type="number" id="qe-score" class="premium-input" value="${existing ? existing.score : 0.5}" min="0.5" step="0.5" required>
                            </div>
                        </div>
                        <div class="sm:col-span-2">
                            <label class="block text-xs font-semibold text-slate-600 mb-1">หัวข้อตอน (Section)</label>
                            <input type="text" id="qe-section" class="premium-input" value="${App.escapeHtml(existing ? existing.section : 'ตอนที่ 1 ปรนัย')}" placeholder="เช่น ตอนที่ 1 ปรนัย">
                        </div>
                        <div class="sm:col-span-2">
                            <label class="block text-xs font-semibold text-slate-600 mb-1">โจทย์คำถาม (รองรับ LaTeX เช่น $x^2$)</label>
                            <textarea id="qe-content" rows="4" class="premium-input" required>${App.escapeHtml(existing ? existing.content : '')}</textarea>
                        </div>
                        <div class="sm:col-span-2">
                            <div class="flex justify-between items-center mb-1">
                                <label class="block text-xs font-semibold text-slate-600">URL ภาพประกอบ (ไม่บังคับ — อัปโหลดขึ้น Drive ได้ทันที)</label>
                                <label class="cursor-pointer text-xs font-bold text-primary-600 hover:underline">
                                    ⬆ อัปโหลดภาพขึ้น Drive
                                    <input type="file" accept="image/*" class="hidden" onchange="QuestionsModule.uploadInlineImage(event)">
                                </label>
                            </div>
                            <input type="url" id="qe-imageUrl" class="premium-input text-xs font-mono" value="${App.escapeHtml(existing ? (existing.imageUrl || '') : '')}" placeholder="https://lh3.googleusercontent.com/d/...">
                        </div>
                    </div>

                    <div id="qe-dynamic" class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"></div>

                    <div>
                        <label class="block text-xs font-semibold text-slate-600 mb-1">คำอธิบายเฉลย / เกณฑ์ตรวจ Rubrics (ไม่แสดงให้เด็กเห็นระหว่างสอบ)</label>
                        <textarea id="qe-explanation" rows="3" class="premium-input text-sm">${App.escapeHtml(existing ? (existing.explanation || '') : '')}</textarea>
                    </div>

                    <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <button type="button" onclick="QuestionsModule.render()" class="premium-btn-outline">ยกเลิก</button>
                        <button type="submit" id="qe-save-btn" class="premium-btn px-7">บันทึกข้อสอบ</button>
                    </div>
                </form>
            </div>
        `;

        if (existing) {
            document.getElementById('qe-type').value = existing.type || 'MultipleChoice';
        }
        this.renderTypeFields(existingOpts, existing ? existing.correctAnswer : '');
    },

    renderTypeFields(existingOpts = [], existingCorrect = '') {
        const type = document.getElementById('qe-type').value;
        const box = document.getElementById('qe-dynamic');

        if (type === 'MultipleChoice') {
            const labels = ['ก', 'ข', 'ค', 'ง'];
            box.innerHTML = `
                <p class="text-xs font-bold text-slate-700">ตัวเลือก 4 ข้อ (ติ๊กวงกลมหน้าข้อที่ถูก):</p>
                ${labels.map((lb, i) => {
                    const val = existingOpts[i] || '';
                    const chk = val && val === existingCorrect ? 'checked' : (i === 0 && !existingCorrect ? 'checked' : '');
                    return `
                        <div class="flex items-center gap-2.5">
                            <input type="radio" name="qe-correct-idx" value="${i}" ${chk} class="w-4 h-4 text-primary-600">
                            <span class="font-bold text-slate-500 w-5">${lb}.</span>
                            <input type="text" class="premium-input py-2 text-sm flex-1 qe-mc-opt" value="${App.escapeHtml(val)}" required>
                        </div>
                    `;
                }).join('')}
            `;
        } else if (type === 'Matching') {
            box.innerHTML = `
                <div>
                    <label class="block text-xs font-bold text-slate-700 mb-1">รายการตัวเลือกทั้งหมดใน Dropdown (บรรทัดละ 1 ตัวเลือก)</label>
                    <textarea id="qe-match-opts" rows="5" class="premium-input text-sm" required>${App.escapeHtml(existingOpts.join('\n'))}</textarea>
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-700 mb-1">คำตอบที่ถูกต้อง (ต้องตรงกับบรรทัดหนึ่งในรายการด้านบนเป๊ะ)</label>
                    <input type="text" id="qe-correct-text" class="premium-input text-sm" value="${App.escapeHtml(existingCorrect)}" required>
                </div>
            `;
        } else if (type === 'ShortAnswer') {
            box.innerHTML = `
                <div>
                    <label class="block text-xs font-bold text-slate-700 mb-1">แนวคำตอบที่ถูกต้อง</label>
                    <input type="text" id="qe-correct-text" class="premium-input text-sm" value="${App.escapeHtml(existingCorrect)}" placeholder="พิมพ์ AUTO:คำตอบ1|คำตอบ2 เพื่อให้ตรวจอัตโนมัติ หรือพิมพ์แนวคำตอบให้ครูตรวจ" required>
                    <p class="text-[11px] text-slate-500 mt-1">ทริค: ถ้าขึ้นต้นด้วย <code>AUTO:20</code> ระบบจะตรวจคำตอบอัตโนมัติทันที หากไม่ใส่ <code>AUTO:</code> จะส่งเข้าคิวให้ครูตรวจ</p>
                </div>
            `;
        } else {
            box.innerHTML = `
                <div>
                    <label class="block text-xs font-bold text-slate-700 mb-1">แนวคำตอบตัวอย่าง (แสดงให้ครูเห็นตอนตรวจอัตนัย)</label>
                    <textarea id="qe-correct-text" rows="3" class="premium-input text-sm">${App.escapeHtml(existingCorrect)}</textarea>
                </div>
            `;
        }
    },

    async uploadInlineImage(event) {
        const file = event.target.files[0];
        if (!file) return;
        App.toast('กำลังอัปโหลดภาพขึ้น Google Drive...', 'info');
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const res = await API.post('uploadImage', { base64Data: e.target.result, name: file.name });
                document.getElementById('qe-imageUrl').value = res.url;
                App.toast('อัปโหลดภาพเรียบร้อยแล้ว!', 'success');
            } catch (err) {
                App.toast('อัปโหลดภาพไม่สำเร็จ: ' + err.message, 'error');
            }
        };
        reader.readAsDataURL(file);
        event.target.value = '';
    },

    async saveQuestion(e) {
        e.preventDefault();
        const btn = document.getElementById('qe-save-btn');
        btn.disabled = true;
        btn.textContent = 'กำลังบันทึก...';

        const type = document.getElementById('qe-type').value;
        let options = [];
        let correctAnswer = '';

        if (type === 'MultipleChoice') {
            options = Array.from(document.querySelectorAll('.qe-mc-opt')).map(el => el.value.trim());
            const idx = Number(document.querySelector('input[name="qe-correct-idx"]:checked')?.value || 0);
            correctAnswer = options[idx] || '';
        } else if (type === 'Matching') {
            options = document.getElementById('qe-match-opts').value.split('\n').map(s => s.trim()).filter(Boolean);
            correctAnswer = document.getElementById('qe-correct-text').value.trim();
        } else {
            correctAnswer = document.getElementById('qe-correct-text').value.trim();
        }

        const payload = {
            examId: document.getElementById('qe-examId').value,
            orderNo: Number(document.getElementById('qe-orderNo').value) || 1,
            section: document.getElementById('qe-section').value.trim(),
            type,
            content: document.getElementById('qe-content').value.trim(),
            imageUrl: document.getElementById('qe-imageUrl').value.trim(),
            score: Number(document.getElementById('qe-score').value) || 0.5,
            options,
            correctAnswer,
            explanation: document.getElementById('qe-explanation').value.trim()
        };

        try {
            if (this.state.editingId) {
                payload.id = this.state.editingId;
                await API.post('updateQuestion', payload);
                App.toast('อัปเดตข้อคำถามเรียบร้อย', 'success');
            } else {
                await API.post('createQuestion', payload);
                App.toast('เพิ่มข้อคำถามใหม่เรียบร้อย', 'success');
            }
            App.cache.invalidate('questions_');
            this.state.selectedExamId = payload.examId;
            await this.render({ examId: payload.examId });
        } catch (err) {
            App.toast('บันทึกไม่สำเร็จ: ' + err.message, 'error');
            btn.disabled = false;
            btn.textContent = 'บันทึกข้อสอบ';
        }
    },

    async deleteQuestion(id) {
        if (!confirm('ยืนยันลบข้อคำถามนี้?')) return;
        try {
            await API.post('deleteQuestion', { id });
            App.toast('ลบข้อคำถามแล้ว', 'info');
            App.cache.invalidate('questions_');
            await this.loadQuestions(true);
        } catch (err) {
            App.toast('ลบไม่สำเร็จ: ' + err.message, 'error');
        }
    }
};
