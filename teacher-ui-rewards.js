/* ========================================================
   [Tab 3: 獎勵庫存] (Rewards Inventory)
======================================================== */
function escapeRewardsHtml(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeRewardsJsStr(str) {
    if (typeof window.escapeJsStr === 'function') return window.escapeJsStr(str);
    return escapeRewardsHtml(
        String(str == null ? '' : str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
    );
}

function renderTeacherRewardsList() {
    const container = document.getElementById('teacher-rewards-list-container');
    if (!container) {
        console.error("【渲染失敗】找不到 ID 為 'teacher-rewards-list-container' 的 HTML 容器！");
        return;
    }

    if (!rewardsCache || rewardsCache.length === 0) {
        container.innerHTML = '<tr><td colspan="8" class="text-center p-4">暫無獎品資料，請嘗試新增。</td></tr>';
        return;
    }

    // 單次掃描兌換紀錄建立統計索引，將複雜度由 O(R×M) 降至 O(R+M)
    const statsByRewardId = new Map();
    (redemptionsCache || []).forEach(r => {
        if (!r || r.status === 'cancelled') return;
        const rid = String(r.rewardId || r.itemId || '');
        if (!rid) return;
        let entry = statsByRewardId.get(rid);
        if (!entry) {
            entry = { pending: 0, completed: 0 };
            statsByRewardId.set(rid, entry);
        }
        if (r.status === 'pending') entry.pending++;
        else if (r.status === 'completed') entry.completed++;
    });

    const rowsHtml = [];
    for (const item of rewardsCache) {
        const stats = statsByRewardId.get(String(item.id)) || { pending: 0, completed: 0 };
        const pendingCount = stats.pending;
        const completedCount = stats.completed;
        const actualRedeemed = pendingCount + completedCount;

        // 已移除渲染迴圈內的自動 DB 寫入，避免多師同時開啟頁面引發寫入風暴
        
        const initialStock = parseInt(item.initialStock, 10) || 0;
        const remainingStock = Math.max(0, initialStock - pendingCount - completedCount);

        const statusText = item.status === 'published' ? '已上架' : '已下架';
        const statusClass = item.status === 'published' ? 'status-published' : 'status-unpublished';
        const safeName = escapeRewardsHtml(item.name || '未命名');
        const safeIdJs = escapeRewardsJsStr(item.id);

        rowsHtml.push(`
            <tr>
                <td>${safeName}</td>
                <td>${Number(item.cost) || 0}</td>
                <td style="color: #3b82f6;">${initialStock}</td>       
                <td style="color: #eab308;">${pendingCount}</td>       
                <td style="color: #22c55e;">${completedCount}</td>     
                <td style="font-weight: bold; color: ${remainingStock <= 5 ? '#ef4444' : '#000'};">${remainingStock}</td> 
                <td><span class="status-badge ${statusClass}">${statusText}</span></td>
                <td>
                    <button type="button" class="btn btn-secondary btn-sm" onclick="editReward('${safeIdJs}')">✏️ 編輯</button>
                    <button type="button" class="btn btn-danger btn-sm" onclick="handleDeleteReward('${safeIdJs}')">🗑️ 刪除</button>
                </td>
            </tr>
        `);
    }

    container.innerHTML = rowsHtml.join('');
}

function editReward(id) {
    const item = rewardsCache.find(r => r.id === id);
    if (!item) return;
    editingRewardId = id;
    document.getElementById('reward-form-title').innerText = `✏️ 編輯獎品：${item.name}`;
    document.getElementById('reward-name-input').value = item.name;
    document.getElementById('reward-image-input').value = item.imageUrl || '';
    document.getElementById('reward-start-input').value = item.startDate || '';
    document.getElementById('reward-end-input').value = item.endDate || '';
    document.getElementById('reward-cost-input').value = item.cost;
    document.getElementById('reward-stock-input').value = item.initialStock;
    document.getElementById('reward-status-input').value = item.status;
    document.getElementById('save-reward-btn').innerText = '儲存更新獎品';
    document.getElementById('cancel-reward-btn').style.display = 'block';
}

function resetRewardForm() {
    editingRewardId = null;
    document.getElementById('reward-form-title').innerText = '➕ 新增 / 編輯獎品庫存';
    document.getElementById('reward-name-input').value = '';
    document.getElementById('reward-image-input').value = '';
    document.getElementById('reward-start-input').value = '';
    document.getElementById('reward-end-input').value = '';
    document.getElementById('reward-cost-input').value = '30';
    document.getElementById('reward-stock-input').value = '30';
    document.getElementById('reward-status-input').value = 'published';
    document.getElementById('save-reward-btn').innerText = '儲存並更新獎品';
    document.getElementById('cancel-reward-btn').style.display = 'none';
}

async function handleSaveReward(e) {
    e.preventDefault();
    
    const saveButton = document.getElementById('save-reward-btn');
    saveButton.disabled = true;
    saveButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 正在儲存...';

try {
        const rawCost = parseInt(document.getElementById('reward-cost-input').value, 10);
        const rawStock = parseInt(document.getElementById('reward-stock-input').value, 10);
        const rewardData = {
            name: document.getElementById('reward-name-input').value.trim(),
            imageUrl: document.getElementById('reward-image-input').value.trim(),
            startDate: document.getElementById('reward-start-input').value,
            endDate: document.getElementById('reward-end-input').value,
            cost: isNaN(rawCost) ? 30 : Math.max(1, rawCost),
            initialStock: isNaN(rawStock) ? 30 : Math.max(0, rawStock),
            status: document.getElementById('reward-status-input').value
        };

        await saveRewardToStore(rewardData, typeof editingRewardId !== 'undefined' ? editingRewardId : null);

        alert(`✅ 獎品【${rewardData.name}】儲存成功！`);
        
        resetRewardForm();
        renderTeacherRewardsList();

    } catch (error) {
        console.error("儲存獎品時發生錯誤：", error);
        alert(`❌ 儲存失敗：${error.message}`);
    } finally {
        saveButton.disabled = false;
        saveButton.innerText = '儲存並更新獎品';
    }
}

async function handleDeleteReward(id) {
    const reward = rewardsCache.find(r => r.id === id);
    const rewardName = reward ? `【${reward.name}】` : "此獎品";

    if (!confirm(`確定要永久刪除 ${rewardName} 嗎？此操作無法復原！`)) {
        return;
    }

    try {
        await dbDeleteRewardItem(id);

        rewardsCache = rewardsCache.filter(r => r.id !== id);

        if (typeof editingRewardId !== 'undefined' && editingRewardId === id) {
            resetRewardForm();
        }

        renderTeacherRewardsList();
        if (typeof renderStudentStore === 'function') {
            renderStudentStore();
        }

        alert('🎉 獎品刪除成功！');

    } catch (error) {
        console.error("刪除獎品失敗:", error);
        alert(`❌ 刪除獎品失敗：${error.message}`);
    }
}


/* ========================================================
   [Tab 6: 兌換審核] (Redemption Admin)
======================================================== */
// --- 兌換審核列表專用狀態變數 ---
let currentRedemptionPage = 1;
const redemptionsPerPage = 10; 
let currentRedemptionFilter = 'all'; 
let currentStatusFilter = 'all';     
let currentStudentFilter = '';       
let currentStartDate = '';           
let currentEndDate = '';             

function getFilteredRedemptions() {
    let filteredLogs = (redemptionsCache || []).slice().sort((a, b) => window.parseTimestampMs(b.time) - window.parseTimestampMs(a.time));

    if (currentRedemptionFilter !== 'all') filteredLogs = filteredLogs.filter(r => r.item === currentRedemptionFilter);
    if (currentStatusFilter !== 'all') filteredLogs = filteredLogs.filter(r => r.status === currentStatusFilter);
    if (currentStudentFilter !== '') {
        filteredLogs = filteredLogs.filter(r =>
            (r.student || '').toLowerCase().includes(currentStudentFilter) ||
            (r.username || '').toLowerCase().includes(currentStudentFilter) ||
            (r.class || '').toLowerCase().includes(currentStudentFilter)
        );
    }
    
    if (currentStartDate || currentEndDate) {
        filteredLogs = filteredLogs.filter(r => {

            let targetTime = r.fulfillTime || r.updatedAt || r.time || '';
            targetTime = targetTime.replace('T', ' ').substring(0, 10);

            let isAfterStart = true;
            let isBeforeEnd = true;
            
            if (currentStartDate) isAfterStart = targetTime >= currentStartDate;
            if (currentEndDate) isBeforeEnd = targetTime <= currentEndDate; 
            
            return isAfterStart && isBeforeEnd;
        });
    }

    return filteredLogs;
}

function updateRewardFilterOptions() {
    const select = document.getElementById('reward-filter');
    if (!select) return;
    const currentValue = select.value;
    
    const uniqueItems = [...new Set((redemptionsCache || []).map(r => r.item).filter(Boolean))];
    
    let optionsHtml = '<option value="all">顯示全部</option>';
    uniqueItems.forEach(itemName => {
        const safeName = escapeRewardsHtml(itemName);
        optionsHtml += `<option value="${safeName}">${safeName}</option>`;
    });
    
    select.innerHTML = optionsHtml;
    select.value = (currentValue === 'all' || uniqueItems.includes(currentValue)) ? currentValue : 'all';
}

function renderRedemptionPagination(totalPages) {
    const container = document.getElementById('redemption-pagination');
    if (!container) return;
    let html = '';
    for (let i = 1; i <= totalPages; i++) {
        const isCurrent = (i === currentRedemptionPage);
        const btnClass = isCurrent ? 'btn-primary' : 'btn-secondary';
        html += `<button class="btn btn-sm ${btnClass}" style="margin: 0 3px;" onclick="goToRedemptionPage(${i})">${i}</button>`;
    }
    container.innerHTML = html;
}

function goToRedemptionPage(page) {
    currentRedemptionPage = page;
    renderTeacherRewardsAdmin();
}

function toggleAllRedemptions(source) {
    const checkboxes = document.querySelectorAll('.redemption-checkbox');
    checkboxes.forEach(cb => {
        if (!cb.disabled) cb.checked = source.checked;
    });
}

function renderTeacherRewardsAdmin() {
    const tbody = document.getElementById('reward-admin-tbody');
    const paginationContainer = document.getElementById('redemption-pagination');
    if (!tbody) return;

    if (typeof updateRewardFilterOptions === 'function') updateRewardFilterOptions();

    const filteredLogs = getFilteredRedemptions();

    const totalPages = Math.ceil(filteredLogs.length / redemptionsPerPage) || 1;
    if (currentRedemptionPage > totalPages) currentRedemptionPage = totalPages;
    const startIndex = (currentRedemptionPage - 1) * redemptionsPerPage;
    const currentLogs = filteredLogs.slice(startIndex, startIndex + redemptionsPerPage);

    tbody.innerHTML = '';
    const selectAllCheckbox = document.getElementById('select-all-redemptions');
    if (selectAllCheckbox) selectAllCheckbox.checked = false;

    if (currentLogs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 30px; color: #64748b;">🔍 找不到符合目前篩選條件的申請紀錄。</td></tr>';
        if (paginationContainer) paginationContainer.innerHTML = '';
        return;
    }

const rowsHtml = [];
    currentLogs.forEach(item => {
        let actionButton = '';
        let statusHtml = '';
        let checkboxHtml = '';
        const costValue = Number(item.costNum || item.points) || 0;

        let displayName = item.student || '未知學生';
        if (item.username && displayName.startsWith(item.username)) {
            displayName = displayName.replace(item.username, '').trim();
        }

        let processTimeText = '';
        if (item.fulfillTime) {
            processTimeText = String(item.fulfillTime).substring(0, 16); 
        } else if (item.updatedAt) {
            processTimeText = String(item.updatedAt).replace('T', ' ').substring(0, 16);
        }
        const timeHtml = processTimeText
            ? `<div style="font-size: 0.75em; color: #64748b; margin-top: 5px;">${escapeRewardsHtml(processTimeText)}</div>`
            : '';

        const safeIdHtml = escapeRewardsHtml(item.id);
        const safeIdJs = escapeRewardsJsStr(item.id);

        if (item.status === 'pending') {
            statusHtml = `<span class="status-tag tag-recommend">待領取</span>`;
            actionButton = `
                <button type="button" class="btn btn-sm btn-success" onclick="fulfillReward('${safeIdJs}')">✔️ 核發</button>
                <button type="button" class="btn btn-sm btn-danger" onclick="rejectReward('${safeIdJs}')" style="margin-left: 5px;">❌ 拒絕</button>
            `;
            checkboxHtml = `<input type="checkbox" class="redemption-checkbox" value="${safeIdHtml}">`;
        } else if (item.status === 'completed') {
            statusHtml = `<span class="status-tag tag-published">已領取</span>${timeHtml}`;
            actionButton = '<span class="status-tag" style="background-color: #e5e7eb; color: #4b5563;">已處理</span>';
            checkboxHtml = `<input type="checkbox" disabled>`;
        } else if (item.status === 'cancelled') {
            statusHtml = `<span class="status-tag" style="background:#fee2e2; color:#991b1b;">已取消 (退分)</span>${timeHtml}`;
            actionButton = '<span class="status-tag" style="background-color: #e5e7eb; color: #4b5563;">已取消</span>';
            checkboxHtml = `<input type="checkbox" disabled>`;
        }

        let costHtml = `-${costValue}`;
        if (item.status === 'cancelled') {
            costHtml = `<del style="color:#94a3b8;">-${costValue}</del> <strong style="color:#16a34a;">+${costValue}</strong>`;
        }

        rowsHtml.push(`
            <tr ${item.status === 'cancelled' ? 'style="opacity: 0.7;"' : ''}>
                <td style="text-align: center;">${checkboxHtml}</td>
                <td>${escapeRewardsHtml(item.time || '')}</td>
                <td style="font-weight: bold; color: #475569;">${escapeRewardsHtml(item.class || '-')}</td>
                <td>${escapeRewardsHtml(displayName)}</td>
                <td><strong>${escapeRewardsHtml(item.item || '未知獎品')}</strong></td>
                <td>${costHtml}</td>
                <td style="line-height: 1.2;">${statusHtml}</td> 
                <td>${actionButton}</td>
            </tr>
        `);
    });
    tbody.innerHTML = rowsHtml.join('');

    if (typeof renderRedemptionPagination === 'function') renderRedemptionPagination(totalPages);
}

function changeRedemptionFilters() {
    const rewardSelect = document.getElementById('reward-filter');
    const statusSelect = document.getElementById('status-filter');
    const studentInput = document.getElementById('student-filter');
    const startDateInput = document.getElementById('admin-start-date');
    const endDateInput = document.getElementById('admin-end-date');
    
    if (rewardSelect) currentRedemptionFilter = rewardSelect.value;
    if (statusSelect) currentStatusFilter = statusSelect.value;
    if (studentInput) currentStudentFilter = studentInput.value.trim().toLowerCase(); 
    if (startDateInput) currentStartDate = startDateInput.value;
    if (endDateInput) currentEndDate = endDateInput.value;
    
    console.log(`🔍 執行篩選 -> 獎品:${currentRedemptionFilter}, 狀態:${currentStatusFilter}, 學生:${currentStudentFilter}, 時間:${currentStartDate} ~ ${currentEndDate}`);

    currentRedemptionPage = 1; 
    renderTeacherRewardsAdmin();
}

const processingRedemptionIds = new Set();
let isRedemptionBatchBusy = false;

async function fulfillReward(id) {
    const safeId = String(id || '').trim();
    if (isRedemptionBatchBusy || (safeId && processingRedemptionIds.has(safeId))) return;

    const button = (typeof event !== 'undefined' && event && event.target) ? event.target.closest('button') : null;
    if (button) button.disabled = true;

    if (!safeId || safeId === 'undefined' || safeId === 'null') {
        alert("❌ 操作失敗：此筆兌換紀錄缺少唯一的識別碼(ID)。");
        if (button) button.disabled = false;
        return;
    }

    const itemInCache = redemptionsCache.find(r => String(r.id) === safeId);
    if (!itemInCache) {
        alert(`❌ 找不到 ID 為 ${safeId} 的兌換紀錄，請刷新頁面。`);
        if (button) button.disabled = false;
        return;
    }

    processingRedemptionIds.add(safeId);
    try {
        await processFulfillRewardDB(safeId, itemInCache); 
        
        renderTeacherRewardsAdmin(); 
        if (typeof renderTeacherRewardsList === 'function') renderTeacherRewardsList();
        alert(`✅ 已成功核發獎品【${itemInCache.item}】給學生 ${itemInCache.student}。`);
    } catch (error) {
        console.error("核發失敗：", error);
        alert(`❌ 發生錯誤：${error.message}`);
        if (button) button.disabled = false;
    } finally {
        processingRedemptionIds.delete(safeId);
    }
}

async function batchFulfillRewards() {
    if (isRedemptionBatchBusy) return;

    const checkboxes = document.querySelectorAll('.redemption-checkbox:checked');
    const selectedIds = Array.from(checkboxes).map(cb => cb.value);
    
    if (selectedIds.length === 0) {
        alert("⚠️ 請先在列表中勾選要核發的待領取申請！");
        return;
    }
    if (!confirm(`確定要一次核發這 ${selectedIds.length} 筆獎品嗎？`)) return;

    const button = (typeof event !== 'undefined' && event && event.target) ? event.target.closest('button') : null;
    isRedemptionBatchBusy = true;
    if (button) button.disabled = true;

    try {
        await processBatchFulfillDB(selectedIds); 
        
        renderTeacherRewardsAdmin(); 
        if (typeof renderTeacherRewardsList === 'function') renderTeacherRewardsList(); 
        alert(`✅ 成功批量核發 ${selectedIds.length} 筆獎品！`);
    } catch (error) {
        console.error("批量核發發生錯誤:", error);
        alert(`❌ 批量核發失敗：${error.message}`);
    } finally {
        isRedemptionBatchBusy = false;
        if (button) button.disabled = false;
    }
}

async function rejectReward(id) {
    const safeId = String(id || '').trim();
    if (isRedemptionBatchBusy || (safeId && processingRedemptionIds.has(safeId))) return;

    const button = (typeof event !== 'undefined' && event && event.target) ? event.target.closest('button') : null;
    if (button) button.disabled = true;

    const itemInCache = redemptionsCache.find(r => String(r.id) === safeId);
    if (!itemInCache) {
        alert("❌ 找不到該筆兌換紀錄！");
        if (button) button.disabled = false;
        return;
    }

    const costValue = parseInt(itemInCache.costNum || itemInCache.points || 0);
    if (!confirm(`確定要拒絕這筆兌換嗎？\n將會退還 ${costValue} 分給 ${itemInCache.student}。`)) {
        if (button) button.disabled = false;
        return;
    }

    processingRedemptionIds.add(safeId);
    try {
        await processRejectRewardDB(safeId, itemInCache, costValue); 
        
        renderTeacherRewardsAdmin(); 
        if (typeof renderTeacherRewardsList === 'function') renderTeacherRewardsList();
        if (typeof updatePointsDisplay === 'function') updatePointsDisplay();
        alert(`✅ 已取消兌換，並退還 ${costValue} 分給 ${itemInCache.student}！`);
    } catch (error) {
        console.error("退分失敗：", error);
        alert(`❌ 處理發生錯誤：${error.message}`);
        if (button) button.disabled = false;
    } finally {
        processingRedemptionIds.delete(safeId);
    }
}

async function batchRejectRewards() {
    if (isRedemptionBatchBusy) return;

    const checkboxes = document.querySelectorAll('.redemption-checkbox:checked');
    const selectedIds = Array.from(checkboxes).map(cb => cb.value);
    
    if (selectedIds.length === 0) {
        alert("⚠️ 請先在列表中勾選要拒絕的申請！");
        return;
    }
    if (!confirm(`🚨 確定要批量拒絕這 ${selectedIds.length} 筆申請嗎？\n系統將會自動計算並將積分退還給每位對應的學生。`)) return;

    const button = (typeof event !== 'undefined' && event && event.target) ? event.target.closest('button') : null;
    isRedemptionBatchBusy = true;
    if (button) button.disabled = true;
    document.body.style.cursor = 'wait';

    try {
        const { successCount, failCount } = await processBatchRejectDB(selectedIds);
        
        renderTeacherRewardsAdmin(); 
        if (typeof renderTeacherRewardsList === 'function') renderTeacherRewardsList();
        alert(`✅ 批量退分處理完成！\n成功：${successCount} 筆\n失敗：${failCount} 筆`);
    } finally {
        document.body.style.cursor = 'default';
        isRedemptionBatchBusy = false;
        if (button) button.disabled = false;
    }
}

function exportRedemptionsExcel() {
    if (typeof XLSX === 'undefined') {
        alert("⚠️ 系統找不到 Excel 匯出套件，請確定 HTML 中有引入 SheetJS。");
        return;
    }

const targetLogs = getFilteredRedemptions().filter(r => r.status !== 'cancelled');
    if (targetLogs.length === 0) {
        alert("⚠️ 目前篩選條件下沒有有效（未取消）的獎品派發資料可以匯出喔！");
        return;
    }

    const groupedData = {};
    const classesSet = new Set(); 
    
    targetLogs.forEach(log => {
        const uid = log.username || 'unknown_id';
        const className = log.class || '未分班';
        classesSet.add(className);

        if (!groupedData[uid]) {
            let displayName = log.student || '未知學生';
            if (log.username && displayName.startsWith(log.username)) {
                displayName = displayName.replace(log.username, '').trim();
            }
            groupedData[uid] = { 
                username: log.username, seat: log.seat || '', name: displayName,
                class: className, items: {}, totalCost: 0 
            };
        }
        const itemName = log.item || '未知獎品';
        if (!groupedData[uid].items[itemName]) groupedData[uid].items[itemName] = 0;
        groupedData[uid].items[itemName]++;
        groupedData[uid].totalCost += parseInt(log.costNum || log.points || 0);
    });

    const sortedUids = Object.keys(groupedData).sort((a, b) => {
        const classA = groupedData[a].class;
        const classB = groupedData[b].class;
        if (classA !== classB) return classA.localeCompare(classB);
        const seatA = parseInt(groupedData[a].seat) || 0;
        const seatB = parseInt(groupedData[b].seat) || 0;
        if (seatA !== seatB) return seatA - seatB;
        return a.localeCompare(b);
    });

    const startStr = currentStartDate || "無限制";
    const endStr = currentEndDate || "無限制";
    const reportTitleInfo = [
        ["學生獎品派發清單"],
        ["核發/處理時間範圍：", `${startStr} 至 ${endStr}`],
        [] 
    ];
    const headerRow = ["班別", "座號", "學生姓名", "應派發獎品明細", "總扣除積分"];

    const wb = XLSX.utils.book_new();
    const summaryData = [...reportTitleInfo, headerRow];
    const safeCell = (v) => {
        const s = String(v == null ? '' : v);
        return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    };
    sortedUids.forEach(uid => {
        const data = groupedData[uid];
        const itemsList = Object.entries(data.items).map(([name, count]) => `${name} x${count}`).join("  /  ");
        summaryData.push([safeCell(data.class), safeCell(data.seat || '-'), safeCell(data.name), safeCell(itemsList), `-${data.totalCost}`]);
    });
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, "總表");

    const sortedClasses = Array.from(classesSet).sort();
    sortedClasses.forEach(className => {
        const classSheetData = [...reportTitleInfo, headerRow];
        sortedUids.forEach(uid => {
            const data = groupedData[uid];
            if (data.class === className) {
                const itemsList = Object.entries(data.items).map(([name, count]) => `${name} x${count}`).join("  /  ");
                classSheetData.push([safeCell(data.class), safeCell(data.seat || '-'), safeCell(data.name), safeCell(itemsList), `-${data.totalCost}`]);
            }
        });
        const safeSheetName = className.replace(/[\\\/*?:\[\]]/g, "").substring(0, 30) || "未分班";
        const wsClass = XLSX.utils.aoa_to_sheet(classSheetData);
        XLSX.utils.book_append_sheet(wb, wsClass, safeSheetName);
    });

const today = window.getFormattedCurrentDate().slice(0, 10);

    XLSX.writeFile(wb, `獎品派發清單_${today}.xlsx`);
}
