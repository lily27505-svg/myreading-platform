/* ========================================================
   7. 商店、獎勵管理
======================================================== */
function calculateRewardStock(rewardId) {
    const item = (rewardsCache || []).find(r => r.id === rewardId);
    if (!item) return { initial: 0, pending: 0, completed: 0, cancelled: 0, available: 0 };

    const initial = parseInt(item.initialStock) || 0;
    // 直接讀取獎品文件上的全校已兌換總數 (redeemedCount)，不再依賴僅含個人的 redemptionsCache
    const redeemed = parseInt(item.redeemedCount) || 0;
    const available = Math.max(0, initial - redeemed);

    // 保留 pending / completed 欄位以向下兼容 student-ui-store.js 的熱門度排序
    return { initial, pending: redeemed, completed: 0, cancelled: 0, available };
}

let isRedeemingReward = false;

async function redeemReward(rewardId, name, cost) {
    if (isRedeemingReward) return;

    // 從最新快取取得獎品資訊（避免名稱含單引號或價格已更新）
    const latestItem = (rewardsCache || []).find(r => r.id === rewardId);
    const actualName = latestItem ? latestItem.name : name;
    const actualCost = latestItem ? (parseInt(latestItem.cost) || cost) : cost;

    const stockInfo = calculateRewardStock(rewardId);
    if (stockInfo.available <= 0) {
        alert(`手慢一步！「${actualName}」目前已全數兌換完畢。`);
        if (typeof renderStudentStore === 'function') renderStudentStore();
        return;
    }

    if (currentUser.currentPoints < actualCost) {
        alert(`可用積分不足！當前僅有 ${currentUser.currentPoints} 分。`);
        return;
    }

    if (!confirm(`確定扣除 ${actualCost} 點現可用積分兌換「${actualName}」？`)) return;

    isRedeemingReward = true;
    try {
        const timeStr = window.getFormattedCurrentDate();

        const newRedemption = {
            rewardId: rewardId,
            time: timeStr,
            student: `${currentUser.username} ${currentUser.name}`,
            username: currentUser.username,
            class: currentUser.class || '',
            seat: currentUser.seat || '',
            item: actualName,
            costNum: actualCost,
            status: 'pending'
        };

        // 呼叫交易式寫入 API
        const result = await window.dbBatchRedeemReward(
            currentUser.username,
            newRedemption,
            actualCost
        );

        // 同步更新本地快取（onSnapshot 亦會自動同步，此處確保畫面零延遲）
        currentUser.currentPoints = result.newCurrentPoints;
        if (latestItem) {
            latestItem.redeemedCount = (parseInt(latestItem.redeemedCount) || 0) + 1;
        }
        if (!redemptionsCache.some(r => r.id === result.redemptionId)) {
            redemptionsCache.unshift({ id: result.redemptionId, ...newRedemption, costNum: result.actualCost });
        }

        alert(`🎉 兌換申請已成功送出！已從您的帳戶扣除 ${result.actualCost} 點現可用積分。`);

        if (typeof updatePointsDisplay === 'function') updatePointsDisplay();
        if (typeof renderStudentStore === 'function') renderStudentStore();
        if (typeof renderStudentRedemptionHistory === 'function') renderStudentRedemptionHistory();

    } catch (error) {
        console.error("兌換獎勵時發生錯誤：", error);
        alert(`⚠️ 無法完成兌換：${error.message || "網路錯誤，請稍後再試。"}`);
        if (typeof renderStudentStore === 'function') renderStudentStore();
    } finally {
        isRedeemingReward = false;
    }
}

// 儲存/更新獎品至資料庫 (純 UI 與快取更新)
async function saveRewardToStore(rewardData, editingId) {
    if (!rewardData.name) {
        throw new Error("獎品名稱不得為空！");
    }

    // 新增獎品時初始化 redeemedCount 為 0；編輯時不覆蓋既有兌換數
    if (!editingId && rewardData.redeemedCount === undefined) {
        rewardData.redeemedCount = 0;
    }

    const finalId = await window.dbSaveRewardItem(rewardData, editingId);

    if (editingId) {
        const index = rewardsCache.findIndex(r => r.id === editingId);
        if (index !== -1) {
            rewardsCache[index] = { ...rewardsCache[index], ...rewardData };
        }
    } else {
        rewardsCache.push({ id: finalId, ...rewardData });
    }
}

// 【store.js - 純 UI 邏輯】批量核發
async function processBatchFulfillDB(selectedIds) {
    const nowTime = window.getFormattedCurrentDate();
    await window.dbBatchFulfillRedemptions(selectedIds, nowTime);

    selectedIds.forEach(id => {
        const item = redemptionsCache.find(r => String(r.id) === String(id));
        if (item) {
            item.status = 'completed';
            item.fulfillTime = nowTime;
        }
    });
}

// 【store.js - 純 UI 邏輯】批量拒絕與退分
async function processBatchRejectDB(selectedIds) {
    let itemsToReject = [];
    const nowTime = window.getFormattedCurrentDate();

    selectedIds.forEach(id => {
        const itemInCache = redemptionsCache.find(r => String(r.id) === String(id));
        if (itemInCache && itemInCache.status === 'pending') {
            const costValue = parseInt(itemInCache.costNum || itemInCache.points || 0);
            itemsToReject.push({ id: id, username: itemInCache.username, cost: costValue });
        }
    });

    if (itemsToReject.length === 0) return { successCount: 0, failCount: 0 };

    try {
        const txRes = await window.dbBatchRejectRedemptions(itemsToReject, nowTime);
        const processedSet = new Set((txRes && Array.isArray(txRes.processedIds))
            ? txRes.processedIds.map(String)
            : itemsToReject.map(req => String(req.id)));

        itemsToReject.forEach(req => {
            if (processedSet.has(String(req.id))) {
                const itemInCache = redemptionsCache.find(r => String(r.id) === String(req.id));
                if (itemInCache) {
                    itemInCache.status = 'cancelled';
                    itemInCache.updatedAt = nowTime;
                }
            }
        });

        if (txRes && txRes.userRefundTotals && Array.isArray(allUsersCache)) {
            Object.entries(txRes.userRefundTotals).forEach(([uname, refund]) => {
                const st = allUsersCache.find(u => u.username === uname);
                if (st && refund > 0) {
                    st.currentPoints = (st.currentPoints || 0) + refund;
                }
            });
        }

        if (txRes && txRes.rewardReleaseTotals && Array.isArray(rewardsCache)) {
            Object.entries(txRes.rewardReleaseTotals).forEach(([rid, releaseCount]) => {
                const rItem = rewardsCache.find(r => r.id === rid);
                if (rItem && releaseCount > 0) {
                    rItem.redeemedCount = Math.max(0, (parseInt(rItem.redeemedCount) || 0) - releaseCount);
                }
            });
        }

        const successCount = processedSet.size;
        const failCount = Math.max(0, itemsToReject.length - successCount);
        return { successCount, failCount };
    } catch (err) {
        console.error("批量退分失敗:", err);
        return { successCount: 0, failCount: itemsToReject.length };
    }
}

// 【store.js - 純 UI 邏輯】執行核發
async function processFulfillRewardDB(safeId, itemInCache) {
    const nowTime = window.getFormattedCurrentDate();
    await window.dbFulfillSingleRedemption(safeId, nowTime);

    itemInCache.status = 'completed';
    itemInCache.fulfillTime = nowTime;
}

// 【store.js - 純 UI 邏輯】執行拒絕與退分
async function processRejectRewardDB(safeId, itemInCache, costValue) {
    const nowTime = window.getFormattedCurrentDate();
    const txRes = await window.dbRejectSingleRedemption(safeId, itemInCache.username, costValue, nowTime);

    itemInCache.status = 'cancelled';
    itemInCache.updatedAt = nowTime;

    const actualRefund = (txRes && typeof txRes.refundPoints === 'number') ? txRes.refundPoints : costValue;
    const targetUsername = (txRes && txRes.username) || itemInCache.username;

    if (typeof currentUser !== 'undefined' && currentUser && currentUser.username === targetUsername) {
        currentUser.currentPoints = (currentUser.currentPoints || 0) + actualRefund;
    }
    if (Array.isArray(allUsersCache)) {
        const st = allUsersCache.find(u => u.username === targetUsername);
        if (st && actualRefund > 0) {
            st.currentPoints = (st.currentPoints || 0) + actualRefund;
        }
    }
    if (txRes && txRes.releasedStock && itemInCache.rewardId && Array.isArray(rewardsCache)) {
        const rItem = rewardsCache.find(r => r.id === itemInCache.rewardId);
        if (rItem) {
            rItem.redeemedCount = Math.max(0, (parseInt(rItem.redeemedCount) || 0) - 1);
        }
    }
}
