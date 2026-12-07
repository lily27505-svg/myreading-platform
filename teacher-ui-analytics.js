/* ========================================================
   [Tab 1: 數據診斷] (Analytics)
======================================================== */
function switchAnalyticsSubView(view, element) {
    currentAnalyticsSubView = view;
    document.querySelectorAll('#teacher-analytics .sub-tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById('subview-by-article').style.display = view === 'by-article' ? 'block' : 'none';
    document.getElementById('subview-by-student').style.display = view === 'by-student' ? 'block' : 'none';
    document.getElementById('subview-by-class').style.display = view === 'by-class' ? 'block' : 'none';
    const lbEl = document.getElementById('subview-leaderboard');
    if (lbEl) lbEl.style.display = view === 'leaderboard' ? 'block' : 'none';
    if (element) element.classList.add('active');

    if (view === 'by-article') {
        const pk = document.getElementById('teacher-article-picker');
        if (pk && pk.value) renderArticleAnalytics(pk.value);
    }
    if (view === 'by-student') {
        const pk = document.getElementById('teacher-student-picker');
        if (pk && pk.value) renderStudentAnalytics(pk.value);
    }
    if (view === 'by-class') {
        renderMultiClassAnalytics();
    }
    if (view === 'leaderboard' && typeof renderTeacherLeaderboard === 'function') {
        renderTeacherLeaderboard();
    }
}

function escapeAnalyticsHtml(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeAnalyticsJsStr(str) {
    if (typeof window.escapeJsStr === 'function') return window.escapeJsStr(str);
    return escapeAnalyticsHtml(
        String(str == null ? '' : str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
    );
}

function formatAnalyticsTitleHtml(rawTitle, isManualBonus) {
    const bonusIconPrefix = '<i class="fa-solid fa-hand-holding-heart"></i>';
    const str = String(rawTitle ?? '');
    if (isManualBonus && str.startsWith(bonusIconPrefix)) {
        return bonusIconPrefix + escapeAnalyticsHtml(str.slice(bonusIconPrefix.length));
    }
    return escapeAnalyticsHtml(str);
}

function isFirstAttemptSubmission(sub) {
    if (!sub) return false;
    if (sub.isFirstAttempt === false) return false;
    return true;
}

function getDiagnosticOptionsPicked(sub) {
    if (!sub) return [];
    if (Array.isArray(sub.initialOptionsPicked) && sub.initialOptionsPicked.length > 0) {
        return sub.initialOptionsPicked;
    }
    return Array.isArray(sub.optionsPicked) ? sub.optionsPicked : [];
}

function filterFirstAttemptSubmissions(subs) {
    const earliestQuizByUserArticle = new Map();
    const parseTime = (val) => {
        if (typeof parseTimestampMs === 'function') return parseTimestampMs(val);
        const ms = new Date(String(val || '').replace(' ', 'T')).getTime();
        return Number.isNaN(ms) ? 0 : ms;
    };

    (subs || []).forEach(s => {
        if (!isFirstAttemptSubmission(s) || s.diff === 'manual_bonus') return;

        const key = `${s.username}__${s.articleKey}`;
        const existing = earliestQuizByUserArticle.get(key);
        if (!existing) {
            earliestQuizByUserArticle.set(key, s);
            return;
        }

        if (s.isFirstAttempt === true && existing.isFirstAttempt !== true) {
            earliestQuizByUserArticle.set(key, s);
            return;
        }
        if (existing.isFirstAttempt === true && s.isFirstAttempt !== true) {
            return;
        }

        const sMs = parseTime(s.submittedAt);
        const exMs = parseTime(existing.submittedAt);
        if (sMs > 0 && (exMs === 0 || sMs < exMs)) {
            earliestQuizByUserArticle.set(key, s);
        }
    });

    return (subs || []).filter(s => {
        if (!isFirstAttemptSubmission(s)) return false;
        if (s.diff === 'manual_bonus') return true;
        return earliestQuizByUserArticle.get(`${s.username}__${s.articleKey}`) === s;
    });
}

function buildAnalyticsPerformanceIndex(filteredSubs) {
    const userMap = new Map();
    const firstAttemptSubs = filterFirstAttemptSubmissions(filteredSubs);
    const createEmptyStats = () => ({
        retrieval: { total: 0, correct: 0 },
        inference: { total: 0, correct: 0 },
        interpretation: { total: 0, correct: 0 },
        evaluation: { total: 0, correct: 0 }
    });

    firstAttemptSubs.forEach(s => {
        if (!s || !s.username) return;
        let entry = userMap.get(s.username);
        if (!entry) {
            entry = { subs: [], stats: createEmptyStats(), totalTimeSec: 0 };
            userMap.set(s.username, entry);
        }
        entry.subs.push(s);
        if (s.timeSec !== undefined && s.timeSec !== null && !isNaN(s.timeSec)) {
            entry.totalTimeSec += Number(s.timeSec);
        }
        const art = articlesCache[s.articleKey];
        if (art && art.quizzes && art.quizzes[s.diff]) {
            const diagPicked = getDiagnosticOptionsPicked(s);
            art.quizzes[s.diff].forEach((q, idx) => {
                const lvl = q.level || 'retrieval';
                if (!entry.stats[lvl]) entry.stats[lvl] = { total: 0, correct: 0 };
                entry.stats[lvl].total++;
                if (diagPicked[idx] === q.correct) {
                    entry.stats[lvl].correct++;
                }
            });
        }
    });

    return userMap;
}

function renderTeacherClassFilterCheckboxes() {
    const container = document.getElementById('class-filter-container');
    if (!container) return;
    const classes = getAllExistingClasses();
    container.innerHTML = classes.map(c => {
        const safeClass = escapeAnalyticsHtml(c);
        return `
            <label style="cursor:pointer; margin-left: 8px;">
                <input type="checkbox" class="class-filter-chk" value="${safeClass}" checked onchange="renderMultiClassAnalytics()"> ${safeClass} 班
            </label>
        `;
    }).join('');
}

function toggleAllClassFilters(checked) {
    document.querySelectorAll('.class-filter-chk').forEach(chk => chk.checked = checked);
    renderMultiClassAnalytics();
}

function populateTeacherArticlePickers() {
    const picker = document.getElementById('teacher-article-picker');
    if (!picker) return;
    picker.innerHTML = Object.keys(articlesCache).map(key => {
        const art = articlesCache[key] || {};
        return `<option value="${escapeAnalyticsHtml(key)}">${escapeAnalyticsHtml(art.title)} [${escapeAnalyticsHtml(art.category || '通識')}]</option>`;
    }).join('');
}

function populateTeacherStudentPickers(classFilter = 'ALL') {
    const picker = document.getElementById('teacher-student-picker');
    if (!picker) return;
    
    let list = [...(allUsersCache || [])].filter(st => {
        const stClass = String(st.class || '').toUpperCase().trim();
        if (stClass === 'TEACHER' || stClass === 'ADMIN') return false;
        if (classFilter !== 'ALL' && stClass !== String(classFilter).toUpperCase().trim()) return false;
        return true;
    });

    list.sort((a, b) => {
        const classA = String(a.class || '').toUpperCase().trim();
        const classB = String(b.class || '').toUpperCase().trim();
        if (classA !== classB) return classA.localeCompare(classB);
        return (parseInt(a.seat, 10) || 0) - (parseInt(b.seat, 10) || 0);
    });

    picker.innerHTML = list.map(st => {
        const seatStr = st.seat ? (st.seat + '號') : '';
        return `<option value="${escapeAnalyticsHtml(st.username)}">${escapeAnalyticsHtml(st.class || '')} ${escapeAnalyticsHtml(seatStr)} - ${escapeAnalyticsHtml(st.name)} (${escapeAnalyticsHtml(st.username)})</option>`;
    }).join('');
}


function filterTeacherStudentPicker(classFilter) {
    populateTeacherStudentPickers(classFilter);
    const picker = document.getElementById('teacher-student-picker');
    const container = document.getElementById('student-analytics-content');
    if (picker && picker.value) {
        renderStudentAnalytics(picker.value);
    } else if (container) {
        container.innerHTML = '<p style="color:#64748b; padding:15px;">該班級暫無學生資料。</p>';
    }
}

function renderArticleAnalytics(keyParam) {
    const key = keyParam || document.getElementById('teacher-article-picker').value;
    if(!key) return;
    const container = document.getElementById('article-analytics-content');
    const classFilter = document.getElementById('teacher-article-class-picker') ? document.getElementById('teacher-article-class-picker').value : 'ALL';
    const art = articlesCache[key];
    if (!art) { container.innerHTML = '<p style="color:#64748b;">尚無該篇章資料</p>'; return; }
    
    const normClassFilter = String(classFilter || 'ALL').toUpperCase().trim();
    let subs = filterFirstAttemptSubmissions(getFilteredSubmissions()).filter(s => s.articleKey === key);
    if (normClassFilter !== 'ALL') {
        subs = subs.filter(s => String(s.class || '').toUpperCase().trim() === normClassFilter);
    }

    const safeScopeText = classFilter === 'ALL' ? '全校' : `${escapeAnalyticsHtml(classFilter)}班`;
    let html = `<div class="stat-card" style="margin-bottom:15px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div><h3 style="margin:0; color:#1e3a8a;">📖 ${escapeAnalyticsHtml(art.title)} <span class="status-tag tag-published">${escapeAnalyticsHtml(art.category || '通識')}</span></h3>
            <small style="color:#64748b;">篩選範圍：<strong style="color:#b45309;">${safeScopeText}</strong> | 首測完成：<strong>${subs.length}</strong> 人（PIRLS 診斷基準：僅採計首次測驗「補答提示前」初選答案，排除重做）</small></div>
            <button type="button" class="btn btn-sm btn-purple" onclick="previewArticle('${escapeAnalyticsJsStr(key)}')">👁️ 預覽文章</button></div>`;

    ['low', 'medium', 'high'].forEach(diff => {
        const diffSubs = subs.filter(s => s.diff === diff);
        const questions = (art.quizzes && art.quizzes[diff]) ? art.quizzes[diff] : [];

        const validTimes = diffSubs.filter(s => s.timeSec !== undefined && s.timeSec !== null && !isNaN(s.timeSec)).map(s => Number(s.timeSec));
        const avgTime = validTimes.length > 0 ? Math.round(validTimes.reduce((a,b)=>a+b, 0) / validTimes.length) : null;
        const avgTimeStr = avgTime !== null ? formatTimeDisplay(avgTime) : '紙本/無紀錄';

        html += `<div style="margin-top: 15px; border:1px solid #e2e8f0; border-radius:8px; padding:14px; background:#fff;">
                <div style="display:flex; justify-content:space-between; margin-bottom:10px;"><h5 style="margin:0;">${diff === 'low' ? '🟢 初階' : (diff === 'medium' ? '🟡 進階' : '🔴 高階')}</h5>
                <small>首測人數：${diffSubs.length} | 題數：${questions.length} | 平均用時：<strong style="color:#0369a1;">${avgTimeStr}</strong></small></div>`;
        if (questions.length === 0) { html += `<p>無題目。</p>`; } else {
            html += `<table class="data-table diag-table"><thead><tr><th>維度</th><th>題目</th><th>首測答對率</th><th>初選選項分佈</th></tr></thead><tbody>`;
            questions.forEach((qObj, qIdx) => {
                let corr = 0; let optCounts = Array((qObj.options || []).length).fill(0);
                diffSubs.forEach(s => {
                    const diagPicked = getDiagnosticOptionsPicked(s);
                    const pk = diagPicked[qIdx] !== undefined ? diagPicked[qIdx] : null;
                    if (Number.isInteger(pk) && pk >= 0 && pk < optCounts.length) {
                        optCounts[pk]++;
                        if (pk === qObj.correct) corr++;
                    }
                });
                const acc = diffSubs.length > 0 ? Math.round((corr / diffSubs.length) * 100) : 0;
                let optsHtml = ''; (qObj.options || []).forEach((opt, oIdx) => { optsHtml += `<div>${String.fromCharCode(65+oIdx)}: ${diffSubs.length > 0 ? Math.round((optCounts[oIdx]/diffSubs.length)*100) : 0}% (${optCounts[oIdx]}人)</div>`; });
                html += `<tr><td>${escapeAnalyticsHtml(PIRLS_LABELS[qObj.level]?.name || '')}</td><td><strong>${escapeAnalyticsHtml(qObj.q)}</strong></td><td><strong style="color:${acc >= 60 ? '#166534' : '#dc2626'}">${acc}%</strong></td><td>${optsHtml}</td></tr>`;
            }); html += `</tbody></table>`;
        } html += `</div>`;
    }); container.innerHTML = html;
}


function renderStudentAnalytics(username) {
    const container = document.getElementById('student-analytics-content');
    const st = allUsersCache.find(r => r.username === username);
    if (!st) return;
    
    const subs = getFilteredSubmissions().filter(s => s.username === username);
    const levelStats = calculateStudentPirlsStats(username, subs);
    
    let diffCounts = { low: 0, medium: 0, high: 0, manual_bonus: 0 };
    let totalTimeSec = 0;
    subs.forEach(s => {
        if (diffCounts[s.diff] !== undefined) diffCounts[s.diff]++;
        if (s.timeSec !== undefined && s.timeSec !== null && !isNaN(s.timeSec)) {
            totalTimeSec += Number(s.timeSec);
        }
    });
    const totalRead = diffCounts.low + diffCounts.medium + diffCounts.high;

    let html = `
        <div class="stat-grid">
            <div class="stat-card"><i class="fa-solid fa-chart-simple" style="color: #3b82f6; width: 20px;"></i> 期間完成: <strong>${totalRead}</strong> 篇</div>
            <div class="stat-card"><i class="fa-solid fa-clock" style="color: #f97316; width: 20px;"></i> 期間總用時: <strong>${formatTimeDisplay(totalTimeSec)}</strong></div>
            <div class="stat-card" style="grid-column: span 3; background: #fffbeb; border-color: #fde68a;">
                <strong style="color: #92400e;"><i class="fa-solid fa-bullseye" style="color: #ec4899; width: 20px;"></i> 難度分佈：</strong> 
                初階: <strong>${diffCounts.low}</strong> 篇 | 
                進階: <strong>${diffCounts.medium}</strong> 篇 | 
                高階: <strong>${diffCounts.high}</strong> 篇
            </div>
        </div>
<h4 style="margin-bottom: 6px;">🎯 PIRLS 總掌握度 (所選時段)：</h4>
        <div style="font-size: 0.88em; color: #475569; background: #f1f5f9; border-left: 4px solid #6366f1; padding: 6px 10px; border-radius: 4px; margin-bottom: 10px;">
            📌 <strong>PIRLS 診斷統計基準：</strong>僅採計各篇章「首次正式測驗」中「補答提示前（第一反應）」之作答結果，排除提示修正與重做紀錄（系統更新前之舊紀錄則採計原首測答案）。
        </div>
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:10px;">
    `;
    
    Object.keys(levelStats).forEach(lvl => {
        const item = levelStats[lvl]; const rate = item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
        html += `<div style="background:#f8fafc; border:1px solid #e2e8f0; padding:12px; border-radius:8px;"><strong>${escapeAnalyticsHtml(PIRLS_LABELS[lvl]?.name || lvl)}</strong><div style="font-size:1.3em; font-weight:bold; color:var(--primary); margin: 6px 0;">${item.total > 0 ? rate + '%' : 'N/A'}</div><small>${item.correct} / ${item.total} 題</small></div>`;
    }); html += `</div>`;
    
    html += `<div style="display:flex; justify-content:space-between; align-items:center; margin-top:25px; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px;">
            <h4 style="margin:0;">📜 挑戰歷程明細與 PIRLS 初選診斷結果：</h4>
            <button type="button" class="btn btn-sm" style="background:#0f172a; color:white;" onclick="printStudentReport('${escapeAnalyticsJsStr(username)}')">🖨️ 列印個人 A4 報告</button></div>`;
    
    html += `<table class="data-table" style="margin-top: 15px;">
        <thead>
            <tr>
                <th style="width: 36%;">篇章名稱 (難度)</th>
                <th style="text-align:center; width: 9%;">閱讀用時</th>
                <th style="text-align:center; width: 9%;">提取訊息</th>
                <th style="text-align:center; width: 9%;">直接推論</th>
                <th style="text-align:center; width: 9%;">統整解釋</th>
                <th style="text-align:center; width: 9%;">評價反思</th>
                <th style="text-align:center; width: 10%;">完成時間</th>
                <th style="text-align:center; width: 9%;">操作</th>
            </tr>
        </thead>
        <tbody>`;

    if (subs.length === 0) {
        html += `<tr><td colspan="8" style="text-align:center; color:#64748b;">該時段內尚無閱讀測驗紀錄</td></tr>`;
    } else {
        const firstAttemptSet = new Set(filterFirstAttemptSubmissions(subs));
        const rowsHtml = subs.map(s => {
            const art = articlesCache[s.articleKey]; 
            const safeTitleHtml = formatAnalyticsTitleHtml(art ? art.title : s.articleKey, s.diff === 'manual_bonus');
            const diffLabel = s.diff === 'low' ? '(初階)' : (s.diff === 'medium' ? '(進階)' : (s.diff === 'high' ? '(高階)' : ''));
            const isCountedInPirls = s.diff !== 'manual_bonus' && firstAttemptSet.has(s);
            const retakeTag = (s.diff !== 'manual_bonus' && !isCountedInPirls)
                ? ` <span style="font-size:0.78em; color:#b45309; background:#fefce8; border:1px solid #fde047; padding:1px 5px; border-radius:4px;">重做不計入PIRLS</span>`
                : '';
            
            let itemStats = { retrieval: {c:0,t:0}, inference: {c:0,t:0}, interpretation: {c:0,t:0}, evaluation: {c:0,t:0} };

            if (s.diff !== 'manual_bonus' && art && art.quizzes && art.quizzes[s.diff]) {
                const qList = art.quizzes[s.diff];
                const diagPicked = getDiagnosticOptionsPicked(s);
                qList.forEach((q, idx) => {
                    const lvl = q.level || 'retrieval';
                    itemStats[lvl].t++;
                    if (diagPicked[idx] === q.correct) itemStats[lvl].c++;
                });
            }

            const getRate = (lvl) => {
                if (s.diff === 'manual_bonus') return '-';
                if (itemStats[lvl].t === 0) return '-';
                const rate = Math.round((itemStats[lvl].c / itemStats[lvl].t) * 100);
                const color = rate >= 60 ? '#166534' : '#dc2626';
                return `<strong style="color:${color};">${rate}%</strong>`;
            };

            const safeDate = escapeAnalyticsHtml(s.submittedAt ? String(s.submittedAt).substring(0, 10) : '');
            const safeDocId = escapeAnalyticsJsStr(s.id);
            const safeUser = escapeAnalyticsJsStr(s.username);
            const safeScore = Number(s.score) || 0;

            return `<tr>
                <td><strong style="text-align:left; color:#1e40af;">${safeTitleHtml}</strong> <small style="color:#64748b;">${diffLabel}</small>${retakeTag}</td>
                <td style="text-align:center; font-size:0.9em; color:#0f766e;">${formatTimeDisplay(s.timeSec)}</td>
                <td style="text-align:center;">${getRate('retrieval')}</td>
                <td style="text-align:center;">${getRate('inference')}</td>
                <td style="text-align:center;">${getRate('interpretation')}</td>
                <td style="text-align:center;">${getRate('evaluation')}</td>
                <td style="text-align:center; color:#64748b; font-size:0.9em;">${safeDate}</td>
                <td style="text-align:center;">
                    <button type="button" class="btn btn-sm" style="background:#ef4444; color:white; padding:4px 8px; font-size:0.85em;" onclick="deleteSubmission('${safeDocId}', '${safeUser}', ${safeScore})">🗑️ 刪除</button>
                </td>
            </tr>`;
        });
        html += rowsHtml.join('');
    }
    
    html += `</tbody></table>`;
    container.innerHTML = html;
}

function calculateStudentPirlsStats(username, prefilteredSubs = null) {
    const rawSubs = Array.isArray(prefilteredSubs)
        ? prefilteredSubs
        : getFilteredSubmissions().filter(s => s.username === username);
    const subs = filterFirstAttemptSubmissions(rawSubs);
    let levelStats = { retrieval: { total: 0, correct: 0 }, inference: { total: 0, correct: 0 }, interpretation: { total: 0, correct: 0 }, evaluation: { total: 0, correct: 0 } };
    subs.forEach(s => {
        const art = articlesCache[s.articleKey];
        if (art && art.quizzes && art.quizzes[s.diff]) {
            const diagPicked = getDiagnosticOptionsPicked(s);
            art.quizzes[s.diff].forEach((q, idx) => {
                const lvl = q.level || 'retrieval';
                levelStats[lvl].total++;
                if (diagPicked[idx] === q.correct) levelStats[lvl].correct++;
            });
        }
    });
    return levelStats;
}


async function deleteSubmission(docId, username, points) {
    if (!confirm(`⚠️【刪除作答紀錄確認】\n\n確定要刪除這筆作答紀錄嗎？\n這將會同步扣除該學生因本次測驗獲得的 ${points} 點 EXP（若為重做紀錄，系統將自動恢復其第一次作答紀錄並僅扣抵分數差額）。\n(操作無法復原)`)) {
        return;
    }

    try {
        const result = await dbDeleteSubmission(docId, username, points);
        studentSubmissionsCache = studentSubmissionsCache.filter(sub => sub.id !== docId);
        if (typeof historicalSubmissionsCache !== 'undefined' && Array.isArray(historicalSubmissionsCache)) {
            historicalSubmissionsCache = historicalSubmissionsCache.filter(sub => sub.id !== docId);
        }
        if (typeof realtimeSubmissionsCache !== 'undefined' && Array.isArray(realtimeSubmissionsCache)) {
            realtimeSubmissionsCache = realtimeSubmissionsCache.filter(sub => sub.id !== docId);
        }
        if (result && result.reactivatedSubmissionId) {
            [studentSubmissionsCache, historicalSubmissionsCache, realtimeSubmissionsCache].forEach(arr => {
                if (Array.isArray(arr)) {
                    const target = arr.find(sub => sub.id === result.reactivatedSubmissionId);
                    if (target) target.isActive = true;
                }
            });
        }

        submissionsCache = studentSubmissionsCache;

        const st = allUsersCache.find(u => u.username === username);
        if (st) {
            st.totalPoints = result.newTotal;
            st.currentPoints = result.newCurrent;
        }

        // 立即重新渲染該學生的診斷畫面，更新紀錄列表與掌握率
        renderStudentAnalytics(username);

        if (typeof renderRosterPreview === 'function') renderRosterPreview();
        if (typeof renderStudentCheckboxList === 'function') renderStudentCheckboxList();
        
        const detailModal = document.getElementById('student-detail-modal');
        if (detailModal && detailModal.style.display === 'flex') {
            if (typeof renderStudentDetailModal === 'function') {
                renderStudentDetailModal(username);
            }
        }

        if (result && result.reactivatedSubmissionId) {
            const netDelta = Number(result.netDelta) || 0;
            const deltaText = netDelta >= 0
                ? `淨回補 ${netDelta} 點 EXP`
                : `淨扣除差額 ${Math.abs(netDelta)} 點 EXP`;
            alert(`✅ 重做紀錄已刪除！\n\n已自動恢復該生第一次作答紀錄（${result.restoredScore} 分），並${deltaText}。`);
        } else {
            alert(`✅ 紀錄已刪除，並已扣除 ${points} 點 EXP。`);
        }

    } catch (error) {
        console.error("刪除紀錄錯誤:", error);
        alert(`❌ 刪除失敗：${error.message}`);
    }
}

function renderMultiClassAnalytics() {
    const container = document.getElementById('class-analytics-content');
    const selectedClasses = Array.from(document.querySelectorAll('.class-filter-chk:checked')).map(c => c.value);
    if (selectedClasses.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding:30px; color:#64748b; font-size:1.1em; background:#f8fafc; border-radius:8px;">⚠️ 請先在上方至少勾選一個班級，以顯示分析數據。</div>';
        return;
    }
    const selectedClassSet = new Set(selectedClasses.map(c => String(c || '').toUpperCase().trim()));
    const filteredStudents = allUsersCache.filter(s => selectedClassSet.has(String(s.class || '').toUpperCase().trim()));
    const filteredSubs = getFilteredSubmissions();
    const perfIndex = buildAnalyticsPerformanceIndex(filteredSubs);
    const emptyStats = { retrieval: {c:0,t:0}, inference: {c:0,t:0}, interpretation: {c:0,t:0}, evaluation: {c:0,t:0} };
    
    let agg = { retrieval: {c:0,t:0}, inference: {c:0,t:0}, interpretation: {c:0,t:0}, evaluation: {c:0,t:0} };
    let participatedCount = 0;

    filteredStudents.forEach(st => {
        const entry = perfIndex.get(st.username);
        if (entry) {
            participatedCount++;
            const stats = entry.stats;
            ['retrieval','inference','interpretation','evaluation'].forEach(lvl => {
                agg[lvl].c += stats[lvl].correct;
                agg[lvl].t += stats[lvl].total;
            });
        }
    });
    const getAvg = (lvl) => agg[lvl].t > 0 ? Math.round((agg[lvl].c / agg[lvl].t) * 100) + '%' : 'N/A';
    const participationRate = filteredStudents.length > 0
        ? `${Math.round((participatedCount / filteredStudents.length) * 100)}% (${participatedCount}/${filteredStudents.length}人)`
        : '0% (0/0人)';

    const safeClassesLabel = selectedClasses.map(escapeAnalyticsHtml).join('、');
    let html = `<div class="stat-card" style="margin-bottom:15px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap;">
        <div>🏫 <strong>所選班級 (${safeClassesLabel}) 總參與比率：${participationRate}</strong><span style="color:#64748b; font-size:0.9em; margin-left:8px;">(於所選時段)</span></div>
        <button type="button" class="btn btn-sm" style="background:#0f172a; color:white;" onclick="printClassReports()">🖨️ 批量列印所選班級報告 (每人一頁 A4)</button></div>`;
    html += `<div style="display:flex; gap:12px; margin-bottom: 20px;">
            <div style="flex:1; background:#e0f2fe; padding:12px; border-radius:8px; text-align:center;"><strong>提取訊息</strong><br><span style="font-size:1.4em;">${getAvg('retrieval')}</span></div>
            <div style="flex:1; background:#fef3c7; padding:12px; border-radius:8px; text-align:center;"><strong>直接推論</strong><br><span style="font-size:1.4em;">${getAvg('inference')}</span></div>
            <div style="flex:1; background:#f3e8ff; padding:12px; border-radius:8px; text-align:center;"><strong>統整解釋</strong><br><span style="font-size:1.4em;">${getAvg('interpretation')}</span></div>
            <div style="flex:1; background:#ffe4e6; padding:12px; border-radius:8px; text-align:center;"><strong>評價反思</strong><br><span style="font-size:1.4em;">${getAvg('evaluation')}</span></div></div>`;
    
    html += `<table class="data-table"><thead><tr><th>班級座號</th><th>姓名</th><th>總閱讀用時</th><th>提取</th><th>推論</th><th>統整</th><th>評價</th></tr></thead><tbody>`;
    
    filteredStudents.sort((a, b) => {
        const classA = String(a.class || '').toUpperCase().trim();
        const classB = String(b.class || '').toUpperCase().trim();
        if (classA !== classB) return classA.localeCompare(classB);
        return (parseInt(a.seat, 10) || 0) - (parseInt(b.seat, 10) || 0);
    });

    const rowsHtml = filteredStudents.map(st => {
        const entry = perfIndex.get(st.username);
        const stats = entry ? entry.stats : emptyStats;
        const stTotalTime = entry ? entry.totalTimeSec : 0;
        const rate = (lvl) => stats[lvl].total > 0 ? Math.round((stats[lvl].correct/stats[lvl].total)*100)+'%' : '-';
        const seatStr = st.seat ? `(${escapeAnalyticsHtml(st.seat)}號)` : '';

        return `<tr><td><strong>${escapeAnalyticsHtml(st.class || '')}</strong> ${seatStr}</td><td>${escapeAnalyticsHtml(st.name)}</td>
<td style="color:#0f766e; font-weight:bold;">${formatTimeDisplay(stTotalTime)}</td>
<td>${rate('retrieval')}</td><td>${rate('inference')}</td><td>${rate('interpretation')}</td><td>${rate('evaluation')}</td></tr>`;
    }); 
    html += rowsHtml.join('') + `</tbody></table>`; container.innerHTML = html;
}

function exportExcelByCurrentScope() {
    const csvRows = [];
    const todayStr = (typeof getFormattedCurrentDate === 'function')
        ? getFormattedCurrentDate().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    const fileName = `Reading_Platform_${currentAnalyticsSubView}_${todayStr}`;
    const escCsv = (val) => {
        let str = String(val ?? '');
        if (/^[=+\-@\t\r]/.test(str)) {
            str = "'" + str;
        }
        return str.replace(/"/g, '""');
    };

    if (currentAnalyticsSubView === 'by-article') {
        const key = document.getElementById('teacher-article-picker').value;
        const classFilter = document.getElementById('teacher-article-class-picker') ? document.getElementById('teacher-article-class-picker').value : 'ALL';
        const normClassFilter = String(classFilter || 'ALL').toUpperCase().trim();
        const art = articlesCache[key];
        if (!art) { alert('查無該篇章資料'); return; }

        const filteredSubs = getFilteredSubmissions();
        const firstAttemptSubs = filterFirstAttemptSubmissions(filteredSubs);

        csvRows.push(`【${escCsv(art.title)}】篇章作答表現分析報表 (篩選範圍：${normClassFilter === 'ALL' ? '全校' : escCsv(classFilter) + '班'}；PIRLS診斷基準：僅採計首次正式測驗「補答提示前」初選答案，兼容舊制首測紀錄)\n`);
        csvRows.push(`難度層級,PIRLS思維維度,題目文字,首測初選答對率(%),A初選率,B初選率,C初選率,D初選率`);
        
        ['low', 'medium', 'high'].forEach(diff => {
            let subs = firstAttemptSubs.filter(s => s.articleKey === key && s.diff === diff);
            if (normClassFilter !== 'ALL') {
                subs = subs.filter(s => String(s.class || '').toUpperCase().trim() === normClassFilter);
            }
            
            const qList = (art.quizzes && art.quizzes[diff]) ? art.quizzes[diff] : [];
            qList.forEach((q, i) => {
                let corr = 0;
                let optCounts = [0, 0, 0, 0]; 
                
                subs.forEach(s => {
                    const diagPicked = getDiagnosticOptionsPicked(s);
                    if (diagPicked[i] !== undefined && diagPicked[i] !== null) {
                        if (diagPicked[i] === q.correct) corr++;
                        if (diagPicked[i] >= 0 && diagPicked[i] < 4) optCounts[diagPicked[i]]++;
                    }
                });
                const rate = subs.length > 0 ? Math.round((corr/subs.length)*100) : 0;
                const optRates = optCounts.map(cnt => subs.length > 0 ? Math.round((cnt/subs.length)*100) + '%' : '0%');
                
                const pirlsName = PIRLS_LABELS[q.level] ? PIRLS_LABELS[q.level].name : q.level;
                const diffName = diff === 'low' ? '初階' : (diff === 'medium' ? '進階' : '高階');
                csvRows.push(`"${diffName}","${escCsv(pirlsName)}","${escCsv(q.q)}","${rate}%","${optRates[0]}","${optRates[1]}","${optRates[2]}","${optRates[3]}"`);
            });
        });

        csvRows.push(`\n【學生個別首測作答明細與 PIRLS 維度表現（補答前初選基準）】`);

        const perfIndex = buildAnalyticsPerformanceIndex(firstAttemptSubs);
        const userByUsername = new Map((allUsersCache || []).map(u => [u.username, u]));
        const emptyStats = { retrieval: {total:0,correct:0}, inference: {total:0,correct:0}, interpretation: {total:0,correct:0}, evaluation: {total:0,correct:0} };

        let allSubsForArt = firstAttemptSubs.filter(s => s.articleKey === key);
        if (normClassFilter !== 'ALL') {
            allSubsForArt = allSubsForArt.filter(s => String(s.class || '').toUpperCase().trim() === normClassFilter);
        }

        const diffOrder = ['high', 'medium', 'low'];
        const diffNames = { 'high': '高階', 'medium': '進階', 'low': '初階' };

        diffOrder.forEach(diff => {
            const diffSubs = allSubsForArt.filter(s => s.diff === diff);
            if (diffSubs.length === 0) return;

            csvRows.push(`\n--- ${diffNames[diff]}挑戰 學生首測作答明細 ---`);
            
            let headerCols = `班級,座號,姓名,帳號,閱讀用時(秒),獲得積分,完成日期,[整體首測]提取訊息,[整體首測]直接推論,[整體首測]統整解釋,[整體首測]評價反思`;
            
            const qList = (art.quizzes && art.quizzes[diff]) ? art.quizzes[diff] : [];
            qList.forEach(q => {
                const pirlsName = PIRLS_LABELS[q.level] ? PIRLS_LABELS[q.level].name : q.level;
                headerCols += `,"[${escCsv(pirlsName)}] ${escCsv(q.q)}"`;
            });
            csvRows.push(headerCols);

            diffSubs.sort((a, b) => {
                const classA = String(a.class || '').toUpperCase().trim();
                const classB = String(b.class || '').toUpperCase().trim();
                if (classA !== classB) return classA.localeCompare(classB);
                const seatA = parseInt(a.seat, 10) || 0;
                const seatB = parseInt(b.seat, 10) || 0;
                return seatA - seatB;
            });

            diffSubs.forEach(s => {
                const st = userByUsername.get(s.username) || {};
                const entry = perfIndex.get(s.username);
                const stats = entry ? entry.stats : emptyStats;
                const rRate = stats.retrieval.total > 0 ? `${Math.round((stats.retrieval.correct/stats.retrieval.total)*100)}%` : 'N/A';
                const iRate = stats.inference.total > 0 ? `${Math.round((stats.inference.correct/stats.inference.total)*100)}%` : 'N/A';
                const pRate = stats.interpretation.total > 0 ? `${Math.round((stats.interpretation.correct/stats.interpretation.total)*100)}%` : 'N/A';
                const eRate = stats.evaluation.total > 0 ? `${Math.round((stats.evaluation.correct/stats.evaluation.total)*100)}%` : 'N/A';
                const diagPicked = getDiagnosticOptionsPicked(s);

                let qAnsStr = [];
                qList.forEach((q, idx) => {
                    const pickedIdx = diagPicked[idx] !== undefined ? diagPicked[idx] : null;
                    if (pickedIdx !== null && pickedIdx !== undefined) {
                        const pickedLetter = ['A','B','C','D'][pickedIdx];
                        const correctLetter = ['A','B','C','D'][q.correct];
                        const isCorrect = pickedIdx === q.correct ? '⭕' : '❌';
                        qAnsStr.push(`"${pickedLetter} (${isCorrect} 正解:${correctLetter})"`);
                    } else {
                        qAnsStr.push(`"未作答"`);
                    }
                });

                csvRows.push(`"${escCsv(st.class || s.class)}","${escCsv(st.seat || s.seat)}","${escCsv(st.name || s.name)}","${escCsv(s.username)}","${s.timeSec !== undefined && s.timeSec !== null ? s.timeSec : '紙本'}","${s.score}","${escCsv(s.submittedAt)}","${rRate}","${iRate}","${pRate}","${eRate}",${qAnsStr.join(',')}`);
            });
        });

    } else if (currentAnalyticsSubView === 'by-student') {
        const uname = document.getElementById('teacher-student-picker').value;
        const st = allUsersCache.find(r => r.username === uname);
        if (!st) return;

        const subsAll = getFilteredSubmissions().filter(s => s.username === uname);
        const firstAttemptSubs = filterFirstAttemptSubmissions(subsAll);
        const firstAttemptSet = new Set(firstAttemptSubs);
        const pirlsStats = calculateStudentPirlsStats(uname, firstAttemptSubs);
        let totalTimeSec = 0;
        firstAttemptSubs.forEach(s => {
            if (s.diff !== 'manual_bonus' && s.timeSec !== undefined && s.timeSec !== null && !isNaN(s.timeSec)) {
                totalTimeSec += Number(s.timeSec);
            }
        });
        
        csvRows.push(`【個別學生 PIRLS 四大思維階梯與作答明細報告】`);
        csvRows.push(`PIRLS診斷基準,僅採計各篇章「首次正式測驗」中「補答提示前（第一反應）」之作答結果，排除提示修正與重做紀錄（系統更新前之舊紀錄則採計原首測答案）`);
        csvRows.push(`學號,姓名,班級,座號,學年總積點,現可用積分,帳號狀態,期間總用時(秒)`);
        csvRows.push(`"${escCsv(uname)}","${escCsv(st.name)}","${escCsv(st.class)}","${escCsv(st.seat)}","${st.totalPoints}","${st.currentPoints}","${st.isLocked ? '已鎖定' : '正常'}","${totalTimeSec}"\n`);
        
        csvRows.push(`PIRLS思維階梯總結,答對題數,總考查題數,掌握率百分比`);
        Object.keys(pirlsStats).forEach(lvl => {
            const item = pirlsStats[lvl];
            const rate = item.total > 0 ? `${Math.round((item.correct / item.total) * 100)}%` : '0%';
            const pirlsName = PIRLS_LABELS[lvl] ? PIRLS_LABELS[lvl].name : lvl;
            csvRows.push(`"${escCsv(pirlsName)}","${item.correct}","${item.total}","${rate}"`);
        });

csvRows.push(`\n【挑戰歷程與逐題初選診斷明細】`);
        csvRows.push(`篇章名稱,紀錄類型,挑戰難度,作答耗時(秒),獲得積分,首答滿分?,完成日期,題目1(初選),題目2(初選),題目3(初選),題目4(初選),題目5(初選)`);
        const subs = [...subsAll].sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
        subs.forEach(s => {
            const art = articlesCache[s.articleKey];
            const diffName = s.diff === 'manual_bonus' ? '教師激勵' : (s.diff === 'low' ? '初階' : (s.diff === 'medium' ? '進階' : '高階'));
            const recordType = s.diff === 'manual_bonus'
                ? '教師激勵(不計入PIRLS)'
                : (firstAttemptSet.has(s) ? '首測(計入PIRLS)' : '重做(不計入PIRLS)');
        
            let qStatusStrs = [];
            if (s.diff !== 'manual_bonus' && art && art.quizzes && art.quizzes[s.diff]) {
                const diagPicked = getDiagnosticOptionsPicked(s);
                art.quizzes[s.diff].forEach((q, idx) => {
                    const picked = diagPicked[idx] !== undefined ? diagPicked[idx] : null;
                    const isCorrect = (picked === q.correct);
                    const pirlsName = PIRLS_LABELS[q.level] ? PIRLS_LABELS[q.level].name : q.level;
                    qStatusStrs.push(`${pirlsName}: ${isCorrect ? '⭕答對' : '❌答錯'}`);
                });
            }
            
            const q1 = escCsv(qStatusStrs[0] || '');
            const q2 = escCsv(qStatusStrs[1] || '');
            const q3 = escCsv(qStatusStrs[2] || '');
            const q4 = escCsv(qStatusStrs[3] || '');
            const q5 = escCsv(qStatusStrs[4] || '');

            const timeDisplay = (s.timeSec !== undefined && s.timeSec !== null) ? s.timeSec : '紙本作答';

            csvRows.push(`"${escCsv(art ? art.title : s.articleKey)}","${recordType}","${diffName}","${timeDisplay}","${s.score}","${s.isPerfect ? '是' : '否'}","${escCsv(s.submittedAt)}","${q1}","${q2}","${q3}","${q4}","${q5}"`);
        });

    } else { 
        const selectedClasses = Array.from(document.querySelectorAll('.class-filter-chk:checked')).map(c => c.value);
        const targetClasses = selectedClasses.length > 0 ? selectedClasses : getAllExistingClasses();
        const targetClassSet = new Set(targetClasses.map(c => String(c || '').toUpperCase().trim()));
        const list = allUsersCache.filter(s => targetClassSet.has(String(s.class || '').toUpperCase().trim()));
        const filteredSubs = getFilteredSubmissions();
        const perfIndex = buildAnalyticsPerformanceIndex(filteredSubs);
        const emptyStats = { retrieval: {total:0,correct:0}, inference: {total:0,correct:0}, interpretation: {total:0,correct:0}, evaluation: {total:0,correct:0} };
        
        let agg = { retrieval: {c:0,t:0}, inference: {c:0,t:0}, interpretation: {c:0,t:0}, evaluation: {c:0,t:0} };
        list.forEach(st => {
            const entry = perfIndex.get(st.username);
            if (entry) {
                ['retrieval','inference','interpretation','evaluation'].forEach(lvl => {
                    agg[lvl].c += entry.stats[lvl].correct;
                    agg[lvl].t += entry.stats[lvl].total;
                });
            }
        });
        const avgR = agg.retrieval.t > 0 ? Math.round((agg.retrieval.c / agg.retrieval.t) * 100) : 0;
        const avgI = agg.inference.t > 0 ? Math.round((agg.inference.c / agg.inference.t) * 100) : 0;
        const avgP = agg.interpretation.t > 0 ? Math.round((agg.interpretation.c / agg.interpretation.t) * 100) : 0;
        const avgE = agg.evaluation.t > 0 ? Math.round((agg.evaluation.c / agg.evaluation.t) * 100) : 0;

        csvRows.push(`【所選班級 PIRLS 總平均表現】`);
        csvRows.push(`篩選班級,提取訊息平均,直接推論平均,統整解釋平均,評價反思平均`);
        csvRows.push(`"${escCsv(targetClasses.join('、'))}","${avgR}%","${avgI}%","${avgP}%","${avgE}%"\n`);

        csvRows.push(`【學生個別表現明細】`);
        csvRows.push(`班級,座號,姓名,帳號,狀態,總閱讀用時(秒),學年總積點,現可用積分,提取訊息掌握率,直接推論掌握率,統整解釋掌握率,評價反思掌握率`);
        
        list.sort((a, b) => {
            const classA = String(a.class || '').toUpperCase().trim();
            const classB = String(b.class || '').toUpperCase().trim();
            if (classA !== classB) return classA.localeCompare(classB);
            const seatA = parseInt(a.seat, 10) || 0;
            const seatB = parseInt(b.seat, 10) || 0;
            return seatA - seatB;
        });
        
        list.forEach(st => {
            const entry = perfIndex.get(st.username);
            const stats = entry ? entry.stats : emptyStats;
            const stTotalTime = entry ? entry.totalTimeSec : 0;
            const rRate = stats.retrieval.total > 0 ? `${Math.round((stats.retrieval.correct/stats.retrieval.total)*100)}%` : '0%';
            const iRate = stats.inference.total > 0 ? `${Math.round((stats.inference.correct/stats.inference.total)*100)}%` : '0%';
            const pRate = stats.interpretation.total > 0 ? `${Math.round((stats.interpretation.correct/stats.interpretation.total)*100)}%` : '0%';
            const eRate = stats.evaluation.total > 0 ? `${Math.round((stats.evaluation.correct/stats.evaluation.total)*100)}%` : '0%';
            const statusStr = st.isLocked ? '已鎖定' : '正常';

            csvRows.push(`"${escCsv(st.class)}","${escCsv(st.seat)}","${escCsv(st.name)}","${escCsv(st.username)}","${statusStr}","${stTotalTime}","${st.totalPoints}","${st.currentPoints}","${rRate}","${iRate}","${pRate}","${eRate}"`);
        });
    }

    const csv = "\uFEFF" + csvRows.join('\n') + '\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${fileName}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}


function generateStudentPrintHTML(username, precomputedEntry = null) {
    const st = allUsersCache.find(r => r.username === username);
    if (!st) return '';
    const firstAttemptSubs = precomputedEntry
        ? precomputedEntry.subs
        : filterFirstAttemptSubmissions(getFilteredSubmissions().filter(s => s.username === username));
    const quizFirstAttemptSubs = firstAttemptSubs.filter(s => s.diff !== 'manual_bonus');
    const levelStats = precomputedEntry ? precomputedEntry.stats : calculateStudentPirlsStats(username, firstAttemptSubs);
    
    let diffCounts = { low: 0, medium: 0, high: 0 };
    let totalTimeSec = 0;
    quizFirstAttemptSubs.forEach(s => {
        if (diffCounts[s.diff] !== undefined) diffCounts[s.diff]++;
        if (s.timeSec !== undefined && s.timeSec !== null && !isNaN(s.timeSec)) {
            totalTimeSec += Number(s.timeSec);
        }
    });        
    const totalRead = diffCounts.low + diffCounts.medium + diffCounts.high;

let pirlsHtml = '';
    Object.keys(levelStats).forEach(lvl => {
        const item = levelStats[lvl];
        const rate = item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
        pirlsHtml += `<div style="text-align:center; padding: 8px 6px; border: 1px solid #000; border-radius: 6px; width: 23.5%; box-sizing: border-box;">
                <strong style="font-size:0.95em;">${escapeAnalyticsHtml(PIRLS_LABELS[lvl]?.name || lvl)}</strong><br>
                <span style="font-size:1.4em; font-weight:bold; line-height:1.25;">${item.total > 0 ? rate + '%' : 'N/A'}</span><br>
                <small style="font-size:0.8em;">${item.correct} / ${item.total} 題</small></div>`;
    });

    let historyHtml = '';
    if (quizFirstAttemptSubs.length === 0) {
        historyHtml = '<tr><td colspan="7" style="text-align:center;">此時段內尚無閱讀測驗紀錄</td></tr>';
    } else {
        historyHtml = quizFirstAttemptSubs.slice(0, 10).map(s => {
            const art = articlesCache[s.articleKey];
            const safeTitleHtml = formatAnalyticsTitleHtml(art ? art.title : s.articleKey, s.diff === 'manual_bonus');
            const diffLabel = s.diff === 'low' ? '(初階)' : (s.diff === 'medium' ? '(進階)' : (s.diff === 'high' ? '(高階)' : ''));
            
            let itemStats = { retrieval: {c:0,t:0}, inference: {c:0,t:0}, interpretation: {c:0,t:0}, evaluation: {c:0,t:0} };

if (s.diff !== 'manual_bonus' && art && art.quizzes && art.quizzes[s.diff]) {
                const qList = art.quizzes[s.diff];
                const diagPicked = getDiagnosticOptionsPicked(s);
                qList.forEach((q, idx) => {
                    const lvl = q.level || 'retrieval';
                    itemStats[lvl].t++;
                    if (diagPicked[idx] === q.correct) itemStats[lvl].c++;
                });
            }

            const getRate = (lvl) => itemStats[lvl].t > 0 ? Math.round((itemStats[lvl].c / itemStats[lvl].t) * 100) + '%' : '-';
            const safeDate = escapeAnalyticsHtml(s.submittedAt ? String(s.submittedAt).slice(0, 10) : '');

            return `<tr>
                    <td style="text-align:center;">${safeDate}</td>
                    <td>${safeTitleHtml} <small style="color:#666;">${diffLabel}</small></td>
                    <td style="text-align:center;">${s.timeSec !== undefined && s.timeSec !== null ? formatTimeDisplay(s.timeSec) : '紙本'}</td>
                    <td style="text-align:center;">${getRate('retrieval')}</td>
                    <td style="text-align:center;">${getRate('inference')}</td>
                    <td style="text-align:center;">${getRate('interpretation')}</td>
                    <td style="text-align:center;">${getRate('evaluation')}</td>
                </tr>`;
        }).join('');
    }

    const dateRangeStr = (globalStartDate || globalEndDate) ? 
        `資料統計時段：${escapeAnalyticsHtml(globalStartDate || '起初')} 至 ${escapeAnalyticsHtml(globalEndDate || '至今')}` : 
        '資料統計時段：全學年 (所有歷史紀錄)';

return `
        <div class="print-card" style="padding: 3mm 5mm; box-sizing: border-box;">
            <div class="print-header" style="text-align: center;">
                <h1 style="font-size: 1.4em; margin: 0 0 2px 0;">炮台山循道衛理中學</h1>
                <h2 style="font-size: 1.15em; color: #333; margin: 0 0 6px 0;">個人閱讀素養診斷報告</h2>
                <p style="font-size: 1.05em; margin: 4px 0;">班級：<strong>${escapeAnalyticsHtml(st.class)}</strong> | 座號：<strong>${escapeAnalyticsHtml(st.seat)}</strong> | 姓名：<strong>${escapeAnalyticsHtml(st.name)}</strong></p>
                <p style="font-size: 0.88em; color: #555; margin: 2px 0 6px 0;">${dateRangeStr}</p>
                
                <!-- 📊 閱讀統計小結 -->
                <div style="display: inline-block; background: #f8fafc; border: 1px dashed #94a3b8; padding: 5px 12px; border-radius: 6px; font-size: 0.85em; line-height: 1.35;">
                    此時段共完成 <strong>${totalRead}</strong> 篇首測 (總用時：${formatTimeDisplay(totalTimeSec)})<br> 
                    ( 初階：${diffCounts.low} 篇 | 進階：${diffCounts.medium} 篇 | 高階：${diffCounts.high} 篇 )
                </div>
            </div>
            
            <h3 style="font-size: 1.02em; margin: 12px 0 3px 0;">🎯 該時段內 PIRLS 四大思維階梯總結</h3>
            <p style="font-size: 0.78em; color: #475569; margin: 0 0 6px 0; line-height: 1.35;">
                ※ 診斷統計基準：僅採計各篇章「首次正式測驗」中「補答提示前（第一反應）」之作答結果，排除提示修正與重做紀錄（系統更新前之舊紀錄則採計原首測答案）。
            </p>
            <div style="display: flex; justify-content: space-between; gap: 8px; margin-bottom: 12px;">
                ${pirlsHtml}
            </div>

            <h3 style="font-size: 1.02em; margin: 10px 0 6px 0;">📜 閱讀挑戰歷程 (最近 10 篇)</h3>
            <table class="print-table" style="width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 9.2pt;">
                <thead>
                    <tr>
                        <th style="width: 11%; text-align:center; white-space: nowrap; padding: 4px 4px;">完成日期</th>
                        <th style="width: 39%; text-align:left; padding: 4px 8px;">篇章名稱 (難度)</th>
                        <th style="width: 10%; text-align:center; white-space: nowrap; padding: 4px 4px;">閱讀用時</th>
                        <th style="width: 10%; text-align:center; white-space: nowrap; padding: 4px 4px;">提取訊息</th>
                        <th style="width: 10%; text-align:center; white-space: nowrap; padding: 4px 4px;">直接推論</th>
                        <th style="width: 10%; text-align:center; white-space: nowrap; padding: 4px 4px;">統整解釋</th>
                        <th style="width: 10%; text-align:center; white-space: nowrap; padding: 4px 4px;">評價反思</th>
                    </tr>
                </thead>
                <tbody>
                    ${historyHtml}
                </tbody>
            </table>
            <div style="text-align: center; color: #666; font-size: 0.82em; border-top: 1px solid #ccc; padding-top: 6px;">
                - 本報告由閱讀平台自動生成 -
            </div>
        </div>
    `;
}

function executeReportPrint(reportHtml) {
    let printArea = document.getElementById('print-area');
    if (!printArea) {
        printArea = document.createElement('div');
        printArea.id = 'print-area';
    }
    // 確保 #print-area 位於 body 最外層，避免被外層版面容器連帶隱藏
    if (printArea.parentElement !== document.body) {
        document.body.appendChild(printArea);
    }

    // 移除可能殘留的舊版動態樣式節點與工作紙列印狀態，改由 body.printing-report 隔離控制
    const legacyStyle = document.getElementById('report-print-isolation-style');
    if (legacyStyle) legacyStyle.remove();

    document.body.classList.remove('printing-worksheet');
    document.body.classList.add('printing-report');

    printArea.innerHTML = reportHtml;
    printArea.style.display = 'block';

    const cleanupAfterPrint = () => {
        document.body.classList.remove('printing-report');
        printArea.style.display = 'none';
        printArea.innerHTML = '';
        window.removeEventListener('afterprint', cleanupAfterPrint);
    };
    window.addEventListener('afterprint', cleanupAfterPrint);


    // 等待瀏覽器完成報告版面渲染後再開啟列印視窗
    requestAnimationFrame(() => {
        setTimeout(() => {
            window.print();
        }, 60);
    });
}

function printStudentReport(username) {
    const html = generateStudentPrintHTML(username);
    if (!html) return;
    executeReportPrint(html);
}

function printClassReports() {
    const selectedClasses = Array.from(document.querySelectorAll('.class-filter-chk:checked')).map(c => c.value);
    if (selectedClasses.length === 0) {
        alert("請至少勾選一個班級進行列印！");
        return;
    }

    const selectedClassSet = new Set(selectedClasses.map(c => String(c || '').toUpperCase().trim()));
    const filteredSubs = getFilteredSubmissions();
    const perfIndex = buildAnalyticsPerformanceIndex(filteredSubs);

    const list = allUsersCache.filter(s => selectedClassSet.has(String(s.class || '').toUpperCase().trim()) && perfIndex.has(s.username));

    if (list.length === 0) {
        alert("所選班級在該時段內沒有任何學生的作答紀錄，無需列印！");
        return;
    }
    
    list.sort((a, b) => {
        const classA = String(a.class || '').toUpperCase().trim();
        const classB = String(b.class || '').toUpperCase().trim();
        if (classA !== classB) return classA.localeCompare(classB);
        const seatA = parseInt(a.seat, 10) || 0;
        const seatB = parseInt(b.seat, 10) || 0;
        return seatA - seatB;
    });
    
    const pagesHtml = list.map(st => generateStudentPrintHTML(st.username, perfIndex.get(st.username)));
    executeReportPrint(pagesHtml.join('<div class="page-break"></div>'));
}

/* ========================================================
   [SubView 4: 榮譽龍虎榜與 9:16 圖書館海報]
======================================================== */
function getLeaderboardRankedData() {
    const scopeEl = document.getElementById('leaderboard-scope-select');
    const classWrap = document.getElementById('leaderboard-class-wrap');
    const classSelect = document.getElementById('leaderboard-class-select');
    const titleInput = document.getElementById('leaderboard-poster-title');

    const scope = scopeEl ? scopeEl.value : 'school-10';
    const isClassScope = scope === 'class-5' || scope === 'class-10';
    if (classWrap) classWrap.style.display = isClassScope ? 'block' : 'none';

    if (classSelect && typeof getAllExistingClasses === 'function') {
        const classes = getAllExistingClasses();
        const prevVal = classSelect.value;
        classSelect.innerHTML = classes.map(c => {
            const safeC = escapeAnalyticsHtml(c);
            return `<option value="${safeC}">${safeC} 班</option>`;
        }).join('');
        if (prevVal && classes.indexOf(prevVal) !== -1) {
            classSelect.value = prevVal;
        }
    }

    const selectedClass = classSelect ? classSelect.value : '';
    const limit = scope === 'class-5' ? 5 : 10;
    const scopeLabel = isClassScope && selectedClass
        ? `${selectedClass} 班 Top ${limit}`
        : '全校總榜 Top 10';
    const customTitle = (titleInput && titleInput.value.trim())
        ? titleInput.value.trim()
        : '閱讀地下城 ‧ 勇者榮譽龍虎榜';

    const students = (allUsersCache || []).filter(u => {
        if (!u) return false;
        const cls = String(u.class || '').toUpperCase().trim();
        if (cls === 'TEACHER' || cls === 'ADMIN') return false;
        if (isClassScope && selectedClass && cls !== String(selectedClass).toUpperCase().trim()) return false;
        return true;
    });

    students.sort((a, b) => {
        const ptsA = Number(a.totalPoints !== undefined && a.totalPoints !== null ? a.totalPoints : 0);
        const ptsB = Number(b.totalPoints !== undefined && b.totalPoints !== null ? b.totalPoints : 0);
        if (ptsB !== ptsA) return ptsB - ptsA;
        const curA = Number(a.currentPoints !== undefined && a.currentPoints !== null ? a.currentPoints : 0);
        const curB = Number(b.currentPoints !== undefined && b.currentPoints !== null ? b.currentPoints : 0);
        if (curB !== curA) return curB - curA;
        return String(a.class || '').localeCompare(String(b.class || ''));
    });

    const currentTop = students.slice(0, limit);
    const showTrendEl = document.getElementById('leaderboard-show-trend');
    const refDateEl = document.getElementById('leaderboard-ref-date');
    if (refDateEl && !refDateEl.value) {
        const d = new Date(Date.now() - 7 * 86400000);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        refDateEl.value = `${yyyy}-${mm}-${dd}`;
    }

    const showTrend = Boolean(showTrendEl && showTrendEl.checked && refDateEl && refDateEl.value);
    if (showTrend) {
        const refEndMs = (typeof window.parseTimestampMs === 'function')
            ? window.parseTimestampMs(refDateEl.value + ' 23:59:59')
            : new Date(refDateEl.value + 'T23:59:59').getTime();

        const earnedAfterMap = {};
        (studentSubmissionsCache || []).forEach(s => {
            if (!s || s.isActive === false || !s.username) return;
            const subMs = (typeof window.parseTimestampMs === 'function')
                ? window.parseTimestampMs(s.submittedAt)
                : 0;
            if (subMs > refEndMs) {
                earnedAfterMap[s.username] = (earnedAfterMap[s.username] || 0) + (Number(s.score) || 0);
            }
        });

        const pastRanked = students.map(u => {
            const curPts = Number(u.totalPoints !== undefined && u.totalPoints !== null ? u.totalPoints : 0);
            const pastPts = Math.max(0, curPts - (earnedAfterMap[u.username] || 0));
            return { username: u.username, pastPts: pastPts };
        }).sort((a, b) => b.pastPts - a.pastPts).slice(0, limit);

        const prevRankMap = {};
        pastRanked.forEach((item, idx) => {
            if (item.pastPts > 0) prevRankMap[item.username] = idx + 1;
        });

        currentTop.forEach((u, idx) => {
            const curRank = idx + 1;
            const prevRank = prevRankMap[u.username];
if (!prevRank) {
                u._trend = { type: 'new', faClass: 'fa-solid fa-star', faGlyph: '\uf005', fallback: '★', text: '新上榜', color: '#fbbf24' };
            } else if (prevRank > curRank) {
                u._trend = { type: 'up', faClass: 'fa-solid fa-arrow-up', fallback: '▲', text: `+${prevRank - curRank}`, color: '#22c55e' };
            } else if (prevRank < curRank) {
                u._trend = { type: 'down', faClass: 'fa-solid fa-arrow-down', fallback: '▼', text: `-${curRank - prevRank}`, color: '#ef4444' };
            } else {
                u._trend = u._trend = { type: 'same', faClass: '', fallback: '', text: '-', color: '#94a3b8' };
            }
        });
    } else {
        currentTop.forEach(u => { u._trend = null; });
    }

    return {
        title: customTitle,
        scopeLabel: scopeLabel,
        showTrend: showTrend,
        refDate: refDateEl ? refDateEl.value : '',
        list: currentTop
    };
}

function getDefaultPlatformUrl() {
    const cleanHref = window.location.href.split('?')[0].split('#')[0];
    return cleanHref.replace(/\/teacher(\.html)?$/i, '/');
}

function saveLeaderboardPosterUrl(val) {
    if (window.safeStorage && typeof window.safeStorage.setItem === 'function') {
        window.safeStorage.setItem('leaderboardPosterUrl', String(val || '').trim());
    }
}

function resetLeaderboardPosterUrl() {
    const defaultUrl = getDefaultPlatformUrl();
    if (window.safeStorage && typeof window.safeStorage.removeItem === 'function') {
        window.safeStorage.removeItem('leaderboardPosterUrl');
    } else {
        saveLeaderboardPosterUrl('');
    }
    const urlInput = document.getElementById('leaderboard-poster-url');
    if (urlInput) {
        urlInput.value = defaultUrl;
    }
}

function renderTeacherLeaderboard() {
    const urlInput = document.getElementById('leaderboard-poster-url');
    if (urlInput && !urlInput.dataset.initialized) {
        const savedUrl = (window.safeStorage && typeof window.safeStorage.getItem === 'function')
            ? window.safeStorage.getItem('leaderboardPosterUrl')
            : '';
        urlInput.value = savedUrl || getDefaultPlatformUrl();
        urlInput.dataset.initialized = '1';
    }
    const container = document.getElementById('teacher-leaderboard-content');
    if (!container) return;
    const data = getLeaderboardRankedData();

    if (data.list.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding:30px; color:#64748b;">暫無符合條件的學生資料。</div>';
        return;
    }

    const rowsHtml = data.list.map((st, idx) => {
        const rank = idx + 1;
        const medal = rank === 1 ? '🥇' : (rank === 2 ? '🥈' : (rank === 3 ? '🥉' : `#${rank}`));
        const pts = Number(st.totalPoints !== undefined && st.totalPoints !== null ? st.totalPoints : 0);
        const seatStr = st.seat ? ` (${escapeAnalyticsHtml(st.seat)}號)` : '';
        const trendHtml = st._trend
            ? ` <span style="font-size:0.85em; font-weight:bold; color:${st._trend.color}; margin-left:6px;"><i class="${st._trend.faClass}"></i> ${st._trend.text}</span>`
            : '';

        return `<tr>
            <td style="text-align:center; font-weight:bold; font-size:1.1em;">${medal}</td>
            <td><strong>${escapeAnalyticsHtml(st.class || '')}</strong>${seatStr}</td>
            <td><strong>${escapeAnalyticsHtml(st.name || st.username)}</strong>${trendHtml}</td>
            <td style="text-align:right; font-weight:bold; color:#b45309;">🪙 ${pts}</td>
        </tr>`;
    }).join('');

    container.innerHTML = `
        <div style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
            <strong style="color:#1e3a8a;">${escapeAnalyticsHtml(data.title)}（${escapeAnalyticsHtml(data.scopeLabel)}）</strong>
            <small style="color:#64748b;">依學年累積金幣（totalPoints）排序</small>
        </div>
        <table class="data-table">
            <thead>
                <tr>
                    <th style="width:70px; text-align:center;">名次</th>
                    <th style="width:140px;">班別座號</th>
                    <th>學生姓名</th>
                    <th style="width:140px; text-align:right;">累積金幣</th>
                </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
        </table>
    `;
}

function drawPosterRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function generateLeaderboardPosterCanvas() {
    const data = getLeaderboardRankedData();
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');

    // 背景漸層（閱讀地下城深色奇幻風格）
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 1920);
    bgGrad.addColorStop(0, '#0f172a');
    bgGrad.addColorStop(0.5, '#1e1b4b');
    bgGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1080, 1920);

    // 外框金邊
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 6;
    drawPosterRoundedRect(ctx, 36, 36, 1008, 1848, 32);
    ctx.stroke();

    // 頂部標題區
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 54px "PingFang HK", "Microsoft JhengHei", sans-serif';
    ctx.fillText(data.title, 540, 150, 940);

    const todayStr = (typeof getFormattedCurrentDate === 'function')
        ? getFormattedCurrentDate().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 32px "PingFang HK", "Microsoft JhengHei", sans-serif';
    ctx.fillText(`${data.scopeLabel}  •  更新日期：${todayStr}`, 540, 215, 920);

    // 分隔線
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(120, 255);
    ctx.lineTo(960, 255);
    ctx.stroke();

    // 榜單卡片繪製
    const startY = 280;
    const rowHeight = data.list.length <= 5 ? 240 : 126;
    const gap = data.list.length <= 5 ? 24 : 14;

    data.list.forEach((st, idx) => {
        const y = startY + idx * (rowHeight + gap);
        const rank = idx + 1;
        const pts = Number(st.totalPoints !== undefined && st.totalPoints !== null ? st.totalPoints : 0);

        let cardBg = 'rgba(30, 41, 59, 0.85)';
        let borderCol = 'rgba(148, 163, 184, 0.3)';
        let rankCol = '#e2e8f0';
        if (rank === 1) {
            cardBg = 'rgba(120, 53, 15, 0.65)';
            borderCol = '#fbbf24';
            rankCol = '#fde047';
        } else if (rank === 2) {
            cardBg = 'rgba(51, 65, 85, 0.85)';
            borderCol = '#cbd5e1';
            rankCol = '#f1f5f9';
        } else if (rank === 3) {
            cardBg = 'rgba(124, 45, 18, 0.55)';
            borderCol = '#fdba74';
            rankCol = '#fed7aa';
        }

        ctx.fillStyle = cardBg;
        drawPosterRoundedRect(ctx, 80, y, 920, rowHeight, 22);
        ctx.fill();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = rank <= 3 ? 4 : 2;
        ctx.stroke();

        const centerY = y + rowHeight / 2;
        ctx.textBaseline = 'middle';

        // 名次
        ctx.textAlign = 'center';
        ctx.fillStyle = rankCol;
        ctx.font = 'bold 44px "PingFang HK", "Microsoft JhengHei", sans-serif';
        const rankText = rank === 1 ? '🥇 1' : (rank === 2 ? '🥈 2' : (rank === 3 ? '🥉 3' : String(rank)));
        ctx.fillText(rankText, 165, centerY);

        // 姓名與班別
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 40px "PingFang HK", "Microsoft JhengHei", sans-serif';
        const displayName = st.name || st.username || '';
        ctx.fillText(displayName, 255, centerY - 18, 430);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '28px "PingFang HK", "Microsoft JhengHei", sans-serif';
        const classSeat = `${st.class || ''}${st.seat ? ' ' + st.seat + '號' : ''}`;
        ctx.fillText(classSeat, 255, centerY + 24, 430);

        // 排名升降標籤（海報僅「新上榜」使用 Font Awesome，其餘維持 ▲/▼ 原樣式）
        if (st._trend) {
            ctx.textAlign = 'right';
            ctx.fillStyle = st._trend.color;
            const useFaInPoster = st._trend.type === 'new'
                && document.fonts
                && typeof document.fonts.check === 'function'
                && document.fonts.check('900 24px "Font Awesome 6 Free"');
            if (useFaInPoster) {
                ctx.font = 'bold 28px "PingFang HK", "Microsoft JhengHei", sans-serif';
                ctx.fillText(st._trend.text, 700, centerY, 115);
                const txtW = Math.min(115, ctx.measureText(st._trend.text).width);
                ctx.font = '900 24px "Font Awesome 6 Free"';
                ctx.fillText(st._trend.faGlyph, 700 - txtW - 8, centerY);
            } else {
                ctx.font = 'bold 28px "PingFang HK", "Microsoft JhengHei", sans-serif';
                ctx.fillText(`${st._trend.fallback} ${st._trend.text}`, 700, centerY, 150);
            }
        }


        // 累積金幣
        ctx.textAlign = 'right';
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 44px "PingFang HK", "Microsoft JhengHei", sans-serif';
        ctx.fillText(`🪙 ${pts}`, 955, centerY, 240);

    });

    // 底部 QR Code 與落款
    const urlInput = document.getElementById('leaderboard-poster-url');
    const platformUrl = (urlInput && urlInput.value.trim()) ? urlInput.value.trim() : getDefaultPlatformUrl();
    if (typeof qrcode === 'function') {
        try {
            const qr = qrcode(0, 'M');
            qr.addData(platformUrl);
            qr.make();
            const modCount = qr.getModuleCount();
            const qrSize = 132;
            const pad = 10;
            const boxSize = qrSize + pad * 2;
            const boxX = 80;
            const boxY = 1710;

            ctx.fillStyle = '#ffffff';
            drawPosterRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 14);
            ctx.fill();

            const cellSize = qrSize / modCount;
            ctx.fillStyle = '#0f172a';
            for (let r = 0; r < modCount; r++) {
                for (let c = 0; c < modCount; c++) {
                    if (qr.isDark(r, c)) {
                        ctx.fillRect(
                            boxX + pad + c * cellSize,
                            boxY + pad + r * cellSize,
                            Math.ceil(cellSize),
                            Math.ceil(cellSize)
                        );
                    }
                }
            }

            ctx.textBaseline = 'middle';
            ctx.textAlign = 'left';
            ctx.fillStyle = '#fbbf24';
            ctx.font = 'bold 30px "PingFang HK", "Microsoft JhengHei", sans-serif';
            ctx.fillText('掃描 QR Code 立即進入閱讀地下城', boxX + boxSize + 28, boxY + 48);

            ctx.fillStyle = '#cbd5e1';
            ctx.font = '24px "PingFang HK", "Microsoft JhengHei", sans-serif';
            ctx.fillText('炮台山循道衛理中學 ‧ 圖書館榮譽榜', boxX + boxSize + 28, boxY + 94);
            ctx.fillStyle = '#64748b';
            ctx.font = '20px "PingFang HK", "Microsoft JhengHei", sans-serif';
            ctx.fillText(platformUrl, boxX + boxSize + 28, boxY + 130, 720);
        } catch (qrErr) {
            console.warn('繪製海報 QR Code 失敗:', qrErr);
        }
    } else {
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '28px "PingFang HK", "Microsoft JhengHei", sans-serif';
        ctx.fillText('炮台山循道衛理中學 ‧ 閱讀地下城圖書館榮譽榜', 540, 1850);
    }

    return canvas;
}

function openLeaderboardFullscreenPreview() {
    const modal = document.getElementById('leaderboard-fullscreen-modal');
    const img = document.getElementById('leaderboard-fullscreen-img');
    if (!modal || !img) return;
    const canvas = generateLeaderboardPosterCanvas();
    img.src = canvas.toDataURL('image/png');
    modal.style.display = 'flex';
}

function downloadLeaderboardPosterPNG() {
    const canvas = generateLeaderboardPosterCanvas();
    const todayStr = (typeof getFormattedCurrentDate === 'function')
        ? getFormattedCurrentDate().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    const filename = `ReadingDungeon_Leaderboard_9x16_${todayStr}.png`;

    if (typeof canvas.toBlob === 'function') {
        canvas.toBlob(function(blob) {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            setTimeout(function() {
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }, 200);
        }, 'image/png');
    } else {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }
}
