/* ========================================================
   V3.0 應用程式核心狀態 (App Core State)
======================================================== */
let db = null; // Firebase Firestore 實例

// 全域使用者狀態
let currentUser = {
    username: null, name: null, class: null, seat: null,
    role: 'student', totalPoints: 0, currentPoints: 0
};
window.activeUpgradeBonusTarget = window.activeUpgradeBonusTarget || null;
 

// 本地快取
let articlesCache = null; 
let studentSubmissionsCache = null;
let submissionsCache = null; // 供向下兼容使用
let allUsersCache = null; 
let rewardsCache = null;    
let redemptionsCache = null; 

let quizSession = {};
let studentPageInfo = { classRecommend: 1, gradeSuggest: 1, otherExplore: 1 };
const ARTICLES_PER_PAGE = 3;

/* ========================================================
   🚀 V3.0 啟動與登入流程 (Initialization & Auth Flow)
======================================================== */
document.addEventListener('DOMContentLoaded', initializeApp);

function initializeApp() {
    try {
        const firebaseConfig = {
          apiKey: "AIzaSyCUm-Atw4mm9lMCX7GV8GxEROr2RJwxR_E",
          authDomain: "fhmss-reading-platform.firebaseapp.com",
          projectId: "fhmss-reading-platform",
          storageBucket: "fhmss-reading-platform.firebasestorage.app",
          messagingSenderId: "1001397153511",
          appId: "1:1001397153511:web:2c21aba7fcaad48be23c42"
        };

        if (!firebase.apps.length) {
            firebase.initializeApp(firebaseConfig);
        }
        
        db = firebase.firestore();
        db.enablePersistence({ synchronizeTabs: true }).catch(err => {
            console.warn("Firestore 本地持久化快取未啟用（將使用記憶體快取模式）:", err.code);
        });

        // 🛡️ V3.0 匿名登入初始化（支援 iPadOS 15.3 私密瀏覽記憶體模式）
        if (typeof firebase.auth === 'function') {
            window.ensureFirebaseAuth = function() {
                const auth = firebase.auth();
                if (auth.currentUser) {
                    return Promise.resolve(auth.currentUser);
                }
                return auth.signInAnonymously().catch(err => {
                    console.warn("Firebase 匿名登入失敗:", err.code, err.message);
                    throw err;
                });
            };
            window.ensureFirebaseAuth().catch(() => {});
        } else {
            console.warn("⚠️ 尚未引入 firebase-auth-compat.js，請檢查 HTML script 標籤！");
        }

        console.log("⚡ Firebase V8 Compat Mode 連線成功！");

// ▼▼▼ 核心修正：只在「有登入按鈕」的頁面 (index.html) 才執行自動登入與角色檢查
        const loginBtn = document.getElementById('login-button');
        if (loginBtn) {
            if (typeof checkLoginRole === 'function') checkLoginRole();

            const savedUser = window.safeStorage ? window.safeStorage.getItem('savedUsername') : null;
            const userInput = document.getElementById('login-username') || document.getElementById('teacher-login-username');
            if (savedUser && userInput && !userInput.value) {
                userInput.value = savedUser;
            }
            loginBtn.disabled = false;
            loginBtn.innerHTML = '登入平台';
        } else if (typeof initIdleLogoutMonitor === 'function') {
            initIdleLogoutMonitor();
        }
        // ▲▲▲

    } catch (error) {
        console.error("Firebase 初始化詳細錯誤:", error); 
        const loginBtn = document.getElementById('login-button');
        if (typeof handleFatalError === 'function') {
            handleFatalError("Firebase 初始化失敗！", error, loginBtn);
        }
    }
}
