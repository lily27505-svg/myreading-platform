    /* ========================================================
       4. 學生端核心流程 (階梯閱讀、連續滿分升級判定)
    ======================================================== */
function switchStudentTab(tab, element) {
    if (window.safeStorage) window.safeStorage.setItem('savedStudentTab', tab);
    
    document.querySelectorAll('#main-student-system .tab-btn').forEach(btn => btn.classList.remove('active'));
    
    // 如果是程式自動切換，element 會是 null，我們需要手動找到對應按鈕
    if (!element) {
        element = document.querySelector(`#main-student-system .tab-btn[onclick*="'${tab}'"]`);
    }
    if (element) {
        element.classList.add('active');
    }

    // 隱藏所有分頁
    ['tab-reading', 'tab-badges', 'tab-history', 'tab-store'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });

    // 顯示目標分頁
    const targetId = `tab-${tab}`;
    const activeTab = document.getElementById(targetId);
    if (activeTab) {
        activeTab.style.display = 'block';
    }

    // 【V7.0 最終修正】根據不同分頁，渲染所有必要的內容
    switch (tab) {
        case 'reading':
            // 🛠️ Bug 修復：點擊標籤時，強制收起閱讀區，回到篇章選擇畫面
            if (typeof goBackToArticleSelection === 'function') {
                goBackToArticleSelection();
            }
            if (typeof populateStudentArticleDropdown === 'function') {
                populateStudentArticleDropdown();
            }
            break;
        case 'history':
            // 渲染「個人閱讀成長歷程」表格
            if (typeof renderStudentHistoryTable === 'function') renderStudentHistoryTable();
            break;
        case 'store':
            //【關鍵】同時渲染「可兌換獎品」和「我的兌換進度」兩個部分
            if (typeof renderStudentStore === 'function') renderStudentStore();
            if (typeof renderStudentRedemptionHistory === 'function') renderStudentRedemptionHistory();
            break;
        case 'badges':
            if (typeof renderStudentBadges === 'function') renderStudentBadges();
            if (typeof renderStudentLeaderboard === 'function') renderStudentLeaderboard();
            break;
    }
}

	function updatePointsDisplay() {
    const totalPtsEl = document.getElementById('user-total-points');
    const currentPtsEl = document.getElementById('user-points');
    
    if (totalPtsEl) totalPtsEl.innerText = currentUser.totalPoints || 0;
    if (currentPtsEl) currentPtsEl.innerText = currentUser.currentPoints || 0;
}



function isArticleGradeMatch(artGrades, studentGrade) {
        if (!artGrades) return false;
        if (Array.isArray(artGrades)) {
            if (artGrades.length === 0) return false;
            if (artGrades.includes('ALL')) return true;
            return artGrades.includes(studentGrade);
        }
        if (artGrades === 'ALL' || artGrades === studentGrade) return true;
        return false;
    }

    function checkStudentDifficultyStreak() {
        const banner = document.getElementById('streak-upgrade-banner');
        const badgeMed = document.getElementById('badge-upgrade-medium');
        const badgeHigh = document.getElementById('badge-upgrade-high');
        badgeMed.style.display = 'none';
        badgeHigh.style.display = 'none';
        banner.style.display = 'none';
        activeUpgradeBonusTarget = null;

        const mySubs = studentSubmissionsCache.filter(s => s.username === currentUser.username && s.isActive && s.diff !== 'manual_bonus');
        if (mySubs.length < 3) return;

        const recent3 = mySubs.slice(0, 3);
        const firstDiff = recent3[0].diff;
        const allSameDiff = recent3.every(s => s.diff === firstDiff);
        const allPerfect = recent3.every(s => s.isPerfect === true);

        if (allSameDiff && allPerfect) {
            if (firstDiff === 'low') {
                activeUpgradeBonusTarget = 'medium';
                badgeMed.style.display = 'block';
                document.getElementById('streak-upgrade-text').innerHTML = `🌟 <strong>實力超群！</strong>您已連續 3 次在【初階探索】獲得滿分！挑戰升級為【🟡 進階理解】即可獲取 <strong>+10 分升級額外獎勵</strong>！`;
                banner.style.display = 'flex';
            } else if (firstDiff === 'medium') {
                activeUpgradeBonusTarget = 'high';
                badgeHigh.style.display = 'block';
                document.getElementById('streak-upgrade-text').innerHTML = `🔥 <strong>思維卓越！</strong>您已連續 3 次在【進階理解】獲得滿分！挑戰升級為【🔴 高階思維】即可獲取 <strong>+10 分升級額外獎勵</strong>！`;
                banner.style.display = 'flex';
            }
        }
    }

    function acceptDifficultyUpgrade() {
        if (activeUpgradeBonusTarget) {
            selectDifficulty(activeUpgradeBonusTarget);
            document.getElementById('diff-card').scrollIntoView({ behavior: 'smooth' });
        }
    }

function showStreakModal(diff, art) {
    const modal = document.getElementById('streak-success-modal');
    if (!modal) return;
    const nextDiff = diff === 'low' ? '🟡 進階理解' : '🔴 高階思維';
    
    document.getElementById('streak-modal-text').innerHTML = `
        您的閱讀實力已超越當前層級！<br>
        系統為您解鎖了 <strong>升級挑戰任務</strong>。<br>
        下一篇若挑戰【${nextDiff}】，將可獲得 <strong style="color: #dc2626; font-size: 1.2em; background: #fee2e2; padding: 2px 8px; border-radius: 6px;">+10 分</strong> 的額外獎勵！<br>
        準備好接受挑戰了嗎？
    `;
    
    let linkHtml = '';
    if (art && art.fullArticleLink) {
        const rawLink = String(art.fullArticleLink).trim();
        const safeUrl = (typeof window.sanitizeHttpUrl === 'function')
            ? window.sanitizeHttpUrl(rawLink)
            : (/^https?:\/\//i.test(rawLink) ? rawLink : '');
        if (safeUrl) {
            const escapedUrl = (typeof window.escapeHtml === 'function')
                ? window.escapeHtml(safeUrl)
                : safeUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            linkHtml = `<a href="${escapedUrl}" target="_blank" rel="noopener noreferrer" style="color: #3b82f6; text-decoration: underline; font-size: 1.05em; font-weight: bold;">🔗 (延伸閱讀) 回顧剛完成的原文</a>`;
        }
    }
    document.getElementById('streak-modal-link').innerHTML = linkHtml;
    
    modal.style.display = 'flex';
}

function closeStreakModalAndReturn() {
    const modal = document.getElementById('streak-success-modal');
    if (modal) modal.style.display = 'none';
    if (typeof handleNextArticleAfterCompletion === 'function') {
        handleNextArticleAfterCompletion();
    }
}

window.studentRealtimeUnsubscribers = [];

function startStudentRealtimeSync(docId, username) {
    window.studentRealtimeUnsubscribers.forEach(unsub => unsub());
    window.studentRealtimeUnsubscribers = [];

    // 追蹤 4 個主要資料集合是否都已收到第一次快照
    const readyFlags = { articles: false, submissions: false, store: false, redemptions: false };
    let hasInitialRendered = false;

    const checkAndRenderInitial = () => {
        if (hasInitialRendered) return;
        if (readyFlags.articles && readyFlags.submissions && readyFlags.store && readyFlags.redemptions) {
            hasInitialRendered = true;
            console.log("📚 學生端即時資料載入並快取完成!");
            if (typeof renderStudentStore === 'function') renderStudentStore();
            if (typeof renderStudentRedemptionHistory === 'function') renderStudentRedemptionHistory();
            switchStudentTab((window.safeStorage ? window.safeStorage.getItem('savedStudentTab') : null) || 'reading');
        }
    };

    // 1. 監聽個人積分與帳號鎖定狀態 (users)
    const unsubUser = db.collection('users').doc(docId).onSnapshot(doc => {
        if (typeof window.isSandboxMode === 'function' && window.isSandboxMode()) return;
        if (!doc.exists) return;
        const data = doc.data();

        if (data.isLocked) {
            alert("您的帳號已被老師鎖定，系統將自動登出。");
            if (typeof logout === 'function') logout();
            return;
        }

        currentUser.totalPoints = data.totalPoints || 0;
        currentUser.currentPoints = data.currentPoints || 0;
        if (typeof updatePointsDisplay === 'function') updatePointsDisplay();
    }, err => console.error("監聽個人狀態失敗:", err));

// 2. 監聽商店獎品庫存與上下架 (store_items - 僅載入已上架獎品以降低讀取量)
    const unsubStore = db.collection('store_items').where('status', '==', 'published').onSnapshot(snap => {
        rewardsCache = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        if (!hasInitialRendered) {
            readyFlags.store = true;
            checkAndRenderInitial();
        } else {
            const storeTab = document.getElementById('tab-store');
            if (storeTab && storeTab.style.display !== 'none' && typeof renderStudentStore === 'function') {
                renderStudentStore();
            }
        }
    }, err => console.error("監聽商店獎品失敗:", err));

    // 3. 監聽個人兌換申請狀態 (redemptions)
    const unsubRedemptions = db.collection('redemptions').where('username', '==', username).onSnapshot(snap => {
        redemptionsCache = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        if (!hasInitialRendered) {
            readyFlags.redemptions = true;
            checkAndRenderInitial();
        } else {
            if (typeof renderStudentRedemptionHistory === 'function') renderStudentRedemptionHistory();
            if (typeof renderStudentStore === 'function') renderStudentStore();
        }
    }, err => console.error("監聽兌換進度失敗:", err));

if (window.studentScheduledCheckInterval) {
        clearInterval(window.studentScheduledCheckInterval);
        window.studentScheduledCheckInterval = null;
    }

const getScheduleMs = (timeStr) => (typeof parseTimestampMs === 'function')
        ? parseTimestampMs(timeStr)
        : (new Date(String(timeStr || '').trim().replace(/\//g, '-').replace(' ', 'T')).getTime() || 0);

const isArticleCurrentlyPublished = (art, nowMs = Date.now()) => {
        if (!art) return false;
        if (art.status === 'published') return true;
        if (art.status === 'scheduled' && art.publishTime) {
            const publishMs = getScheduleMs(art.publishTime);
            return publishMs > 0 && nowMs >= publishMs;
        }
        return false;
    };

    const getPublishedArticlesSignature = (nowMs = Date.now()) => {
        return Object.keys(articlesCache || {})
            .filter(key => isArticleCurrentlyPublished(articlesCache[key], nowMs))
            .sort()
            .join(',');
    };

    let lastPublishedArticlesSignature = '';

    const syncStudentArticleViewSafely = () => {
        const hasSession = (typeof quizSession !== 'undefined' && quizSession !== null);

        // 情況 1：學生正在作答中（已確認難度並開始閱讀/答題），完全不干擾
        if (hasSession && quizSession.articleKey && quizSession.isConfirmed) {
            return;
        }

        // 情況 2：學生正在「難度選擇預覽」畫面中
        if (hasSession && quizSession.articleKey && !quizSession.isConfirmed) {
            const currentPreviewArt = articlesCache ? articlesCache[quizSession.articleKey] : null;
            if (!isArticleCurrentlyPublished(currentPreviewArt)) {
                alert("⚠️ 您正在預覽的篇章已被老師下架或移除，系統將為您返回篇章列表。");
                if (typeof goBackToArticleSelection === 'function') goBackToArticleSelection();
                if (typeof populateStudentArticleDropdown === 'function') populateStudentArticleDropdown();
            } else {
                // 僅同步更新預覽內文（若老師剛修訂內容），絕不將學生踢回列表
                const previewBox = document.getElementById('difficulty-preview-box');
                const previewContent = document.getElementById('preview-content');
                const diff = quizSession.diff || 'low';
                if (previewBox && previewBox.style.display !== 'none' && previewContent && currentPreviewArt.content && currentPreviewArt.content[diff]) {
                    previewContent.innerText = currentPreviewArt.content[diff];
                }
            }
            return;
        }

        // 情況 3：學生位於篇章選擇列表畫面，安全刷新可挑戰文章
        if (typeof populateStudentArticleDropdown === 'function') {
            populateStudentArticleDropdown();
        }
    };

// 4. 監聽篇章庫上下架與定時發佈 (articles - 排除草稿與封存篇章，避免全校無謂讀取)
    const unsubArticles = db.collection('articles').where('status', 'in', ['published', 'scheduled']).onSnapshot(snap => {
        const nextArticlesMap = {};
        snap.docs.forEach(doc => {
            nextArticlesMap[doc.id] = doc.data();
        });
        // 保留已單筆按需載入的歷史下架篇章快取，避免個人歷程回顧遺失
        if (articlesCache) {
            Object.entries(articlesCache).forEach(([k, v]) => {
                if (v && v._isHistoricalFallback && !nextArticlesMap[k]) {
                    nextArticlesMap[k] = v;
                }
            });
        }
        articlesCache = nextArticlesMap;
        lastPublishedArticlesSignature = getPublishedArticlesSignature();

        if (!hasInitialRendered) {
            readyFlags.articles = true;
            checkAndRenderInitial();
        } else {
            syncStudentArticleViewSafely();
        }
    }, err => console.error("監聽篇章庫失敗:", err));

    // 5. 監聽個人作答與老師紙本錄入/加分紀錄 (submissions)
    const unsubSubs = db.collection('submissions').where('username', '==', username).onSnapshot(snap => {
        studentSubmissionsCache = snap.docs
            .map(doc => ({ id: doc.id, ...doc.data() }))
            .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));

        if (!hasInitialRendered) {
            readyFlags.submissions = true;
            checkAndRenderInitial();
        } else {
            const badgesTab = document.getElementById('tab-badges');
            const historyTab = document.getElementById('tab-history');
            if (badgesTab && badgesTab.style.display !== 'none' && typeof renderStudentBadges === 'function') {
                renderStudentBadges();
            }
            if (historyTab && historyTab.style.display !== 'none' && typeof renderStudentHistoryTable === 'function') {
                renderStudentHistoryTable();
            }
            syncStudentArticleViewSafely();
        }
    }, err => console.error("監聽個人作答紀錄失敗:", err));

    // 6. 每 10 秒及切回視窗時檢查定時上架文章與限時獎品狀態（純記憶體快照比對）
    const checkScheduledItemsNow = () => {
        if (!hasInitialRendered) return;
        const currentSignature = getPublishedArticlesSignature();
        if (currentSignature !== lastPublishedArticlesSignature) {
            lastPublishedArticlesSignature = currentSignature;
            syncStudentArticleViewSafely();
        }

        const storeTab = document.getElementById('tab-store');
        const hasTimedRewards = Array.isArray(rewardsCache) && rewardsCache.some(r => r.startDate || r.endDate);
        if (hasTimedRewards && storeTab && storeTab.style.display !== 'none' && typeof renderStudentStore === 'function') {
            renderStudentStore();
        }
    };

    const handleVisibilityOrFocus = () => {
        if (!document.hidden) {
            checkScheduledItemsNow();
        }
    };

    window.studentScheduledCheckInterval = setInterval(checkScheduledItemsNow, 10000);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    window.addEventListener('focus', checkScheduledItemsNow);

    const unsubScheduledTimer = () => {
        if (window.studentScheduledCheckInterval) {
            clearInterval(window.studentScheduledCheckInterval);
            window.studentScheduledCheckInterval = null;
        }
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
        window.removeEventListener('focus', checkScheduledItemsNow);
    };

    window.studentRealtimeUnsubscribers.push(unsubUser, unsubStore, unsubRedemptions, unsubArticles, unsubSubs, unsubScheduledTimer);
    console.log("📡 學生端即時同步已啟動！");
}

function applyStudentTheme(theme) {
    const isLight = theme === 'light';
    document.body.classList.toggle('student-light', isLight);
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) {
        btn.innerHTML = isLight ? '<i class="fa-solid fa-moon" style="margin-right: 6px;"></i> 暗黑世界' : '<i class="fa-solid fa-sun" style="margin-right: 6px;"></i> 光明世界';
    }
}

function toggleStudentTheme() {
    const isCurrentlyLight = document.body.classList.contains('student-light');
    const nextTheme = isCurrentlyLight ? 'dark' : 'light';
    if (window.safeStorage && typeof window.safeStorage.setItem === 'function') {
        window.safeStorage.setItem('studentTheme', nextTheme);
    } else {
        localStorage.setItem('studentTheme', nextTheme);
    }
    applyStudentTheme(nextTheme);
}

document.addEventListener('DOMContentLoaded', () => {
    const savedTheme = (window.safeStorage && typeof window.safeStorage.getItem === 'function')
        ? window.safeStorage.getItem('studentTheme')
        : localStorage.getItem('studentTheme');
    applyStudentTheme(savedTheme === 'light' ? 'light' : 'dark');
});
