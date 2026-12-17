/**
 * ExamGuard v2.0 — Results, Item Analysis & Excel-Ready CSV Export (100% Real Data)
 */
window.ResultsModule = {
    state: {
        data: null,
        distChart: null,
        itemChart: null
    },

    async render() {
        App.container.innerHTML = `
            <div class="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4 animate-fade-in">
                <div class="flex items-center gap-3">
                    <button onclick="App.navigate('dashboard')" class="p-2 rounded-xl hover:bg-slate-200/70 transition-colors">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    </button>
                    <div>
                        <h1 class="text-2xl sm:text-3xl font-bold text-slate-800">ผลสอบและวิเคราะห์ข้อสอบ</h1>
                        <p class="text-slate-500 text-xs sm:text-sm">ดูคะแนนแยกตามห้อง วิเคราะห์ความยากง่าย และส่งออก CSV เปิดใน Excel ส่ง ปพ.5</p>
                    </div>
                </div>
                <button class="premium-btn gap-2 w-full sm:w-auto" onclick="ResultsModule.exportCSV()">
                    ⬇ ส่งออก CSV (เปิดใน Excel ภาษาไทยชัด)
                </button>
            </div>

            <!-- Filters -->
            <div class="glass-panel p-4 rounded-2xl flex flex-col sm:flex-row gap-3 mb-6">
                <select id="res-exam-select" class="premium-input bg-white flex-1" onchange="ResultsModule.loadStats()">
                    <option value="">ทุกชุดข้อสอบ</option>
                </select>
                <select id="res-room-select" class="premium-input bg-white sm:w-52" onchange="ResultsModule.loadStats()">
                    <option value="">ทุกห้องเรียน</option>
                </select>
            </div>

            <div id="results-loader" class="flex justify-center items-center py-14">
                <div class="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-600"></div>
            </div>

            <div id="results-content" class="hidden space-y-6">
                <div class="grid grid-cols-2 md:grid-cols-4 gap-4" id="stats-overview"></div>

                <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div class="glass-panel p-5 rounded-2xl">
                        <h3 class="text-base font-bold text-slate-800 mb-3">การกระจายคะแนน (%)</h3>
                        <div class="relative h-60"><canvas id="distChart"></canvas></div>
                    </div>
                    <div class="glass-panel p-5 rounded-2xl">
                        <h3 class="text-base font-bold text-slate-800 mb-3">ร้อยละผู้ตอบถูกแต่ละข้อ (Item Analysis)</h3>
                        <div class="relative h-60"><canvas id="itemChart"></canvas></div>
                    </div>
                </div>

                <div class="glass-panel p-4 sm:p-5 rounded-2xl">
                    <h3 class="text-base font-bold text-slate-800 mb-4">ตารางคะแนนรายบุคคล (เรียงตามห้องและเลขที่)</h3>
                    <!-- Mobile Card List -->
                    <div id="student-results-cards" class="md:hidden space-y-3"></div>
                    <!-- Desktop Table -->
                    <div class="hidden md:block overflow-x-auto">
                        <table class="w-full text-left text-xs sm:text-sm text-slate-600">
                            <thead class="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                                <tr>
                                    <th class="px-3 py-3">ห้อง</th>
                                    <th class="px-3 py-3">เลขที่</th>
                                    <th class="px-3 py-3">ชื่อ - นามสกุล</th>
                                    <th class="px-3 py-3 text-center">ปรนัย/อัตโนมัติ</th>
                                    <th class="px-3 py-3 text-center">อัตนัย</th>
                                    <th class="px-3 py-3 text-center">รวมคะแนน</th>
                                    <th class="px-3 py-3 text-center">สลับแท็บ</th>
                                    <th class="px-3 py-3 text-center">สถานะ</th>
                                    <th class="px-3 py-3 text-right">รายละเอียด</th>
                                </tr>
                            </thead>
                            <tbody id="student-results-list" class="divide-y divide-slate-100"></tbody>
                        </table>
                    </div>
                </div>
            </div>

            <!-- Modal ดูคำตอบรายบุคคล -->
            <div id="sub-detail-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-4">
                <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onclick="ResultsModule.closeDetailModal()"></div>
                <div class="bg-white w-full max-w-3xl rounded-2xl p-6 relative z-10 shadow-2xl max-h-[88vh] overflow-y-auto" id="sub-detail-body"></div>
            </div>
        `;

        await this.loadStats(true);
    },

    async loadStats(initDropdowns = false) {
        const loader = document.getElementById('results-loader');
        const content = document.getElementById('results-content');
        loader.classList.remove('hidden');
        content.classList.add('hidden');

        try {
            const examSel = document.getElementById('res-exam-select');
            const roomSel = document.getElementById('res-room-select');
            const examId = examSel ? examSel.value : '';
            const gradeRoom = roomSel ? roomSel.value : '';

            const res = await API.post('getExamResults', { examId, gradeRoom });
            this.state.data = res;

            if (initDropdowns && examSel) {
                examSel.innerHTML = `<option value="">ทุกชุดข้อสอบ</option>` +
                    (res.exams || []).map(e => `<option value="${e.id}">${App.escapeHtml(e.examCode)} — ${App.escapeHtml(e.name)}</option>`).join('');
            }
            if (roomSel) {
                const prev = roomSel.value;
                roomSel.innerHTML = `<option value="">ทุกห้องเรียน</option>` +
                    (res.rooms || []).map(r => `<option value="${App.escapeHtml(r)}" ${r === prev ? 'selected' : ''}>${App.escapeHtml(r)}</option>`).join('');
            }

            loader.classList.add('hidden');
            content.classList.remove('hidden');
            this.renderOverview();
            this.renderCharts();
            this.renderTable();
        } catch (err) {
            loader.innerHTML = `<p class="text-rose-600">โหลดผลสอบไม่สำเร็จ: ${App.escapeHtml(err.message)}</p>`;
        }
    },

    renderOverview() {
        const o = this.state.data.overview;
        document.getElementById('stats-overview').innerHTML = `
            <div class="glass-panel p-4 rounded-2xl">
                <p class="text-xs text-slate-500">จำนวนผู้ส่งข้อสอบ</p>
                <p class="text-2xl font-bold text-slate-800 mt-1">${o.totalStudents} <span class="text-xs font-normal text-slate-400">คน</span></p>
            </div>
            <div class="glass-panel p-4 rounded-2xl">
                <p class="text-xs text-slate-500">คะแนนเฉลี่ย</p>
                <p class="text-2xl font-bold text-primary-600 mt-1">${o.avgScore} <span class="text-xs font-normal text-slate-400">(${o.avgPct}%)</span></p>
            </div>
            <div class="glass-panel p-4 rounded-2xl">
                <p class="text-xs text-slate-500">สูงสุด / ต่ำสุด</p>
                <p class="text-2xl font-bold text-emerald-600 mt-1">${o.maxPct}% <span class="text-sm text-rose-500">/ ${o.minPct}%</span></p>
            </div>
            <div class="glass-panel p-4 rounded-2xl">
                <p class="text-xs text-slate-500">อัตราการสอบผ่าน</p>
                <p class="text-2xl font-bold text-indigo-600 mt-1">${o.passRate}%</p>
            </div>
        `;
    },

    renderCharts() {
        if (typeof Chart === 'undefined') return;
        if (this.state.distChart) this.state.distChart.destroy();
        if (this.state.itemChart) this.state.itemChart.destroy();

        const ctxDist = document.getElementById('distChart').getContext('2d');
        this.state.distChart = new Chart(ctxDist, {
            type: 'bar',
            data: {
                labels: ['<50%', '50-59%', '60-69%', '70-79%', '80-100%'],
                datasets: [{
                    label: 'จำนวนนักเรียน (คน)',
                    data: this.state.data.distribution,
                    backgroundColor: ['#f43f5e', '#f59e0b', '#eab308', '#3b82f6', '#10b981'],
                    borderRadius: 6
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        });

        const items = this.state.data.itemAnalysis || [];
        const ctxItem = document.getElementById('itemChart').getContext('2d');
        this.state.itemChart = new Chart(ctxItem, {
            type: 'line',
            data: {
                labels: items.map(x => x.label),
                datasets: [{
                    label: '% ตอบถูก',
                    data: items.map(x => x.correctRate),
                    borderColor: '#2563eb',
                    backgroundColor: 'rgba(37, 99, 235, 0.1)',
                    fill: true,
                    tension: 0.25
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: { y: { min: 0, max: 100 } }
            }
        });
    },

    renderTable() {
        const tbody = document.getElementById('student-results-list');
        const cards = document.getElementById('student-results-cards');
        const list = this.state.data.students || [];
        if (list.length === 0) {
            if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="py-10 text-center text-slate-400">ยังไม่มีข้อมูลการส่งข้อสอบในเงื่อนไขที่เลือก</td></tr>`;
            if (cards) cards.innerHTML = `<div class="py-8 text-center text-slate-400 text-sm">ยังไม่มีข้อมูลการส่งข้อสอบในเงื่อนไขที่เลือก</div>`;
            return;
        }

        const badgeOf = (s) => s.gradingStatus === 'Pending'
            ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">รอตรวจอัตนัย</span>`
            : (s.passed
                ? `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">ผ่าน</span>`
                : `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700">ไม่ผ่าน</span>`);

        if (cards) {
            cards.innerHTML = list.map(s => `
                <div class="bg-white rounded-xl border border-slate-200/90 p-3.5 shadow-xs space-y-2.5">
                    <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                            <p class="font-bold text-slate-800 text-sm truncate">${App.escapeHtml(s.studentName)}</p>
                            <p class="text-xs text-slate-500">${App.escapeHtml(s.gradeRoom)} • เลขที่ ${App.escapeHtml(s.seatNo)}</p>
                        </div>
                        ${badgeOf(s)}
                    </div>
                    <div class="grid grid-cols-3 gap-2 bg-slate-50 rounded-lg p-2 text-center text-xs">
                        <div><span class="text-slate-400 block text-[11px]">ปรนัย</span><strong class="text-slate-700">${s.autoScore}</strong></div>
                        <div><span class="text-slate-400 block text-[11px]">อัตนัย</span><strong class="text-slate-700">${s.manualScore}</strong></div>
                        <div><span class="text-slate-400 block text-[11px]">รวม</span><strong class="text-primary-700">${s.totalScore}/${s.maxScore}</strong></div>
                    </div>
                    <div class="flex items-center justify-between pt-1 text-xs">
                        <span class="px-2 py-0.5 rounded-full font-bold ${s.cheatCount > 0 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'}">สลับแท็บ: ${s.cheatCount}</span>
                        <button onclick="ResultsModule.viewDetail('${s.id}')" class="text-primary-600 font-bold px-3 py-1.5 rounded-lg bg-primary-50">ดูคำตอบ →</button>
                    </div>
                </div>
            `).join('');
        }

        if (tbody) {
            tbody.innerHTML = list.map(s => `
                <tr class="hover:bg-slate-50/70">
                    <td class="px-3 py-3 font-semibold text-slate-700">${App.escapeHtml(s.gradeRoom)}</td>
                    <td class="px-3 py-3">${App.escapeHtml(s.seatNo)}</td>
                    <td class="px-3 py-3 font-medium text-slate-800">${App.escapeHtml(s.studentName)}</td>
                    <td class="px-3 py-3 text-center">${s.autoScore}</td>
                    <td class="px-3 py-3 text-center">${s.manualScore}</td>
                    <td class="px-3 py-3 text-center font-bold text-primary-700">${s.totalScore}/${s.maxScore} <span class="text-[11px] font-normal text-slate-400">(${s.percentage}%)</span></td>
                    <td class="px-3 py-3 text-center">
                        <span class="px-2 py-0.5 rounded-full text-xs font-bold ${s.cheatCount > 0 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'}">${s.cheatCount}</span>
                    </td>
                    <td class="px-3 py-3 text-center">${badgeOf(s)}</td>
                    <td class="px-3 py-3 text-right">
                        <button onclick="ResultsModule.viewDetail('${s.id}')" class="text-primary-600 hover:underline font-semibold text-xs">ดูคำตอบ</button>
                    </td>
                </tr>
            `).join('');
        }
    },

    async viewDetail(subId) {
        const modal = document.getElementById('sub-detail-modal');
        const body = document.getElementById('sub-detail-body');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        body.innerHTML = `<div class="py-12 text-center"><div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto"></div></div>`;

        try {
            const data = await API.post('getSubmissionDetail', { id: subId });
            const sub = data.submission;
            const details = data.details || [];
            const logs = data.cheatLogs || [];

            body.innerHTML = `
                <div class="flex justify-between items-start mb-4 pb-3 border-b border-slate-100">
                    <div>
                        <h3 class="text-lg font-bold text-slate-800">${App.escapeHtml(sub.studentName)} (${App.escapeHtml(sub.gradeRoom)} เลขที่ ${App.escapeHtml(sub.seatNo)})</h3>
                        <p class="text-xs text-slate-500">${App.escapeHtml(sub.examName)} • รวม ${sub.totalScore}/${sub.maxScore} คะแนน (${sub.percentage}%)</p>
                    </div>
                    <button onclick="ResultsModule.closeDetailModal()" class="text-slate-400 hover:text-slate-700 font-bold px-2">✕</button>
                </div>

                ${logs.length > 0 ? `
                    <div class="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                        <p class="font-bold mb-1">ประวัติแจ้งเตือนสลับแท็บ (${logs.length} ครั้ง):</p>
                        ${logs.map(l => `<div>• [${App.escapeHtml(l.time)}] ${App.escapeHtml(l.reason)}</div>`).join('')}
                    </div>
                ` : ''}

                <div class="space-y-3">
                    ${details.map(d => {
                        const badge = d.isCorrect === true
                            ? '<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold">ถูก +' + d.earned + '</span>'
                            : (d.isCorrect === false
                                ? '<span class="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">ผิด (0)</span>'
                                : '<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">รอตรวจ</span>');
                        return `
                            <div class="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 text-xs sm:text-sm">
                                <div class="flex justify-between items-center mb-1">
                                    <span class="font-bold text-slate-700">ข้อ ${d.orderNo} (${App.escapeHtml(d.type)})</span>
                                    ${badge}
                                </div>
                                <p class="text-slate-600 mb-2 whitespace-pre-line">${App.escapeHtml(d.content)}</p>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                    <div class="p-2 rounded-lg bg-white border border-slate-200"><strong>คำตอบนักเรียน:</strong> ${App.escapeHtml(d.studentAnswer || '(ไม่ได้ตอบ)')}</div>
                                    <div class="p-2 rounded-lg bg-emerald-50 border border-emerald-100"><strong>เฉลย:</strong> ${App.escapeHtml(d.correctAnswer || '-')}</div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        } catch (err) {
            body.innerHTML = `<p class="text-rose-600 text-center py-6">โหลดรายละเอียดไม่สำเร็จ: ${App.escapeHtml(err.message)}</p>`;
        }
    },

    closeDetailModal() {
        const modal = document.getElementById('sub-detail-modal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    },

    exportCSV() {
        const list = this.state.data?.students || [];
        if (list.length === 0) {
            App.toast('ยังไม่มีข้อมูลสำหรับส่งออก CSV', 'warning');
            return;
        }
        const headers = ['ชุดข้อสอบ', 'ห้อง', 'เลขที่', 'ชื่อ-นามสกุล', 'คะแนนอัตโนมัติ', 'คะแนนอัตนัย', 'รวมคะแนน', 'คะแนนเต็ม', 'ร้อยละ', 'ผลสอบ', 'สลับแท็บ(ครั้ง)', 'สถานะการตรวจ', 'เวลาส่ง'];
        const csvCell = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
        const rows = list.map(s => [
            s.examName, s.gradeRoom, s.seatNo, s.studentName,
            s.autoScore, s.manualScore, s.totalScore, s.maxScore,
            s.percentage, s.passed ? 'ผ่าน' : 'ไม่ผ่าน',
            s.cheatCount, s.gradingStatus === 'Pending' ? 'รอตรวจอัตนัย' : 'ตรวจครบแล้ว',
            s.submittedAt
        ].map(csvCell).join(','));

        // ใส่ UTF-8 BOM (\uFEFF) เพื่อให้ Microsoft Excel เปิดภาษาไทยไม่เพี้ยน
        const csvContent = '\uFEFF' + headers.map(csvCell).join(',') + '\n' + rows.join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ผลสอบ_ExamGuard_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        App.toast('ดาวน์โหลดไฟล์ CSV เรียบร้อยแล้ว', 'success');
    }
};
