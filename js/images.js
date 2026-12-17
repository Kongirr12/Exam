/**
 * ExamGuard v2.0 — Image Library Module (Real Google Drive Upload + Copy URL)
 */
window.ImagesModule = {
    state: {
        images: []
    },

    async render() {
        App.container.innerHTML = `
            <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 animate-fade-in">
                <div class="flex items-center gap-3">
                    <button onclick="App.navigate('dashboard')" class="p-2 rounded-xl hover:bg-slate-200/70 transition-colors">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    </button>
                    <div>
                        <h1 class="text-2xl sm:text-3xl font-bold text-slate-800">คลังรูปภาพประกอบข้อสอบ</h1>
                        <p class="text-slate-500 text-xs sm:text-sm">อัปโหลดรูปภาพขึ้น Google Drive และคัดลอก URL ไปใส่ในข้อสอบได้ทันที</p>
                    </div>
                </div>
                <label class="premium-btn gap-2 cursor-pointer">
                    ⬆ อัปโหลดรูปภาพใหม่
                    <input type="file" id="img-upload-input" class="hidden" accept="image/*" onchange="ImagesModule.handleUpload(event)">
                </label>
            </div>

            <div id="images-loader" class="flex justify-center py-12">
                <div class="animate-spin rounded-full h-9 w-9 border-b-2 border-primary-600"></div>
            </div>

            <div id="images-grid" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 hidden"></div>
        `;

        await this.loadImages();
    },

    renderImagesGrid() {
        const loader = document.getElementById('images-loader');
        const grid = document.getElementById('images-grid');
        if (!grid) return;
        if (loader) loader.classList.add('hidden');
        grid.classList.remove('hidden');

        if (this.state.images.length === 0) {
            grid.innerHTML = `<div class="col-span-full glass-panel rounded-2xl p-12 text-center text-slate-400">ยังไม่มีรูปภาพในคลัง</div>`;
            return;
        }

        grid.innerHTML = this.state.images.map(img => `
            <div class="glass-panel rounded-2xl overflow-hidden flex flex-col hover-lift">
                <div class="h-36 bg-white flex items-center justify-center p-2 border-b border-slate-100">
                    <img src="${App.escapeHtml(img.url)}" loading="lazy" alt="${App.escapeHtml(img.name)}" onclick="openImageLightbox('${App.escapeHtml(img.url)}')" class="max-h-full max-w-full object-contain cursor-zoom-in">
                </div>
                <div class="p-3 flex flex-col gap-2">
                    <p class="text-xs font-semibold text-slate-700 truncate" title="${App.escapeHtml(img.name)}">${App.escapeHtml(img.name)}</p>
                    <div class="flex gap-1.5">
                        <button onclick="ImagesModule.copyURL('${App.escapeHtml(img.url)}')" class="flex-1 text-[11px] font-semibold py-1.5 rounded-lg bg-primary-50 text-primary-700 hover:bg-primary-100">คัดลอก URL</button>
                        <button onclick="ImagesModule.deleteImage('${img.id}')" class="text-[11px] font-semibold px-2 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50">ลบ</button>
                    </div>
                </div>
            </div>
        `).join('');
    },

    async loadImages(force = false) {
        const cached = !force ? App.cache.get('images', 180000) : null;
        if (cached) {
            this.state.images = cached;
            this.renderImagesGrid();
        }
        try {
            this.state.images = await API.post('getImages');
            App.cache.set('images', this.state.images);
            this.renderImagesGrid();
        } catch (err) {
            if (!cached) App.toast('โหลดคลังรูปภาพไม่สำเร็จ: ' + err.message, 'error');
        }
    },

    handleUpload(e) {
        const file = e.target.files[0];
        if (!file) return;
        App.toast(`กำลังอัปโหลด ${file.name} ขึ้น Google Drive...`, 'info');
        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                await API.post('uploadImage', { base64Data: ev.target.result, name: file.name });
                App.toast('อัปโหลดรูปภาพเรียบร้อยแล้ว', 'success');
                App.cache.invalidate('images');
                await this.loadImages(true);
            } catch (err) {
                App.toast('อัปโหลดไม่สำเร็จ: ' + err.message, 'error');
            }
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    },

    copyURL(url) {
        navigator.clipboard.writeText(url).then(() => {
            App.toast('คัดลอก URL รูปภาพเรียบร้อย', 'success');
        }).catch(() => prompt('URL รูปภาพ:', url));
    },

    async deleteImage(id) {
        if (!confirm('ยืนยันลบรายการรูปภาพนี้จากคลัง?')) return;
        try {
            await API.post('deleteImage', { id });
            App.toast('ลบรายการรูปภาพแล้ว', 'info');
            App.cache.invalidate('images');
            await this.loadImages(true);
        } catch (err) {
            App.toast('ลบไม่สำเร็จ: ' + err.message, 'error');
        }
    }
};
