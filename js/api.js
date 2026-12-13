/**
 * ExamGuard v2.0 — API Wrapper for Google Apps Script Web App Backend
 * - ส่ง POST แบบ text/plain เพื่อเลี่ยง CORS preflight ตามมาตรฐาน GAS External Frontend
 * - แนบ Session Token อัตโนมัติสำหรับทุกคำสั่งฝั่งครู/ผู้ดูแลระบบ
 * - มี Auto-Retry 1 ครั้งหากเจอปัญหาเน็ตสะดุดชั่วคราว
 */
const API = {
    DEFAULT_URL: 'https://script.google.com/macros/s/AKfycbwv-nPp64s0C5B4CMLoaCy4Nt0cYp6068T-yXtKeE_xlPn-6feM82NXQ8wXXRxLuO-eAQ/exec',

    getBaseUrl() {
        return localStorage.getItem('examguard_api_url') || this.DEFAULT_URL;
    },

    setBaseUrl(url) {
        if (url && url.trim()) {
            localStorage.setItem('examguard_api_url', url.trim());
        } else {
            localStorage.removeItem('examguard_api_url');
        }
    },

    getToken() {
        return localStorage.getItem('examguard_token') || '';
    },

    setToken(token) {
        if (token) localStorage.setItem('examguard_token', token);
        else localStorage.removeItem('examguard_token');
    },

    async post(action, payload = {}, opts = {}) {
        const retries = opts.retries !== undefined ? opts.retries : 2;
        const url = this.getBaseUrl();
        const bodyObj = Object.assign({ action: action }, payload);

        const token = this.getToken();
        if (token && !bodyObj.token) {
            bodyObj.token = token;
        }

        let lastErr = null;
        for (let attempt = 0; attempt <= retries; attempt++) {
            const t0 = Date.now();
            try {
                console.log('→ API', action, attempt > 0 ? `(retry ${attempt})` : '');
                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'text/plain;charset=utf-8'
                    },
                    body: JSON.stringify(bodyObj),
                    redirect: 'follow',
                    mode: 'cors'
                });

                if (!response.ok) {
                    throw new Error('เซิร์ฟเวอร์ตอบกลับผิดพลาด (HTTP ' + response.status + ')');
                }

                const rawText = await response.text();
                if (!rawText || rawText.trim().startsWith('<')) {
                    throw new Error(
                        'ไม่สามารถเชื่อมต่อ API ได้ (Apps Script ส่งหน้า HTML กลับมาแทน JSON) — ' +
                        'กรุณาตรวจสอบการ Deploy ว่าตั้งค่าเป็น Execute as: Me และ Who has access: Anyone'
                    );
                }

                const data = JSON.parse(rawText);
                console.log('← API', action, (Date.now() - t0) + 'ms', data.status);

                if (data.status !== 'success') {
                    const errMsg = data.message || 'เกิดข้อผิดพลาดในการประมวลผล';
                    if (errMsg.indexOf('เซสชันหมดอายุ') >= 0 && window.App && App.state.currentUser) {
                        App.logout(true);
                    }
                    const serverErr = new Error(errMsg);
                    // ถ้าเป็น LockService busy (เด็กส่งพร้อมกันทั้งห้อง) อนุญาตให้ Auto-Retry ได้!
                    const isLockBusy = errMsg.indexOf('กำลังบันทึกข้อมูลพร้อมกัน') >= 0;
                    serverErr.isBusinessError = !isLockBusy;
                    throw serverErr;
                }

                return data.data;
            } catch (error) {
                lastErr = error;
                if (error.isBusinessError || attempt >= retries) {
                    console.error(`✗ API [${action}]:`, error);
                    throw error;
                }
                // สุ่มหน่วงเวลา (Jitter) กันนักเรียน 40 คนยิงซ้ำชนกันพร้อมกันอีกรอบ
                const jitter = Math.floor(Math.random() * 900);
                await new Promise(r => setTimeout(r, 900 * (attempt + 1) + jitter));
            }
        }
        throw lastErr;
    }
};
