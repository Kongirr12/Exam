/**
 * ExamGuard v2.0 — Smart & Fair Anti-Cheat Engine
 * - ถอด Event Listeners ได้สะอาด 100% เมื่อส่งข้อสอบ (แก้ memory leak จากเวอร์ชันเดิม)
 * - ใช้ Cooldown 2 วินาที เพื่อไม่ให้นับ blur + visibilitychange ซ้ำเป็น 2 ครั้งในเหตุการณ์เดียว
 * - รองรับทั้งคอมพิวเตอร์ห้องปฏิบัติการและมือถือ/แท็บเล็ต (ไม่บังคับ Fullscreen บน iOS/Mobile)
 * - แสดงลายน้ำชื่อ-ห้อง-เลขที่จางๆ ทั่วหน้าจอ และแจ้งครูผ่าน callback ทันทีเมื่อพบการสลับแท็บ
 */
window.AntiCheat = {
    cheatCount: 0,
    maxQuota: 3,
    isActive: false,
    cheatLogs: [],
    onViolationCallback: null,
    onForceSubmitCallback: null,
    _lastStrikeAt: 0,
    _blurTimer: null,
    _handlers: null,
    _isMobile: false,

    init(config = {}) {
        this.unbindEvents(); // เคลียร์ของเดิมก่อนเสมอ

        this.maxQuota = Number(config.maxQuota) || 3;
        this.cheatCount = Number(config.initialCount) || 0;
        this.cheatLogs = Array.isArray(config.initialLogs) ? config.initialLogs.slice() : [];
        this.onViolationCallback = typeof config.onViolation === 'function' ? config.onViolation : null;
        this.onForceSubmitCallback = typeof config.onForceSubmit === 'function' ? config.onForceSubmit : null;
        this._isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
        this._lastStrikeAt = 0;
        this.isActive = true;

        this.bindEvents();
        this.addWatermark(config.watermarkText || '');

        // ขอเต็มจอเฉพาะคอมพิวเตอร์เดสก์ท็อปเท่านั้น (ไม่รบกวนผู้ใช้ iPad/มือถือ)
        if (!this._isMobile) {
            this.requestFullscreen();
        }
    },

    bindEvents() {
        const self = this;
        this._handlers = {
            visibilitychange: function() {
                if (!self.isActive) return;
                if (document.hidden) {
                    self.triggerCheat('สลับแท็บหรือย่อหน้าต่างเบราว์เซอร์');
                }
            },
            blur: function() {
                if (!self.isActive) return;
                // ข้ามกรณีเด็กกำลังเปิด Dropdown (<select>) ในข้อจับคู่บนมือถือ/แท็บเล็ต
                const activeTag = document.activeElement ? document.activeElement.tagName : '';
                if (activeTag === 'SELECT') return;
                // หน่วง 1.5 วินาที กันเด้งเตือนผิดพลาดจากป๊อปอัปแจ้งเตือนของระบบปฏิบัติการ
                clearTimeout(self._blurTimer);
                self._blurTimer = setTimeout(function() {
                    const tagNow = document.activeElement ? document.activeElement.tagName : '';
                    if (self.isActive && !document.hasFocus() && tagNow !== 'SELECT') {
                        self.triggerCheat('ออกนอกหน้าต่างข้อสอบ (Window Lost Focus)');
                    }
                }, 1500);
            },
            focus: function() {
                clearTimeout(self._blurTimer);
            },
            contextmenu: function(e) {
                if (self.isActive) e.preventDefault();
            },
            copy: function(e) {
                if (self.isActive) e.preventDefault();
            },
            paste: function(e) {
                // อนุญาตเฉพาะในช่องอัตนัย? กันก๊อปวางจากข้างนอกทั้งหมดเพื่อความยุติธรรม
                if (self.isActive) e.preventDefault();
            },
            cut: function(e) {
                if (self.isActive) e.preventDefault();
            },
            keydown: function(e) {
                if (!self.isActive) return;
                const key = (e.key || '').toLowerCase();
                if (e.key === 'F12' || e.keyCode === 123) {
                    e.preventDefault();
                    self.triggerCheat('พยายามเปิดเครื่องมือนักพัฒนา (F12)');
                    return;
                }
                if ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) {
                    e.preventDefault();
                    self.triggerCheat('พยายามเปิด Inspect / DevTools');
                    return;
                }
                if ((e.ctrlKey || e.metaKey) && (key === 'c' || key === 'v' || key === 'p' || key === 'u')) {
                    e.preventDefault();
                    if (window.App && App.toast) {
                        App.toast('ไม่อนุญาตให้ใช้ปุ่มลัดคัดลอก/วาง/พิมพ์ระหว่างทำข้อสอบ', 'warning');
                    }
                }
            },
            fullscreenchange: function() {
                if (!self.isActive || self._isMobile) return;
                if (!document.fullscreenElement) {
                    self.showFullscreenPrompt();
                }
            }
        };

        document.addEventListener('visibilitychange', this._handlers.visibilitychange);
        window.addEventListener('blur', this._handlers.blur);
        window.addEventListener('focus', this._handlers.focus);
        document.addEventListener('contextmenu', this._handlers.contextmenu);
        document.addEventListener('copy', this._handlers.copy);
        document.addEventListener('paste', this._handlers.paste);
        document.addEventListener('cut', this._handlers.cut);
        document.addEventListener('keydown', this._handlers.keydown);
        document.addEventListener('fullscreenchange', this._handlers.fullscreenchange);
    },

    unbindEvents() {
        this.isActive = false;
        clearTimeout(this._blurTimer);
        if (this._handlers) {
            document.removeEventListener('visibilitychange', this._handlers.visibilitychange);
            window.removeEventListener('blur', this._handlers.blur);
            window.removeEventListener('focus', this._handlers.focus);
            document.removeEventListener('contextmenu', this._handlers.contextmenu);
            document.removeEventListener('copy', this._handlers.copy);
            document.removeEventListener('paste', this._handlers.paste);
            document.removeEventListener('cut', this._handlers.cut);
            document.removeEventListener('keydown', this._handlers.keydown);
            document.removeEventListener('fullscreenchange', this._handlers.fullscreenchange);
            this._handlers = null;
        }
        this.removeWatermark();
        this.removeOverlays();
        if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
        }
    },

    triggerCheat(reason) {
        if (!this.isActive) return;

        // Cooldown 2.5 วินาที ป้องกันการนับซ้ำจากเหตุการณ์เดียวกัน
        const now = Date.now();
        if (now - this._lastStrikeAt < 2500) return;
        this._lastStrikeAt = now;

        this.cheatCount++;
        const timeLabel = new Date().toLocaleTimeString('th-TH', { hour12: false });
        this.cheatLogs.push({ time: timeLabel, reason: reason });

        if (this.onViolationCallback) {
            this.onViolationCallback(this.cheatCount, this.cheatLogs.slice());
        }

        if (this.cheatCount >= this.maxQuota) {
            this.isActive = false;
            this.removeOverlays();
            if (this.onForceSubmitCallback) {
                this.onForceSubmitCallback('ฝ่าฝืนกติกาครบ ' + this.maxQuota + ' ครั้ง (' + reason + ')');
            }
            return;
        }

        this.showWarningOverlay(reason, this.cheatCount);
    },

    requestFullscreen() {
        const elem = document.documentElement;
        if (elem.requestFullscreen) {
            elem.requestFullscreen().catch(() => {});
        }
    },

    addWatermark(text) {
        this.removeWatermark();
        if (!text) return;
        const wrap = document.createElement('div');
        wrap.id = 'exam-watermark';
        wrap.style.cssText = [
            'position:fixed', 'inset:0', 'z-index:9990', 'pointer-events:none',
            'overflow:hidden', 'opacity:0.045', 'display:grid',
            'grid-template-columns:repeat(3,1fr)', 'gap:90px',
            'align-items:center', 'justify-items:center', 'padding:40px'
        ].join(';');

        for (let i = 0; i < 9; i++) {
            const span = document.createElement('div');
            span.textContent = text;
            span.style.cssText = 'font-size:18px;font-weight:700;color:#0f172a;transform:rotate(-25deg);white-space:nowrap;';
            wrap.appendChild(span);
        }
        document.body.appendChild(wrap);
    },

    removeWatermark() {
        const el = document.getElementById('exam-watermark');
        if (el) el.remove();
    },

    removeOverlays() {
        document.querySelectorAll('.anticheat-overlay').forEach(el => el.remove());
    },

    showFullscreenPrompt() {
        if (document.getElementById('ac-fs-banner')) return;
        const bar = document.createElement('div');
        bar.id = 'ac-fs-banner';
        bar.className = 'anticheat-overlay fixed bottom-4 left-1/2 -translate-x-1/2 z-[9995] bg-amber-600 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-4 text-sm';
        bar.innerHTML = `
            <span>แนะนำให้ทำข้อสอบในโหมดเต็มหน้าจอเพื่อความต่อเนื่อง</span>
            <button class="bg-white text-amber-700 font-bold px-3.5 py-1.5 rounded-xl hover:bg-amber-50" onclick="AntiCheat.requestFullscreen(); this.parentElement.remove();">กลับสู่เต็มจอ</button>
            <button class="text-white/80 hover:text-white text-xs" onclick="this.parentElement.remove()">ปิด</button>
        `;
        document.body.appendChild(bar);
    },

    showWarningOverlay(reason, count) {
        this.removeOverlays();
        const remain = Math.max(0, this.maxQuota - count);
        const overlay = document.createElement('div');
        overlay.className = 'anticheat-overlay fixed inset-0 z-[10000] bg-rose-700/95 backdrop-blur-md flex flex-col items-center justify-center text-white text-center p-6';
        overlay.innerHTML = `
            <div class="w-20 h-20 rounded-full bg-white/15 flex items-center justify-center mb-5">
                <svg class="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
            </div>
            <h1 class="text-3xl sm:text-4xl font-bold mb-2">แจ้งเตือนระบบคุมสอบ!</h1>
            <p class="text-base sm:text-lg text-rose-100 max-w-md mb-5">ตรวจพบพฤติกรรม: <strong class="text-white">${reason}</strong></p>
            <div class="bg-black/25 px-6 py-4 rounded-2xl mb-7 max-w-md w-full border border-white/15">
                <p class="text-xl font-bold">เตือนครั้งที่ ${count} / ${this.maxQuota}</p>
                <p class="text-sm text-rose-100 mt-1">ระบบได้บันทึกประวัติและแจ้งครูผู้คุมสอบแล้ว เหลือโอกาสอีก ${remain} ครั้งก่อนระบบจะส่งข้อสอบอัตโนมัติ</p>
            </div>
            <button class="bg-white text-rose-700 px-8 py-3 rounded-xl font-bold shadow-lg hover:bg-rose-50 transition-colors" onclick="this.parentElement.remove(); if(!AntiCheat._isMobile) AntiCheat.requestFullscreen();">
                รับทราบ กลับไปทำข้อสอบต่อ
            </button>
        `;
        document.body.appendChild(overlay);
    }
};
