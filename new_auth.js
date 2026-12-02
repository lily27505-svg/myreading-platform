const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 分鐘無操作自動登出

function isIdleExpired() {
    const lastActive = parseInt(window.safeStorage.getItem('lastActivityTimestamp') || '0', 10);
    return lastActive > 0 && (Date.now() - lastActive >= IDLE_TIMEOUT_MS);
}

function isLoginPagePath(pathname) {
    return pathname === '/' || pathname.endsWith('/') || pathname.endsWith('index.html') || pathname.endsWith('index.html');
}

async function ensureAnonymousFirebaseAuth() {
    if (typeof firebase === 'undefined' || typeof firebase.auth !== 'function') return;
    const auth = firebase.auth();
    if (auth.currentUser) return auth.currentUser;

    // 單例鎖：避免 firebase-init.js 與頁面同時重複呼叫 signInAnonymously()
    if (!window.__anonAuthPromise) {
        window.__anonAuthPromise = new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                reject(new Error("Auth timeout (iOS Safari 連線逾時)"));
            }, 6000);

            const unsub = auth.onAuthStateChanged(user => {
                if (user) {
                    clearTimeout(timer);
                    unsub();
                    resolve(user);
                } else {
                    unsub();
                    auth.signInAnonymously()
                        .then(cred => { clearTimeout(timer); resolve(cred.user); })
                        .catch(err => { clearTimeout(timer); reject(err); });
                }
            }, err => {
                clearTimeout(timer);
                reject(err);
            });
        }).catch(authErr => {
            window.__anonAuthPromise = null;
            console.warn("⚠️ Firebase Anonymous Auth 失敗或逾時：", authErr.code || authErr.message);
        });
    }
    return window.__anonAuthPromise;
}

function checkAuthAndRoute() {
    const currentPath = window.location.pathname;
    const savedUser = window.safeStorage.getItem('savedUsername');
    const isLoggedIn = window.safeStorage.getItem('isLoggedInSession') === 'true';
    const isTeacher = window.safeStorage.getItem('savedIsTeacher') === 'true';

    // 情況 A：未登入，踢回登入頁
    if ((!savedUser || !isLoggedIn) && (currentPath.includes('student.html') || currentPath.includes('teacher.html'))) {
        window.location.href = 'index.html';
        return false;
    }

    // 情況 A2：已登入但超過 30 分鐘未操作（如平板休眠後重整），執行閒置登出並預填帳密
    if (savedUser && isLoggedIn && (currentPath.includes('student.html') || currentPath.includes('teacher.html'))) {
        if (isIdleExpired()) {
            logout(true);
            return false;
        }
        initIdleLogoutMonitor();
    }

    // 情況 B：已登入，但在登入頁 -> 自動跳轉至專屬後台
    if (savedUser && isLoggedIn && isLoginPagePath(currentPath)) {
        if (isIdleExpired()) {
            logout(true);
            return false;
        }
        window.location.href = isTeacher ? 'teacher.html' : 'student.html';
        return false;
    }

    // 情況 C：學生試圖偷進老師頁面 -> 踢回學生頁面
    if (savedUser && isLoggedIn && currentPath.includes('teacher.html') && !isTeacher) {
        window.location.href = 'student.html';
        return false;
    }

    return true;
}

function checkLoginRole() {
    const urlParams = new URLSearchParams(window.location.search);
    const prefillUser = window.safeStorage.getItem('idlePrefillUsername', true);
    const prefillPass = window.safeStorage.getItem('idlePrefillPassword', true);
    const prefillIsTeacher = window.safeStorage.getItem('idlePrefillIsTeacher', true) === 'true';
    const hasIdlePrefill = Boolean(prefillUser && prefillPass);

    const isTeacherChannel = urlParams.get('role') === 'teacher' || (hasIdlePrefill && prefillIsTeacher);
    const studentSec = document.getElementById('student-login-section');
    const teacherSec = document.getElementById('teacher-login-section');
    const title = document.getElementById('login-title');

    if (isTeacherChannel) {
        if (studentSec) studentSec.style.display = 'none';
        if (teacherSec) teacherSec.style.display = 'block';
        if (title) title.innerHTML = '👩‍🏫 教師管理後台';
        document.body.classList.remove('student-mode');
    } else {
        if (studentSec) studentSec.style.display = 'block';
        if (teacherSec) teacherSec.style.display = 'none';
        document.body.classList.add('student-mode');
    }

    const idleBanner = document.getElementById('idle-logout-banner');
    if (hasIdlePrefill) {
        const userInput = document.getElementById(isTeacherChannel ? 'teacher-login-username' : 'login-username');
        const passInput = document.getElementById(isTeacherChannel ? 'teacher-login-password' : 'login-password');
        if (userInput) userInput.value = prefillUser;
        if (passInput) passInput.value = prefillPass;

        if (idleBanner) {
            idleBanner.innerHTML = '<i class="fa-solid fa-clock-rotate-left" style="color: #d97706; margin-right: 6px;"></i><strong>閒置自動登出提醒：</strong>您已超過 30 分鐘未操作，系統已自動登出。已為您保留先前的帳號與密碼，點擊下方「登入平台」即可一鍵重新登入並同步最新資料。';
            idleBanner.style.display = 'block';
        }
    } else if (idleBanner) {
        idleBanner.style.display = 'none';
    }
}

function resetLoginButton(btn) {
    if (btn) {
        btn.disabled = false;
        btn.innerHTML = '登入平台';
    }
}

async function login(userParam, passParam, isAutoLogin = false) {
    const loginBtn = document.getElementById('login-button');
    if (!loginBtn || loginBtn.disabled) return;

    loginBtn.disabled = true;
    loginBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 正在驗證...';

    const urlParams = new URLSearchParams(window.location.search);
    const teacherSec = document.getElementById('teacher-login-section');
    const isTeacherAttempt = urlParams.get('role') === 'teacher' || Boolean(teacherSec && teacherSec.style.display !== 'none');

    let username, password;

    if (isAutoLogin) {
        username = userParam;
        password = passParam;
    } else {
        const userInputId = isTeacherAttempt ? 'teacher-login-username' : 'login-username';
        const passInputId = isTeacherAttempt ? 'teacher-login-password' : 'login-password';

        const userInput = document.getElementById(userInputId);
        const passInput = document.getElementById(passInputId);

        if (!userInput || !passInput) {
            resetLoginButton(loginBtn);
            return;
        }

        username = userInput.value.trim();
        password = passInput.value.trim();
    }

    if (!username || !password) {
        if (!isAutoLogin && typeof handleFatalError === 'function') {
            handleFatalError("請輸入帳號與密碼。", loginBtn);
        } else {
            resetLoginButton(loginBtn);
        }
        return;
    }

try {
        await ensureAnonymousFirebaseAuth();

        const verifyFunc = window.dbVerifyUserLogin || (typeof dbVerifyUserLogin !== 'undefined' ? dbVerifyUserLogin : null);
        if (!verifyFunc) throw new Error("資料庫驗證函式遺失，請確認 student-data.js 有載入");

            const { valid, userDoc } = await Promise.race([
            verifyFunc(username, password),
            new Promise((_, reject) => setTimeout(() => reject(new Error("連線資料庫逾時，請檢查網路或重新整理再試")), 8000))
        ]);

        if (!valid || !userDoc || !userDoc.exists) {
            window.safeStorage.removeItem('savedUsername');
            window.safeStorage.removeItem('isLoggedInSession');
            window.safeStorage.removeItem('savedIsTeacher');
            window.safeStorage.removeItem('sessionIdlePass', true);
            if (!isAutoLogin && typeof handleFatalError === 'function') {
                handleFatalError('帳號或密碼錯誤！', loginBtn);
            } else {
                resetLoginButton(loginBtn);
            }
            return;
        }

        const userData = userDoc.data();
        const userRole = (userData.class || '').toUpperCase();
        const isStaff = userRole === 'TEACHER' || userRole === 'ADMIN';

        if (userData.isLocked && !isStaff) {
            window.safeStorage.removeItem('savedUsername');
            window.safeStorage.removeItem('isLoggedInSession');
            window.safeStorage.removeItem('savedIsTeacher');
            window.safeStorage.removeItem('sessionIdlePass', true);
            if (!isAutoLogin && typeof handleFatalError === 'function') {
                handleFatalError('您的帳號已被鎖定，請聯絡老師！', loginBtn);
            } else {
                resetLoginButton(loginBtn);
            }
            return;
        }

        // 依據實際資料庫身分寫入權限（密碼僅暫存於 sessionStorage 供同分頁閒置預填，不落盤 localStorage）
        window.safeStorage.setItem('savedUsername', username);
        window.safeStorage.setItem('isLoggedInSession', 'true');
        window.safeStorage.setItem('savedIsTeacher', String(isStaff));
        window.safeStorage.setItem('lastActivityTimestamp', String(Date.now()));
        window.safeStorage.setItem('sessionIdlePass', password, true);

        // 登入成功後清除閒置預填暫存
        window.safeStorage.removeItem('idlePrefillUsername', true);
        window.safeStorage.removeItem('idlePrefillPassword', true);
        window.safeStorage.removeItem('idlePrefillIsTeacher', true);

        window.location.href = isStaff ? 'teacher.html' : 'student.html';

    } catch (error) {
        console.error("登入時發生錯誤:", error);
        resetLoginButton(loginBtn);
        if (!isAutoLogin) {
            alert("網路連線不穩或初始化失敗，請重新整理網頁。");
        }
    }
}

function initIdleLogoutMonitor() {
    if (window.__idleMonitorInitialized) return;
    if (!window.safeStorage.getItem('savedUsername')) return;
    window.__idleMonitorInitialized = true;

    const initialLastActive = parseInt(window.safeStorage.getItem('lastActivityTimestamp') || '0', 10);
    if (!initialLastActive || Date.now() - initialLastActive >= IDLE_TIMEOUT_MS) {
        window.safeStorage.setItem('lastActivityTimestamp', String(Date.now()));
    }

    let lastStorageWriteMs = 0;
    const recordUserActivity = () => {
        const now = Date.now();
        if (now - lastStorageWriteMs >= 3000) {
            lastStorageWriteMs = now;
            window.safeStorage.setItem('lastActivityTimestamp', String(now));
        }
    };

    ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'].forEach(evt => {
        window.addEventListener(evt, recordUserActivity, { passive: true });
    });

    const checkIdleTimeout = () => {
        const savedUser = window.safeStorage.getItem('savedUsername');
        const isLoggedIn = window.safeStorage.getItem('isLoggedInSession') === 'true';
        if (!savedUser || !isLoggedIn) {
            clearInterval(window.__idleCheckInterval);
            window.location.href = 'index.html';
            return;
        }
        const sharedLastActive = parseInt(window.safeStorage.getItem('lastActivityTimestamp') || '0', 10);
        if (sharedLastActive > 0 && (Date.now() - sharedLastActive >= IDLE_TIMEOUT_MS)) {
            clearInterval(window.__idleCheckInterval);
            logout(true);
        }
    };

    window.__idleCheckInterval = setInterval(checkIdleTimeout, 15000);

    // 平板/電腦休眠喚醒或切換分頁回來時立即檢查實際經過時間
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            checkIdleTimeout();
        }
    });
    window.addEventListener('focus', checkIdleTimeout);
}

function logout(isIdle = false) {
    if (window.__idleCheckInterval) {
        clearInterval(window.__idleCheckInterval);
        window.__idleCheckInterval = null;
    }
    if (Array.isArray(window.studentRealtimeUnsubscribers)) {
        window.studentRealtimeUnsubscribers.forEach(unsub => unsub());
        window.studentRealtimeUnsubscribers = [];
    }
    if (Array.isArray(window.teacherRealtimeUnsubscribers)) {
        window.teacherRealtimeUnsubscribers.forEach(unsub => unsub());
        window.teacherRealtimeUnsubscribers = [];
    }

    const prevUsername = window.safeStorage.getItem('savedUsername');
    const prevPassword = window.safeStorage.getItem('sessionIdlePass', true);
    const prevIsTeacher = window.safeStorage.getItem('savedIsTeacher') === 'true';

    window.safeStorage.removeItem('savedUsername');
    window.safeStorage.removeItem('isLoggedInSession');
    window.safeStorage.removeItem('savedIsTeacher');
    window.safeStorage.removeItem('savedStudentTab');
    window.safeStorage.removeItem('savedTeacherTab');
    window.safeStorage.removeItem('lastActivityTimestamp');
    window.safeStorage.removeItem('sessionIdlePass', true);

    if (isIdle && prevUsername && prevPassword) {
        window.safeStorage.setItem('idlePrefillUsername', prevUsername, true);
        window.safeStorage.setItem('idlePrefillPassword', prevPassword, true);
        window.safeStorage.setItem('idlePrefillIsTeacher', String(prevIsTeacher), true);
        window.location.href = prevIsTeacher ? 'index.html?role=teacher' : 'index.html';
    } else {
        window.safeStorage.removeItem('idlePrefillUsername', true);
        window.safeStorage.removeItem('idlePrefillPassword', true);
        window.safeStorage.removeItem('idlePrefillIsTeacher', true);
        window.location.href = 'index.html';
    }
}
