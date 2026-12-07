/* ========================================================
   [共用與頂部過濾] (Global Filters & Common Functions)
======================================================== */
// --- 狀態變數 ---
let globalStartDate = '';
let globalEndDate = '';
let currentAnalyticsSubView = 'by-article'; 
let articleDateSortDirection = 'desc';
let teacherArticlePage = 1;
const TEACHER_ARTICLES_PER_PAGE = 10;
let editingArticleKey = null;
let editingRewardId = null;
let editingUsername = null;
window.activeUpgradeBonusTarget = window.activeUpgradeBonusTarget || null;


function escapeCoreHtml(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// --- UI 函數 ---
let realtimeSubmissionsCache = [];
let historicalSubmissionsCache = [];
let hasLoadedHistoricalSubmissions = false;

function mergeSubmissionsCaches() {
    const mergedMap = new Map();
    historicalSubmissionsCache.forEach(s => { if (s && s.id) mergedMap.set(s.id, s); });
    realtimeSubmissionsCache.forEach(s => { if (s && s.id) mergedMap.set(s.id, s); });
    if (typeof window.isAdminTestMode === 'function' && window.isAdminTestMode() && typeof window.getSandboxPatch === 'function') {
        var patch = window.getSandboxPatch();
        patch.submissions.forEach(function(s) {
            if (s && s.id) mergedMap.set(s.id, s);
        });
    }
    studentSubmissionsCache = Array.from(mergedMap.values())
        .sort((a, b) => window.parseTimestampMs(b.submittedAt) - window.parseTimestampMs(a.submittedAt));
    submissionsCache = studentSubmissionsCache;
}


async function ensureHistoricalSubmissionsLoaded() {
    if (hasLoadedHistoricalSubmissions) return;
    try {
        const snap = await db.collection('submissions').get();
        historicalSubmissionsCache = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        hasLoadedHistoricalSubmissions = true;
        mergeSubmissionsCaches();
    } catch (err) {
        console.warn("按需補載歷史作答紀錄失敗:", err);
    }
}

async function resetDateFilter() {
    const startEl = document.getElementById('filter-start-date');
    const endEl = document.getElementById('filter-end-date');
    if (startEl) startEl.value = '';
    if (endEl) endEl.value = '';
    await ensureHistoricalSubmissionsLoaded();
    applyDateFilter();
}

async function applyDateFilter() {
    const startEl = document.getElementById('filter-start-date');
    const endEl = document.getElementById('filter-end-date');
    globalStartDate = startEl ? startEl.value : '';
    globalEndDate = endEl ? endEl.value : '';

    if (globalStartDate || globalEndDate) {
        const currentYear = typeof getCurrentAcademicYear === 'function' ? getCurrentAcademicYear() : '';
        const startYearNum = currentYear ? parseInt(currentYear.split('-')[0], 10) : new Date().getFullYear();
        const currentYearStart = `${startYearNum}-09-01`;
        if ((globalStartDate && globalStartDate < currentYearStart) || (!globalStartDate && globalEndDate)) {
            await ensureHistoricalSubmissionsLoaded();
        }
    }
    
    // 重新渲染當前畫面
    if (currentAnalyticsSubView === 'by-article') renderArticleAnalytics();
    if (currentAnalyticsSubView === 'by-student') {
        const pk = document.getElementById('teacher-student-picker');
        if (pk && pk.value) renderStudentAnalytics(pk.value);
    }
    if (currentAnalyticsSubView === 'by-class') renderMultiClassAnalytics();
}

function getFilteredSubmissions() {
    // 【V21.0 核心修正】安全守衛
    if (!Array.isArray(studentSubmissionsCache)) {
        console.warn("getFilteredSubmissions 警告：studentSubmissionsCache 不是一個有效的陣列，已自動回傳空值。請檢查登入資料載入流程。");
        return [];
    }

    let subs = studentSubmissionsCache.filter(s => s && s.isActive !== false);
    if (globalStartDate) {
        subs = subs.filter(s => s && s.submittedAt && s.submittedAt >= globalStartDate + ' 00:00');
    }
    if (globalEndDate) {
        subs = subs.filter(s => s && s.submittedAt && s.submittedAt <= globalEndDate + ' 23:59');
    }

    return subs;
}

function switchTeacherTab(tab, element) {
    window.safeStorage.setItem('savedTeacherTab', tab);
    
    document.querySelectorAll('#main-teacher-system .tab-btn').forEach(btn => btn.classList.remove('active'));
    if (!element) {
        element = document.querySelector("#main-teacher-system .tab-btn[onclick*='" + tab + "']");
    }
    if (element) element.classList.add('active');

    document.getElementById('teacher-analytics').style.display = 'none';
    document.getElementById('teacher-create-article').style.display = 'none';
    document.getElementById('teacher-manage-rewards').style.display = 'none';
    document.getElementById('teacher-bonus-points').style.display = 'none';
    document.getElementById('teacher-manage-students').style.display = 'none';
    document.getElementById('teacher-rewards-admin').style.display = 'none';

if (tab === 'analytics') {
        document.getElementById('teacher-analytics').style.display = 'block';
        if (typeof switchAnalyticsSubView === 'function') {
            const activeSubBtn = document.querySelector('#teacher-analytics .sub-tab-btn.active');
            switchAnalyticsSubView(currentAnalyticsSubView || 'by-article', activeSubBtn);
        }
    } else if (tab === 'create-article') {
        if (typeof refreshCategoryUIElements === 'function') refreshCategoryUIElements();
        renderArticleManagementList();
        document.getElementById('teacher-create-article').style.display = 'block';
    } else if (tab === 'manage-rewards') {
        renderTeacherRewardsList();
        document.getElementById('teacher-manage-rewards').style.display = 'block';
    } else if (tab === 'bonus-points') {
        renderStudentCheckboxList();
        document.getElementById('teacher-bonus-points').style.display = 'block';
    } else if (tab === 'manage-students') {
        renderRosterPreview();
        document.getElementById('teacher-manage-students').style.display = 'block';
    } else if (tab === 'rewards-admin') {
        renderTeacherRewardsAdmin();
        document.getElementById('teacher-rewards-admin').style.display = 'block';
    }
}

function updateRosterClassFilters() {
    const classes = getAllExistingClasses();
    
    const select1 = document.getElementById('roster-class-filter');
    const select2 = document.getElementById('bonus-filter-class');
    const select3 = document.getElementById('bonus-batch-class-picker');
    const select4 = document.getElementById('filter-article-target-class');
    const select5 = document.getElementById('teacher-article-class-picker'); 
    const select6 = document.getElementById('teacher-student-class-picker'); 

    const applyOptionsAndKeepValue = (selectEl, htmlStr) => {
        if (!selectEl) return;
        const prevVal = selectEl.value;
        selectEl.innerHTML = htmlStr;
        if (prevVal && Array.from(selectEl.options).some(opt => opt.value === prevVal)) {
            selectEl.value = prevVal;
        }
    };

let opts = '<option value="ALL">全部班級</option>';
    classes.forEach(c => {
        const safeClass = window.escapeHtml(c);
        opts += `<option value="${safeClass}">${safeClass} 班</option>`;
    });

    applyOptionsAndKeepValue(select1, opts);
    applyOptionsAndKeepValue(select2, opts);
    applyOptionsAndKeepValue(select4, opts);
    applyOptionsAndKeepValue(select5, opts);
    applyOptionsAndKeepValue(select6, opts);

    let batchOpts = '<option value="ALL">🌟 全校所有學生</option>';
    classes.forEach(c => {
        const safeClass = escapeCoreHtml(c);
        batchOpts += `<option value="${safeClass}">${safeClass} 班全體學生</option>`;
    });
    applyOptionsAndKeepValue(select3, batchOpts);
}


function exportSystemDatabase() {
    try {
        const sanitizedUsers = (allUsersCache || []).map(({ password, ...rest }) => rest);
        const fullDatabase = {
            allUsersCache: sanitizedUsers,
            articlesCache: articlesCache,
            studentSubmissionsCache: typeof studentSubmissionsCache !== 'undefined' ? studentSubmissionsCache : [],
            rewardsCache: typeof rewardsCache !== 'undefined' ? rewardsCache : [],
            redemptionsCache: typeof redemptionsCache !== 'undefined' ? redemptionsCache : [],
exportTime: (typeof getFormattedCurrentDate === 'function')
                ? getFormattedCurrentDate()
                : new Date().toISOString().replace('T', ' ').slice(0, 19)
        };

        const jsonString = JSON.stringify(fullDatabase, null, 2); 
        const blob = new Blob([jsonString], { type: "application/json;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        const dateStr = (typeof getFormattedCurrentDate === 'function')
            ? getFormattedCurrentDate().slice(0, 10)
            : new Date().toISOString().slice(0, 10);
        a.download = `ReadingPlatform_Database_Backup_${dateStr}.json`;
        
        a.style.display = 'none';
        document.body.appendChild(a);
        
        a.click();
        
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 200);
        
    } catch (error) {
        console.error("匯出資料庫時發生錯誤：", error);
        alert("❌ 備份匯出失敗，請檢查瀏覽器的下載權限。");
    }
}

// 已移除損壞死碼 importSystemDatabase() 與與 utils.js 重複的 DOMContentLoaded 主題監聽器


// 儲存監聽器卸載函式，供登出時清理
window.teacherRealtimeUnsubscribers = [];

function startTeacherRealtimeSync() {
    // 先清理舊監聽器（防止重複綁定）
    window.teacherRealtimeUnsubscribers.forEach(unsub => unsub());
    window.teacherRealtimeUnsubscribers = [];

    // 輔助工具：取得目前正在顯示的教師分頁 ID
    const getActiveTeacherTabId = () => {
        const tabs = [
            'teacher-analytics',
            'teacher-create-article',
            'teacher-manage-rewards',
            'teacher-bonus-points',
            'teacher-manage-students',
            'teacher-rewards-admin'
        ];
        return tabs.find(id => {
            const el = document.getElementById(id);
            return el && el.style.display !== 'none';
        }) || 'teacher-analytics';
    };

// 輔助工具：防抖動（全班同時交卷時，合併為每 1800ms 刷新一次畫面，避免操作跳動）
    const timers = {};
    const debounce = (key, fn, delay = 1800) => {
        clearTimeout(timers[key]);
        timers[key] = setTimeout(fn, delay);
    };

    // 輔助工具：重繪下拉選單時完整保留老師當前選中的選項
    const preserveSelectValues = (selectIds, renderFn) => {
        const savedValues = {};
        selectIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) savedValues[id] = el.value;
        });
        renderFn();
        selectIds.forEach(id => {
            const el = document.getElementById(id);
            const prevVal = savedValues[id];
            if (el && prevVal && Array.from(el.options).some(opt => opt.value === prevVal)) {
                el.value = prevVal;
            }
        });
    };

    // 輔助工具：重繪表格前保留老師已勾選的 Checkbox 狀態
    const preserveCheckboxes = (selector, renderFn) => {
        const checkedValues = new Set(
            Array.from(document.querySelectorAll(`${selector}:checked`)).map(cb => cb.value)
        );
        renderFn();
        if (checkedValues.size > 0) {
            document.querySelectorAll(selector).forEach(cb => {
                if (checkedValues.has(cb.value)) cb.checked = true;
            });
        }
    };

    // 輔助工具：即時更新「兌換審核」分頁按鈕上的待處理紅點數字
    const updatePendingRedemptionBadge = () => {
        const pendingCount = (redemptionsCache || []).filter(r => r.status === 'pending').length;
        const tabBtn = document.querySelector("#main-teacher-system .tab-btn[onclick*=\"'rewards-admin'\"]");
        if (tabBtn) {
            tabBtn.innerHTML = pendingCount > 0
                ? `📋 兌換審核與退分管理 <span style="background:#ef4444; color:white; padding:2px 7px; border-radius:12px; font-size:0.8em; margin-left:4px;">${pendingCount}</span>`
                : `📋 兌換審核與退分管理`;
        }
    };

// 追蹤 5 個集合是否都已收到第一次快照
    const readyFlags = { users: false, articles: false, submissions: false, rewards: false, redemptions: false };
    let hasInitialRendered = false;

    const checkAndRenderTeacherInitial = () => {
        if (hasInitialRendered) return;
        if (readyFlags.users && readyFlags.articles && readyFlags.submissions && readyFlags.rewards && readyFlags.redemptions) {
            hasInitialRendered = true;
            console.log("🏫 教師後台即時資料載入並快取完成!");

            // 1. 更新所有下拉式選單
            if (typeof updateRosterClassFilters === 'function') updateRosterClassFilters();
            if (typeof refreshCategoryUIElements === 'function') refreshCategoryUIElements();
            if (typeof populateTeacherArticlePickers === 'function') populateTeacherArticlePickers();
            if (typeof populateTeacherStudentPickers === 'function') populateTeacherStudentPickers();

            // 2. 渲染所有核取方塊
            if (typeof renderTeacherClassFilterCheckboxes === 'function') renderTeacherClassFilterCheckboxes();
            if (typeof renderTargetClassCheckboxes === 'function') renderTargetClassCheckboxes();
            if (typeof renderBatchTargetClassCheckboxes === 'function') renderBatchTargetClassCheckboxes();
            if (typeof renderStudentCheckboxList === 'function') renderStudentCheckboxList();

            // 3. 渲染所有主表格與紅點徽章
            if (typeof renderArticleManagementList === 'function') renderArticleManagementList();
            if (typeof renderRosterPreview === 'function') renderRosterPreview();
            if (typeof renderTeacherRewardsList === 'function') renderTeacherRewardsList();
            if (typeof renderTeacherRewardsAdmin === 'function') renderTeacherRewardsAdmin();
            updatePendingRedemptionBadge();

            // 4. 切換至上次停留的分頁
            const savedTab = window.safeStorage.getItem('savedTeacherTab') || 'analytics';
            switchTeacherTab(savedTab);
        }
    };

    // 1. 監聽學生作答紀錄 (僅即時監聽當前學年，避免全集合讀取風暴)
    const currentAcademicYear = typeof getCurrentAcademicYear === 'function' ? getCurrentAcademicYear() : '';
    const subsQuery = currentAcademicYear
        ? db.collection('submissions').where('academicYear', '==', currentAcademicYear)
        : db.collection('submissions');

    const unsubSubs = subsQuery.onSnapshot(snap => {
        realtimeSubmissionsCache = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        mergeSubmissionsCaches();

        if (!hasInitialRendered) {
            readyFlags.submissions = true;
            checkAndRenderTeacherInitial();
            return;
        }

        debounce('submissions', () => {
            if (getActiveTeacherTabId() === 'teacher-analytics') {
                if (currentAnalyticsSubView === 'by-article' && typeof renderArticleAnalytics === 'function') {
                    renderArticleAnalytics();
                } else if (currentAnalyticsSubView === 'by-student' && typeof renderStudentAnalytics === 'function') {
                    const pk = document.getElementById('teacher-student-picker');
                    if (pk && pk.value) renderStudentAnalytics(pk.value);
                } else if (currentAnalyticsSubView === 'by-class' && typeof renderMultiClassAnalytics === 'function') {
                    renderMultiClassAnalytics();
                }
            }
        });
    }, err => {
        console.error("監聽作答紀錄失敗:", err);
        if (!hasInitialRendered) alert("載入作答紀錄失敗，請檢查網路連線。");
    });

    // 2. 監聽兌換申請 (redemptions)
    const unsubRedemptions = db.collection('redemptions').onSnapshot(snap => {
        redemptionsCache = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        if (!hasInitialRendered) {
            readyFlags.redemptions = true;
            checkAndRenderTeacherInitial();
            return;
        }

        updatePendingRedemptionBadge();
        debounce('redemptions', () => {
            const activeTab = getActiveTeacherTabId();
            if (activeTab === 'teacher-rewards-admin' && typeof renderTeacherRewardsAdmin === 'function') {
                preserveCheckboxes('.redemption-checkbox', renderTeacherRewardsAdmin);
            } else if (activeTab === 'teacher-manage-rewards' && typeof renderTeacherRewardsList === 'function') {
                renderTeacherRewardsList();
            }
        });
    }, err => console.error("監聽兌換紀錄失敗:", err));

    // 3. 監聽商店獎品 (store_items)
    const unsubRewards = db.collection('store_items').onSnapshot(snap => {
        rewardsCache = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        if (!hasInitialRendered) {
            readyFlags.rewards = true;
            checkAndRenderTeacherInitial();
            return;
        }

        debounce('rewards', () => {
            if (getActiveTeacherTabId() === 'teacher-manage-rewards' && typeof renderTeacherRewardsList === 'function') {
                renderTeacherRewardsList();
            }
        });
    }, err => console.error("監聽獎品庫存失敗:", err));

// 4. 監聽學生名冊與積分變動 (users) + 教師在線停權即時登出保護
    const unsubUsers = db.collection('users').onSnapshot(snap => {
        allUsersCache = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        const activeUsername = (currentUser && currentUser.username) || window.safeStorage.getItem('savedUsername');
        if (activeUsername) {
            const myTeacherRecord = allUsersCache.find(u => u.id === activeUsername || u.username === activeUsername);
            const roleClass = myTeacherRecord ? String(myTeacherRecord.class || '').toUpperCase() : '';
            const isValidStaff = Boolean(myTeacherRecord && !myTeacherRecord.isLocked && (roleClass === 'TEACHER' || roleClass === 'ADMIN'));
            if (!isValidStaff) {
                alert("⚠️ 您的教師帳號已被停用或權限已變更，系統將立即自動登出。");
                if (typeof logout === 'function') logout();
                return;
            }
        }

        if (!hasInitialRendered) {
            readyFlags.users = true;
            checkAndRenderTeacherInitial();
            return;
        }

        debounce('users', () => {
            if (typeof updateRosterClassFilters === 'function') updateRosterClassFilters();
            if (typeof populateTeacherStudentPickers === 'function') {
                const prevClassEl = document.getElementById('teacher-student-class-picker');
                const prevStudentEl = document.getElementById('teacher-student-picker');
                const savedClassVal = prevClassEl ? prevClassEl.value : 'ALL';
                const savedStudentVal = prevStudentEl ? prevStudentEl.value : '';

                populateTeacherStudentPickers(savedClassVal || 'ALL');

                if (prevClassEl && savedClassVal && Array.from(prevClassEl.options).some(opt => opt.value === savedClassVal)) {
                    prevClassEl.value = savedClassVal;
                }
                if (prevStudentEl && savedStudentVal && Array.from(prevStudentEl.options).some(opt => opt.value === savedStudentVal)) {
                    prevStudentEl.value = savedStudentVal;
                } else if (
                    getActiveTeacherTabId() === 'teacher-analytics' &&
                    currentAnalyticsSubView === 'by-student' &&
                    typeof renderStudentAnalytics === 'function'
                ) {
                    if (prevStudentEl && prevStudentEl.value) {
                        renderStudentAnalytics(prevStudentEl.value);
                    } else {
                        const container = document.getElementById('student-analytics-content');
                        if (container) container.innerHTML = '<p style="color:#64748b; padding:15px;">該班級暫無學生資料。</p>';
                    }
                }
            }

            const activeTab = getActiveTeacherTabId();
            if (activeTab === 'teacher-manage-students' && typeof renderRosterPreview === 'function') {
                preserveCheckboxes('.roster-select-chk', renderRosterPreview);
            } else if (activeTab === 'teacher-bonus-points' && typeof renderStudentCheckboxList === 'function') {
                preserveCheckboxes('.bonus-st-chk', () => {
                    renderStudentCheckboxList();
                    const bonusClassFilter = document.getElementById('bonus-filter-class');
                    if (bonusClassFilter && bonusClassFilter.value && bonusClassFilter.value !== 'ALL' && typeof filterStudentCheckboxList === 'function') {
                        filterStudentCheckboxList(bonusClassFilter.value);
                    }
                });
            }
        });
    }, err => console.error("監聽使用者名冊失敗:", err));

if (window.teacherScheduledCheckInterval) {
        clearInterval(window.teacherScheduledCheckInterval);
        window.teacherScheduledCheckInterval = null;
    }

const getTeacherScheduleMs = (timeStr) => window.parseTimestampMs(timeStr);

const isTeacherArticlePublished = (art, nowMs = Date.now()) => {
        if (!art) return false;
        if (art.status === 'published') return true;
        if (art.status === 'scheduled' && art.publishTime) {
            const publishMs = getTeacherScheduleMs(art.publishTime);
            return publishMs > 0 && nowMs >= publishMs;
        }
        return false;
    };

    const getTeacherPublishedSignature = (nowMs = Date.now()) => {
        return Object.keys(articlesCache || {})
            .filter(key => isTeacherArticlePublished(articlesCache[key], nowMs))
            .sort()
            .join(',');
    };

    let lastTeacherPublishedSignature = '';

    // 5. 監聽篇章庫 (articles)
    const unsubArticles = db.collection('articles').onSnapshot(snap => {
        articlesCache = Object.fromEntries(snap.docs.map(doc => [doc.id, doc.data()]));
        if (typeof window.isAdminTestMode === 'function' && window.isAdminTestMode() && typeof window.getSandboxPatch === 'function') {
            var patch = window.getSandboxPatch();
            patch.deletedArticles.forEach(function(k) { delete articlesCache[k]; });
            Object.keys(patch.articles).forEach(function(k) { articlesCache[k] = patch.articles[k]; });
        }

        lastTeacherPublishedSignature = getTeacherPublishedSignature();

        if (!hasInitialRendered) {
            readyFlags.articles = true;
            checkAndRenderTeacherInitial();
            return;
        }

        debounce('articles', () => {
            if (typeof refreshCategoryUIElements === 'function') refreshCategoryUIElements();
            if (typeof populateTeacherArticlePickers === 'function') {
                preserveSelectValues(['teacher-article-picker'], populateTeacherArticlePickers);
            }
            if (getActiveTeacherTabId() === 'teacher-create-article' && typeof renderArticleManagementList === 'function') {
                preserveCheckboxes('.art-select-chk', renderArticleManagementList);
            }
        });
    }, err => console.error("監聽篇章庫失敗:", err));


    // 6. 每 3 秒及切回視窗時自動刷新已到期的定時上架篇章狀態（純記憶體快照比對）
    const checkTeacherScheduledArticles = () => {
        if (document.hidden || !hasInitialRendered || !articlesCache) return;
        const currentSignature = getTeacherPublishedSignature();
        if (currentSignature !== lastTeacherPublishedSignature) {
            lastTeacherPublishedSignature = currentSignature;
            if (typeof populateTeacherArticlePickers === 'function') {
                preserveSelectValues(['teacher-article-picker', 'teacher-article-class-picker'], populateTeacherArticlePickers);
            }
            if (getActiveTeacherTabId() === 'teacher-create-article' && typeof renderArticleManagementList === 'function') {
                preserveCheckboxes('.art-select-chk', renderArticleManagementList);
            }
        }
    };

    const handleTeacherVisibilityOrFocus = () => {
        if (!document.hidden) {
            checkTeacherScheduledArticles();
        }
    };

    window.teacherScheduledCheckInterval = setInterval(checkTeacherScheduledArticles, 3000);    document.addEventListener('visibilitychange', handleTeacherVisibilityOrFocus);
    window.addEventListener('focus', checkTeacherScheduledArticles);

    const unsubTeacherScheduledTimer = () => {
        if (window.teacherScheduledCheckInterval) {
            clearInterval(window.teacherScheduledCheckInterval);
            window.teacherScheduledCheckInterval = null;
        }
        document.removeEventListener('visibilitychange', handleTeacherVisibilityOrFocus);
        window.removeEventListener('focus', checkTeacherScheduledArticles);
    };

    window.teacherRealtimeUnsubscribers.push(
        unsubSubs, unsubRedemptions, unsubRewards, unsubUsers, unsubArticles, unsubTeacherScheduledTimer
    );
}


window.enterDemoStudentMode = function(targetClass) {
    var chosenClass = (targetClass && String(targetClass).trim()) ? String(targetClass).trim().toUpperCase() : '1A';
    var demoProfile = {
        username: 'demo_' + chosenClass.toLowerCase(),
        name: '示範學生 (' + chosenClass + ')',
        class: chosenClass,
        seat: '00',
        role: 'student',
        totalPoints: 100,
        currentPoints: 100
    };
    if (window.safeStorage) {
        window.safeStorage.setItem('isDemoMode', 'true', true);
        window.safeStorage.setItem('isTestMode', 'true', true);
        window.safeStorage.setItem('demoStudentProfile', JSON.stringify(demoProfile), true);
    }
    window.location.href = 'student.html';
};

// 修改後（於檔案最底部追加）
window.syncAdminTestModeUI = function() {
    var isTest = typeof window.isAdminTestMode === 'function' && window.isAdminTestMode();
    var btn = document.getElementById('admin-test-mode-btn');
    var banner = document.getElementById('admin-test-banner');
    if (btn) {
        btn.innerHTML = isTest ? '🧪 Admin 測試模式：開 (不入庫)' : '🧪 Admin 測試模式：關';
        btn.style.background = isTest ? '#d97706' : '#64748b';
    }
    if (banner) {
        banner.style.display = isTest ? 'flex' : 'none';
    }
};


window.toggleAdminTestMode = function() {
    if (!window.safeStorage) return;
    var nextState = !(typeof window.isAdminTestMode === 'function' && window.isAdminTestMode());
    window.safeStorage.setItem('isAdminTestMode', String(nextState), true);
    if (!nextState && typeof window.clearSandboxPatch === 'function') {
        window.clearSandboxPatch();
        window.location.reload();
        return;
    }
    window.syncAdminTestModeUI();
};

document.addEventListener('DOMContentLoaded', function() {
    if (typeof window.syncAdminTestModeUI === 'function') window.syncAdminTestModeUI();
});

