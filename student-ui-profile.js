function renderStudentBadges() {
        const list = document.getElementById('student-badges-list');
        if (!list) return;
        let tempHtml = '';
        const mySubs = studentSubmissionsCache.filter(s =>
            s.username === currentUser.username &&
            s.isActive !== false &&
            s.diff !== 'manual_bonus'
        );
        
        for (const category in BADGES_CONFIG) {
            BADGES_CONFIG[category].forEach(badge => {
                const isEarned = badge.check(mySubs);
                
                // 動態設定小圖示：解鎖(綠勾) / 未解鎖(灰鎖)
                const statusIcon = isEarned 
                    ? '<i class="fa-solid fa-circle-check" style="color: #10b981; margin-left: 6px;"></i>' 
                    : '<i class="fa-solid fa-lock" style="color: #64748b; margin-left: 6px;"></i>';

                tempHtml += `
                    <div class="badge-card ${isEarned ? 'earned' : 'locked'}">
                        
                        <!-- 👑 巨大化圖示置中 -->
                        <div class="badge-icon-wrapper">
                            ${badge.icon}
                        </div>
                        
<!-- 標題與狀態 -->
                        <div style="font-size: 1.3em; font-weight: 800; color: #1e293b; margin-bottom: 8px;">
                            ${escapeProfileHtml(badge.name)} ${statusIcon}
                        </div>
                        
                        <!-- 描述文字 -->
                        <div style="font-size: 0.95em; color: #64748b; line-height: 1.4;">
                            ${escapeProfileHtml(badge.desc)}
                        </div>
                        
                    </div>
                `;
            });
        }
        list.innerHTML = tempHtml;
    }


function escapeProfileHtml(str) {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

function escapeProfileJsStr(str) {
        if (typeof window.escapeJsStr === 'function') return window.escapeJsStr(str);
        return escapeProfileHtml(
            String(str == null ? '' : str)
                .replace(/\\/g, '\\\\')
                .replace(/'/g, "\\'")
                .replace(/\r/g, '\\r')
                .replace(/\n/g, '\\n')
        );
    }

const historicalArticleFetchInFlight = new Set();

async function hydrateMissingHistoricalArticles(missingKeys) {
        if (!Array.isArray(missingKeys) || missingKeys.length === 0) return;
        const keysToFetch = missingKeys.filter(k => k && !historicalArticleFetchInFlight.has(k));
        if (keysToFetch.length === 0) return;

        keysToFetch.forEach(k => historicalArticleFetchInFlight.add(k));
        let hasUpdatedAny = false;

        try {
            await Promise.all(keysToFetch.map(async (key) => {
                try {
                    const docSnap = await db.collection('articles').doc(key).get();
                    if (!articlesCache) articlesCache = {};
                    if (docSnap.exists) {
                        articlesCache[key] = { ...docSnap.data(), _isHistoricalFallback: true };
                    } else {
                        articlesCache[key] = {
                            _isHistoricalFallback: true,
                            _notFound: true,
                            title: '已移除之歷史篇章',
                            category: '閱讀篇章'
                        };
                    }
                    hasUpdatedAny = true;
                } catch (err) {
                    console.warn(`讀取下架舊篇章 (${key}) 失敗:`, err);
                } finally {
                    historicalArticleFetchInFlight.delete(key);
                }
            }));
        } finally {
            keysToFetch.forEach(k => historicalArticleFetchInFlight.delete(k));
        }

        if (hasUpdatedAny) {
            renderStudentHistoryTable();
        }
    }

function renderStudentHistoryTable() {
        const tbody = document.getElementById('student-history-tbody');
        if (!tbody) return;
        const allUserSubs = studentSubmissionsCache.filter(s => s.username === currentUser.username);
        const mySubs = allUserSubs
            .filter(s => s.isActive !== false)
            .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
        const supersededArticleKeys = new Set(
            allUserSubs
                .filter(s => s.isActive === false && s.articleKey)
                .map(s => s.articleKey)
        );

        if (mySubs.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;">尚無閱讀挑戰或加分紀錄</td></tr>`;
            return;
        }

        const bonusIconPrefix = '<i class="fa-solid fa-hand-holding-heart"></i>';
        const diffMap = { low: '新手試煉 (Lv.1)', medium: '勇者挑戰 (Lv.2)', high: '魔王討伐 (Lv.3)', manual_bonus: '<i class="fa-solid fa-hand-holding-heart"></i> 教師獎勵' };
        const rowsHtml = [];
        const missingArticleKeys = new Set();

        mySubs.forEach((s, idx) => {
            const isManualBonus = s.diff === 'manual_bonus';
            const art = (!isManualBonus && articlesCache && s.articleKey) ? articlesCache[s.articleKey] : null;
            if (!isManualBonus && s.articleKey && !art) {
                missingArticleKeys.add(s.articleKey);
            }

            const rawTitle = isManualBonus
                ? (s.articleKey || '教師獎勵')
                : (art ? art.title : (s.articleTitle || '載入篇章標題中...'));
            const safeTitleHtml = (isManualBonus && String(rawTitle).startsWith(bonusIconPrefix))
                ? bonusIconPrefix + escapeProfileHtml(String(rawTitle).slice(bonusIconPrefix.length))
                : escapeProfileHtml(rawTitle);
            const category = escapeProfileHtml(
                isManualBonus
                    ? '教師激勵'
                    : (art ? (art.category || '通識') : (s.category || '閱讀篇章'))
            );
            const unpublishedTag = (!isManualBonus && art && !art._notFound && art.status && art.status !== 'published' && art.status !== 'scheduled')
                ? ` <span class="status-tag" style="background:#f1f5f9; color:#475569; border: 1px solid #cbd5e1; font-size:0.78em; margin-left:4px;">已下架</span>`
                : '';
            const isRetakenRecord = !isManualBonus && s.articleKey && supersededArticleKeys.has(s.articleKey);
            const retakeTag = isRetakenRecord ? ` <span class="status-tag" style="background:#fefce8; color:#a16207; border: 1px solid #fde047; font-size:0.8em; margin-left:4px;"><i class="fa-solid fa-rotate" style="margin-right: 4px;"></i> 重新挑戰</span>` : '';
            const detailTargetArg = s.id
                ? `'${escapeProfileJsStr(s.id)}'`
                : `${idx}`;

            let actionHtml = '';
            if (isManualBonus) {
                actionHtml = `<span class="status-tag tag-completed">金幣發放</span>`;
            } else {
                actionHtml = `<button type="button" class="btn btn-sm btn-purple" onclick="viewHistoryDetail(${detailTargetArg})"><i class="fa-solid fa-eye" style="margin-right: 4px;"></i> 戰績診斷</button>`;
                const rawLink = art && art.fullArticleLink ? String(art.fullArticleLink).trim() : '';
                if (rawLink && /^https?:\/\//i.test(rawLink)) {
                    actionHtml += ` <a href="${escapeProfileHtml(rawLink)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-secondary" style="padding:4px 8px; font-size:0.85em; margin-left:4px;"><i class="fa-solid fa-book-atlas" style="margin-right: 4px;"></i> 查閱古籍</a>`;
                }
                if (art && art.libraryCallNumber) {
                    actionHtml += ` <span class="status-tag" style="background:#fefce8; color:#b45309; border: 1px solid #fde047; margin-left:4px;" title="圖書館有實體書">📚 索書號:${escapeProfileHtml(art.libraryCallNumber)}</span>`;
                }
            }

            const bonusVal = Number(s.upgradeBonus) || 0;
            const bonusTag = bonusVal > 0 ? `<small style="color:#e11d48; display:block;">(含升級獎勵+${bonusVal})</small>` : '';
            const timeDisplay = (s.timeSec !== undefined && s.timeSec !== null && s.timeSec !== '')
                ? `${escapeProfileHtml(s.timeSec)} 秒`
                : '<span style="color:#94a3b8; font-size:0.9em;">紙本作答</span>';
            const diffDisplay = diffMap[s.diff] || escapeProfileHtml(s.diff);
            const dateDisplay = escapeProfileHtml(s.submittedAt ? String(s.submittedAt).substring(0, 10) : '');

            rowsHtml.push(`
                <tr>
                    <td><strong>${safeTitleHtml}</strong>${unpublishedTag}${retakeTag}</td>
                    <td><span class="status-tag ${isManualBonus ? 'tag-recommend' : 'tag-published'}">${category}</span></td>
                    <td>${diffDisplay}</td>
                    <td>${timeDisplay}</td>
                    <td><strong style="color:var(--success);">+${Number(s.score) || 0}</strong> ${bonusTag}</td>
                    <td>${dateDisplay}</td>
                    <td>${actionHtml}</td>
                </tr>
            `);
        });

        tbody.innerHTML = rowsHtml.join('');

        if (missingArticleKeys.size > 0) {
            hydrateMissingHistoricalArticles(Array.from(missingArticleKeys));
        }
    }

async function viewHistoryDetail(subIndex) {
        const mySubs = studentSubmissionsCache.filter(s => s.username === currentUser.username && s.isActive !== false);
        const sub = typeof subIndex === 'string'
            ? mySubs.find(s => s.id === subIndex)
            : mySubs[subIndex];
        if (!sub) return;
        let art = articlesCache ? articlesCache[sub.articleKey] : null;
        if ((!art || art._notFound) && sub.articleKey) {
            try {
                const docSnap = await db.collection('articles').doc(sub.articleKey).get();
                if (docSnap.exists) {
                    art = { ...docSnap.data(), _isHistoricalFallback: true };
                    if (articlesCache) articlesCache[sub.articleKey] = art;
                }
            } catch (err) {
                console.warn("讀取歷史下架篇章詳情失敗:", err);
            }
        }
        if (!art || art._notFound) {
            alert("⚠️ 此篇章已被永久刪除，無法檢視原始題目內容。");
            return;
        }
        document.getElementById('history-detail-modal').style.display = 'block';
        document.getElementById('history-detail-title').innerText = `戰績診斷：${art.title}`;
        document.getElementById('history-detail-body').innerText = art.content[sub.diff] || '無文本';

        const hasPreRetryRecord = Array.isArray(sub.initialOptionsPicked) && sub.initialOptionsPicked.length > 0;
        const diagnosticPickedArr = hasPreRetryRecord ? sub.initialOptionsPicked : (sub.optionsPicked || []);
        const finalPickedArr = sub.optionsPicked || [];

        const baselineNoticeHtml = `
            <div style="font-size: 0.85em; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #6366f1; padding: 8px 10px; border-radius: 6px; margin-bottom: 10px;">
                📌 <strong>PIRLS 思維診斷基準：</strong>本診斷採計您「首次作答（補答提示前）」的第一反應選項，以真實反映閱讀理解水平${hasPreRetryRecord ? '' : '（此為系統更新前之歷史作答紀錄，依原正式作答顯示）'}。
            </div>
        `;

        const questions = (art.quizzes && art.quizzes[sub.diff]) || [];
        const qContainer = document.getElementById('history-detail-questions');
        const qHtmlList = questions.map((qObj, qIdx) => {
            const initialPicked = diagnosticPickedArr[qIdx] !== undefined ? diagnosticPickedArr[qIdx] : null;
            const finalPicked = finalPickedArr[qIdx] !== undefined ? finalPickedArr[qIdx] : null;
            const isInitialCorrect = (initialPicked === qObj.correct);
            const isCorrectedAfterHint = !isInitialCorrect && hasPreRetryRecord && (finalPicked === qObj.correct);
            const pirlsInfo = PIRLS_LABELS[qObj.level] || { name: '閱讀理解' };

            const cardBg = isInitialCorrect ? '#f0fdf4' : (isCorrectedAfterHint ? '#fffbeb' : '#fef2f2');
            const cardBorder = isInitialCorrect ? '#22c55e' : (isCorrectedAfterHint ? '#f59e0b' : '#ef4444');
            const statusColor = isInitialCorrect ? '#166534' : (isCorrectedAfterHint ? '#92400e' : '#991b1b');
            const statusText = isInitialCorrect
                ? '<i class="fa-solid fa-circle-check" style="margin-right: 4px;"></i> 初次思考正確：精準掌握該認知維度。'
                : (isCorrectedAfterHint
                    ? '<i class="fa-solid fa-triangle-exclamation" style="margin-right: 4px;"></i> 初次思考盲點（經提示補答後修正）：建議重溫卷軸細節以鞏固該認知維度。'
                    : '<i class="fa-solid fa-circle-xmark" style="margin-right: 4px;"></i> 思考盲點：需加強本層次分析。');

            return `
                <div style="padding: 10px; border-radius: 6px; margin: 6px 0; background:${cardBg}; border-left: 4px solid ${cardBorder};">
                    <strong>[${escapeProfileHtml(pirlsInfo.name)}]</strong> ${escapeProfileHtml(qObj.q)} <br>
                    <span style="font-size:0.85em; color:${statusColor};">
                        ${statusText}
                    </span>
                </div>
            `;
        });
        qContainer.innerHTML = baselineNoticeHtml + qHtmlList.join('');
        document.getElementById('history-detail-modal').scrollIntoView({ behavior: 'smooth' });
    }

    function closeHistoryDetail() {
        document.getElementById('history-detail-modal').style.display = 'none';
    }


let _leaderboardUsersCache = null;
let _leaderboardScope = 'school';

function switchLeaderboardScope(scope) {
    _leaderboardScope = scope === 'class' ? 'class' : 'school';
    const schoolBtn = document.getElementById('lb-scope-school');
    const classBtn = document.getElementById('lb-scope-class');
    if (schoolBtn && classBtn) {
        schoolBtn.className = _leaderboardScope === 'school' ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-secondary';
        classBtn.className = _leaderboardScope === 'class' ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-secondary';
    }
    renderStudentLeaderboard();
}

async function renderStudentLeaderboard() {
    const listEl = document.getElementById('student-leaderboard-list');
    const myRankEl = document.getElementById('student-leaderboard-my-rank');
    if (!listEl || !myRankEl || !currentUser) return;

    try {
        if (!_leaderboardUsersCache) {
            if (typeof window.dbFetchLeaderboard !== 'function') return;
            const rawUsers = await window.dbFetchLeaderboard();
            _leaderboardUsersCache = (Array.isArray(rawUsers) ? rawUsers : [])
                .filter(u => {
                    const cls = String(u.class || '').toUpperCase();
                    return cls !== 'TEACHER' && cls !== 'ADMIN' && !u.isLocked;
                })
                .map(u => ({
                    username: u.username || '',
                    name: u.name || '',
                    class: u.class || '',
                    seat: u.seat || '',
                    totalPoints: (u.totalPoints !== undefined && u.totalPoints !== null) ? Number(u.totalPoints) : 0
                }))
                .sort((a, b) => b.totalPoints - a.totalPoints);
        }

        const pool = _leaderboardScope === 'class'
            ? _leaderboardUsersCache.filter(u => u.class === currentUser.class)
            : _leaderboardUsersCache;

        const myIdx = pool.findIndex(u => u.username === currentUser.username);
        const myPts = (currentUser.totalPoints !== undefined && currentUser.totalPoints !== null) ? Number(currentUser.totalPoints) : 0;

        if (myIdx >= 0) {
            const gapHtml = myIdx > 0
                ? `<span style="margin-left:8px; font-size:0.88em; opacity:0.85;">（距離上一名差 ${Math.max(0, pool[myIdx - 1].totalPoints - myPts)} 金幣）</span>`
                : `<span style="margin-left:8px; font-size:0.88em;">👑 目前暫居榜首！</span>`;
            myRankEl.innerHTML = `你的目前排名：<strong>第 ${myIdx + 1} 名</strong>（${myPts} 金幣）${gapHtml}`;
        } else {
            myRankEl.innerHTML = `你的目前積分：<strong>${myPts} 金幣</strong>`;
        }

        const topList = _leaderboardScope === 'school' ? pool.slice(0, 10) : pool.slice(0, 5);
        if (topList.length === 0) {
            listEl.innerHTML = `<div style="text-align:center; padding:20px; color:#64748b;">暫無排行資料</div>`;
            return;
        }

        listEl.innerHTML = topList.map((u, idx) => {
            const rank = idx + 1;
            const isMe = u.username === currentUser.username;
            const medal = rank === 1 ? '🥇' : (rank === 2 ? '🥈' : (rank === 3 ? '🥉' : `#${rank}`));
            return `
                <div class="leaderboard-row ${isMe ? 'is-me' : ''} ${rank <= 3 ? 'top-three' : ''}">
                    <span class="lb-rank">${medal}</span>
                    <span class="lb-info">
                        <strong>${escapeProfileHtml(u.name)}</strong>
                        <small>${escapeProfileHtml(u.class)}班 ${escapeProfileHtml(u.seat)}號</small>
                    </span>
                    <span class="lb-pts"><i class="fa-solid fa-coins" style="color:#eab308;"></i> ${u.totalPoints}</span>
                </div>
            `;
        }).join('');
    } catch (err) {
        console.error('載入排行榜失敗:', err);
        myRankEl.innerHTML = '⚠️ 暫時無法載入排行榜';
    }
}

