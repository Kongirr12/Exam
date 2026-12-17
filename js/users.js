/**
 * ExamGuard v2.0 — Teacher & Admin User Management (100% Real Backend)
 */
window.UsersModule = {
    state: {
        users: [],
        editingUser: null
    },

    async render() {
        App.container.innerHTML = `
            <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 animate-fade-in">
                <div class="flex items-center gap-3">
                    <button onclick="App.navigate('dashboard')" class="p-2 rounded-xl hover:bg-slate-200/70 transition-colors">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    </button>
                    <div>
                        <h1 class="text-2xl sm:text-3xl font-bold text-slate-800">จัดการบัญชีครูผู้สอน / ผู้ดูแลระบบ</h1>
                        <p class="text-slate-500 text-xs sm:text-sm">นักเรียนไม่ต้องสร้างบัญชี สามารถเข้าสอบด่วนด้วยรหัสห้องสอบได้เลย</p>
                    </div>
                </div>
                <button class="premium-btn gap-2 w-full md:w-auto" onclick="UsersModule.openModal()">+ เพิ่มบัญชีครู/แอดมิน</button>
            </div>

            <div class="glass-panel rounded-2xl overflow-hidden">
                <div id="users-loader" class="flex justify-center py-12">
                    <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
                </div>
                <!-- Mobile Cards -->
                <div id="users-cards" class="sm:hidden hidden divide-y divide-slate-100"></div>
                <!-- Desktop Table -->
                <div class="hidden sm:block overflow-x-auto" id="users-table-wrap">
                    <table class="w-full text-left text-sm text-slate-600">
                        <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-500 border-b border-slate-200">
                            <tr>
                                <th class="px-5 py-3.5">รหัสผู้ใช้</th>
                                <th class="px-5 py-3.5">ชื่อ - นามสกุล</th>
                                <th class="px-5 py-3.5">บทบาท</th>
                                <th class="px-5 py-3.5">สถานะ</th>
                                <th class="px-5 py-3.5 text-right">จัดการ</th>
                            </tr>
                        </thead>
                        <tbody id="users-tbody" class="divide-y divide-slate-100"></tbody>
                    </table>
                </div>
            </div>

            <div id="user-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-4">
                <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onclick="UsersModule.closeModal()"></div>
                <div class="bg-white w-full max-w-md rounded-2xl p-6 relative z-10 shadow-2xl animate-fade-in">
                    <h3 id="um-title" class="text-lg font-bold text-slate-800 mb-4">เพิ่มผู้ใช้งาน</h3>
                    <form onsubmit="UsersModule.saveUser(event)" class="space-y-3.5">
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 mb-1">ชื่อผู้ใช้ (ID)</label>
                            <input type="text" id="um-id" class="premium-input" placeholder="เช่น teacher01" required>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 mb-1">ชื่อ - นามสกุล</label>
                            <input type="text" id="um-name" class="premium-input" placeholder="เช่น ครูก้องนที" required>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 mb-1">อีเมล</label>
                            <input type="email" id="um-email" class="premium-input" placeholder="teacher@mhc.ac.th">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 mb-1">รหัสผ่าน <span id="um-pw-hint" class="text-slate-400 font-normal"></span></label>
                            <input type="password" id="um-password" class="premium-input" placeholder="ตั้งรหัสผ่าน">
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">บทบาท</label>
                                <select id="um-role" class="premium-input bg-white">
                                    <option value="Teacher">ครูผู้สอน (Teacher)</option>
                                    <option value="Admin">ผู้ดูแลระบบ (Admin)</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-600 mb-1">สถานะ</label>
                                <select id="um-status" class="premium-input bg-white">
                                    <option value="Active">เปิดใช้งาน (Active)</option>
                                    <option value="Disabled">ปิดใช้งาน (Disabled)</option>
                                </select>
                            </div>
                        </div>
                        <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
                            <button type="button" onclick="UsersModule.closeModal()" class="premium-btn-outline">ยกเลิก</button>
                            <button type="submit" id="um-save-btn" class="premium-btn">บันทึก</button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        await this.loadUsers();
    },

    renderUsersTable() {
        const loader = document.getElementById('users-loader');
        const wrap = document.getElementById('users-table-wrap');
        const tbody = document.getElementById('users-tbody');
        const cards = document.getElementById('users-cards');
        if (!tbody) return;
        if (loader) loader.classList.add('hidden');
        if (wrap) wrap.classList.remove('hidden');
        if (cards) {
            cards.classList.remove('hidden');
            cards.innerHTML = this.state.users.map(u => `
                <div class="p-4 bg-white space-y-2">
                    <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                            <p class="font-bold text-slate-800 text-sm truncate">${App.escapeHtml(u.name)}</p>
                            <p class="text-xs font-mono text-slate-500">ID: ${App.escapeHtml(u.id)} • ${App.escapeHtml(u.email || '-')}</p>
                        </div>
                        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${u.status === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${App.escapeHtml(u.status)}</span>
                    </div>
                    <div class="flex items-center justify-between pt-1">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${u.role === 'Admin' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}">${App.escapeHtml(u.role)}</span>
                        <div class="flex gap-2">
                            <button onclick="UsersModule.openModal('${App.escapeHtml(u.id)}')" class="text-primary-600 bg-primary-50 px-3 py-1.5 rounded-lg text-xs font-semibold">แก้ไข</button>
                            <button onclick="UsersModule.deleteUser('${App.escapeHtml(u.id)}')" class="text-rose-600 bg-rose-50 px-3 py-1.5 rounded-lg text-xs font-semibold">ลบ</button>
                        </div>
                    </div>
                </div>
            `).join('');
        }
        tbody.innerHTML = this.state.users.map(u => `
            <tr class="hover:bg-slate-50/70">
                <td class="px-5 py-3.5 font-mono font-semibold text-slate-800">${App.escapeHtml(u.id)}</td>
                <td class="px-5 py-3.5">
                    <div class="font-medium text-slate-800">${App.escapeHtml(u.name)}</div>
                    <div class="text-xs text-slate-400">${App.escapeHtml(u.email || '-')}</div>
                </td>
                <td class="px-5 py-3.5"><span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${u.role === 'Admin' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}">${App.escapeHtml(u.role)}</span></td>
                <td class="px-5 py-3.5"><span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${u.status === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${App.escapeHtml(u.status)}</span></td>
                <td class="px-5 py-3.5 text-right space-x-2">
                    <button onclick="UsersModule.openModal('${App.escapeHtml(u.id)}')" class="text-primary-600 hover:underline text-xs font-semibold">แก้ไข</button>
                    <button onclick="UsersModule.deleteUser('${App.escapeHtml(u.id)}')" class="text-rose-600 hover:underline text-xs font-semibold">ลบ</button>
                </td>
            </tr>
        `).join('');
    },

    async loadUsers(force = false) {
        const cached = !force ? App.cache.get('users', 180000) : null;
        if (cached) {
            this.state.users = cached;
            this.renderUsersTable();
        }
        try {
            this.state.users = await API.post('getUsers');
            App.cache.set('users', this.state.users);
            this.renderUsersTable();
        } catch (err) {
            if (!cached) App.toast('โหลดรายชื่อผู้ใช้ไม่สำเร็จ: ' + err.message, 'error');
        }
    },

    openModal(userId = null) {
        const u = userId ? this.state.users.find(x => String(x.id) === String(userId)) : null;
        this.state.editingUser = u;
        document.getElementById('um-title').textContent = u ? 'แก้ไขบัญชีผู้ใช้' : 'เพิ่มบัญชีครู/ผู้ดูแลระบบ';
        const idInput = document.getElementById('um-id');
        idInput.value = u ? u.id : '';
        idInput.readOnly = !!u;
        document.getElementById('um-name').value = u ? u.name : '';
        document.getElementById('um-email').value = u ? (u.email || '') : '';
        document.getElementById('um-password').value = '';
        document.getElementById('um-password').required = !u;
        document.getElementById('um-pw-hint').textContent = u ? '(เว้นว่างหากไม่เปลี่ยน)' : '(จำเป็น)';
        document.getElementById('um-role').value = u ? u.role : 'Teacher';
        document.getElementById('um-status').value = u ? u.status : 'Active';

        const modal = document.getElementById('user-modal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    },

    closeModal() {
        const modal = document.getElementById('user-modal');
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    },

    async saveUser(e) {
        e.preventDefault();
        const btn = document.getElementById('um-save-btn');
        btn.disabled = true;
        try {
            await API.post('saveUser', {
                id: document.getElementById('um-id').value.trim(),
                name: document.getElementById('um-name').value.trim(),
                email: document.getElementById('um-email').value.trim(),
                password: document.getElementById('um-password').value,
                role: document.getElementById('um-role').value,
                status: document.getElementById('um-status').value
            });
            App.toast('บันทึกข้อมูลผู้ใช้เรียบร้อย', 'success');
            App.cache.invalidate('users');
            this.closeModal();
            await this.loadUsers(true);
        } catch (err) {
            App.toast('บันทึกไม่สำเร็จ: ' + err.message, 'error');
        } finally {
            btn.disabled = false;
        }
    },

    async deleteUser(id) {
        if (!confirm(`ยืนยันการลบบัญชี "${id}" ?`)) return;
        try {
            await API.post('deleteUser', { id });
            App.toast('ลบบัญชีเรียบร้อย', 'info');
            App.cache.invalidate('users');
            await this.loadUsers(true);
        } catch (err) {
            App.toast('ลบไม่สำเร็จ: ' + err.message, 'error');
        }
    }
};
