function escapeArticleUiHtml(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeArticleUiJsStr(str) {
    if (typeof window.escapeJsStr === 'function') return window.escapeJsStr(str);
    return escapeArticleUiHtml(
        String(str == null ? '' : str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
    );
}

/* ========================================================
   [Tab 2: 篇章管理] (Article Management & AI Generation)
======================================================== */
function resetArticleFilters() {
    const catFilter = document.getElementById('filter-article-category');
    const gradeFilter = document.getElementById('filter-article-grade');
    const targetClassFilter = document.getElementById('filter-article-target-class');
    const statusFilter = document.getElementById('filter-article-status');
    const keywordInput = document.getElementById('article-keyword-input');
    if (catFilter) catFilter.value = 'ALL';
    if (gradeFilter) gradeFilter.value = 'ALL';
    if (targetClassFilter) targetClassFilter.value = 'ALL';
    if (statusFilter) statusFilter.value = 'ALL';
    if (keywordInput) keywordInput.value = '';
    teacherArticlePage = 1;
    renderArticleManagementList();
}

function refreshCategoryUIElements() {
    const allCats = getAllExistingCategories();
    const datalist = document.getElementById('category-datalist');
    if (datalist) {
        datalist.innerHTML = allCats.map(cat => `<option value="${escapeArticleUiHtml(cat)}">`).join('');
    }

    const batchDatalist = document.getElementById('batch-category-datalist');
    if (batchDatalist) {
        batchDatalist.innerHTML = allCats.map(cat => `<option value="${escapeArticleUiHtml(cat)}">`).join('');
    }
    
    const filterSelect = document.getElementById('filter-article-category');
    if (filterSelect) {
        const currentVal = filterSelect.value;
        let optionsHtml = '<option value="ALL">全部範疇</option>';
        allCats.forEach(cat => {
            const safeCat = escapeArticleUiHtml(cat);
            optionsHtml += `<option value="${safeCat}">${safeCat}</option>`;
        });
        filterSelect.innerHTML = optionsHtml;
        if (allCats.includes(currentVal)) {
            filterSelect.value = currentVal;
        } else {
            filterSelect.value = 'ALL';
        }
    }
}

function toggleArticleDateSort() {
    articleDateSortDirection = (articleDateSortDirection === 'desc') ? 'asc' : 'desc';
    const indicator = document.getElementById('art-sort-indicator');
    if (indicator) {
        indicator.innerText = (articleDateSortDirection === 'desc') ? '🔽' : '🔼';
    }
    renderArticleManagementList();
}

function changeTeacherArticlePage(targetPage) {
    teacherArticlePage = targetPage;
    renderArticleManagementList();
}

function populateUnlockAfterDropdown(excludeKey = null) {
    const sel = document.getElementById('new-art-unlock-after');
    if (!sel) return;
    let html = '<option value="">-- 無限制 (直接開放) --</option>';
    Object.entries(articlesCache || {}).forEach(([k, a]) => {
        if (k === excludeKey) return;
        html += `<option value="${escapeArticleUiHtml(k)}">${escapeArticleUiHtml(a.title || '未命名篇章')}</option>`;
    });
    sel.innerHTML = html;
}

function toggleEditor() {
    const editor = document.getElementById('editor-container');
    const btn = document.getElementById('btn-show-editor');
    if (editor.style.display === 'none') {
        editor.style.display = 'block';
        btn.innerText = '收起修訂區';
    } else {
        editor.style.display = 'none';
        btn.innerText = '✏️ 需修訂內容或題目';
    }
}

function previewArticle(key) {
    const art = articlesCache[key];
    if (!art) return;
    const panel = document.getElementById('teacher-article-preview-panel');
    const gradesStr = Array.isArray(art.recommendedGrades)
        ? (art.recommendedGrades.includes('ALL') ? '全年級' : (art.recommendedGrades.length > 0 ? art.recommendedGrades.join('、') : '無指定'))
        : (art.recommendedGrades === 'ALL' ? '全年級' : (art.recommendedGrades || '無指定'));    
    const codeDisplay = art.paperCode ? ` [代碼: ${art.paperCode}]` : '';
    document.getElementById('preview-art-title').innerText = `📖 預覽：${art.title}${codeDisplay} [${art.category}] (建議年級：${gradesStr})`;
    
const contentObj = art.content || {};
    const safeTargetClasses = (art.targetClasses && art.targetClasses.length > 0)
        ? art.targetClasses.map(c => escapeArticleUiHtml(c)).join(', ')
        : '無（依年級推薦）';
    const safeLastModified = escapeArticleUiHtml(art.lastModified || '-');

    const safeImgUrl = (typeof window.sanitizeHttpUrl === 'function')
        ? window.sanitizeHttpUrl(art.imageUrl || '')
        : (/^https?:\/\//i.test(String(art.imageUrl || '').trim()) ? String(art.imageUrl).trim() : '');
    const imgPreviewHtml = safeImgUrl
        ? `<div style="margin-bottom:12px; text-align:center; background:#f8fafc; padding:10px; border-radius:8px; border:1px solid #e2e8f0;">
               <img src="${escapeArticleUiHtml(safeImgUrl)}" alt="${escapeArticleUiHtml(art.imageCaption || art.title || '文章配圖')}" style="max-width:100%; max-height:260px; border-radius:6px; object-fit:contain;">
               ${art.imageCaption ? `<div style="font-size:0.85em; color:#64748b; margin-top:6px;">${escapeArticleUiHtml(art.imageCaption)}</div>` : ''}
           </div>`
        : '';

    let html = `
        <div style="background:#f8fafc; padding:10px 14px; border-radius:6px; margin-bottom:12px; border:1px solid #e2e8f0;">
            ⭐ <strong>推薦優先班級：</strong> ${safeTargetClasses} | 
            🕒 <strong>最後修訂日期：</strong> ${safeLastModified}
        </div>
        ${imgPreviewHtml}
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap:12px;">
            <div style="background:#f0fdf4; border:1px solid #bbf7d0; padding:12px; border-radius:8px;">
                <h5 style="margin:0 0 6px 0; color:#166534;">🟢 初階文本 (~150字)</h5>
                <p style="font-size:0.92em; line-height:1.7; white-space:pre-wrap;">${escapeArticleUiHtml(contentObj.low || '無內容')}</p>
            </div>
            <div style="background:#fefce8; border:1px solid #fef08a; padding:12px; border-radius:8px;">
                <h5 style="margin:0 0 6px 0; color:#854d0e;">🟡 進階文本 (~350字)</h5>
                <p style="font-size:0.92em; line-height:1.7; white-space:pre-wrap;">${escapeArticleUiHtml(contentObj.medium || '無內容')}</p>
            </div>
            <div style="background:#fef2f2; border:1px solid #fecaca; padding:12px; border-radius:8px;">
                <h5 style="margin:0 0 6px 0; color:#991b1b;">🔴 高階文本 (~600字)</h5>
                <p style="font-size:0.92em; line-height:1.7; white-space:pre-wrap;">${escapeArticleUiHtml(contentObj.high || '無內容')}</p>
            </div>
        </div>
    `;
    document.getElementById('preview-art-body').innerHTML = html;
    panel.style.display = 'flex';
}

function renderQuizEditorFields(quizzesObj) {
    const qData = quizzesObj || {low:[], medium:[], high:[]};
    const targetCounts = { low: 3, medium: 4, high: 5 };

    ['low', 'medium', 'high'].forEach(diff => {
        const container = document.getElementById(`${diff}-quiz-fields`);
        if (!container) return;
        
        const list = qData[diff] || [];
        const count = targetCounts[diff];
        const fieldsHtml = [];

        for (let idx = 0; idx < count; idx++) {
            const item = list[idx] || {}; 
            
            let optA = '', optB = '', optC = '', optD = '';
            if (Array.isArray(item.options)) {
                optA = item.options[0] || '';
                optB = item.options[1] || '';
                optC = item.options[2] || '';
                optD = item.options[3] || '';
            } else if (item.options && typeof item.options === 'object') {
                optA = item.options.A || '';
                optB = item.options.B || '';
                optC = item.options.C || '';
                optD = item.options.D || '';
            }

            optA = escapeArticleUiHtml(optA);
            optB = escapeArticleUiHtml(optB);
            optC = escapeArticleUiHtml(optC);
            optD = escapeArticleUiHtml(optD);
            let qText = escapeArticleUiHtml(item.q || '');
            let hintText = escapeArticleUiHtml(item.hint || '');

            fieldsHtml.push(`
                <div style="background:#fff; border:1px solid #cbd5e1; padding:10px; border-radius:6px; margin-bottom:10px;">
                    <label><strong>第 ${idx+1} 題題目：</strong></label>
                    <input type="text" class="form-control edit-q-title-${diff}" value="${qText}" style="margin-bottom:6px;">
                    <div style="display:flex; gap:8px; margin-bottom:6px;">
                        <div style="flex:1;">
                            <label><small>PIRLS 維度：</small></label>
                            <select class="form-control edit-q-level-${diff}">
                                <option value="retrieval" ${item.level==='retrieval'?'selected':''}>提取訊息</option>
                                <option value="inference" ${item.level==='inference'?'selected':''}>直接推論</option>
                                <option value="interpretation" ${item.level==='interpretation'?'selected':''}>統整解釋</option>
                                <option value="evaluation" ${item.level==='evaluation'?'selected':''}>評價反思</option>
                            </select>
                        </div>
                        <div style="flex:1;">
                            <label><small>正解索引 (0=A, 1=B...):</small></label>
                            <input type="number" class="form-control edit-q-correct-${diff}" value="${Number(item.correct) || 0}" min="0" max="3">
                        </div>
                    </div>
                    <label><small>選項 A, B, C, D：</small></label>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 6px;">
                        <input type="text" class="form-control edit-q-opt-a-${diff}" placeholder="選項 A" value="${optA}">
                        <input type="text" class="form-control edit-q-opt-b-${diff}" placeholder="選項 B" value="${optB}">
                        <input type="text" class="form-control edit-q-opt-c-${diff}" placeholder="選項 C" value="${optC}">
                        <input type="text" class="form-control edit-q-opt-d-${diff}" placeholder="選項 D" value="${optD}">
                    </div>
                    <label><small>💡 鷹架提示：</small></label>
                    <input type="text" class="form-control edit-q-hint-${diff}" value="${hintText}">
                </div>
            `);
        }
        container.innerHTML = fieldsHtml.join('');
    });
}

function closeArticlePreview() {
    document.getElementById('teacher-article-preview-panel').style.display = 'none';
}

async function deleteArticle(key) {
    const art = articlesCache[key];
    if (!art) return;
    if (!confirm(`⚠️【永久刪除確認】\n\n您確定要從雲端資料庫永久刪除篇章【${art.title}】嗎？\n此操作無法復原！`)) {
        return;
    }

    try {
        await dbDeleteArticle(key);

        delete articlesCache[key];
        if (editingArticleKey === key) cancelArticleEdit();

        refreshCategoryUIElements();
        renderArticleManagementList();
        populateTeacherArticlePickers();
        if (typeof populateStudentArticleDropdown === 'function') populateStudentArticleDropdown();

        alert(`✅ 已成功從雲端資料庫刪除篇章【${art.title}】！`);
    } catch (error) {
        console.error("刪除文章時發生 Firebase 錯誤：", error);
        alert(`❌ 刪除失敗，請檢查網路連線：${error.message}`);
    }
}

function collectQuizzesFromEditor() {
    const result = { low: [], medium: [], high: [] };
    ['low', 'medium', 'high'].forEach(diff => {
        const titles = document.querySelectorAll(`.edit-q-title-${diff}`);
        const levels = document.querySelectorAll(`.edit-q-level-${diff}`);
        const corrects = document.querySelectorAll(`.edit-q-correct-${diff}`);
        const optsA = document.querySelectorAll(`.edit-q-opt-a-${diff}`);
        const optsB = document.querySelectorAll(`.edit-q-opt-b-${diff}`);
        const optsC = document.querySelectorAll(`.edit-q-opt-c-${diff}`);
        const optsD = document.querySelectorAll(`.edit-q-opt-d-${diff}`);
        const hints = document.querySelectorAll(`.edit-q-hint-${diff}`);
        
        titles.forEach((tInput, i) => {
            if (tInput.value.trim() === '') return;
            result[diff].push({
                q: tInput.value.trim(),
                level: levels[i] ? levels[i].value : 'retrieval',
                correct: parseInt(corrects[i] ? corrects[i].value : 0),
                options: [
                    optsA[i] ? optsA[i].value.trim() : '',
                    optsB[i] ? optsB[i].value.trim() : '',
                    optsC[i] ? optsC[i].value.trim() : '',
                    optsD[i] ? optsD[i].value.trim() : ''
                ],
                hint: hints[i] ? hints[i].value.trim() : ''
            });
        });
    });
    return result;
}

function renderTargetClassCheckboxes() {
    const container = document.getElementById('new-art-target-classes-container');
    if (!container) return;
    const classes = getAllExistingClasses();
    container.innerHTML = classes.map(c => {
        const safeClass = escapeArticleUiHtml(c);
        return `
            <label class="target-class-label">
                <input type="checkbox" class="art-target-class-chk" value="${safeClass}"> ${safeClass} 班
            </label>
        `;
    }).join('');
}

function toggleAllGradeCheckboxes(val) {
    document.querySelectorAll('.art-grade-chk').forEach(c => c.checked = val);
}

function toggleAllTargetClassCheckboxes(val) {
    document.querySelectorAll('.art-target-class-chk').forEach(c => c.checked = val);
}

function toggleAllArticleCheckboxes(checked) {
    document.querySelectorAll('.art-select-chk').forEach(c => c.checked = checked);
}

function toggleBatchEditArticlePanel() {
    const p = document.getElementById('batch-article-edit-box');
    p.style.display = p.style.display === 'none' ? 'block' : 'none';
}

function renderBatchTargetClassCheckboxes() {
    const container = document.getElementById('batch-target-classes-container');
    if (!container) return;
    const classes = getAllExistingClasses();
    container.innerHTML = classes.map(c => {
        const safeClass = escapeArticleUiHtml(c);
        return `
            <label class="target-class-label">
                <input type="checkbox" class="batch-art-target-class-chk" value="${safeClass}"> ${safeClass} 班
            </label>
        `;
    }).join('');
}

function toggleBatchClassGroup(mode) {
    const container = document.getElementById('batch-target-classes-container');
    if (container) {
        container.style.display = (mode === 'custom') ? 'flex' : 'none';
    }
}

function toggleBatchGradeGroup(mode) {
    const container = document.getElementById('batch-grades-container');
    if (container) {
        container.style.display = (mode === 'custom') ? 'flex' : 'none';
    }
}

function copyPrompt() {
    const promptArea = document.getElementById('hidden-ai-prompt');
    if (!promptArea) { 
        alert("找不到 Prompt 存放區！"); 
        return; 
    }
    const textToCopy = promptArea.value.trim();
    const fallbackCopy = () => {
        const tempTa = document.createElement('textarea');
        tempTa.value = textToCopy;
        tempTa.style.position = 'fixed';
        tempTa.style.left = '-9999px';
        document.body.appendChild(tempTa);
        tempTa.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(tempTa);
        if (ok) alert('✅ Prompt 已成功複製！');
        else alert('複製失敗，請手動複製。');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
            navigator.clipboard.writeText(textToCopy).then(() => {
                alert('✅ Prompt 已成功複製！');
            }).catch(() => fallbackCopy());
        } catch (err) {
            fallbackCopy();
        }
    } else {
        fallbackCopy();
    }
}

function generateManualPreview() {
    let previewBox = document.getElementById('ai-proofread-preview-container');
    if (previewBox) previewBox.innerHTML = '';
    
    const title = document.getElementById('new-art-title') ? document.getElementById('new-art-title').value : "未命名文章";
    const diffNames = { 'low': '低階', 'medium': '進階', 'high': '高階' };
    
    ['low', 'medium', 'high'].forEach(sysDiff => {
        const contentInput = document.getElementById(`new-art-content-${sysDiff === 'medium' ? 'med' : sysDiff}`);
        if (!contentInput || !contentInput.value.trim()) return; 
        
        let targetData = {
            wordCount: contentInput.value.length + " 字",
            content: contentInput.value,
            questions: []
        };
        
        const titles = document.querySelectorAll(`.edit-q-title-${sysDiff}`);
        const levels = document.querySelectorAll(`.edit-q-level-${sysDiff}`);
        const optsA = document.querySelectorAll(`.edit-q-opt-a-${sysDiff}`);
        const optsB = document.querySelectorAll(`.edit-q-opt-b-${sysDiff}`);
        const optsC = document.querySelectorAll(`.edit-q-opt-c-${sysDiff}`);
        const optsD = document.querySelectorAll(`.edit-q-opt-d-${sysDiff}`);
        const corrects = document.querySelectorAll(`.edit-q-correct-${sysDiff}`);
        
        titles.forEach((t, idx) => {
            if (!t.value.trim()) return;
            
            let ansIdx = parseInt(corrects[idx].value) || 0;
            let ansLetter = ['A', 'B', 'C', 'D'][ansIdx];
            
            targetData.questions.push({
                question: t.value,
                pirls_type: levels[idx] ? levels[idx].value : '未分類',
                options: { 
                    'A': optsA[idx] ? optsA[idx].value.trim() : '', 
                    'B': optsB[idx] ? optsB[idx].value.trim() : '', 
                    'C': optsC[idx] ? optsC[idx].value.trim() : '', 
                    'D': optsD[idx] ? optsD[idx].value.trim() : '' 
                },
                answer: ansLetter
            });
        });
        
        if (typeof renderProofreadPreview === 'function') {
            renderProofreadPreview(targetData, diffNames[sysDiff], title);
        }
    });
    
    alert("✅ 預覽畫面已根據您剛剛的修改更新完成！");
}

function generateManualPreviewAndScroll() {
    generateManualPreview();
    const previewBox = document.getElementById('ai-proofread-preview-container');
    if (previewBox) {
        previewBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

function renderArticleManagementList() {
    const tbody = document.getElementById('article-management-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const catFilter = document.getElementById('filter-article-category') ? document.getElementById('filter-article-category').value : 'ALL';
    const gradeFilter = document.getElementById('filter-article-grade') ? document.getElementById('filter-article-grade').value : 'ALL';
    const targetClassFilter = document.getElementById('filter-article-target-class') ? document.getElementById('filter-article-target-class').value : 'ALL';
    const statusFilter = document.getElementById('filter-article-status') ? document.getElementById('filter-article-status').value : 'ALL';
    const keyword = document.getElementById('article-keyword-input') ? document.getElementById('article-keyword-input').value.trim().toLowerCase() : '';

const parseMs = (val) => (typeof parseTimestampMs === 'function')
        ? parseTimestampMs(val)
        : (new Date(String(val || '2000-01-01').replace(' ', 'T')).getTime() || 0);

    // 預先計算排序時間戳（O(N)），避免排序比較器重複解析字串（O(N log N)）
    const entries = Object.entries(articlesCache)
        .map(([key, art]) => ({ key, art, timeMs: parseMs(art.lastModified) }))
        .sort((a, b) => {
            if (a.timeMs !== b.timeMs) {
                return (articleDateSortDirection === 'desc') ? (b.timeMs - a.timeMs) : (a.timeMs - b.timeMs);
            }
            return a.key.localeCompare(b.key);
        });

    const filteredEntries = entries.filter(({ art }) => {
        if (catFilter !== 'ALL' && (art.category || '未設定') !== catFilter) return false;
        
        if (gradeFilter !== 'ALL') {
            let matchGrade = false;
            if (Array.isArray(art.recommendedGrades)) {
                matchGrade = art.recommendedGrades.includes(gradeFilter) || art.recommendedGrades.includes('ALL');
            } else if (art.recommendedGrades) {
                matchGrade = (art.recommendedGrades === gradeFilter) || (art.recommendedGrades === 'ALL');
            }
            if (!matchGrade) return false;
        }

        if (targetClassFilter !== 'ALL') {
            const targets = art.targetClasses || [];
            if (!targets.includes(targetClassFilter)) return false;
        }

        if (statusFilter === 'event') {
            if (!art.isEvent) return false;
        } else if (statusFilter !== 'ALL' && art.status !== statusFilter) {
            return false;
        }


        if (keyword) {
            const titleMatch = (art.title || '').toLowerCase().includes(keyword);
            const contentLow = (art.content && art.content.low ? art.content.low : '').toLowerCase();
            const contentMed = (art.content && art.content.medium ? art.content.medium : '').toLowerCase();
            const contentHigh = (art.content && art.content.high ? art.content.high : '').toLowerCase();
            if (!titleMatch && !contentLow.includes(keyword) && !contentMed.includes(keyword) && !contentHigh.includes(keyword)) {
                return false;
            }
        }
        return true;
    });

    const matchCount = filteredEntries.length;

    if (matchCount === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:#64748b; padding:15px;">查無符合條件的篇章資料</td></tr>`;
        renderTeacherArticlePagination(0);
        return;
    }

    const totalPages = Math.ceil(matchCount / TEACHER_ARTICLES_PER_PAGE);
    
    if (teacherArticlePage > totalPages) {
        teacherArticlePage = Math.max(1, totalPages);
    }

    const startIdx = (teacherArticlePage - 1) * TEACHER_ARTICLES_PER_PAGE;
    const paginatedEntries = filteredEntries.slice(startIdx, startIdx + TEACHER_ARTICLES_PER_PAGE);
    const nowMs = Date.now();
    const rowsHtml = [];

    paginatedEntries.forEach(({ key, art }) => {
        const publishMs = parseMs(art.publishTime);
        const isTimePassed = art.status === 'scheduled' && art.publishTime && publishMs > 0 && nowMs >= publishMs;
        const isPub = art.status === 'published' || isTimePassed;

        let statusTag = '';
        if (isPub) {
            statusTag = '<span class="status-tag tag-published">🚀 上架中</span>';
        } else if (art.status === 'scheduled') {
            const safePublishTime = escapeArticleUiHtml(art.publishTime ? art.publishTime.replace('T', ' ') : '未定');
            statusTag = `<span class="status-tag" style="background:#e0e7ff; color:#3730a3; display: inline-block; text-align: center; line-height: 1.4; padding: 6px 10px;">⏳ 等待上架<br><span style="font-size: 0.85em; font-weight: normal;">${safePublishTime}</span></span>`;
        } else {
            statusTag = '<span class="status-tag tag-unpublished">🔒 草稿/下架</span>';
        }

        const targetClassesStr = (art.targetClasses && art.targetClasses.length > 0)
            ? art.targetClasses.map(c => escapeArticleUiHtml(c)).join('、')
            : '<span style="color:#94a3b8;">無</span>';
        const gradesStr = Array.isArray(art.recommendedGrades)
            ? (art.recommendedGrades.includes('ALL')
                ? '全年級'
                : (art.recommendedGrades.length > 0
                    ? art.recommendedGrades.map(g => escapeArticleUiHtml(g)).join('、')
                    : '<span style="color:#94a3b8;">無指定</span>'))
            : (art.recommendedGrades === 'ALL'
                ? '全年級'
                : (art.recommendedGrades ? escapeArticleUiHtml(art.recommendedGrades) : '<span style="color:#94a3b8;">無指定</span>'));

        const safeKeyHtml = escapeArticleUiHtml(key);
        const safeKeyJs = escapeArticleUiJsStr(key);
        const safeTitle = escapeArticleUiHtml(art.title || '未命名篇章');
        const safeCategory = escapeArticleUiHtml(art.category || '未設定');
        const safeLastModified = escapeArticleUiHtml(art.lastModified || '-');

        rowsHtml.push(`
            <tr>
                <td style="text-align: center;"><input type="checkbox" class="art-select-chk" value="${safeKeyHtml}"></td>
                <td><strong>${safeTitle}</strong></td>
                <td><span class="status-tag tag-published">${safeCategory}</span></td>
                <td><strong>${gradesStr}</strong></td>
                <td><span class="status-tag tag-recommend">${targetClassesStr}</span></td>
                <td><small>${safeLastModified}</small></td>
                <td>${statusTag}</td>
                <td class="action-cell">
                    <div class="action-btn-group">
                        <button class="btn btn-warning btn-sm" onclick="editArticle('${safeKeyJs}')">
                            <i class="fa-solid fa-pen"></i> 編輯
                        </button>
                        <button class="btn btn-danger btn-sm" onclick="toggleArticleStatus('${safeKeyJs}')">
                            <i class="fa-solid fa-lock"></i> ${isPub ? '下架' : '上架'}
                        </button>
                        <button class="btn btn-danger btn-sm" onclick="deleteArticle('${safeKeyJs}')">
                            <i class="fa-solid fa-trash"></i> 刪除
                        </button>
                    </div>
<div class="print-control-group">
                        <select>
                            <option value="low">初階</option>
                            <option value="medium">進階</option>
                            <option value="high">高階</option>
                        </select>
                        <button type="button" class="btn btn-primary btn-sm" onclick="printWorksheet('${safeKeyJs}', this.parentElement.querySelector('select').value, false)">
                            <i class="fa-solid fa-print"></i> 空白卷
                        </button>
                        <button type="button" class="btn btn-sm" style="background-color: #f59e0b; color: white;" onclick="printWorksheet('${safeKeyJs}', this.parentElement.querySelector('select').value, true)">
                            <i class="fa-solid fa-check-double"></i> 答案版
                        </button>
                        <button type="button" class="btn btn-sm" style="background-color: #2b579a; color: white;" onclick="exportWorksheetAsDocx('${safeKeyJs}', this.parentElement.querySelector('select').value)">
                            <i class="fa-solid fa-file-word"></i> Word
                        </button>
                    </div>
                </td>
            </tr>
        `);
    });

    tbody.innerHTML = rowsHtml.join('');
    renderTeacherArticlePagination(totalPages, matchCount);
}

function renderTeacherArticlePagination(totalPages, totalItems) {
    const pagContainer = document.getElementById('teacher-article-management-pagination');
    
    if (!pagContainer) return; 

    if (totalPages <= 1) {
        pagContainer.innerHTML = '';
        return;
    }

    pagContainer.innerHTML = `
        <div class="pagination-controls" style="margin-top: 15px; padding: 12px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; display: flex; justify-content: center; align-items: center; gap: 15px;">
            <button type="button" class="page-btn" ${teacherArticlePage === 1 ? 'disabled' : ''} onclick="changeTeacherArticlePage(${teacherArticlePage - 1})">
                <i class="fa-solid fa-chevron-left"></i> 上一頁
            </button>
            <span class="page-info" style="color: #334155; font-weight: bold;">第 ${teacherArticlePage} / ${totalPages} 頁 (篩選共 ${totalItems} 篇)</span>
            <button type="button" class="page-btn" ${teacherArticlePage === totalPages ? 'disabled' : ''} onclick="changeTeacherArticlePage(${teacherArticlePage + 1})">
                下一頁 <i class="fa-solid fa-chevron-right"></i>
            </button>
        </div>
    `;
}

function startNewArticleCreation() {
    document.getElementById('article-editor-card').style.display = 'block';
    
    const aiPanel = document.getElementById('ai-import-panel');
    if (aiPanel) aiPanel.style.display = 'block'; 
    
    document.getElementById('editor-container').style.display = 'none'; 
    document.getElementById('btn-show-editor').innerText = '✏️ 需修訂內容或題目';
    
    const cancelBtn = document.getElementById('cancel-edit-art-btn');
    if (cancelBtn) {
        cancelBtn.style.display = 'inline-block';
        cancelBtn.innerText = '取消新增';
    }

    let previewBox = document.getElementById('ai-proofread-preview-container');
    if (previewBox) previewBox.innerHTML = ''; 
    
    editingArticleKey = null;
    document.getElementById('article-form-title').innerText = '🤖 AI 素養導向出題引擎 (建立全新篇章)';
    document.getElementById('new-art-title').value = '';
    document.getElementById('new-art-category').value = '文學與生活';
    
    document.querySelectorAll('.art-grade-chk').forEach(c => {
        c.checked = (c.value === '中一');
    });
    document.querySelectorAll('.art-target-class-chk').forEach(c => c.checked = false);
    
    document.getElementById('new-art-content-low').value = '';
    document.getElementById('new-art-content-med').value = '';
    document.getElementById('new-art-content-high').value = '';
    document.getElementById('new-art-time-low').value = '60';
    document.getElementById('new-art-time-med').value = '180';
    document.getElementById('new-art-time-high').value = '300';
    document.getElementById('new-art-link').value = '';
    document.getElementById('new-art-call-number').value = '';
    const newImgUrlInput = document.getElementById('new-art-image-url');
    if (newImgUrlInput) newImgUrlInput.value = '';
    const newImgCapInput = document.getElementById('new-art-image-caption');
    if (newImgCapInput) newImgCapInput.value = '';

    
    document.getElementById('new-art-status').value = 'published';
    document.getElementById('new-art-publish-time').value = '';
    document.getElementById('scheduled-time-container').style.display = 'none';
    
    const blurSelect = document.getElementById('new-art-blur-mode');
    if (blurSelect) blurSelect.value = 'none';
    populateUnlockAfterDropdown(null);
    const unlockSel = document.getElementById('new-art-unlock-after');
    if (unlockSel) unlockSel.value = '';
    const isEventChk = document.getElementById('new-art-is-event');
    if (isEventChk) isEventChk.checked = false;
    document.querySelectorAll('.art-avail-diff-chk').forEach(c => { c.checked = true; });
    const multInput = document.getElementById('new-art-score-multiplier');
    if (multInput) multInput.value = '1';
    const bonusInput = document.getElementById('new-art-event-bonus');
    if (bonusInput) bonusInput.value = '0';

    document.getElementById('new-art-lastmodified').value = getFormattedCurrentDate();
    document.getElementById('new-art-allow-retake').checked = false;

    document.getElementById('publish-submit-btn').disabled = false;
    document.getElementById('publish-submit-btn').innerHTML = '🚀 確定儲存並發布篇章';
    
    renderQuizEditorFields({low:[], medium:[], high:[]}); 
    
    document.getElementById('article-editor-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function editArticle(key) {
    document.getElementById('article-editor-card').style.display = 'block';
    
    const aiPanel = document.getElementById('ai-import-panel');
    if (aiPanel) aiPanel.style.display = 'none'; 
    
    document.getElementById('editor-container').style.display = 'none'; 
    document.getElementById('btn-show-editor').innerText = '✏️ 需修訂內容或題目';
    
    const cancelBtn = document.getElementById('cancel-edit-art-btn');
    if (cancelBtn) {
        cancelBtn.style.display = 'inline-block';
        cancelBtn.innerText = '取消編輯';
    }

    const art = articlesCache[key];
    if (!art) return;
    
    editingArticleKey = key;
    document.getElementById('article-form-title').innerText = `✏️ 正在編輯篇章：${art.title}`;
    document.getElementById('new-art-title').value = art.title;
    document.getElementById('new-art-category').value = art.category || '文學與生活';
    
    let gradeList = [];
    if (Array.isArray(art.recommendedGrades)) {
        gradeList = art.recommendedGrades;
    } else if (art.recommendedGrades) {
        gradeList = [art.recommendedGrades];
    } else if (art.recommendedGrade) {
        gradeList = [art.recommendedGrade];
    }
    
    document.querySelectorAll('.art-grade-chk').forEach(chk => {
        chk.checked = gradeList.includes(chk.value) || gradeList.includes('ALL');
    });
    
    const targets = art.targetClasses || [];
    document.querySelectorAll('.art-target-class-chk').forEach(chk => {
        chk.checked = targets.includes(chk.value);
    });
    
    const artContent = art.content || {};
    const artTimes = art.times || {};
    document.getElementById('new-art-content-low').value = artContent.low || '';
    document.getElementById('new-art-content-med').value = artContent.medium || '';
    document.getElementById('new-art-content-high').value = artContent.high || '';
    document.getElementById('new-art-time-low').value = artTimes.low || 60;
    document.getElementById('new-art-time-med').value = artTimes.medium || 180;
    document.getElementById('new-art-time-high').value = artTimes.high || 300;
    document.getElementById('new-art-link').value = art.fullArticleLink || '';
    document.getElementById('new-art-call-number').value = art.libraryCallNumber || '';
    const editImgUrlInput = document.getElementById('new-art-image-url');
    if (editImgUrlInput) editImgUrlInput.value = art.imageUrl || '';
    const editImgCapInput = document.getElementById('new-art-image-caption');
    if (editImgCapInput) editImgCapInput.value = art.imageCaption || '';

    
    document.getElementById('new-art-status').value = art.status || 'published';
    document.getElementById('new-art-publish-time').value = art.publishTime || '';
    document.getElementById('scheduled-time-container').style.display = art.status === 'scheduled' ? 'block' : 'none';
    
    const blurSelect = document.getElementById('new-art-blur-mode');
    if (blurSelect) blurSelect.value = art.blurMode || 'none';
    populateUnlockAfterDropdown(key);
    const unlockSel = document.getElementById('new-art-unlock-after');
    if (unlockSel) unlockSel.value = art.unlockAfterArticleId || '';
    const isEventChk = document.getElementById('new-art-is-event');
    if (isEventChk) isEventChk.checked = !!art.isEvent;
    const availDiffs = (Array.isArray(art.availableDifficulties) && art.availableDifficulties.length > 0)
        ? art.availableDifficulties
        : ['low', 'medium', 'high'];
    document.querySelectorAll('.art-avail-diff-chk').forEach(c => {
        c.checked = availDiffs.includes(c.value);
    });
    const multInput = document.getElementById('new-art-score-multiplier');
    if (multInput) multInput.value = (art.scoreMultiplier !== undefined && art.scoreMultiplier !== null) ? art.scoreMultiplier : 1;
    const bonusInput = document.getElementById('new-art-event-bonus');
    if (bonusInput) bonusInput.value = (art.eventBonusPoints !== undefined && art.eventBonusPoints !== null) ? art.eventBonusPoints : 0;

    document.getElementById('new-art-lastmodified').value = art.lastModified || getFormattedCurrentDate();
    document.getElementById('new-art-allow-retake').checked = !!art.allowRetake;

    
    renderQuizEditorFields(art.quizzes);
    
    document.getElementById('publish-submit-btn').disabled = false;
    document.getElementById('publish-submit-btn').innerHTML = '💾 儲存並更新篇章設定';

    document.getElementById('article-editor-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    
    setTimeout(() => {
        generateManualPreview();
    }, 100);
}

function cancelArticleEdit() {
    document.getElementById('article-editor-card').style.display = 'none'; 
    editingArticleKey = null;
}

async function handlePublishArticle(e) {
    e.preventDefault();
    
    const submitButton = document.getElementById('publish-submit-btn');
    submitButton.disabled = true;
    submitButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 正在寫入資料庫...';
    
    const isEditing = !!editingArticleKey; 
    
    try {
        const title = document.getElementById('new-art-title').value.trim();
        if (!title) {
            throw new Error("請務必輸入篇章標題！");
        }

        const checkedDiffs = Array.from(document.querySelectorAll('.art-avail-diff-chk:checked')).map(c => c.value);
        const diffsToValidate = checkedDiffs.length > 0 ? checkedDiffs : ['low', 'medium', 'high'];
        const contentMap = {
            low: document.getElementById('new-art-content-low').value.trim(),
            medium: document.getElementById('new-art-content-med').value.trim(),
            high: document.getElementById('new-art-content-high').value.trim()
        };
        const diffLabelMap = { low: '初階', medium: '進階', high: '高階' };
        for (let i = 0; i < diffsToValidate.length; i++) {
            const d = diffsToValidate[i];
            if (!contentMap[d]) {
                throw new Error(`您已開放「${diffLabelMap[d]}」難度，請填寫該難度的文章內容！`);
            }
        }

        
        const key = isEditing ? editingArticleKey : dbGetNewArticleKey();
        
        let currentPaperCode = null;
        if (isEditing && articlesCache[key] && articlesCache[key].paperCode) {
            currentPaperCode = articlesCache[key].paperCode;
        } else {
            let maxCode = 1000;
            Object.values(articlesCache).forEach(art => {
                if (art.paperCode) {
                    const codeNum = parseInt(art.paperCode, 10);
                    if (!isNaN(codeNum) && codeNum > maxCode) {
                        maxCode = codeNum;
                    }
                }
            });
            // 向 Firestore 確認最新篇章代碼，避免多師同時新增時撞號
            try {
                const latestSnap = await db.collection('articles').get();
                latestSnap.forEach(doc => {
                    const d = doc.data();
                    if (d && d.paperCode) {
                        const codeNum = parseInt(d.paperCode, 10);
                        if (!isNaN(codeNum) && codeNum > maxCode) {
                            maxCode = codeNum;
                        }
                    }
                });
            } catch (codeErr) {
                console.warn("讀取最新 paperCode 失敗，退回本地快取最大值:", codeErr);
            }
            currentPaperCode = (maxCode + 1).toString();
        }
        
        const articleData = {
            title: title,
            paperCode: currentPaperCode, 
            category: document.getElementById('new-art-category').value.trim() || '通用閱讀',
            recommendedGrades: Array.from(document.querySelectorAll('.art-grade-chk:checked')).map(c => c.value),
            targetClasses: Array.from(document.querySelectorAll('.art-target-class-chk:checked')).map(c => c.value),
            lastModified: getFormattedCurrentDate(), 
            
            status: document.getElementById('new-art-status').value,
            publishTime: document.getElementById('new-art-publish-time').value || null,
            blurMode: document.getElementById('new-art-blur-mode') ? document.getElementById('new-art-blur-mode').value : 'none',
            unlockAfterArticleId: (document.getElementById('new-art-unlock-after') && document.getElementById('new-art-unlock-after').value) ? document.getElementById('new-art-unlock-after').value : null,
            isEvent: document.getElementById('new-art-is-event') ? document.getElementById('new-art-is-event').checked : false,
            availableDifficulties: Array.from(document.querySelectorAll('.art-avail-diff-chk:checked')).map(c => c.value),
            scoreMultiplier: Math.max(1, parseFloat(document.getElementById('new-art-score-multiplier') ? document.getElementById('new-art-score-multiplier').value : 1) || 1),
            eventBonusPoints: Math.max(0, parseInt(document.getElementById('new-art-event-bonus') ? document.getElementById('new-art-event-bonus').value : 0, 10) || 0),
            allowRetake: document.getElementById('new-art-allow-retake').checked,

            fullArticleLink: document.getElementById('new-art-link').value.trim(),
            libraryCallNumber: document.getElementById('new-art-call-number').value.trim(),
            imageUrl: (document.getElementById('new-art-image-url') && document.getElementById('new-art-image-url').value.trim()) || null,
            imageCaption: (document.getElementById('new-art-image-caption') && document.getElementById('new-art-image-caption').value.trim()) || null,
            content: {
                low: document.getElementById('new-art-content-low').value.trim(),
                medium: document.getElementById('new-art-content-med').value.trim(),
                high: document.getElementById('new-art-content-high').value.trim()
            },
            times: {
                low: parseInt(document.getElementById('new-art-time-low').value) || 60,
                medium: parseInt(document.getElementById('new-art-time-med').value) || 180,
                high: parseInt(document.getElementById('new-art-time-high').value) || 300
            },
            quizzes: collectQuizzesFromEditor() 
        };

        await dbSaveArticle(key, articleData);
        
        articlesCache[key] = articleData;
        
        alert(`✅ 資料庫操作成功！\n篇章【${title}】已永久儲存。\n📝 專屬紙本代碼為：${currentPaperCode}`);
        
        cancelArticleEdit();
        refreshCategoryUIElements();
        renderArticleManagementList();
        populateTeacherArticlePickers();
        
        if (typeof populateStudentArticleDropdown === 'function') {
            populateStudentArticleDropdown();
        }

        if (articleData.status !== 'unpublished' && typeof openClassroomPostModal === 'function') {
            openClassroomPostModal(articleData);
        }


    } catch (error) {
        console.error("儲存文章時發生 Firebase 錯誤：", error);
        alert(`❌ 儲存失敗：${error.message}`);
    } finally {
        submitButton.disabled = false;
        submitButton.innerHTML = isEditing ? '💾 儲存並更新篇章設定' : '🚀 確定儲存並發布篇章';
    }
}

async function toggleArticleStatus(key) {
    const art = articlesCache[key];
    if (!art) return;

    const newStatus = art.status === 'published' ? 'unpublished' : 'published';
    const newStatusText = newStatus === 'published' ? '上架' : '下架';

    if (!confirm(`您確定要將篇章【${art.title}】的狀態改為「${newStatusText}」嗎？`)) return;

    try {
        await dbUpdateArticleStatus(key, newStatus);

        art.status = newStatus;
        renderArticleManagementList();
        populateTeacherArticlePickers();
        if (typeof populateStudentArticleDropdown === 'function') populateStudentArticleDropdown();

        alert(`✅ 雲端同步成功！已將【${art.title}】的狀態更新為「${newStatusText}」。`);
    } catch (error) {
        console.error("更新文章狀態時發生 Firebase 錯誤：", error);
        alert(`❌ 更新失敗，請檢查網路連線。\n錯誤訊息：${error.message}`);
    }
}

async function applyBatchArticleSettings() {
    const selectedKeys = Array.from(document.querySelectorAll('.art-select-chk:checked')).map(c => c.value);
    if (selectedKeys.length === 0) {
        alert('請至少勾選一篇欲修改的篇章！');
        return;
    }

    const newCat = document.getElementById('batch-art-cat').value.trim();
    const newStatus = document.getElementById('batch-art-status').value;
    const newRetake = document.getElementById('batch-art-retake').value;
    const classMode = document.querySelector('input[name="batch-target-class-mode"]:checked').value;
    const selectedClasses = (classMode === 'custom') ? 
        Array.from(document.querySelectorAll('.batch-art-target-class-chk:checked')).map(c => c.value) : [];
    const gradeMode = document.querySelector('input[name="batch-grade-mode"]:checked').value;
    const selectedGrades = (gradeMode === 'custom') ? 
        Array.from(document.querySelectorAll('.batch-art-grade-chk:checked')).map(c => c.value) : [];

    if (!newCat && gradeMode === 'keep' && !newStatus && !newRetake && classMode === 'keep') {
        alert('請至少填寫或選取一項欲變更的設定！');
        return;
    }

    try {
        const currentTimeStr = getFormattedCurrentDate();
        let updates = {};

        // 整理要更新的資料 Payload
        if (newCat) updates.category = newCat;
        if (newStatus) updates.status = newStatus;
        
        if (gradeMode === 'all') updates.recommendedGrades = ['ALL'];
        else if (gradeMode === 'custom') updates.recommendedGrades = selectedGrades.length > 0 ? [...selectedGrades] : ['中一'];

        if (classMode === 'clear') updates.targetClasses = [];
        else if (classMode === 'custom') updates.targetClasses = [...selectedClasses];

        if (newRetake) {
            updates.allowRetake = (newRetake === 'yes');
            if (newRetake === 'yes') {
                updates.lastModified = currentTimeStr; 
            }
        }

        // 呼叫 Data Layer API
        await dbBatchApplyArticleSettings(selectedKeys, updates); 

        // 更新前端快取
        selectedKeys.forEach(key => {
            const art = articlesCache[key];
            if (!art) return;
            if (newCat) art.category = newCat;
            if (newStatus) art.status = newStatus;
            if (gradeMode === 'all') art.recommendedGrades = ['ALL'];
            else if (gradeMode === 'custom') art.recommendedGrades = selectedGrades.length > 0 ? [...selectedGrades] : ['中一'];
            if (classMode === 'clear') art.targetClasses = [];
            else if (classMode === 'custom') art.targetClasses = [...selectedClasses];
            if (newRetake) {
                art.allowRetake = (newRetake === 'yes');
                if (newRetake === 'yes') art.lastModified = currentTimeStr;
            }
        });
        
        // 更新 UI
        refreshCategoryUIElements();
        renderArticleManagementList();
        toggleBatchEditArticlePanel();
        alert(`✅ 成功批量更新 ${selectedKeys.length} 篇篇章的資料庫設定！`);

    } catch (error) {
        console.error("批量更新篇章時發生錯誤：", error);
        alert("抱歉，在批量更新時發生網路錯誤，請稍後再試。");
    }
}

function sanitizeAiJsonString(rawStr) {
    let out = '';
    let inString = false;
    const len = rawStr.length;

    const findNextNonWs = (fromIdx) => {
        let idx = fromIdx;
        while (idx < len && /\s/.test(rawStr[idx])) idx++;
        return idx;
    };

    const isValidJsonValueStart = (ch) => {
        if (!ch) return false;
        return ch === '"' || ch === '“' || ch === '”' ||
               ch === '{' || ch === '[' || ch === '-' ||
               (ch >= '0' && ch <= '9') ||
               ch === 't' || ch === 'f' || ch === 'n';
    };

    for (let i = 0; i < len; i++) {
        const ch = rawStr[i];

        if (!inString) {
            // 若 AI 誤將全形雙引號當作 JSON 結構引號，自動轉為半形並進入字串狀態
            if (ch === '"' || ch === '“' || ch === '”') {
                inString = true;
                out += '"';
            } else if (ch === ',') {
                // 過濾物件或陣列結尾的多餘尾隨逗號（Trailing Comma）
                const nextIdx = findNextNonWs(i + 1);
                const nextCh = rawStr[nextIdx];
                if (nextCh === '}' || nextCh === ']') {
                    continue;
                }
                out += ch;
            } else {
                out += ch;
            }
            continue;
        }

        // inString === true：處理字串內部字元
        if (ch === '\\') {
            const next = rawStr[i + 1];
            if (next && '"\\/bfnrtu'.includes(next)) {
                out += ch + next;
                i++;
            } else if (next === '“' || next === '”') {
                out += next;
                i++;
            } else {
                out += '\\\\';
            }
            continue;
        }

        if (ch === '\n') {
            out += '\\n';
            continue;
        }
        if (ch === '\r') {
            continue;
        }
        if (ch === '\t') {
            out += '\\t';
            continue;
        }

        if (ch === '"') {
            const nextIdx = findNextNonWs(i + 1);
            const nextCh = rawStr[nextIdx];
            let isClosingQuote = false;

            if (nextIdx >= len) {
                isClosingQuote = true;
            } else if (nextCh === ':') {
                const afterColonIdx = findNextNonWs(nextIdx + 1);
                isClosingQuote = isValidJsonValueStart(rawStr[afterColonIdx]);
            } else if (nextCh === ',') {
                const afterCommaIdx = findNextNonWs(nextIdx + 1);
                const afterCommaCh = rawStr[afterCommaIdx];
                isClosingQuote = isValidJsonValueStart(afterCommaCh) || afterCommaCh === '}' || afterCommaCh === ']';
            } else if (nextCh === '}' || nextCh === ']') {
                const afterCloseIdx = findNextNonWs(nextIdx + 1);
                const afterCloseCh = rawStr[afterCloseIdx];
                isClosingQuote = (afterCloseIdx >= len) || afterCloseCh === ',' || afterCloseCh === '}' || afterCloseCh === ']';
            }

            if (isClosingQuote) {
                inString = false;
                out += '"';
            } else {
                // 字串內部的未跳脫英文雙引號，自動補上反斜線轉義
                out += '\\"';
            }
            continue;
        }

        out += ch;
    }

    return out;
}

function parseAndFillAI() {
    const jsonStr = document.getElementById('ai-json-input').value.trim();
    if (!jsonStr) { alert("請先貼上 AI 產生的 JSON 內容！"); return; }
    try {
        const startIdx = jsonStr.indexOf('{');
        const endIdx = jsonStr.lastIndexOf('}');

        if (startIdx === -1 || endIdx === -1) {
            throw new Error("找不到有效的 JSON 大括號 {}，請確認貼上的內容是否完整。");
        }
        const rawJsonSlice = jsonStr.substring(startIdx, endIdx + 1);
        const cleanJsonStr = sanitizeAiJsonString(rawJsonSlice);
        const aiData = JSON.parse(cleanJsonStr);
        const finalTitle = aiData.articleTitle || aiData.topic || "AI 生成閱讀篇章";
        const titleInput = document.getElementById('new-art-title');
        if (titleInput) titleInput.value = finalTitle; 

        const diffMap = { 'low': 'low', 'mid': 'medium', 'high': 'high' };
        const levelNames = { 'low': '低階', 'mid': '進階', 'high': '高階' };
        
        const pirlsMap = {
            "提取": "retrieval", "推論": "inference", 
            "詮釋": "interpretation", "整合": "interpretation",
            "評估": "evaluation", "批判": "evaluation"
        };

        let previewBox = document.getElementById('ai-proofread-preview-container');
        if (previewBox) previewBox.innerHTML = '';

        ['low', 'mid', 'high'].forEach(jsonKey => {
            const sysDiff = diffMap[jsonKey];
            const targetData = aiData.versions[jsonKey];
            const levelName = levelNames[jsonKey]; 
            
            if (targetData) {
                const contentId = `new-art-content-${sysDiff === 'medium' ? 'med' : sysDiff}`;
                const contentInput = document.getElementById(contentId);
                if (contentInput) contentInput.value = targetData.content.replace(/\\n/g, '\n');

                const titles = document.querySelectorAll(`.edit-q-title-${sysDiff}`);
                const levels = document.querySelectorAll(`.edit-q-level-${sysDiff}`);
                const corrects = document.querySelectorAll(`.edit-q-correct-${sysDiff}`);
                const optsA = document.querySelectorAll(`.edit-q-opt-a-${sysDiff}`);
                const optsB = document.querySelectorAll(`.edit-q-opt-b-${sysDiff}`);
                const optsC = document.querySelectorAll(`.edit-q-opt-c-${sysDiff}`);
                const optsD = document.querySelectorAll(`.edit-q-opt-d-${sysDiff}`);
                const hints = document.querySelectorAll(`.edit-q-hint-${sysDiff}`);

                (targetData.questions || []).forEach((q, idx) => {
                    if (titles[idx]) {
                        titles[idx].value = q.question;
                        
                        if (Array.isArray(q.options)) {
                            if (optsA[idx]) optsA[idx].value = q.options[0] || '';
                            if (optsB[idx]) optsB[idx].value = q.options[1] || '';
                            if (optsC[idx]) optsC[idx].value = q.options[2] || '';
                            if (optsD[idx]) optsD[idx].value = q.options[3] || '';
                        } else if (q.options && typeof q.options === 'object') {
                            if (optsA[idx]) optsA[idx].value = q.options.A || '';
                            if (optsB[idx]) optsB[idx].value = q.options.B || '';
                            if (optsC[idx]) optsC[idx].value = q.options.C || '';
                            if (optsD[idx]) optsD[idx].value = q.options.D || '';
                        }
                        
                        const ansMap = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
                        corrects[idx].value = ansMap[q.answer] !== undefined ? ansMap[q.answer] : 0;
                        
                        let pLevel = 'retrieval'; 
                        for (let key in pirlsMap) {
                            if (q.pirls_type && q.pirls_type.includes(key)) {
                                pLevel = pirlsMap[key];
                                break;
                            }
                        }
                        levels[idx].value = pLevel;
                        
                        if (hints[idx]) {
                            hints[idx].value = q.scaffolding_hint || `💡 思考線索：請回到文本中尋找關於「${q.question.substring(0,10)}...」的細節。`;
                        }
                    }
                });

                if (typeof renderProofreadPreview === 'function') {
                    renderProofreadPreview(targetData, levelName, finalTitle);
                }
            }
        });

        setTimeout(() => {
            const expandButtons = document.querySelectorAll('button, a, [data-toggle="collapse"], [data-bs-toggle="collapse"]');
            expandButtons.forEach(btn => {
                const btnText = btn.innerText || btn.textContent || "";
                if (btnText.includes('展開') || btn.classList.contains('collapsed') || btn.getAttribute('aria-expanded') === 'false') {
                    btn.click(); 
                }
            });
        }, 300); 

        alert(`✅ 魔法發生了！\n\n系統已成功解析並自動為你填妥：\n- 三級文章內容\n- 共計 12 條測驗題目、選項與 PIRLS 標籤！\n\n請老師快速檢查後即可按下儲存發佈！`);

    } catch (e) {
        console.error("解析失敗:", e);
        alert("❌ 匯入過程發生錯誤！\n\n系統真實報錯原因：\n" + e.message + "\n\n(如果是 Cannot read properties of null，代表 AI 產生的題目數量超過了畫面上的格子數！)");
    }
}

function renderProofreadPreview(targetData, levelName, title) {
    let previewBox = document.getElementById('ai-proofread-preview-container');
    if (!previewBox) return;

    let bgColor = '#ffffff';
    let borderColor = '#e2e8f0';
    let textColor = '#334155';
    let icon = '📖';

    if (levelName.includes('低階') || levelName.includes('初階')) {
        bgColor = '#f0fdf4';
        borderColor = '#bbf7d0';
        textColor = '#166534';
        icon = '🟢';
    } else if (levelName.includes('進階')) {
        bgColor = '#fefce8';
        borderColor = '#fef08a';
        textColor = '#854d0e';
        icon = '🟡';
    } else if (levelName.includes('高階')) {
        bgColor = '#fef2f2';
        borderColor = '#fecaca';
        textColor = '#991b1b';
        icon = '🔴';
    }

let questionsHtml = '';
    (targetData.questions || []).forEach((q, i) => {
        const opts = Array.isArray(q.options)
            ? { A: q.options[0] || '', B: q.options[1] || '', C: q.options[2] || '', D: q.options[3] || '' }
            : (q.options || {});

        questionsHtml += `
            <div style="margin-top: 12px; padding: 12px; background: rgba(255,255,255,0.6); border-radius: 6px; border: 1px dashed ${borderColor};">
                <p style="font-weight: bold; margin: 0 0 10px 0; color: ${textColor};">Q${i+1}. ${escapeArticleUiHtml(q.question)} <span style="font-size: 0.85em; opacity: 0.8; font-weight: normal;">[${escapeArticleUiHtml(q.pirls_type)}]</span></p>
                <ul style="list-style: none; padding: 0; margin: 0; line-height: 1.6; color: #334155;">
                    <li style="${q.answer === 'A' ? 'color: #166534; font-weight: bold;' : ''}">A. ${escapeArticleUiHtml(opts.A || '')} ${q.answer === 'A' ? '✅' : ''}</li>
                    <li style="${q.answer === 'B' ? 'color: #166534; font-weight: bold;' : ''}">B. ${escapeArticleUiHtml(opts.B || '')} ${q.answer === 'B' ? '✅' : ''}</li>
                    <li style="${q.answer === 'C' ? 'color: #166534; font-weight: bold;' : ''}">C. ${escapeArticleUiHtml(opts.C || '')} ${q.answer === 'C' ? '✅' : ''}</li>
                    <li style="${q.answer === 'D' ? 'color: #166534; font-weight: bold;' : ''}">D. ${escapeArticleUiHtml(opts.D || '')} ${q.answer === 'D' ? '✅' : ''}</li>
                </ul>
            </div>
        `;
    });

    const safePreviewTitle = escapeArticleUiHtml(title);
    const safeLevelName = escapeArticleUiHtml(levelName);
    const safeWordCount = escapeArticleUiHtml(targetData.wordCount);
    const safePreviewContent = escapeArticleUiHtml(String(targetData.content || '').replace(/\\n/g, '\n'));

    previewBox.innerHTML += `
        <div style="background: ${bgColor}; border: 2px solid ${borderColor}; border-radius: 8px; padding: 20px; margin-top: 20px; margin-bottom: 20px; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
            <h3 style="margin-top: 0; border-bottom: 1px solid ${borderColor}; padding-bottom: 10px; color: ${textColor};">
                ${icon} 校對預覽：${safePreviewTitle} <span style="font-size: 0.75em; opacity: 0.8;">(${safeLevelName}版 - ${safeWordCount})</span>
            </h3>
            
            <h4 style="color: ${textColor}; margin-bottom: 10px;">📝 文章內容</h4>
            <div style="font-size: 15.5px; line-height: 1.8; color: #1e293b; white-space: pre-wrap; background: rgba(255,255,255,0.7); padding: 15px; border-radius: 6px; border: 1px solid ${borderColor};">${safePreviewContent}</div>

            <h4 style="color: ${textColor}; margin-top: 20px; margin-bottom: 10px;">📋 題目與解答</h4>
            ${questionsHtml}
        </div>
    `;
    
    document.getElementById('publish-action-area').style.display = 'block';
}

function printWorksheet(articleKey, diff, isAnswerKey = false) {
    const art = articlesCache[articleKey];
    if (!art) return;

    const printArea = document.getElementById('print-area');
    if (!printArea) return;

    const diffName = diff === 'low' ? '初階' : (diff === 'medium' ? '進階' : '高階');
    const questions = (art.quizzes && art.quizzes[diff]) ? art.quizzes[diff] : [];
    const passageText = (art.content && art.content[diff]) ? String(art.content[diff]) : '';

    const passageParagraphs = passageText
        .split(/\r?\n+/)
        .map(p => p.replace(/\s+$/g, ''))
        .filter(p => p.trim().length > 0);

    const titleSuffix = isAnswerKey ? `<span style="color: #dc2626;">【教師答案版】</span>` : '學生版';
    const docTitle = `閱讀理解訓練工作紙 ${titleSuffix}`;
    const safePaperCode = escapeArticleUiHtml(art.paperCode || '未綁定');
    const safeArtTitle = escapeArticleUiHtml(art.title || '');

    // A4 單頁實體高度為 297mm（96 DPI 下為 1122.5px），保留 4.5px 子像素緩衝避免列印溢出空白頁
    const A4_PAGE_MAX_PX = 1118;
    // 12mm 安全邊界換算像素（12 * 96 / 25.4 ≈ 45.35px）
    const SAFE_MARGIN_PX = 46;

    // 單頁優先階梯：基準 14pt 優先，超出一頁才依序微調至 13pt、12.5pt、12pt、11.5pt
    const SINGLE_PAGE_TIERS = [
        { baseFont: '14pt',   titleFont: '15pt',   lineHeight: '1.50', qLineHeight: '1.36', paraMargin: '8px', qMargin: '16px', optRowGap: '6px', boxPadding: '11px 15px' },
        { baseFont: '14pt',   titleFont: '15pt',   lineHeight: '1.42', qLineHeight: '1.34', paraMargin: '6px', qMargin: '14px', optRowGap: '4px', boxPadding: '9px 14px' },
        { baseFont: '13pt',   titleFont: '14.5pt', lineHeight: '1.42', qLineHeight: '1.34', paraMargin: '6px', qMargin: '14px', optRowGap: '4px', boxPadding: '9px 14px' },
        { baseFont: '12.5pt', titleFont: '14pt',   lineHeight: '1.40', qLineHeight: '1.33', paraMargin: '5px', qMargin: '13px', optRowGap: '4px', boxPadding: '8px 14px' },
        { baseFont: '12pt',   titleFont: '14pt',   lineHeight: '1.38', qLineHeight: '1.32', paraMargin: '5px', qMargin: '13px', optRowGap: '3px', boxPadding: '8px 13px' },
        { baseFont: '11.5pt', titleFont: '13.5pt', lineHeight: '1.36', qLineHeight: '1.30', paraMargin: '4px', qMargin: '12px', optRowGap: '3px', boxPadding: '7px 13px' }
    ];

    // 跨頁備案（第一頁：閱讀篇章）：自動調整字級確保文章於第一頁內完整顯示
    const PASSAGE_PAGE_TIERS = [
        { baseFont: '14pt',   titleFont: '15pt',   lineHeight: '1.62', paraMargin: '10px', boxPadding: '13px 16px' },
        { baseFont: '14pt',   titleFont: '15pt',   lineHeight: '1.48', paraMargin: '7px',  boxPadding: '10px 15px' },
        { baseFont: '13pt',   titleFont: '14.5pt', lineHeight: '1.46', paraMargin: '7px',  boxPadding: '10px 15px' },
        { baseFont: '12.5pt', titleFont: '14pt',   lineHeight: '1.44', paraMargin: '6px',  boxPadding: '9px 14px' },
        { baseFont: '12pt',   titleFont: '14pt',   lineHeight: '1.42', paraMargin: '6px',  boxPadding: '9px 14px' },
        { baseFont: '11.5pt', titleFont: '13.5pt', lineHeight: '1.38', paraMargin: '5px',  boxPadding: '8px 14px' },
        { baseFont: '11pt',   titleFont: '13pt',   lineHeight: '1.35', paraMargin: '4px',  boxPadding: '7px 13px' },
        { baseFont: '10.5pt', titleFont: '12.5pt', lineHeight: '1.32', paraMargin: '4px',  boxPadding: '7px 12px' },
        { baseFont: '10pt',   titleFont: '12pt',   lineHeight: '1.30', paraMargin: '3px',  boxPadding: '6px 12px' }
    ];

    // 跨頁備案（第二頁：選擇題）：必須於一頁內顯示，若超出則持續縮小字級至單頁可容納為止
    const QUIZ_PAGE_TIERS = [
        { baseFont: '14pt',   titleFont: '15pt',   qLineHeight: '1.36', qMargin: '18px', optRowGap: '6px' },
        { baseFont: '13pt',   titleFont: '14.5pt', qLineHeight: '1.35', qMargin: '16px', optRowGap: '5px' },
        { baseFont: '12.5pt', titleFont: '14pt',   qLineHeight: '1.34', qMargin: '14px', optRowGap: '4px' },
        { baseFont: '12pt',   titleFont: '14pt',   qLineHeight: '1.33', qMargin: '13px', optRowGap: '4px' },
        { baseFont: '11.5pt', titleFont: '13.5pt', qLineHeight: '1.32', qMargin: '12px', optRowGap: '3px' },
        { baseFont: '11pt',   titleFont: '13pt',   qLineHeight: '1.30', qMargin: '11px', optRowGap: '3px' },
        { baseFont: '10.5pt', titleFont: '12.5pt', qLineHeight: '1.28', qMargin: '10px', optRowGap: '2px' },
        { baseFont: '10pt',   titleFont: '12pt',   qLineHeight: '1.26', qMargin: '9px',  optRowGap: '2px' },
        { baseFont: '9.5pt',  titleFont: '11.5pt', qLineHeight: '1.25', qMargin: '8px',  optRowGap: '2px' },
        { baseFont: '9pt',    titleFont: '11pt',   qLineHeight: '1.24', qMargin: '7px',  optRowGap: '2px' }
    ];

    const buildQuestionsHtml = (quizCfg) => {
        if (questions.length === 0) {
            return `<p style="font-size: ${quizCfg.baseFont}; margin: 0;">本篇章尚未設定題目。</p>`;
        }

        const qLineHeight = quizCfg.qLineHeight || '1.35';

        return questions.map((q, idx) => {
            const opts = q.options || [];
            const maxOptLen = Math.max(...opts.map(o => String(o || '').length), 0);
            const isTwoCol = maxOptLen <= 20;

            const answerBracketHtml = `(&nbsp;&nbsp;${isAnswerKey ? `<strong style="color:#dc2626;">${['A', 'B', 'C', 'D'][q.correct] || ''}</strong>` : '&nbsp;&nbsp;'}&nbsp;&nbsp;)`;

            let hintHtml = '';
            if (isAnswerKey && q.hint) {
                hintHtml = `<div style="margin-left: 1.65em; background: #fef3c7; border: 1px dashed #d97706; padding: 4px 10px; margin-top: 5px; border-radius: 6px; font-size: 0.88em; line-height: 1.35; color: #92400e;">💡 解析：${escapeArticleUiHtml(q.hint)}</div>`;
            }

            const renderOptContent = (letter, i) => {
                const isCorrectOpt = isAnswerKey && q.correct === i;
                const optStyle = isCorrectOpt
                    ? `color: #166534; font-weight: bold; background: #dcfce7; padding: 1px 6px; border-radius: 4px; border: 1.5px solid #22c55e;`
                    : '';
                return `
                    <div style="display: flex; align-items: flex-start;">
                        <div style="width: 1.55em; flex-shrink: 0; font-weight: ${isCorrectOpt ? 'bold' : 'normal'};">${letter}.</div>
                        <div style="flex: 1; ${optStyle}">${escapeArticleUiHtml(opts[i] || '')}</div>
                    </div>
                `;
            };

            let optionsBlockHtml = '';
            if (isTwoCol) {
                // 兩行排版：上行 A、B；下行 C、D，括號與選項 D 同行並貼齊最底行
                optionsBlockHtml = `
                    <div style="margin-left: 1.65em; line-height: ${qLineHeight}; font-size: ${quizCfg.baseFont}; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; column-gap: 12px; row-gap: ${quizCfg.optRowGap}; align-items: start;">
                        <div>${renderOptContent('A', 0)}</div>
                        <div>${renderOptContent('B', 1)}</div>
                        <div></div>
                        <div>${renderOptContent('C', 2)}</div>
                        <div>${renderOptContent('D', 3)}</div>
                        <div style="align-self: end; text-align: right; white-space: nowrap; padding-left: 6px; font-size: ${quizCfg.baseFont};">
                            ${answerBracketHtml}
                        </div>
                    </div>
                `;
            } else {
                // 單欄四行排版：A、B、C 各自一行，D 與作答括號同行並貼齊最底行
                optionsBlockHtml = `
                    <div style="margin-left: 1.65em; line-height: ${qLineHeight}; font-size: ${quizCfg.baseFont}; display: flex; flex-direction: column; gap: ${quizCfg.optRowGap};">
                        <div>${renderOptContent('A', 0)}</div>
                        <div>${renderOptContent('B', 1)}</div>
                        <div>${renderOptContent('C', 2)}</div>
                        <div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 12px;">
                            <div style="flex: 1;">${renderOptContent('D', 3)}</div>
                            <div style="flex-shrink: 0; white-space: nowrap; text-align: right; font-size: ${quizCfg.baseFont};">
                                ${answerBracketHtml}
                            </div>
                        </div>
                    </div>
                `;
            }

            const marginBottomStyle = (idx < questions.length - 1) ? quizCfg.qMargin : '0';

            return `
                <div style="margin-bottom: ${marginBottomStyle}; break-inside: avoid; page-break-inside: avoid;">
                    <div style="display: flex; align-items: flex-start; font-weight: bold; font-size: ${quizCfg.baseFont}; margin-bottom: 4px; line-height: ${qLineHeight};">
                        <div style="width: 1.65em; flex-shrink: 0;">${idx + 1}.</div>
                        <div style="flex: 1;">${escapeArticleUiHtml(q.q)}</div>
                    </div>
                    ${optionsBlockHtml}
                    ${hintHtml}
                </div>
            `;
        }).join('');
    };

    const buildWorksheetHtml = (passageCfg, quizCfg, splitToTwoPages) => {
        const safePassageHtml = passageParagraphs.map((p, idx) => {
            const mb = idx < passageParagraphs.length - 1 ? passageCfg.paraMargin : '0';
            return `<p style="margin: 0 0 ${mb} 0; text-align: justify;">${escapeArticleUiHtml(p)}</p>`;
        }).join('');

        const quizSectionBreakClass = splitToTwoPages ? 'ws-page-break' : '';
        const quizSectionBreakStyle = splitToTwoPages
            ? 'page-break-before: always; break-before: page; padding-top: 16mm;'
            : '';

        return `
            <div class="print-card" style="width: 210mm; box-sizing: border-box; border: none !important; margin: 0 !important; padding: 12mm 14mm; font-family: 'PingFang TC', 'Microsoft JhengHei', sans-serif;">
                <div id="ws-page1-block">
                    <div style="position: relative; text-align: center; margin-bottom: 10px; border-bottom: 2px solid #000; padding-bottom: 6px;">
                        <div style="position: absolute; top: 0; right: 0; font-size: 11pt; font-weight: bold; color: #333; border: 1.5px solid #333; padding: 2px 8px; border-radius: 5px;">
                            文章代碼：${safePaperCode}
                        </div>

                        <h1 style="margin: 0 0 3px 0; font-size: 17pt; padding-top: 2px;">${docTitle}</h1>
                        <h2 style="margin: 0; font-size: 14pt; color: #333;">《${safeArtTitle}》— ${diffName}挑戰</h2>
                    </div>

                    <div style="display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-top: 6px; margin-bottom: 14px; font-size: 14pt; line-height: 2.1; white-space: nowrap;">
                        <div style="display: flex; align-items: flex-end; flex: 1;">
                            <span>班級：</span>
                            <span style="flex: 1; border-bottom: 1.5px solid #000; min-width: 45px; margin-bottom: 4px;"></span>
                        </div>
                        <div style="display: flex; align-items: flex-end; flex: 0.9;">
                            <span>座號：</span>
                            <span style="flex: 1; border-bottom: 1.5px solid #000; min-width: 35px; margin-bottom: 4px;"></span>
                        </div>
                        <div style="display: flex; align-items: flex-end; flex: 1.8;">
                            <span>姓名：</span>
                            <span style="flex: 1; border-bottom: 1.5px solid #000; min-width: 105px; margin-bottom: 4px;"></span>
                        </div>
                        <div style="display: flex; align-items: flex-end; flex: 1.2; justify-content: flex-end;">
                            <span>得分：</span>
                            <span style="display: inline-block; width: 46px; border-bottom: 1.5px solid #000; margin-bottom: 4px;"></span>
                            <span style="margin-left: 4px;">/ ${questions.length * 10}</span>
                        </div>
                    </div>

                    <div style="margin-bottom: ${splitToTwoPages ? '0' : '12px'};">
                        <h3 style="border-left: 4px solid #333; padding-left: 8px; margin-top: 0; margin-bottom: 6px; font-size: ${passageCfg.titleFont};"><i class="fa-solid fa-book-open"></i> 閱讀篇章</h3>
                        <div style="border: 1.5px solid #000; border-radius: 6px; padding: ${passageCfg.boxPadding}; line-height: ${passageCfg.lineHeight}; font-size: ${passageCfg.baseFont}; text-align: justify; box-sizing: border-box;">${safePassageHtml}</div>
                    </div>
                </div>

                <div id="ws-page2-block" class="${quizSectionBreakClass}" style="${quizSectionBreakStyle}">
                    <h3 style="border-left: 4px solid #333; padding-left: 8px; margin-top: 0; margin-bottom: 8px; font-size: ${quizCfg.titleFont};"><i class="fa-solid fa-pen-to-square"></i> 選擇題</h3>
                    ${buildQuestionsHtml(quizCfg)}

                    <div style="text-align: center; color: #666; font-size: 8pt; border-top: 1px solid #ccc; padding-top: 4px; margin-top: 10px;">
                        - 炮台山循道衛理中學 閱讀平台自動生成 -
                    </div>
                </div>
            </div>
        `;
    };

    // 2. 將 #print-area 置於畫面外並設定為真實 A4 寬度（210mm）以量測實際 DOM 渲染高度
    document.body.appendChild(printArea);
    const prevInlineStyle = printArea.getAttribute('style');
    printArea.style.cssText = [
        'display: block !important',
        'position: fixed !important',
        'left: -9999px !important',
        'top: 0 !important',
        'width: 210mm !important',
        'margin: 0 !important',
        'padding: 0 !important',
        'visibility: hidden !important',
        'pointer-events: none !important',
        'z-index: -1 !important'
    ].join('; ');

    let matchedSingleTier = null;

    // 階段 A：單頁優先量測（14pt → 13pt → 12.5pt → 12pt → 11.5pt）
    for (const tier of SINGLE_PAGE_TIERS) {
        printArea.innerHTML = buildWorksheetHtml(tier, tier, false);
        const cardEl = printArea.querySelector('.print-card');
        if (!cardEl) break;
        void cardEl.offsetHeight;
        const renderedHeight = Math.max(cardEl.scrollHeight, Math.ceil(cardEl.getBoundingClientRect().height));
        if (renderedHeight <= A4_PAGE_MAX_PX) {
            matchedSingleTier = tier;
            break;
        }
    }

    if (!matchedSingleTier) {
        // 階段 B1：跨頁備案第一頁（文章）獨立字級量測，確保文章於第一頁內完整顯示
        let selectedPassageTier = null;
        for (const pTier of PASSAGE_PAGE_TIERS) {
            printArea.innerHTML = buildWorksheetHtml(pTier, QUIZ_PAGE_TIERS[0], true);
            const page1El = printArea.querySelector('#ws-page1-block');
            if (!page1El) break;
            void page1El.offsetHeight;
            const page1TotalHeight = Math.ceil(page1El.getBoundingClientRect().height) + (SAFE_MARGIN_PX * 2);
            if (page1TotalHeight <= A4_PAGE_MAX_PX) {
                selectedPassageTier = pTier;
                break;
            }
        }
        if (!selectedPassageTier) {
            selectedPassageTier = PASSAGE_PAGE_TIERS[PASSAGE_PAGE_TIERS.length - 1];
        }

        // 階段 B2：跨頁備案第二頁（選擇題）獨立字級量測，確保所有題目（含教師解析）皆收斂於第二頁內
        let selectedQuizTier = null;
        for (const qTier of QUIZ_PAGE_TIERS) {
            printArea.innerHTML = buildWorksheetHtml(selectedPassageTier, qTier, true);
            const page2El = printArea.querySelector('#ws-page2-block');
            if (!page2El) break;
            void page2El.offsetHeight;
            // page2El 已包含 padding-top: 16mm，再預留底部 12mm 安全邊界
            const page2TotalHeight = Math.ceil(page2El.getBoundingClientRect().height) + SAFE_MARGIN_PX;
            if (page2TotalHeight <= A4_PAGE_MAX_PX) {
                selectedQuizTier = qTier;
                break;
            }
        }

        // 保底機制：若題目與解析極長導致 9pt 仍略超出一頁，繼續以 0.5pt 階梯微調至 8pt 確保單頁放完
        if (!selectedQuizTier) {
            for (let pt = 8.5; pt >= 8.0; pt -= 0.5) {
                const fallbackTier = {
                    baseFont: `${pt}pt`,
                    titleFont: `${pt + 1.5}pt`,
                    qLineHeight: '1.22',
                    qMargin: '6px',
                    optRowGap: '2px'
                };
                printArea.innerHTML = buildWorksheetHtml(selectedPassageTier, fallbackTier, true);
                const page2El = printArea.querySelector('#ws-page2-block');
                if (!page2El) break;
                void page2El.offsetHeight;
                const page2TotalHeight = Math.ceil(page2El.getBoundingClientRect().height) + SAFE_MARGIN_PX;
                selectedQuizTier = fallbackTier;
                if (page2TotalHeight <= A4_PAGE_MAX_PX) {
                    break;
                }
            }
        }

        printArea.innerHTML = buildWorksheetHtml(selectedPassageTier, selectedQuizTier, true);
    }

    // 還原 #print-area 原本的 inline style
    if (prevInlineStyle === null) {
        printArea.removeAttribute('style');
    } else {
        printArea.setAttribute('style', prevInlineStyle);
    }

document.body.classList.remove('printing-report');
    document.body.classList.add('printing-worksheet');

    const cleanupWorksheetPrint = () => {
        document.body.classList.remove('printing-worksheet');
        printArea.innerHTML = '';
    };
    window.addEventListener('afterprint', cleanupWorksheetPrint, { once: true });
    setTimeout(() => {
        window.print();
    }, 300);
}

function exportWorksheetAsDocx(articleKey, diff, isAnswerKey = false) {
    const art = articlesCache[articleKey];
    if (!art) {
        alert('找不到該篇章的資料！');
        return;
    }
    const diffName = diff === 'low' ? '初階' : (diff === 'medium' ? '進階' : '高階');
    const questions = (art.quizzes && art.quizzes[diff]) ? art.quizzes[diff] : [];
    const passageText = (art.content && art.content[diff]) ? String(art.content[diff]) : '';

    const passageParagraphs = passageText
        .split(/\r?\n+/)
        .map(p => p.replace(/\s+$/g, ''))
        .filter(p => p.trim().length > 0);

    // 依文章與題目總字數自動對齊列印版的字級階梯（基準 14pt，長文微調至 13pt / 12pt）
    const totalChars = passageText.length + questions.reduce((sum, q) => {
        const optsLen = (q.options || []).reduce((s, o) => s + String(o || '').length, 0);
        return sum + String(q.q || '').length + optsLen;
    }, 0);

    const cfg = totalChars <= 620
        ? { baseFont: '14pt', titleFont: '15pt', lineHeight: '1.50', qLineHeight: '1.36', paraMargin: '6pt', qMargin: '12pt', cellPad: '8pt 11pt' }
        : (totalChars <= 950
            ? { baseFont: '13pt', titleFont: '14.5pt', lineHeight: '1.42', qLineHeight: '1.34', paraMargin: '5pt', qMargin: '10pt', cellPad: '7pt 10pt' }
            : { baseFont: '12pt', titleFont: '14pt', lineHeight: '1.38', qLineHeight: '1.32', paraMargin: '4pt', qMargin: '9pt', cellPad: '6pt 10pt' });

    const safeDocxTitle = escapeArticleUiHtml(art.title || '');
    const safeDocxPaperCode = escapeArticleUiHtml(art.paperCode || '未綁定');
    const titleSuffixHtml = isAnswerKey
        ? `<span style="color: #dc2626;">【教師答案版】</span>`
        : '學生版';

    const safePassageHtml = passageParagraphs.length > 0
        ? passageParagraphs.map((p, idx) => {
            const mb = idx < passageParagraphs.length - 1 ? cfg.paraMargin : '0';
            return `<p style="margin: 0 0 ${mb} 0; text-align: justify; line-height: ${cfg.lineHeight}; font-size: ${cfg.baseFont};">${escapeArticleUiHtml(p)}</p>`;
        }).join('')
        : `<p style="margin: 0; font-size: ${cfg.baseFont};">（無文章內容）</p>`;

    const formatDocxOptionHtml = (letter, optText, optIdx, correctIdx) => {
        const isCorrectOpt = isAnswerKey && correctIdx === optIdx;
        const highlightStyle = isCorrectOpt
            ? 'color: #166534; font-weight: bold; background-color: #dcfce7;'
            : '';
        return `<span style="${highlightStyle}">${letter}. ${escapeArticleUiHtml(optText || '')}</span>`;
    };

    let qHtml = '';
    if (questions.length === 0) {
        qHtml = `<p style="font-size: ${cfg.baseFont}; margin: 0;">本篇章尚未設定題目。</p>`;
    } else {
        qHtml = questions.map((q, idx) => {
            const opts = q.options || [];
            const maxOptLen = Math.max(...opts.map(o => String(o || '').length), 0);
            const isTwoCol = maxOptLen <= 20;
            const correctLetter = ['A', 'B', 'C', 'D'][q.correct] || '';
            const bracketHtml = isAnswerKey
                ? `(&nbsp;&nbsp;<strong style="color:#dc2626;">${correctLetter}</strong>&nbsp;&nbsp;)`
                : `(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)`;

            let optionsTableHtml = '';
            if (isTwoCol) {
                // 對齊列印版兩行排版：上行 A、B；下行 C、D，括號與選項 D 同行靠右對齊
                optionsTableHtml = `
                    <table style="width: 100%; border-collapse: collapse; margin-left: 16pt; font-size: ${cfg.baseFont}; line-height: ${cfg.qLineHeight};">
                        <tr>
                            <td style="width: 42%; vertical-align: top; padding: 1.5pt 6pt 1.5pt 0;">${formatDocxOptionHtml('A', opts[0], 0, q.correct)}</td>
                            <td style="width: 42%; vertical-align: top; padding: 1.5pt 6pt 1.5pt 0;">${formatDocxOptionHtml('B', opts[1], 1, q.correct)}</td>
                            <td style="width: 16%; vertical-align: bottom; text-align: right; padding: 1.5pt 0;"></td>
                        </tr>
                        <tr>
                            <td style="width: 42%; vertical-align: top; padding: 1.5pt 6pt 1.5pt 0;">${formatDocxOptionHtml('C', opts[2], 2, q.correct)}</td>
                            <td style="width: 42%; vertical-align: top; padding: 1.5pt 6pt 1.5pt 0;">${formatDocxOptionHtml('D', opts[3], 3, q.correct)}</td>
                            <td style="width: 16%; vertical-align: bottom; text-align: right; white-space: nowrap; padding: 1.5pt 0; font-size: ${cfg.baseFont};">${bracketHtml}</td>
                        </tr>
                    </table>
                `;
            } else {
                // 對齊列印版單欄四行排版：A、B、C 各自一行，D 與作答括號同行靠右對齊
                optionsTableHtml = `
                    <table style="width: 100%; border-collapse: collapse; margin-left: 16pt; font-size: ${cfg.baseFont}; line-height: ${cfg.qLineHeight};">
                        <tr>
                            <td colspan="2" style="vertical-align: top; padding: 1.5pt 0;">${formatDocxOptionHtml('A', opts[0], 0, q.correct)}</td>
                        </tr>
                        <tr>
                            <td colspan="2" style="vertical-align: top; padding: 1.5pt 0;">${formatDocxOptionHtml('B', opts[1], 1, q.correct)}</td>
                        </tr>
                        <tr>
                            <td colspan="2" style="vertical-align: top; padding: 1.5pt 0;">${formatDocxOptionHtml('C', opts[2], 2, q.correct)}</td>
                        </tr>
                        <tr>
                            <td style="width: 84%; vertical-align: top; padding: 1.5pt 6pt 1.5pt 0;">${formatDocxOptionHtml('D', opts[3], 3, q.correct)}</td>
                            <td style="width: 16%; vertical-align: bottom; text-align: right; white-space: nowrap; padding: 1.5pt 0; font-size: ${cfg.baseFont};">${bracketHtml}</td>
                        </tr>
                    </table>
                `;
            }

            let hintHtml = '';
            if (isAnswerKey && q.hint) {
                hintHtml = `<p style="margin: 4pt 0 0 16pt; padding: 4pt 8pt; background-color: #fef3c7; border: 1pt dashed #d97706; font-size: 10.5pt; line-height: 1.35; color: #92400e;">💡 解析：${escapeArticleUiHtml(q.hint)}</p>`;
            }

            const mb = (idx < questions.length - 1) ? cfg.qMargin : '0';
            return `
                <div style="margin-bottom: ${mb}; page-break-inside: avoid;">
                    <p style="margin: 0 0 3pt 0; font-weight: bold; font-size: ${cfg.baseFont}; line-height: ${cfg.qLineHeight};">${idx + 1}. ${escapeArticleUiHtml(q.q)}</p>
                    ${optionsTableHtml}
                    ${hintHtml}
                </div>
            `;
        }).join('');
    }

    const contentHtml = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <style>
                body {
                    font-family: 'Microsoft JhengHei', 'PingFang TC', '微軟正黑體', sans-serif;
                    font-size: ${cfg.baseFont};
                    color: #000000;
                    margin: 0;
                    padding: 0;
                }
                table { border-collapse: collapse; }
            </style>
        </head>
        <body>
            <!-- 頁首標題與右上角文章代碼框（對齊列印版） -->
            <table style="width: 100%; border-bottom: 2pt solid #000000; margin-bottom: 8pt;">
                <tr>
                    <td style="width: 24%; vertical-align: top; padding-bottom: 6pt;"></td>
                    <td style="width: 52%; text-align: center; vertical-align: bottom; padding-bottom: 6pt;">
                        <p style="margin: 0 0 2pt 0; font-size: 17pt; font-weight: bold; line-height: 1.25;">閱讀理解訓練工作紙 ${titleSuffixHtml}</p>
                        <p style="margin: 0; font-size: 14pt; font-weight: bold; color: #333333; line-height: 1.25;">《${safeDocxTitle}》— ${diffName}挑戰</p>
                    </td>
                    <td style="width: 24%; text-align: right; vertical-align: top; padding-bottom: 6pt;">
                        <table style="margin-left: auto; border: 1.5pt solid #333333;">
                            <tr>
                                <td style="padding: 2pt 7pt; font-size: 11pt; font-weight: bold; color: #333333; white-space: nowrap;">文章代碼：${safeDocxPaperCode}</td>
                            </tr>
                        </table>
                    </td>
                </tr>
            </table>

            <!-- 學生資料填寫列（對齊列印版 14pt 與實線底線） -->
            <table style="width: 100%; margin-top: 4pt; margin-bottom: 12pt; font-size: 14pt;">
                <tr>
                    <td style="width: 5%; white-space: nowrap; vertical-align: bottom;">班級：</td>
                    <td style="width: 12%; border-bottom: 1.5pt solid #000000; vertical-align: bottom;">&nbsp;</td>
                    <td style="width: 3%;"></td>
                    <td style="width: 5%; white-space: nowrap; vertical-align: bottom;">座號：</td>
                    <td style="width: 10%; border-bottom: 1.5pt solid #000000; vertical-align: bottom;">&nbsp;</td>
                    <td style="width: 3%;"></td>
                    <td style="width: 5%; white-space: nowrap; vertical-align: bottom;">姓名：</td>
                    <td style="width: 25%; border-bottom: 1.5pt solid #000000; vertical-align: bottom;">&nbsp;</td>
                    <td style="width: 3%;"></td>
                    <td style="width: 5%; white-space: nowrap; text-align: right; vertical-align: bottom;">得分：</td>
                    <td style="width: 10%; border-bottom: 1.5pt solid #000000; vertical-align: bottom;">&nbsp;</td>
                    <td style="width: 14%; white-space: nowrap; vertical-align: bottom;">&nbsp;/ ${questions.length * 10}</td>
                </tr>
            </table>

            <!-- 閱讀篇章外框（對齊列印版 1.5pt 黑框與段落兩端對齊） -->
            <div style="margin-bottom: 12pt;">
                <p style="border-left: 4pt solid #333333; padding-left: 7pt; margin: 0 0 6pt 0; font-size: ${cfg.titleFont}; font-weight: bold;">閱讀篇章</p>
                <table style="width: 100%; border: 1.5pt solid #000000;">
                    <tr>
                        <td style="padding: ${cfg.cellPad};">
                            ${safePassageHtml}
                        </td>
                    </tr>
                </table>
            </div>

            <!-- 選擇題區（對齊列印版題號、雙欄/單欄選項與同行作答括號） -->
            <div>
                <p style="border-left: 4pt solid #333333; padding-left: 7pt; margin: 0 0 8pt 0; font-size: ${cfg.titleFont}; font-weight: bold;">選擇題</p>
                ${qHtml}
            </div>

            <div style="text-align: center; color: #666666; font-size: 8pt; border-top: 1pt solid #cccccc; padding-top: 4pt; margin-top: 10pt;">
                - 炮台山循道衛理中學 閱讀平台自動生成 -
            </div>
        </body>
        </html>
    `;

    try {
        const converted = htmlDocx.asBlob(contentHtml, {
            orientation: 'portrait',
            margins: { top: 680, right: 794, bottom: 680, left: 794 }
        });

        const url = URL.createObjectURL(converted);
        const link = document.createElement('a');
        link.href = url;
        const fileSuffix = isAnswerKey ? '教師答案版' : '工作紙';
        link.download = `${art.title}-${diffName}${fileSuffix}.docx`;
   document.body.appendChild(link);
        link.click();
        setTimeout(() => {
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }, 200);
    } catch (error) {
        console.error("匯出 Word 失敗:", error);
        alert("抱歉，匯出 Word 檔案時發生錯誤。");
    }
}

let _lastClassroomArticleData = null;

function openClassroomPostModal(articleData) {
    const modal = document.getElementById('classroom-post-assistant-modal');
    if (!modal || !articleData) return;

    _lastClassroomArticleData = articleData;
    const typeSelect = document.getElementById('classroom-post-type');
    if (typeSelect) typeSelect.value = 'announcement';

    updateClassroomPromptPreview();
    modal.style.display = 'flex';
}

function updateClassroomPromptPreview() {
    const textarea = document.getElementById('classroom-prompt-textarea');
    const articleData = _lastClassroomArticleData;
    if (!textarea || !articleData) return;

    const typeSelect = document.getElementById('classroom-post-type');
    const postType = typeSelect ? typeSelect.value : 'announcement';

    const availDiffs = (Array.isArray(articleData.availableDifficulties) && articleData.availableDifficulties.length > 0)
        ? articleData.availableDifficulties
        : ['low', 'medium', 'high'];
    const mult = (articleData.scoreMultiplier !== undefined && articleData.scoreMultiplier !== null) ? Number(articleData.scoreMultiplier) : 1;
    const bonus = (articleData.eventBonusPoints !== undefined && articleData.eventBonusPoints !== null) ? Number(articleData.eventBonusPoints) : 0;

    const diffBasePts = { low: 30, medium: 40, high: 50 };
    const diffNames = { low: '🌿 新手試煉 (Lv.1 初階)', medium: '🔥 勇者挑戰 (Lv.2 進階)', high: '👑 魔王討伐 (Lv.3 高階)' };
    const diffLines = availDiffs.map(d => {
        const pts = Math.round((diffBasePts[d] || 30) * mult) + bonus;
        return `- ${diffNames[d] || d}：最高可獲 ${pts} 魔法金幣`;
    }).join('\n');

    const studentUrl = window.location.origin + window.location.pathname.replace(/teacher\.html.*$/, 'student.html');
    const publishNote = (articleData.status === 'scheduled' && articleData.publishTime)
        ? `（預計開放時間：${String(articleData.publishTime).replace('T', ' ')}）`
        : '（現已開放挑戰）';
    const eventNote = articleData.isEvent ? '\n- 特別活動：🎉 限時活動任務（含額外金幣加成）' : '';
    const taskInfoBlock = [
        '【任務資訊】',
        `- 篇章名稱：《${articleData.title || '新閱讀篇章'}》${publishNote}`,
        `- 文章範疇：${articleData.category || '閱讀理解'}`,
        `- 平台登入連結：${studentUrl}`,
        '- 開放難度與獎勵金幣：',
        diffLines + eventNote
    ];

    if (postType === 'question') {
        textarea.value = [
            '你是一位親切、懂學生心理的香港中學中文科老師。請幫我撰寫一則發佈在 Google Classroom「課業 → 建立 → 問題 (Question)」的晨讀任務，目的是用問題做誘因，吸引學生先撳入連結睇文再投票回報。',
            '',
            ...taskInfoBlock,
            '',
            '【核心公式】[有好奇心／貼身嘅問題] ＋ [指示：先睇連結邊部分再投票] ＋ [清晰唔重疊嘅 4 個選擇題選項]',
            '',
            '【輸出格式與要求】',
            '1. **問題標題（1 行）**：要具體、有代入感或好奇心，避開「你有咩感想？」等功課式問法（可圍繞「儲分換禮物進度」或「今篇主題估計／偏好」發問）。',
            '2. **問題指示（約 100-140 字）**：',
            '   - 用短句寫明連結用途與兩步操作：① 撳連結入「閱讀地下城」完成《篇名》；② 返嚟呢度揀一個選項即完成（註明只需約 3-5 分鐘，減低門檻）。',
            '   - 以簡潔 bullet 列出開放難度與最高金幣獎勵，並把平台連結放在當眼位置。',
            '3. **建議選擇題選項（4 個，供我直接貼入 Classroom 選擇題）**：選項必須互斥、零壓力、唔重疊，請從以下三種角度中選最貼切的一組來改寫（每項 10-18 字）：',
            '   - 角度 A（睇文賺積分）：已經入去睇文賺咗積分 / 打算揀一篇短文即刻睇 / 諗緊換邊份禮物，順便睇文儲分 / 遲少少得閒先入去睇',
            '   - 角度 B（禮物目標衝分）：目標差少少就換到心水禮物 / 啱啱開始儲分，想快啲開張 / 睇完先決定換邊款禮物 / 暫時未有特定目標，隨緣睇文',
            '   - 角度 C（睇完輕量互動）：睇完啦，覺得幾好睇／實用 / 睇完啦，最鍾意入面某個重點 / 睇緊／睇咗一半，遲啲睇埋 / 未睇，而家就撳連結去睇',
            '4. 語氣親切有遊戲感，適度加入 Emoji，全文使用繁體中文（香港書面語）。'
        ].join('\n');
    } else {
        textarea.value = [
            '你是一位親切、懂學生心理的香港中學中文科老師。請幫我撰寫一則發佈在 Google Classroom 的晨讀任務公告，目的是讓學生在手機通知預覽第一眼就被吸引，並立即撳入連結。',
            '',
            ...taskInfoBlock,
            '',
            '【核心公式】[吸睛重點／好處] ＋ [新任務講咩／同我咩關係] ＋ [撳連結做單一步行動]',
            '',
            '【貼文要求】',
            '1. **首句一定要有鉤子**：手機通知只顯示頭十幾個字，嚴禁用「有新文章啦」、「各位同學注意」等空泛開頭！必須直接放最吸睛的重點、好奇點或金幣利益（例如：「🔥 衝分快車：《篇名》限時／新關卡開啟，最高拎 XX 金幣！」）。',
            '2. **1-2 句講明內容與好處**：簡短交代今篇類型／看點，以及對學生的好處（例如：幾分鐘讀完、幫手儲分換魔法寶庫禮物）。',
            '3. **短小易讀（2-3 點 bullet）**：用簡潔點列列出開放難度與最高金幣，絕不寫成密麻麻一大段。',
            '4. **單一明確行動指令＋連結放當眼處**：結尾只給一個清晰指令（例如：「👇 立即撳下面連結，揀好難度開始挑戰！」），緊接放上平台登入連結。',
            '5. 全文約 120-160 字，語氣活潑有遊戲感，適度加 Emoji，使用繁體中文（香港書面語）。'
        ].join('\n');
    }
}


function closeClassroomPostModal() {
    const modal = document.getElementById('classroom-post-assistant-modal');
    if (modal) modal.style.display = 'none';
}

function copyClassroomPrompt() {
    const textarea = document.getElementById('classroom-prompt-textarea');
    if (!textarea) return;
    const textToCopy = textarea.value;
    const fallbackCopy = () => {
        textarea.select();
        textarea.setSelectionRange(0, 99999);
        const ok = document.execCommand('copy');
        if (ok) alert('✅ 已複製 Google Classroom 貼文 Prompt！');
        else alert('複製失敗，請手動全選複製。');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textToCopy)
            .then(() => alert('✅ 已複製 Google Classroom 貼文 Prompt！'))
            .catch(() => fallbackCopy());
    } else {
        fallbackCopy();
    }
}


