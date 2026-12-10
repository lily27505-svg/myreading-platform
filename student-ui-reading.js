function escapeReadingUiHtml(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeReadingUiJsStr(str) {
    if (typeof window.escapeJsStr === 'function') return window.escapeJsStr(str);
    return escapeReadingUiHtml(
        String(str == null ? '' : str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
    );
}

// ▼▼▼ 這是最完整、保留分頁功能並採用全新卡片與範疇配色的版本 ▼▼▼
// 修改後
function populateStudentArticleDropdown() {
    if (typeof window.isSandboxMode === 'function' && window.isSandboxMode() && typeof window.getSandboxPatch === 'function') {
        var sbPatch = window.getSandboxPatch();
        if (typeof articlesCache === 'object' && articlesCache !== null) {
            sbPatch.deletedArticles.forEach(function(k) { delete articlesCache[k]; });
            Object.keys(sbPatch.articles).forEach(function(k) { articlesCache[k] = sbPatch.articles[k]; });
        }
        if (Array.isArray(studentSubmissionsCache)) {
            sbPatch.submissions.forEach(function(s) {
                if (s && s.id && !studentSubmissionsCache.some(function(ex) { return ex.id === s.id; })) {
                    studentSubmissionsCache.unshift(s);
                }
            });
        }
    }
    const container = document.getElementById('student-article-classification-container');
    const diffCard = document.getElementById('diff-card');
    const placeholder = document.getElementById('quiz-placeholder');
    const allCompletedBanner = document.getElementById('all-completed-banner');
    const articleSelectionCard = document.getElementById('article-selection-card');
    const studentGrade = getStudentGradeFromClass(currentUser.class);

    // 預建立「articleKey -> 最新有效作答紀錄」索引，避免每篇文章重複掃描全量紀錄
    const getTimeMs = (str) => (typeof parseTimestampMs === 'function')
        ? parseTimestampMs(str)
        : (new Date(String(str || '').replace(/\//g, '-').replace(' ', 'T')).getTime() || 0);
    const latestSubByArticleMap = new Map();
    if (currentUser && Array.isArray(studentSubmissionsCache)) {
        studentSubmissionsCache.forEach(sub => {
            if (sub.username !== currentUser.username || sub.isActive === false || sub.diff === 'manual_bonus') return;
            const aKey = sub.articleKey || sub.articleId;
            if (!aKey) return;
            const prev = latestSubByArticleMap.get(aKey);
            if (!prev || getTimeMs(sub.submittedAt) > getTimeMs(prev.submittedAt)) {
                latestSubByArticleMap.set(aKey, sub);
            }
        });
    }

    // 1. 篩選出所有已發佈或時間已到的定時文章
    const nowMs = Date.now();
    const publishedArticles = Object.entries(articlesCache || {}).filter(([key, art]) => {
        if (art.status === 'published') return true;
        if (art.status === 'scheduled' && art.publishTime) {
            const publishMs = getTimeMs(art.publishTime);
            return publishMs > 0 && nowMs >= publishMs;
        }
        return false;
    });

    // 2. 嚴格過濾規則（僅顯示未作答，或老師已更新並允許重做一次之篇章）並快取狀態
    const retakeStateByKey = new Map();
    const availableArticles = publishedArticles.filter(([key, art]) => {
        if (art.unlockAfterArticleId && !latestSubByArticleMap.has(art.unlockAfterArticleId)) {
            return false;
        }
        const state = getStudentArticleRetakeState(key, art, latestSubByArticleMap);
        retakeStateByKey.set(key, state);
        return !state.hasCompleted || state.canRetake;
    });

    if (availableArticles.length === 0) {
        container.innerHTML = ''; // 清空文章列表
        if(articleSelectionCard) articleSelectionCard.style.display = 'none'; // 隱藏文章選擇區
        if(diffCard) diffCard.style.display = 'none'; // 【關鍵修正】確保隱藏難度選擇區
        if(placeholder) placeholder.style.display = 'none'; // 隱藏初始提示
        
        // 隱藏閱讀和測驗卡片
        const ac = document.getElementById('article-card');
        const qc = document.getElementById('quiz-card');
        if(ac) ac.style.display = 'none';
        if(qc) qc.style.display = 'none';

        // 顯示全部完成的提示橫幅
        if(allCompletedBanner) allCompletedBanner.style.display = 'block';
        return; // 結束函式
    }


    if(allCompletedBanner) allCompletedBanner.style.display = 'none';
    if(articleSelectionCard) articleSelectionCard.style.display = 'block';
    if(diffCard) diffCard.style.display = 'none';

    // 修改後
    // 3. 分類分流（活動限定文章優先置頂於獨立專區）
    const eventList = [];
    const classRecommendList = [];
    const gradeSuggestList = [];
    const otherExploreList = [];
    availableArticles.forEach(([key, art]) => {
        const isTargetClass = (art.targetClasses || []).includes(currentUser.class);
        const isGradeMatch = typeof isArticleGradeMatch === 'function'? isArticleGradeMatch(art.recommendedGrades, studentGrade) : false;
        if (art.isEvent) {
            eventList.push([key, art]);
        } else if (isTargetClass) {
            classRecommendList.push([key, art]);
        } else if (isGradeMatch) {
            gradeSuggestList.push([key, art]);
        } else {
            otherExploreList.push([key, art]);
        }
    });

    const sortByDate = (a, b) => (b[1].lastModified || '').localeCompare(a[1].lastModified || '');
    eventList.sort(sortByDate);
    classRecommendList.sort(sortByDate);
    gradeSuggestList.sort(sortByDate);
    otherExploreList.sort(sortByDate);

    const MORANDI_PALETTES = [
        { text: "#ea580c", bg: "rgba(249, 115, 22, 0.12)" },
        { text: "#92400e", bg: "rgba(120, 53, 15, 0.10)" },
        { text: "#059669", bg: "rgba(16, 185, 129, 0.12)" },
        { text: "#1d4ed8", bg: "rgba(37, 99, 235, 0.10)" },
        { text: "#6d28d9", bg: "rgba(124, 58, 237, 0.10)" },
        { text: "#0f766e", bg: "rgba(13, 148, 136, 0.10)" },
        { text: "#dc2626", bg: "rgba(239, 68, 68, 0.11)" },
        { text: "#be185d", bg: "rgba(251, 113, 133, 0.12)" }
    ];

    function generateCategoryStyleAttr(category) {
        if (!category) return `background-color: rgba(100, 116, 139, 0.12); color: #475569;`;
        let hash = 0;
        for (let i = 0; i < category.length; i++) hash = category.charCodeAt(i) + ((hash << 5) - hash);
        const index = Math.abs(hash) % MORANDI_PALETTES.length;
        const palette = MORANDI_PALETTES[index];
        return `background-color: ${palette.bg}!important; color: ${palette.text}!important;`;
    }

    function generateBoxHtml(key, art) {
        const safeCategoryName = escapeReadingUiHtml(art.category || "閱讀篇章");
        const safeTitle = escapeReadingUiHtml(art.title || "未命名篇章");
        const safeKeyAttr = escapeReadingUiHtml(key);
        const safeKeyJs = escapeReadingUiJsStr(key);
        const dynamicStyle = generateCategoryStyleAttr(art.category);
        const state = retakeStateByKey.get(key) || getStudentArticleRetakeState(key, art, latestSubByArticleMap);
        const retakeBadge = state.isRetake ? `<span class="article-box-badge cat-retake" style="margin-left: 8px;"><i class="fa-solid fa-rotate" style="margin-right: 4px;"></i> 可重新挑戰</span>` : '';
        const prereqId = art.unlockAfterArticleId;
        const isLockedByPrereq = Boolean(prereqId && !latestSubByArticleMap.has(prereqId));
        const prereqTitle = (isLockedByPrereq && articlesCache[prereqId]) ? escapeReadingUiHtml(articlesCache[prereqId].title || '前置篇章') : '';
        const lockBadge = isLockedByPrereq ? `<span class="article-box-badge" style="margin-left: 8px; background: #e2e8f0; color: #475569;"><i class="fa-solid fa-lock" style="margin-right: 4px;"></i> 需先完成《${prereqTitle}》</span>` : '';
        // 修改後
        const multVal = (art.scoreMultiplier !== undefined && art.scoreMultiplier !== null) ? Number(art.scoreMultiplier) : 1;
        const evtBonusVal = (art.eventBonusPoints !== undefined && art.eventBonusPoints !== null) ? Number(art.eventBonusPoints) : 0;
        const rewardParts = [];
        if (multVal > 1) rewardParts.push(`完成可獲 ${multVal} 倍金幣`);
        if (evtBonusVal > 0) rewardParts.push(`額外獲得 ${evtBonusVal} 金幣`);
        const categoryBadgeHtml = art.isEvent ? '' : `<span class="article-box-badge" style="${dynamicStyle}">${safeCategoryName}</span>`;
        const eventBadge = art.isEvent ? `<span class="article-box-badge cat-event">🎉 限時活動</span>` : '';
        const eventRewardBanner = (art.isEvent && rewardParts.length > 0)
            ? `<div class="event-reward-banner">🎁 ${rewardParts.join(' ＋ ')}</div>`
            : '';
        return `
            <button type="button" class="article-box ${isLockedByPrereq ? 'article-box-locked' : ''}" id="artbox-${safeKeyAttr}" onclick="selectArticle('${safeKeyJs}', this)">
                <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 4px; width: 100%;">
                    ${categoryBadgeHtml}${eventBadge}${retakeBadge}${lockBadge}
                </div>
                <div class="article-box-title">${safeTitle}</div>
                ${eventRewardBanner}

            </button>
        `;
    }

    function generatePaginationHtml(sectionType, currentPage, totalItems) {
        const totalPages = Math.ceil(totalItems / ARTICLES_PER_PAGE);
        if (totalPages <= 1) return '';
        return `
            <div class="pagination-container">
                <button type="button" class="page-btn" ${currentPage === 1? 'disabled' : ''} onclick="changeStudentPage('${sectionType}', ${currentPage - 1})">
                    <i class="fa-solid fa-chevron-left"></i> 上一頁
                </button>
                <span class="page-info">第 ${currentPage} / ${totalPages} 頁</span>
                <button type="button" class="page-btn" ${currentPage === totalPages? 'disabled' : ''} onclick="changeStudentPage('${sectionType}', ${currentPage + 1})">
                    下一頁 <i class="fa-solid fa-chevron-right"></i>
                </button>
            </div>
        `;
    }

    let finalHtml = '';
    if (eventList.length > 0) {
        finalHtml += `
            <div class="article-zone zone-event">
                <div class="zone-title"><i class="fa-solid fa-fire"></i> 特別任務開放中！完成以下活動篇章，即可獲得專屬金幣加成獎勵！</div>
                <div class="zone-grid">${eventList.map(([key, art]) => generateBoxHtml(key, art)).join('')}</div>
            </div>
        `;
    }

    if (classRecommendList.length > 0) {

        const totalItems = classRecommendList.length;
        const maxPage = Math.ceil(totalItems / ARTICLES_PER_PAGE);
        if (studentPageInfo.classRecommend > maxPage) studentPageInfo.classRecommend = maxPage;
        const startIdx = (studentPageInfo.classRecommend - 1) * ARTICLES_PER_PAGE;
        const pageItems = classRecommendList.slice(startIdx, startIdx + ARTICLES_PER_PAGE);
        finalHtml += `
            <div class="article-zone zone-class">
                <div class="zone-title"><i class="fa-solid fa-crown"></i> 班級優先試煉</div>
                <div class="zone-grid">${pageItems.map(([key, art]) => generateBoxHtml(key, art)).join('')}</div>
                ${generatePaginationHtml('classRecommend', studentPageInfo.classRecommend, totalItems)}
            </div>
        `;
    }
    if (gradeSuggestList.length > 0) {
        const totalItems = gradeSuggestList.length;
        const maxPage = Math.ceil(totalItems / ARTICLES_PER_PAGE);
        if (studentPageInfo.gradeSuggest > maxPage) studentPageInfo.gradeSuggest = maxPage;
        const startIdx = (studentPageInfo.gradeSuggest - 1) * ARTICLES_PER_PAGE;
        const pageItems = gradeSuggestList.slice(startIdx, startIdx + ARTICLES_PER_PAGE);
        finalHtml += `
            <div class="article-zone zone-grade">
                <div class="zone-title"><i class="fa-solid fa-wand-magic-sparkles"></i> 年級精選任務</div>
                <div class="zone-grid">${pageItems.map(([key, art]) => generateBoxHtml(key, art)).join('')}</div>
                ${generatePaginationHtml('gradeSuggest', studentPageInfo.gradeSuggest, totalItems)}
            </div>
        `;
    }
    if (otherExploreList.length > 0) {
        const totalItems = otherExploreList.length;
        const maxPage = Math.ceil(totalItems / ARTICLES_PER_PAGE);
        if (studentPageInfo.otherExplore > maxPage) studentPageInfo.otherExplore = maxPage;
        const startIdx = (studentPageInfo.otherExplore - 1) * ARTICLES_PER_PAGE;
        const pageItems = otherExploreList.slice(startIdx, startIdx + ARTICLES_PER_PAGE);
        finalHtml += `
            <div class="article-zone zone-other">
                <div class="zone-title"><i class="fa-solid fa-compass"></i> 自由探索副本</div>
                <div class="zone-grid">${pageItems.map(([key, art]) => generateBoxHtml(key, art)).join('')}</div>
                ${generatePaginationHtml('otherExplore', studentPageInfo.otherExplore, totalItems)}
            </div>
        `;
    }
    container.innerHTML = finalHtml;
if (typeof checkStudentDifficultyStreak === 'function') {
        checkStudentDifficultyStreak();
    }
}

// ▼▼▼【核心翻頁控制函式】▼▼▼
function changeStudentPage(sectionType, targetPage) {
    // 核心修正：直接更新 studentPageInfo 物件中對應的屬性
    if (studentPageInfo[sectionType] !== undefined) {
        studentPageInfo[sectionType] = targetPage;
    }
    
    // 重新渲染整個文章列表
    populateStudentArticleDropdown();
    
    // 溫和地滾動回篇章選擇卡頂部，提升使用者體驗
    const articleCard = document.getElementById('article-selection-card');
    if (articleCard) {
        articleCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

// 選擇篇章：點擊卡片進入難度選擇 (已修復 allUsersCache 在學生端為 null 的問題)
function selectArticle(key, element) {
    if (!key || !articlesCache[key]) return;

    const art = articlesCache[key];
    if (art.unlockAfterArticleId) {
        const hasDonePrereq = (studentSubmissionsCache || []).some(sub =>
            sub.username === currentUser.username &&
            sub.isActive !== false &&
            sub.diff !== 'manual_bonus' &&
            (sub.articleKey === art.unlockAfterArticleId || sub.articleId === art.unlockAfterArticleId)
        );
        if (!hasDonePrereq) {
            const reqTitle = (articlesCache[art.unlockAfterArticleId] && articlesCache[art.unlockAfterArticleId].title) || '前置篇章';
            alert(`🔒 此篇章尚未解鎖！\n\n請先完成前置篇章《${reqTitle}》，即可開啟本試煉。`);
            return;
        }
    }

    //【關鍵修正】直接使用已登入的 currentUser 物件，不再依賴 allUsersCache
    const student = currentUser; 
    if (!student) {
        alert("錯誤：找不到當前的學生登入資訊，請重新登入。");
        return;
    }

const retakeState = getStudentArticleRetakeState(key, art);
    if (retakeState.hasCompleted && !retakeState.canRetake) {
        alert("⚠️ 您已完成過本篇章，目前未開放重做。");
        populateStudentArticleDropdown();
        return;
    }

    const isRetake = retakeState.isRetake;
    const originalSubmission = retakeState.originalSubmission;

    // 重新發佈資格第一道防線：預檢積分
    if (isRetake && originalSubmission) {
        const originalScore = originalSubmission.score || 0;
        if (student.currentPoints < originalScore) {
            alert(`⚠️ 挑戰資格不符！\n\n本篇章為重新發佈，再次挑戰需要先退回前次獲得的 ${originalScore} 分。\n您目前的可用積分為 ${student.currentPoints} 分，積分不足暫時無法進行。\n\n請先閱讀其他篇章累積積分！`);
            return;
        }

        const isConfirmed = confirm(
            `【重新挑戰確認】\n\n本篇文章內容已由老師重新發佈。\n再次挑戰將會先退回您前次獲得的 ${originalScore} 積分，並以本次最終作答分數取代。\n\n確定要開始嗎？`
        );
        if (!isConfirmed) return;
    }
    // 初始化當前會話
    resetQuizSession();
    quizSession.articleKey = key;
    quizSession.isRetake = isRetake;
    quizSession.originalSubmission = originalSubmission || null;

    // 切換 UI 顯示
    document.getElementById('article-selection-card').style.display = 'none';
    document.getElementById('diff-card').style.display = 'block';

    const availDiffs = (Array.isArray(art.availableDifficulties) && art.availableDifficulties.length > 0)
        ? art.availableDifficulties
        : ['low', 'medium', 'high'];

    const multVal = (art.scoreMultiplier !== undefined && art.scoreMultiplier !== null) ? Number(art.scoreMultiplier) : 1;
    const evtBonusVal = (art.eventBonusPoints !== undefined && art.eventBonusPoints !== null) ? Number(art.eventBonusPoints) : 0;
    const diffBaseInfo = {
        low: { maxPts: 30, desc: '約150字 | 3 題 (提取與基礎)' },
        medium: { maxPts: 40, desc: '約350字 | 4 題 (推論與整合)' },
        high: { maxPts: 50, desc: '約600字 | 5 題 (評價與賞析)' }
    };
    ['low', 'medium', 'high'].forEach(d => {
        const btn = document.getElementById(`diff-${d}`);
        if (!btn) return;
        btn.classList.toggle('diff-hidden', !availDiffs.includes(d));
        const smallEl = btn.querySelector('small');
        if (smallEl && diffBaseInfo[d]) {
            const finalMax = Math.round(diffBaseInfo[d].maxPts * multVal) + evtBonusVal;
            const hasBonus = multVal > 1 || evtBonusVal > 0;
            smallEl.innerHTML = hasBonus
                ? `<span style="color:#f59e0b; font-weight:bold;">最高 ${finalMax} 分 (活動加成)</span><br>${diffBaseInfo[d].desc}`
                : `最高 ${finalMax} 分<br>${diffBaseInfo[d].desc}`;
        }
    });
    selectDifficulty(availDiffs[0]);


    const diffCardElement = document.getElementById('diff-card');
    if (diffCardElement) {
       diffCardElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}


// 重置會話與清空計時器
function resetQuizSession() {
    if (quizSession.timerInterval) {
        clearInterval(quizSession.timerInterval);
        quizSession.timerInterval = null;
    }

    quizSession = {
        articleKey: null,
        diff: 'low',
        isRetake: false,
        originalSubmission: null,
        isConfirmed: false,
        isSubmitting: false,
        pendingFinishArgs: null,
        attempts: 0,
        firstAttemptStatus: [],
        initialOptionsPicked: [],
        isUpgradeBonusEarned: false,
        timerInterval: null,
        timeSpentSeconds: 0,
        startTimeMs: 0
    };


    // 恢復 UI 控制項狀態
    document.querySelectorAll('.diff-btn').forEach(btn => {
        btn.classList.remove('disabled');
        btn.classList.remove('selected');
    });

    const confirmBtn = document.getElementById('confirm-diff-btn');
    if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.innerHTML = '<i class="fa-solid fa-bolt" style="margin-right: 6px;"></i> 拔劍！開啟試煉！';
        confirmBtn.className = 'btn btn-warning';
    }

const previewBox = document.getElementById('difficulty-preview-box');
    if (previewBox) previewBox.style.display = 'none';

    const qContainer = document.getElementById('questions-container');
    if (qContainer) qContainer.classList.remove('quiz-blurred');
    const blurNotice = document.getElementById('quiz-blur-notice');
    if (blurNotice) blurNotice.style.display = 'none';

    const resultBox = document.getElementById('quiz-result');
    if (resultBox) {
        resultBox.style.display = 'none';
        resultBox.innerHTML = '';
    }
}


// 返回篇章清單
function goBackToArticleSelection() {
    resetQuizSession();
    document.getElementById('article-selection-card').style.display = 'block';
    document.getElementById('diff-card').style.display = 'none';
    document.getElementById('article-card').style.display = 'none';
    document.getElementById('quiz-card').style.display = 'none';
    document.getElementById('quiz-result').style.display = 'none';
    document.getElementById('article-selection-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}



// ▼▼▼【請使用此區塊，完整替換舊的 selectDifficulty, unlockDifficulty, confirmDifficulty 函數】▼▼▼

// 切換難度
function selectDifficulty(diff) {
    if (quizSession.isConfirmed) return;
    quizSession.diff = diff;

    document.querySelectorAll('.diff-btn').forEach(btn => btn.classList.remove('selected'));
    const btnElem = document.getElementById(`diff-${diff}`);
    if (btnElem) btnElem.classList.add('selected');

    const article = articlesCache[quizSession.articleKey];
    const previewBox = document.getElementById('difficulty-preview-box');
    const previewTitle = document.getElementById('preview-title');
    const previewContent = document.getElementById('preview-content');
    const confirmBtn = document.getElementById('confirm-diff-btn');

    if (confirmBtn) {
        confirmBtn.innerHTML = quizSession.isRetake ? '<i class="fa-solid fa-rotate" style="margin-right: 6px;"></i> 重新挑戰！開啟試煉' : '<i class="fa-solid fa-bolt" style="margin-right: 6px;"></i> 拔劍！開啟試煉！';
        confirmBtn.className = 'btn btn-warning';
        confirmBtn.onclick = confirmDifficulty;
    }

    if (article && article.content[diff] && previewBox) {
        const diffMap = { low: '新手試煉 (Lv.1)', medium: '勇者挑戰 (Lv.2)', high: '魔王討伐 (Lv.3)' };
        previewTitle.innerText = `【預覽】${diffMap[diff]}`;
        previewContent.innerText = article.content[diff];
        previewBox.style.display = 'block';
    } else if (previewBox) {
        previewBox.style.display = 'none';
    }
}

// 確認難度，正式解鎖篇章並計時 (已修復學生端 allUsersCache 為 null 的問題)
function confirmDifficulty() {
    if (quizSession.isConfirmed) return;

    resetFontSize(); // 重設字體大小

    // 【關鍵修正】直接使用已登入的 currentUser 全域物件，不再依賴 allUsersCache
    const student = currentUser; 
    if (!student) {
        alert("錯誤：找不到當前的學生登入資訊，請重新登入。");
        goBackToArticleSelection();
        return;
    }

    // 重做防負分第二道防線：再次確認積分是否足夠
    if (quizSession.isRetake && quizSession.originalSubmission) {
        const cost = quizSession.originalSubmission.score || 0;
        if (student.currentPoints < cost) {
            alert(`⚠️ 可用積分發生變動！目前可用積分 (${student.currentPoints}) 不足抵扣重做所需的 ${cost} 分。請重選其他篇章。`);
            goBackToArticleSelection();
            return;
        }
    }

    quizSession.isConfirmed = true;
    quizSession.isUpgradeBonusEarned = (activeUpgradeBonusTarget && quizSession.diff === activeUpgradeBonusTarget);

    // 鎖定難度按鈕與確認按鈕
    document.querySelectorAll('.diff-btn').forEach(btn => btn.classList.add('disabled'));
    const confirmBtn = document.getElementById('confirm-diff-btn');
    if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.innerHTML = '<i class="fa-solid fa-shield-halved" style="margin-right: 6px;"></i> 試煉進行中';
    }

    const previewBox = document.getElementById('difficulty-preview-box');
    if (previewBox) previewBox.style.display = 'none';

    const resetImgBox = document.getElementById('article-image-container');
    if (resetImgBox) {
        resetImgBox.style.display = 'none';
        resetImgBox.innerHTML = '';
    }


    const article = articlesCache[quizSession.articleKey];
    const text = article.content[quizSession.diff];
    document.getElementById('article-title').innerText = article.title;

let metaHtml = `<span class="status-tag tag-published">${escapeReadingUiHtml(article.category || '通識')}</span> `;
    if ((article.targetClasses || []).includes(currentUser.class)) {
        metaHtml += `<span class="status-tag tag-recommend"><i class="fa-solid fa-star" style="margin-right: 4px;"></i> 本班試煉</span> `;
    }
    if (quizSession.isRetake) {
        metaHtml += `<span class="status-tag" style="background:#fefce8; color:#a16207; border: 1px solid #fef08a;"><i class="fa-solid fa-rotate" style="margin-right: 4px;"></i> 重新挑戰中</span> `;
    }
    if (quizSession.isUpgradeBonusEarned) {
        metaHtml += `<span class="status-tag tag-recommend" style="background:#f43f5e; color:white;"><i class="fa-solid fa-fire" style="margin-right: 4px;"></i> 升級懸賞 (+10分)</span> `;
    }
    document.getElementById('article-meta-badge').innerHTML = metaHtml;

    const articleImgBox = document.getElementById('article-image-container');
    if (articleImgBox) {
        const rawImgUrl = (article && article.imageUrl) ? String(article.imageUrl).trim() : '';
        const safeImgUrl = (typeof window.sanitizeHttpUrl === 'function')
            ? window.sanitizeHttpUrl(rawImgUrl)
            : (/^https?:\/\//i.test(rawImgUrl) ? rawImgUrl : '');
        if (safeImgUrl) {
            const safeCaption = article.imageCaption ? escapeReadingUiHtml(article.imageCaption) : '';
            const safeAlt = escapeReadingUiHtml(article.imageCaption || article.title || '文章配圖');
            articleImgBox.innerHTML = `<img src="${escapeReadingUiHtml(safeImgUrl)}" alt="${safeAlt}" loading="lazy">` +
                (safeCaption ? `<div class="article-image-caption">${safeCaption}</div>` : '');
            articleImgBox.style.display = 'block';
        } else {
            articleImgBox.innerHTML = '';
            articleImgBox.style.display = 'none';
        }
    }


    document.getElementById('article-body').innerText = text;

    document.getElementById('current-word-count').innerText = `篇章字數: ${text.length} 字`;

    document.getElementById('quiz-placeholder').style.display = 'none';
    document.getElementById('article-card').style.display = 'block';
    document.getElementById('quiz-card').style.display = 'block';

    renderQuestionsForCurrentSession();
    startReadingTimer(article.times[quizSession.diff], article.blurMode || 'none');
}




// 同步選項高亮樣式（相容不支援 CSS :has() 的舊款 iPadOS 15.3 及以下裝置）
function syncOptionSelectedClass(radioEl) {
    if (!radioEl || !radioEl.name) return;
    document.querySelectorAll(`input[name="${radioEl.name}"]`).forEach(input => {
        const label = input.closest('.option-label');
        if (label) {
            label.classList.toggle('selected-option', input.checked);
        }
    });
}

// 根據當前 Session 渲染題目
function renderQuestionsForCurrentSession() {
    const container = document.getElementById('questions-container');
    const questions = articlesCache[quizSession.articleKey].quizzes[quizSession.diff] || [];
    const escapeReadingHtml = escapeReadingUiHtml;
    let tempHtml = '';
    questions.forEach((qObj, qIdx) => {
        const pirlsInfo = PIRLS_LABELS[qObj.level] || { name: '閱讀理解', class: 'pirls-retrieval' };
        let singleHtml = `
            <div class="quiz-item-box" id="q-card-${qIdx}">
                <span class="pirls-badge ${pirlsInfo.class}">PIRLS 維度：${escapeReadingHtml(pirlsInfo.name)}</span>
                <p style="margin: 4px 0 10px 0; font-weight:600;">第 ${qIdx + 1} 題：${escapeReadingHtml(qObj.q)}</p>
                <div>
        `;
        qObj.options.forEach((opt, oIdx) => {
            singleHtml += `
                <label class="option-label" id="label-q${qIdx}-o${oIdx}">
                    <input type="radio" name="q${qIdx}" value="${oIdx}" onchange="syncOptionSelectedClass(this)"> ${escapeReadingHtml(opt)}
                </label>
            `;
        });
        singleHtml += `
                </div>
                <div class="hint-box" id="hint-q${qIdx}">${escapeReadingHtml(qObj.hint || '💡 提示：請重新細讀文本相關細節。')}</div>
            </div>
        `;
        tempHtml += singleHtml;
    });
    container.innerHTML = tempHtml;
}

function updateQuizBlurState(timeLeft, unlockAtSec, blurMode) {
    const qContainer = document.getElementById('questions-container');
    if (!qContainer) return;

    let notice = document.getElementById('quiz-blur-notice');
    if (!notice && qContainer.parentNode) {
        notice = document.createElement('div');
        notice.id = 'quiz-blur-notice';
        notice.className = 'quiz-blur-notice';
        qContainer.parentNode.insertBefore(notice, qContainer);
    }

    const shouldBlur = (blurMode === 'half' || blurMode === 'full') && timeLeft > unlockAtSec;
    if (shouldBlur) {
        qContainer.classList.add('quiz-blurred');
        if (notice) {
            const waitSec = Math.max(0, timeLeft - unlockAtSec);
            notice.innerHTML = `<i class="fa-solid fa-eye-slash" style="margin-right: 6px;"></i> 專注閱讀模式：請先細閱左側文章，題目將於 <strong>${waitSec}</strong> 秒後自動清晰解鎖。`;
            notice.style.display = 'block';
        }
    } else {
        qContainer.classList.remove('quiz-blurred');
        if (notice) notice.style.display = 'none';
    }
}

function startReadingTimer(seconds, blurMode = 'none') {
    const totalSec = Number(seconds) || 0;
    let timeLeft = totalSec;
    quizSession.timeSpentSeconds = 0;
    quizSession.startTimeMs = Date.now();
    const unlockAtSec = blurMode === 'half' ? Math.floor(totalSec / 2) : (blurMode === 'full' ? 0 : totalSec + 1);
    const submitBtn = document.getElementById('quiz-submit-btn');
    submitBtn.disabled = true;

    function renderTime() {
        const mins = Math.floor(timeLeft / 60);
        const secs = timeLeft % 60;
        const fmt = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        document.getElementById('timer-text').innerText = fmt;
        if (timeLeft > 0) {
            submitBtn.innerHTML = `<i class="fa-solid fa-hourglass-half" style="margin-right: 6px;"></i> 蓄力詠唱中 (${fmt})`;
        }
        updateQuizBlurState(timeLeft, unlockAtSec, blurMode);
    }

    renderTime();
    if (quizSession.timerInterval) clearInterval(quizSession.timerInterval);

    quizSession.timerInterval = setInterval(() => {
        timeLeft--;
        quizSession.timeSpentSeconds++;
        renderTime();
        if (timeLeft <= 0) {
            clearInterval(quizSession.timerInterval);
            quizSession.timerInterval = null;
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles" style="margin-right: 6px;"></i> 發動攻擊！提交答案';
            document.getElementById('pace-hint').innerHTML = '<i class="fa-solid fa-check-double" style="color: #10b981; margin-right: 6px;"></i> 蓄力完成！可隨時破解機關。';
        }
    }, 1000);
}


// 略過計時器
function skipTimer() {
    if (quizSession.timerInterval) {
        clearInterval(quizSession.timerInterval);
        quizSession.timerInterval = null;
    }
    updateQuizBlurState(0, 0, 'none');
    document.getElementById('timer-text').innerText = '00:00 (已略過)';
    const submitBtn = document.getElementById('quiz-submit-btn');
    submitBtn.disabled = false;
    submitBtn.innerText = '🚀 提交答案並進行素養診斷';
    document.getElementById('pace-hint').innerText = '🎉 沉浸時間完成！可隨時作答。';
}


// 提交測驗與補答處理 (已加入自動捲動至首個錯誤題目的功能 + 防連點鎖定 + 失敗重試通道)
function submitQuiz() {
    if (quizSession.isSubmitting) return;

    // 若前次結算寫入失敗，允許學生點擊「儲存失敗，請重試」直接重送已鎖定的作答結果
    if (quizSession.pendingFinishArgs) {
        const retryArgs = quizSession.pendingFinishArgs;
        quizSession.isSubmitting = true;
        finishArticleQuiz(retryArgs.earned, retryArgs.isPerfect, retryArgs.pickedArr, retryArgs.upgradeBonus);
        return;
    }

    if (quizSession.attempts >= 2) return; // 已經完成補答

    const questions = articlesCache[quizSession.articleKey]?.quizzes[quizSession.diff] || [];
    let allAnswered = true;
    for (let i = 0; i < questions.length; i++) {
        if (!document.querySelector(`input[name="q${i}"]:checked`)) {
            allAnswered = false;
            break;
        }
    }
    if (!allAnswered) {
        alert('⚠️ 請回答所有題目後再行提交！');
        return;
    }

    const resultBox = document.getElementById('quiz-result');
    if (resultBox) resultBox.style.display = 'block';

    let pickedArr = [];
    questions.forEach((q, i) => {
        const checkedOption = document.querySelector(`input[name="q${i}"]:checked`);
        pickedArr.push(parseInt(checkedOption.value));
    });

    // 若本次提交將直接進入結算（首次全對，或第二次補答），立即上鎖防止連點
    const willFinishNow = (quizSession.attempts === 1) || questions.every((item, i) => pickedArr[i] === item.correct);
    if (willFinishNow) {
        quizSession.isSubmitting = true;
        const submitBtn = document.getElementById('quiz-submit-btn');
        if (submitBtn) submitBtn.disabled = true;
    }

    try {
        const artObj = articlesCache[quizSession.articleKey] || {};
        const mult = (artObj.scoreMultiplier !== undefined && artObj.scoreMultiplier !== null) ? Number(artObj.scoreMultiplier) : 1;
        const evtBonus = (artObj.eventBonusPoints !== undefined && artObj.eventBonusPoints !== null) ? Number(artObj.eventBonusPoints) : 0;

        // 第一次提交（補答提示前，鎖定記錄第一反應作答選項）

        if (quizSession.attempts === 0) {
            quizSession.firstAttemptStatus = [];
            quizSession.initialOptionsPicked = [...pickedArr];
            let allCorrect = true;
            let firstIncorrectIndex = -1;

            questions.forEach((item, i) => {
                const isCorrect = (pickedArr[i] === item.correct);
                quizSession.firstAttemptStatus.push(isCorrect);
                const label = document.getElementById(`label-q${i}-o${pickedArr[i]}`);
                const hintDiv = document.getElementById(`hint-q${i}`);
                
                if (isCorrect) {
                    if (label) label.classList.add('correct');
                    if (hintDiv) hintDiv.style.display = 'none';
                    
                    // 鎖定該題的所有選項，不讓學生在補答階段修改已答對的題目
                    document.querySelectorAll(`input[name="q${i}"]`).forEach(radio => {
                        radio.disabled = true;
                    });
                } else {
                    if (label) label.classList.add('incorrect');
                    if (hintDiv) hintDiv.style.display = 'block';
                    allCorrect = false;
                    
                    if (firstIncorrectIndex === -1) {
                        firstIncorrectIndex = i;
                    }
                }
            });

                if (allCorrect) {
                quizSession.attempts = 2; // 首次即全對
                let earned = Math.round((questions.length * 10) * mult) + evtBonus;
                let bonus = quizSession.isUpgradeBonusEarned ? 10 : 0;
                earned += bonus;
                finishArticleQuiz(earned, true, pickedArr, bonus);
            } else {

                // 首答有錯，提供補答機會
                quizSession.attempts = 1;
                if (resultBox) {
                    resultBox.style.backgroundColor = '#fffbeb';
                    resultBox.style.border = '1px solid #fde68a';
                    resultBox.style.color = '#92400e';
                    resultBox.innerHTML = `<i class="fa-solid fa-triangle-exclamation" style="margin-right: 6px;"></i> <strong>機關尚未完全破解！</strong><br>已為您解鎖「<i class="fa-regular fa-lightbulb"></i> 智者線索」。您有 <strong>1 次補答機會</strong>（補答正確每題仍可獲 5 分），請參考線索後重新修正！`;
                }
                const submitBtn = document.getElementById('quiz-submit-btn');
                if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-rotate" style="margin-right: 6px;"></i> 再次發動攻擊！提交補答';

                if (firstIncorrectIndex !== -1) {
                    const firstIncorrectElement = document.getElementById(`q-card-${firstIncorrectIndex}`);
                    if (firstIncorrectElement) {
                        firstIncorrectElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                }
            }
        } 
        // 第二次提交（補答）
        else if (quizSession.attempts === 1) {
            quizSession.attempts = 2;
            let totalEarned = 0;

            questions.forEach((item, i) => {
                const isCorrect = (pickedArr[i] === item.correct);
                if (quizSession.firstAttemptStatus[i]) {
                    totalEarned += 10; // 首答正確 10 分
                } else if (isCorrect) {
                    totalEarned += 5;  // 補答正確 5 分
                }

                // 標註正確選項
                const correctLabel = document.getElementById(`label-q${i}-o${item.correct}`);
                if (correctLabel) correctLabel.classList.add('correct');

                if (!isCorrect) {
                    const incorrectLabel = document.getElementById(`label-q${i}-o${pickedArr[i]}`);
                    if (incorrectLabel) incorrectLabel.classList.add('incorrect');
                }

                const hintDiv = document.getElementById(`hint-q${i}`);
                if (hintDiv) hintDiv.style.display = 'none';
            });

            totalEarned = Math.round(totalEarned * mult) + evtBonus;
            let bonus = quizSession.isUpgradeBonusEarned ? 10 : 0;
            totalEarned += bonus;
            finishArticleQuiz(totalEarned, false, pickedArr, bonus);
        }
    } catch (error) {
        console.error("提交測驗時發生錯誤：", error);
        quizSession.isSubmitting = false;
        alert("系統處理答案時發生錯誤，請聯絡老師協助查看！");
    }
}


async function finishArticleQuiz(earned, isPerfect, pickedArr, upgradeBonus = 0) {
    const submitButton = document.getElementById('quiz-submit-btn');
    quizSession.pendingFinishArgs = { earned, isPerfect, pickedArr, upgradeBonus };
    try {
        // 1. 立即更新 UI，防止重複點擊
        if (quizSession.timerInterval) {
            clearInterval(quizSession.timerInterval);
            quizSession.timerInterval = null;
        }
        document.querySelectorAll('#questions-container input[type="radio"]').forEach(i => i.disabled = true);
        if (submitButton) {
            submitButton.disabled = true;
            submitButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 正在為您儲存進度...';
        }

        // 2. 準備要寫入資料庫的數據
        const student = currentUser;
        if (!student) throw new Error("結算時找不到學生登入資訊。");
        const art = articlesCache[quizSession.articleKey];
        if (!art) throw new Error("結算時找不到文章資料。");

        if (!quizSession.submissionNonce) {
            quizSession.submissionNonce = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        }

        // 準備新的作答紀錄 Payload
        const newSubmissionData = {
            username: currentUser.username,
            name: currentUser.name,
            class: student.class || '未設定',
            seat: student.seat || '未設定',
            academicYear: typeof getCurrentAcademicYear === 'function' ? getCurrentAcademicYear() : '2023-2024',
            articleKey: quizSession.articleKey,
            articleTitle: art.title || '',
            diff: quizSession.diff,
            timeSec: quizSession.startTimeMs
                ? Math.max(0, Math.round((Date.now() - quizSession.startTimeMs) / 1000))
                : (quizSession.timeSpentSeconds || 0),
            score: earned,

            isPerfect: isPerfect,
            upgradeBonus: upgradeBonus,
            submittedAt: typeof getFormattedCurrentDate === 'function' ? getFormattedCurrentDate() : new Date().toLocaleString('sv-SE').replace('T', ' '),
            isActive: true,
            isFirstAttempt: !quizSession.isRetake,
            submissionNonce: quizSession.submissionNonce,
            optionsPicked: pickedArr,
            initialOptionsPicked: (Array.isArray(quizSession.initialOptionsPicked) && quizSession.initialOptionsPicked.length === pickedArr.length)
                ? [...quizSession.initialOptionsPicked]
                : [...pickedArr]
        };

        // 3. 處理「重做挑戰」的舊紀錄 ID 與需扣回的舊分數
        let oldSubmissionId = null;
        let oldScoreToDeduct = 0;
        let resultMessage = `${isPerfect ? '<i class="fa-solid fa-crown" style="color: #eab308; margin-right: 6px;"></i> <strong>完美一擊！首答全破！</strong>' : '<i class="fa-solid fa-flag-checkered" style="margin-right: 6px;"></i> <strong>地下城試煉完成！</strong>'}<br>本次試煉共獲得：<strong>+${earned}</strong> 魔法金幣。`;

        if (quizSession.isRetake && quizSession.originalSubmission) {
            oldScoreToDeduct = parseInt(quizSession.originalSubmission.score) || 0;
            oldSubmissionId = quizSession.originalSubmission.id;
            resultMessage = `<i class="fa-solid fa-rotate" style="margin-right: 6px;"></i> <strong>重新挑戰成功！</strong><br>已更新冒險紀錄，並重新計入 <strong>+${earned}</strong> 魔法金幣。`;
        }

        // 4. 呼叫新版交易 API（由伺服器讀取最新餘額後計算加減，並具備防重冪等鎖）
        const txResult = await dbBatchSubmitQuiz(
            student.username,
            newSubmissionData,
            oldSubmissionId,
            newSubmissionData.score,
            oldScoreToDeduct
        );

        // 5. 資料庫寫入成功後，使用伺服器回傳的最新數據去重更新本地快取
        const newSubmissionId = txResult.submissionId;
        const finalSubData = { id: newSubmissionId, ...(txResult.enrichedSubmission || newSubmissionData) };
        currentUser.totalPoints = txResult.newTotalPoints;
        currentUser.currentPoints = txResult.newCurrentPoints;

        const existingSubIdx = studentSubmissionsCache.findIndex(s => s.id === newSubmissionId);
        if (existingSubIdx !== -1) {
            studentSubmissionsCache[existingSubIdx] = finalSubData;
        } else {
            studentSubmissionsCache.unshift(finalSubData);
        }

        if (quizSession.isRetake && quizSession.originalSubmission) {
            const oldSub = studentSubmissionsCache.find(s => s.id === quizSession.originalSubmission.id);
            if (oldSub) oldSub.isActive = false;
        }

        // 6. 寫入成功，清除待重試緩存並更新介面（對接全域 sanitizeHttpUrl 與 escapeHtml）
        quizSession.pendingFinishArgs = null;
        if (submitButton) submitButton.innerHTML = '<i class="fa-solid fa-check" style="margin-right: 6px;"></i> 試煉已完成';

        const escapeSafe = escapeReadingUiHtml;
        const rawFullLink = (art && art.fullArticleLink) ? String(art.fullArticleLink).trim() : '';
        const validatedLink = (typeof window.sanitizeHttpUrl === 'function')
            ? window.sanitizeHttpUrl(rawFullLink)
            : (/^https?:\/\//i.test(rawFullLink) ? rawFullLink : '');
        const safeFullLink = validatedLink ? escapeSafe(validatedLink) : '';
        const bonusMsg = upgradeBonus > 0 ? `<br><span style="color:#e11d48; font-weight:bold;"><i class="fa-solid fa-fire" style="margin-right: 4px;"></i> 恭喜達成升級懸賞！額外獲得 +${upgradeBonus} 魔法金幣！</span>` : '';
        const linkBtnHtml = safeFullLink ? `<a href="${safeFullLink}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" style="margin-top:10px; margin-left:8px; text-decoration:none;"><i class="fa-solid fa-book-atlas" style="margin-right: 4px;"></i> 查閱完整古籍</a>` : '';
        const libraryHtml = (art && art.libraryCallNumber) ? `
            <div style="margin-top:12px; padding: 10px; background: #fffbeb; border: 2px dashed #facc15; color: #92400e; border-radius: 8px; text-align: left;">
                <i class="fa-solid fa-book" style="color:#d97706; font-size:1.2em; margin-right:6px;"></i>
                <strong>好消息！本校圖書館有實體書。</strong><br>
                歡迎同學前往圖書館借閱，索書號：<strong style="font-size:1.2em; background:#fde68a; padding:2px 8px; border-radius:4px; margin-left:6px;">${escapeSafe(art.libraryCallNumber)}</strong>
            </div>` : '';

        const unlockedList = Object.entries(articlesCache || {}).filter(([k, a]) =>
            a && a.unlockAfterArticleId === quizSession.articleKey &&
            (a.status === 'published' || (a.status === 'scheduled' && a.publishTime))
        );
        const unlockedHtml = unlockedList.length > 0 ? `
            <div style="margin-top:12px; padding: 12px; background: #fef3c7; border: 2px solid #f59e0b; color: #92400e; border-radius: 8px; text-align: left;">
                <strong><i class="fa-solid fa-unlock-keyhole" style="margin-right: 6px;"></i> 恭喜！您已解鎖全新篇章：</strong>
                <div style="margin-top: 8px; display: flex; flex-wrap: wrap; gap: 8px;">
                    ${unlockedList.map(([uKey, uArt]) => `
                        <button type="button" class="btn btn-warning btn-sm" onclick="jumpToUnlockedArticle('${escapeReadingUiJsStr(uKey)}')">
                            🔓 立即前往挑戰《${escapeReadingUiHtml(uArt.title || '新篇章')}》
                        </button>
                    `).join('')}
                </div>
            </div>` : '';

        const resultBox = document.getElementById('quiz-result');
        if (resultBox) {
            resultBox.style.display = 'block';
            resultBox.style.backgroundColor = '#ecfdf5';
            resultBox.style.border = '1px solid #a7f3d0';
            resultBox.style.color = '#065f46';
            resultBox.innerHTML = `
                ${resultMessage}${bonusMsg}<br>
                學年累計總積點：<strong>${currentUser.totalPoints}</strong> | 現可用點數：<strong>${currentUser.currentPoints}</strong>。<br>
                ${unlockedHtml}
                <button type="button" class="btn btn-purple btn-sm" style="margin-top:10px;" onclick="handleNextArticleAfterCompletion()"><i class="fa-solid fa-book-open"></i> 繼續探索其他試煉卷軸</button>
                ${linkBtnHtml}
                ${libraryHtml}
            `;
        }


        // 7. 更新分數、徽章，並觸發連續滿分檢查
        updatePointsDisplay();
        if (typeof renderStudentBadges === 'function') renderStudentBadges();

        const mySubs = studentSubmissionsCache.filter(s => s.username === currentUser.username && s.isActive !== false && s.diff !== 'manual_bonus');
        if (mySubs.length >= 3 && isPerfect) {
            const recent3 = mySubs.slice(0, 3);
            const allSameDiff = recent3.every(s => s.diff === quizSession.diff);
            const allPerfect = recent3.every(s => s.isPerfect === true);
            if (allSameDiff && allPerfect && (quizSession.diff === 'low' || quizSession.diff === 'medium')) {
                if (resultBox) resultBox.style.display = 'none';
                if (typeof showStreakModal === 'function') showStreakModal(quizSession.diff, art);
            }
        }

    } catch (error) {
        console.error("結算測驗時發生錯誤：", error);
        quizSession.isSubmitting = false;
        const errMsg = (error && error.message)
            ? error.message
            : '<i class="fa-solid fa-rotate" style="margin-right: 6px;"></i> 傳送失敗，請檢查連線後重試。';
        alert(`❌ 儲存失敗：\n\n${errMsg}`);
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.innerHTML = '<i class="fa-solid fa-rotate" style="margin-right: 6px;"></i> 傳送失敗，請重試';
        }
    }
}


// 點擊「繼續挑戰其他篇章」返回主選單
function handleNextArticleAfterCompletion() {
    resetQuizSession();

    document.getElementById('diff-card').style.display = 'none';
    document.getElementById('article-card').style.display = 'none';
    document.getElementById('quiz-card').style.display = 'none';
    document.getElementById('quiz-result').style.display = 'none';

    // 重新載入列表（此時不可重做的文章會被徹底隱藏）
    populateStudentArticleDropdown();

    document.getElementById('article-selection-card').style.display = 'block';
    document.getElementById('article-selection-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function jumpToUnlockedArticle(targetKey) {
    handleNextArticleAfterCompletion();
    if (targetKey && articlesCache[targetKey]) {
        selectArticle(targetKey);
    }
}
window.jumpToUnlockedArticle = jumpToUnlockedArticle;


// 統一判定學生對指定篇章的作答與重做資格（支援預建 Map 索引或陣列掃描，以毫秒比對）
function getStudentArticleRetakeState(key, art, latestSubMap = null) {
    if (!currentUser || !art) {
        return { hasCompleted: false, canRetake: false, isRetake: false, originalSubmission: null };
    }

    const getTimeMs = (str) => (typeof parseTimestampMs === 'function')
        ? parseTimestampMs(str)
        : (new Date(String(str || '').replace(/\//g, '-').replace(' ', 'T')).getTime() || 0);

    let latestSub = null;
    if (latestSubMap instanceof Map) {
        latestSub = latestSubMap.get(key) || null;
    } else {
        const myActiveSubs = (studentSubmissionsCache || []).filter(sub =>
            sub.username === currentUser.username &&
            sub.isActive !== false &&
            sub.diff !== 'manual_bonus' &&
            (sub.articleKey === key || sub.articleId === key)
        );
        if (myActiveSubs.length > 0) {
            myActiveSubs.sort((a, b) => getTimeMs(b.submittedAt) - getTimeMs(a.submittedAt));
            latestSub = myActiveSubs[0];
        }
    }

    if (!latestSub) {
        return { hasCompleted: false, canRetake: false, isRetake: false, originalSubmission: null };
    }

    if (!art.allowRetake) {
        return { hasCompleted: true, canRetake: false, isRetake: false, originalSubmission: latestSub };
    }

    const lastSubMs = getTimeMs(latestSub.submittedAt);
    const articleModMs = getTimeMs(art.lastModified);
    const canRetake = articleModMs > lastSubMs;

    return {
        hasCompleted: true,
        canRetake: canRetake,
        isRetake: canRetake,
        originalSubmission: canRetake ? latestSub : null
    };
}