    const PIRLS_LABELS = {
        retrieval: { name: '提取訊息', class: 'pirls-retrieval' },
        inference: { name: '直接推論', class: 'pirls-inference' },
        interpretation: { name: '統整解釋', class: 'pirls-interpretation' },
        evaluation: { name: '評價反思', class: 'pirls-evaluation' }
    };

    const BADGES_CONFIG = {
        reading_quantity: [
            { id: 'read_1', name: '閱讀新星', icon: '<i class="fa-solid fa-seedling badge-icon" style="color: #10b981;"></i>', desc: '完成首次閱讀測驗挑戰', check: (subs) => subs.length >= 1 },
            { id: 'read_5', name: '閱讀好手', icon: '<i class="fa-solid fa-book badge-icon" style="color: #3b82f6;"></i>', desc: '累計完成 5 篇閱讀', check: (subs) => subs.length >= 5 },
            { id: 'read_10', name: '博覽群書', icon: '<i class="fa-solid fa-layer-group badge-icon" style="color: #8b5cf6;"></i>', desc: '累計完成 10 篇閱讀', check: (subs) => subs.length >= 10 }
        ]
    };

/* ========================================================
   🌐 V3.0 系統容錯與嚴重錯誤處理機制 (防當機強固版)
======================================================== */
function handleFatalError(message, errorOrBtn, maybeBtn) {
    // 自動判斷邊個係按鈕，邊個係錯誤
    let loginBtn = null;
    let error = null;
    
    if (errorOrBtn instanceof HTMLElement) {
        loginBtn = errorOrBtn;
    } else if (maybeBtn instanceof HTMLElement) {
        loginBtn = maybeBtn;
        error = errorOrBtn;
    } else {
        error = errorOrBtn;
        loginBtn = document.getElementById('login-button');
    }

    console.error("【系統嚴重錯誤】:", message, error);
    alert(`${message}\n\n${error ? (error.message || error) : ''}`);

    if (loginBtn) {
        loginBtn.disabled = false;
        loginBtn.innerHTML = '登入平台';
    }
}
window.handleFatalError = handleFatalError;

/* ========================================================
   🛡️ V3.0 安全儲存與防 XSS 工具 (iPadOS 15.3 相容)
======================================================== */
window.safeStorage = {
    getItem: function(key, useSession) {
        try {
            var store = useSession ? window.sessionStorage : window.localStorage;
            return store ? store.getItem(key) : null;
        } catch (e) {
            return null;
        }
    },
    setItem: function(key, value, useSession) {
        try {
            var store = useSession ? window.sessionStorage : window.localStorage;
            if (store) store.setItem(key, String(value));
            return true;
        } catch (e) {
            return false;
        }
    },
    removeItem: function(key, useSession) {
        try {
            var store = useSession ? window.sessionStorage : window.localStorage;
            if (store) store.removeItem(key);
            return true;
        } catch (e) {
            return false;
        }
    }
};

window.escapeHtml = function(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

window.escapeJsStr = function(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/"/g, '\\x22')
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n')
        .replace(/</g, '\\x3C')
        .replace(/>/g, '\\x3E');
};

window.sanitizeHttpUrl = function(url) {
    if (!url || typeof url !== 'string') return '';
    var trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    return '';
};


     // 1. 取得乾淨、已過濾權限的所有現存班級陣列
  function getAllExistingClasses() {
    const s = new Set();
    // ✨ 正確：從 currentUser 物件中讀取角色
    const myRole = currentUser.role;

    (allUsersCache || []).forEach(r => { // ✨ 增加保護，防止 allUsersCache 為空
        if (r.class) {
            const upperClass = String(r.class).toUpperCase().trim(); 
            if (!upperClass) return; 
            // ✨ 權限隔離，現在使用 myRole 變數
            if (myRole !== 'admin' && (upperClass === 'TEACHER' || upperClass === 'ADMIN')) return; 
            s.add(upperClass); 
        }
    });
    return Array.from(s).sort();
}


    function getAllExistingCategories() {
        const defaults = ['文學與生活', '文化與歷史', '品德與情操', '科學與探索', '哲思與人生', '通識與社會'];
        const cats = new Set(defaults);
        Object.values(articlesCache).forEach(art => {
            if (art.category && art.category.trim()) {
                cats.add(art.category.trim());
            }
        });
        return Array.from(cats);
    }


    function getCurrentAcademicYear() {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        return month >= 9 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
    }

function getFormattedCurrentDate() {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')} ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
    }

function parseTimestampMs(dateStr) {
        if (!dateStr) return 0;
        if (typeof dateStr === 'object') {
            if (typeof dateStr.toDate === 'function') return dateStr.toDate().getTime();
            if (typeof dateStr.seconds === 'number') return dateStr.seconds * 1000;
        }
        const normalized = String(dateStr).trim().replace(/\//g, '-').replace('T', ' ');
        const match = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
        if (match) {
            const year = parseInt(match[1], 10);
            const month = parseInt(match[2], 10) - 1;
            const day = parseInt(match[3], 10);
            const hour = match[4] !== undefined ? parseInt(match[4], 10) : 0;
            const minute = match[5] !== undefined ? parseInt(match[5], 10) : 0;
            const second = match[6] !== undefined ? parseInt(match[6], 10) : 0;
            return new Date(year, month, day, hour, minute, second).getTime();
        }
        const fallback = new Date(dateStr).getTime();
        return isNaN(fallback) ? 0 : fallback;
    }

window.getCurrentAcademicYear = getCurrentAcademicYear;
window.getFormattedCurrentDate = getFormattedCurrentDate;
window.parseTimestampMs = parseTimestampMs;

    /* ========================================================
       2. 年級、班級與動態範疇輔助函式
    ======================================================== */
    function getStudentGradeFromClass(className) {
        if (!className) return '中一';
        const str = String(className).trim().toUpperCase();
        if (str.startsWith('1') || str.includes('中一') || str.includes('S1')) return '中一';
        if (str.startsWith('2') || str.includes('中二') || str.includes('S2')) return '中二';
        if (str.startsWith('3') || str.includes('中三') || str.includes('S3')) return '中三';
        if (str.startsWith('4') || str.includes('中四') || str.includes('S4')) return '中四';
        if (str.startsWith('5') || str.includes('中五') || str.includes('S5')) return '中五';
        if (str.startsWith('6') || str.includes('中六') || str.includes('S6')) return '中六';
        return '中一';
    }


    function formatTimeDisplay(seconds) {
        if (seconds === undefined || seconds === null || isNaN(seconds) || seconds === '') return '紙本作答';
        if (seconds === 0) return '0秒';
        const m = Math.floor(seconds / 60);
        const s = Math.round(seconds % 60);
        return m > 0 ? `${m}分 ${s}秒` : `${s}秒`;
    }

function getClassCode(className) {
    const match = String(className).match(/([1-6])([A-Z])/i);
    if (match) {
        const grade = match[1];
        const charCode = match[2].toUpperCase().charCodeAt(0) - 64; // A=1, B=2, C=3
        return `${grade}${charCode}`;
    }
    return null;
}

// 2. 建立文章代碼對照表 (讀取資料庫中永久綁定的 paperCode)
function getArticleCodeMap() {
    const map = {};
    Object.keys(articlesCache).forEach(key => {
        const art = articlesCache[key];
        // 只要這篇文章有永久代碼，就加入對照表
        if (art.paperCode) {
            map[art.paperCode.toString()] = { key: key, title: art.title };
        }
    });
    return map;
}

let currentFontSizeLevel = 0; // 補上全域字體縮放層級狀態

// 函數 1：改變字體大小
function changeFontSize(step) {
    // 限制最大放大與縮小級別 (可自行調整)
    const MAX_LEVEL = 4; // 最多放大 4 級
    const MIN_LEVEL = -2; // 最多縮小 2 級

    currentFontSizeLevel += step;

    if (currentFontSizeLevel > MAX_LEVEL) {
        currentFontSizeLevel = MAX_LEVEL;
    }
    if (currentFontSizeLevel < MIN_LEVEL) {
        currentFontSizeLevel = MIN_LEVEL;
    }

    applyFontSize();
}

// 函數 2：重設為預設大小
function resetFontSize() {
    currentFontSizeLevel = 0;
    applyFontSize();
}

    // 函數 3：將字體大小實際應用到目標元素上（已完美對接您的題目 DOM 結構）
    function applyFontSize() {
        const targets = [
            document.getElementById('article-body'),       // 1. 文章內文
            document.getElementById('questions-container')  // 2. 整個題目容器
        ];

        // 預設字體大小 (rem 為單位)
        const articleBaseSize = 1.05; // 文章預設 1.05rem
        const quizBaseSize = 1.05;    // 題目與選項預設 1.05rem

        // 每按一次的變化量
        const stepAmount = 0.1; // 每級變化 0.1rem

        // 計算最終字體大小
        const finalArticleSize = articleBaseSize + (currentFontSizeLevel * stepAmount);
        const finalQuizSize = quizBaseSize + (currentFontSizeLevel * stepAmount);

        const articleBody = targets[0];
        const quizContainer = targets[1];

        // 1. 縮放文章內文
        if (articleBody) {
            articleBody.style.fontSize = `${finalArticleSize}rem`;
        }

        // 2. 縮放測驗題目與選項
        if (quizContainer) {
            // 🟢 針對您的題目結構：選取題目容器中所有 .quiz-item-box 底下的題目 <p> 標籤
            const questionTexts = quizContainer.querySelectorAll('.quiz-item-box > p');
            questionTexts.forEach(p => {
                p.style.fontSize = `${finalQuizSize}rem`;
            });

            // 🟢 讓題目選項的字體也跟著變化
            const optionLabels = quizContainer.querySelectorAll('.option-label');
            optionLabels.forEach(label => {
                label.style.fontSize = `${finalQuizSize}rem`;
            });
        }
    }


// ==========================================
// 頁面初始化 (Initialization)
// ==========================================
document.addEventListener('DOMContentLoaded', function() {
    if (window.location.search.includes('role=teacher') || window.location.pathname.includes('teacher.html')) {
        document.body.classList.add('teacher-mode');
        document.body.classList.remove('student-mode');
    } else {
        document.body.classList.add('student-mode');
        document.body.classList.remove('teacher-mode');
    }
});


window.isSandboxMode = function() {
    if (!window.safeStorage) return false;
    return window.safeStorage.getItem('isTestMode', true) === 'true'
        || window.safeStorage.getItem('isDemoMode', true) === 'true';
};

window.getDemoStudentProfile = function() {
    if (!window.safeStorage) return null;
    var raw = window.safeStorage.getItem('demoStudentProfile', true);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch (e) {
        return null;
    }
};


window.isAdminTestMode = function() {
    if (!window.safeStorage) return false;
    return window.safeStorage.getItem('isAdminTestMode', true) === 'true';
};


// 修改後（於 utils.js 最底部追加）
window.getSandboxPatch = function() {
    var empty = { articles: {}, deletedArticles: [], submissions: [] };
    if (!window.safeStorage) return empty;
    var raw = window.safeStorage.getItem('sandboxPatch', true);
    if (!raw) return empty;
    try {
        var parsed = JSON.parse(raw);
        return {
            articles: (parsed && parsed.articles && typeof parsed.articles === 'object') ? parsed.articles : {},
            deletedArticles: (parsed && Array.isArray(parsed.deletedArticles)) ? parsed.deletedArticles : [],
            submissions: (parsed && Array.isArray(parsed.submissions)) ? parsed.submissions : []
        };
    } catch (e) {
        return empty;
    }
};

window.saveSandboxPatch = function(patch) {
    if (!window.safeStorage || !patch) return;
    window.safeStorage.setItem('sandboxPatch', JSON.stringify(patch), true);
};

window.clearSandboxPatch = function() {
    if (!window.safeStorage) return;
    window.safeStorage.removeItem('sandboxPatch', true);
};





