function escapeStoreUiHtml(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeStoreUiJsStr(str) {
    if (typeof window.escapeJsStr === 'function') return window.escapeJsStr(str);
    return escapeStoreUiHtml(
        String(str == null ? '' : str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
    );
}

function parseStoreTimeMs(dateStr) {
    if (!dateStr) return 0;
    if (typeof parseTimestampMs === 'function') return parseTimestampMs(dateStr);
    const normalized = String(dateStr).trim().replace(/\//g, '-').replace(' ', 'T');
    return new Date(normalized).getTime() || 0;
}

function renderStudentStore() {
    const grid = document.getElementById('student-store-grid');
    if (!grid) return;
    grid.innerHTML = '';

    // 1. 取得篩選器與搜尋框的值
    const sortVal = document.getElementById('store-sort') ? document.getElementById('store-sort').value : 'default';
    const statusVal = document.getElementById('store-status') ? document.getElementById('store-status').value : 'all';
    const pointsVal = document.getElementById('store-points') ? document.getElementById('store-points').value : 'all';
    const keyword = document.getElementById('store-keyword') ? document.getElementById('store-keyword').value.toLowerCase().trim() : '';

    // ✨【終極防空保護】如果 rewardsCache 是 null 或 undefined，自動轉為 []，絕對不報錯
    let visibleRewards = (rewardsCache || []).filter(r => r && r.status === 'published');

    if (visibleRewards.length === 0) {
        grid.innerHTML = '<p style="color:#64748b; grid-column: 1/-1;">目前暫無獎品上架。</p>';
        return;
    }

    const nowMs = Date.now();
    const nextWeekMs = nowMs + 7 * 24 * 60 * 60 * 1000;

    // 2. 預先計算狀態與兌換次數（用於排序與篩選）
    visibleRewards = visibleRewards.map(item => {
        const stockInfo = calculateRewardStock(item.id);
        const redeemedCount = stockInfo.pending + stockInfo.completed; // 兌換總數代表熱門度
        
        let timeStatus = 'available';
        let isEndingSoon = false;

        const startMs = parseStoreTimeMs(item.startDate);
        const endMs = parseStoreTimeMs(item.endDate);

        if (item.startDate && startMs > nowMs) {
            timeStatus = 'not_started';
        } else if (item.endDate && endMs > 0 && endMs < nowMs) {
            timeStatus = 'expired';
        } else if (item.endDate && endMs > 0 && endMs <= nextWeekMs) {
            isEndingSoon = true;
        }
        
        return { ...item, stockInfo, redeemedCount, timeStatus, isEndingSoon };
    });

    // 3. 執行過濾邏輯 (搜尋、狀態、積分範圍)
    visibleRewards = visibleRewards.filter(item => {
        // 關鍵字搜尋
        if (keyword && (!item.name || !item.name.toLowerCase().includes(keyword))) return false;
        
        // 狀態篩選
        if (statusVal === 'available' && item.timeStatus !== 'available') return false;
        if (statusVal === 'upcoming' && item.timeStatus !== 'not_started') return false;
        if (statusVal === 'ending' && !item.isEndingSoon) return false;

        // 積分範圍篩選
        if (pointsVal === '0-500' && item.cost > 500) return false;
        if (pointsVal === '501-5000' && (item.cost < 501 || item.cost > 5000)) return false;
        if (pointsVal === '5001+' && item.cost <= 5000) return false;

        return true;
    });

    // 4. 執行排序邏輯
    visibleRewards.sort((a, b) => {
        if (sortVal === 'hot') return b.redeemedCount - a.redeemedCount;
        if (sortVal === 'points-asc') return a.cost - b.cost;
        if (sortVal === 'points-desc') return b.cost - a.cost;
        if (sortVal === 'date-new') {
            const msA = parseStoreTimeMs(a.startDate || a.endDate || '2000-01-01');
            const msB = parseStoreTimeMs(b.startDate || b.endDate || '2000-01-01');
            return msB - msA;
        }
        return 0; // default
    });

    // 如果過濾後沒有獎品
    if (visibleRewards.length === 0) {
        grid.innerHTML = '<p style="color:#64748b; grid-column: 1/-1; text-align:center; padding:20px;">找不到符合目前篩選條件的獎品。</p>';
        return;
    }

    // 5. 批次渲染 HTML（消除迴圈內 innerHTML +=）
    const cardsHtml = visibleRewards.map(item => {
        let timeMsg = '';
        
        if (item.timeStatus === 'not_started') {
            const formattedStart = escapeStoreUiHtml(String(item.startDate || '').replace('T', ' '));
            if (item.endDate) {
                const formattedEnd = escapeStoreUiHtml(String(item.endDate || '').replace('T', ' '));
                timeMsg = `<div class="stock-tag-warning" style="background:#e0e7ff; color:#1e40af; border-color:#bfdbfe;">🕒 未開放 (兌換期為 ${formattedStart} 至 ${formattedEnd})</div>`;
            } else {
                timeMsg = `<div class="stock-tag-warning" style="background:#e0e7ff; color:#1e40af; border-color:#bfdbfe;">🕒 未開放 (由 ${formattedStart} 起開始兌換)</div>`;
            }
        } else if (item.timeStatus === 'expired') {
            timeMsg = `<div class="stock-tag-warning" style="background:#fee2e2; color:#991b1b; border-color:#fecaca;">⛔ 已過期</div>`;
        } else if (item.endDate) {
            const formattedEnd = escapeStoreUiHtml(String(item.endDate || '').replace('T', ' '));
            if (item.isEndingSoon) {
                timeMsg = `<div class="stock-tag-warning" style="background:#fee2e2; color:#dc2626; border-color:#fca5a5;">⚠️ 即將結束 (${formattedEnd})</div>`;
            } else {
                timeMsg = `<div class="stock-tag-warning" style="background:#fef9c3; color:#854d0e; border-color:#fef08a;">⏳ 兌換進行中 (至 ${formattedEnd} 結束)</div>`;
            }
        }

        const rawImgUrl = String(item.imageUrl || '').trim();
        const safeImgUrl = /^https?:\/\//i.test(rawImgUrl) ? escapeStoreUiHtml(rawImgUrl) : '';
        const displayItemName = escapeStoreUiHtml(item.name);
        const safeCostNum = parseInt(item.cost, 10) || 0;
        const safeIdJs = escapeStoreUiJsStr(item.id || '');
        const safeItemNameJs = escapeStoreUiJsStr(item.name || '');

        const imgHtml = safeImgUrl ? `<img src="${safeImgUrl}" alt="${displayItemName}" style="width:100%; height:140px; object-fit:cover; border-radius:8px; margin-bottom:10px;">` : '';
        const isBtnDisabled = item.stockInfo.available <= 0 || item.timeStatus !== 'available';
        
        let btnText = '兌換寶物';
        if (item.stockInfo.available <= 0) btnText = '已換罄';
        if (item.timeStatus === 'not_started') btnText = '未開放';
        if (item.timeStatus === 'expired') btnText = '兌換結束';

        // ✨ 判斷是否為熱門獎品 (被兌換超過 3 次即標示)
        const isHot = item.redeemedCount >= 3;
        const hotBadge = isHot ? `<span style="position:absolute; top:-10px; right:-10px; background:#ef4444; color:white; padding:4px 8px; border-radius:12px; font-size:0.85em; font-weight:bold; box-shadow:0 4px 6px rgba(0,0,0,0.2); z-index:5;"><i class="fa-solid fa-fire" style="margin-right: 4px;"></i> 熱門</span>` : '';

        return `
            <div class="store-item" style="position:relative; ${item.timeStatus === 'available' ? '' : 'opacity:0.75; filter: grayscale(50%);'}">
                ${hotBadge}
                ${imgHtml}
                ${item.stockInfo.available <= 5 && item.stockInfo.available > 0 && item.timeStatus === 'available' ? `<div class="stock-tag-warning"><i class="fa-solid fa-bolt" style="margin-right: 4px;"></i> 僅剩 ${item.stockInfo.available} 件！</div>` : ''}
                ${timeMsg}
                <h4 style="margin: 0 0 6px 0;">${displayItemName}</h4>
                <p style="color:#64748b; font-size: 0.9em;">所需金幣：<strong style="color:var(--warning);">${safeCostNum}</strong> </p>
                <button type="button" class="btn btn-sm btn-warning" style="width:100%;" onclick="redeemReward('${safeIdJs}', '${safeItemNameJs}', ${safeCostNum})" ${isBtnDisabled ? 'disabled' : ''}>${btnText}</button>
            </div>
        `;
    });

    grid.innerHTML = cardsHtml.join('');
}

function renderStudentRedemptionHistory() {
    const tbody = document.getElementById('student-redemption-history-tbody');
    if (!tbody || !currentUser) return;

    const myLogs = (redemptionsCache || [])
        .filter(r => r && r.username === currentUser.username)
        .sort((a, b) => (b.time || '').localeCompare(a.time || ''));

    if (myLogs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;">尚無兌換申請紀錄</td></tr>`;
        return;
    }

    const rowsHtml = myLogs.map(log => {
        let statusHtml = '';
        if (log.status === 'completed') {
            statusHtml = `<span class="status-tag" style="background:#dcfce7; color:#166534; padding:4px 8px; border-radius:4px; font-size:0.85em;"><i class="fa-solid fa-check" style="margin-right: 4px;"></i> 已領取</span>`;
        } else if (log.status === 'cancelled') {
            statusHtml = `<span class="status-tag" style="background:#fee2e2; color:#991b1b; padding:4px 8px; border-radius:4px; font-size:0.85em;"><i class="fa-solid fa-xmark" style="margin-right: 4px;"></i> 已取消 (退還金幣)</span>`;
        } else {
            statusHtml = `<span class="status-tag" style="background:#fef3c7; color:#92400e; padding:4px 8px; border-radius:4px; font-size:0.85em;"><i class="fa-solid fa-hourglass-half" style="margin-right: 4px;"></i> 待領取</span>`;
        }

        const safeCost = parseInt(log.costNum, 10) || 0;
        let costHtml = `-${safeCost} 點`;
        if (log.status === 'cancelled') {
            costHtml = `<del style="color:#94a3b8;">-${safeCost}</del> <strong style="color:#16a34a;">+${safeCost} 點</strong>`;
        }

        return `
            <tr ${log.status === 'cancelled' ? 'style="opacity: 0.7;"' : ''}>
                <td>${escapeStoreUiHtml(log.time)}</td>
                <td><strong>${escapeStoreUiHtml(log.item)}</strong></td>
                <td>${costHtml}</td>
                <td>${statusHtml}</td>
            </tr>
        `;
    });

    tbody.innerHTML = rowsHtml.join('');
}
