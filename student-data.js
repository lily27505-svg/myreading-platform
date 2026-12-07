// student-data.js
// 專責處理學生端的 Firebase 資料庫讀寫邏輯 (Pure Data Layer)

/**
 * 批次寫入測驗結算結果
 * @param {string} studentUsername - 學生帳號
 * @param {object} newSubmissionData - 新的作答紀錄資料
 * @param {string|null} oldSubmissionId - (可選) 需註銷的舊紀錄 ID
 * @param {number} newTotalPoints - 結算後的新總分
 * @param {number} newCurrentPoints - 結算後的新可用點數
 * @returns {Promise<string>} 回傳新建立的紀錄 ID
 */
/**
 * 交易式寫入測驗結算結果（防止覆蓋老師加分/退分，並防止雙開分頁重複提交）
 */

async function dbBatchSubmitQuiz(studentUsername, newSubmissionData, oldSubmissionId, earnedPoints, oldScoreToDeduct = 0) {
    if (typeof window.isSandboxMode === 'function' && window.isSandboxMode()) {
        const currentTotal = (typeof currentUser !== 'undefined' && currentUser && currentUser.totalPoints !== undefined && currentUser.totalPoints !== null) ? currentUser.totalPoints : 0;
        const currentPts = (typeof currentUser !== 'undefined' && currentUser && currentUser.currentPoints !== undefined && currentUser.currentPoints !== null) ? currentUser.currentPoints : 0;
        const netDelta = (Number(earnedPoints) || 0) - (Number(oldScoreToDeduct) || 0);
        const enrichedSubmissionData = {
            ...newSubmissionData,
            initialOptionsPicked: (Array.isArray(newSubmissionData.initialOptionsPicked) && newSubmissionData.initialOptionsPicked.length > 0)
                ? [...newSubmissionData.initialOptionsPicked]
                : (Array.isArray(newSubmissionData.optionsPicked) ? [...newSubmissionData.optionsPicked] : []),
            isFirstAttempt: !oldSubmissionId,
            attemptNumber: oldSubmissionId ? 2 : 1
        };
        const sandboxSubId = 'sandbox_sub_' + Date.now();
        if (typeof window.getSandboxPatch === 'function' && typeof window.saveSandboxPatch === 'function') {
            const patch = window.getSandboxPatch();
            patch.submissions.unshift({ id: sandboxSubId, ...enrichedSubmissionData });
            window.saveSandboxPatch(patch);
        }
        return {
            submissionId: sandboxSubId,
            newTotalPoints: Math.max(0, currentTotal + netDelta),
            newCurrentPoints: Math.max(0, currentPts + netDelta),
            enrichedSubmission: enrichedSubmissionData
        };

    }
    const userRef = db.collection("users").doc(studentUsername);

    const articleRef = db.collection("articles").doc(newSubmissionData.articleKey);
    const oldSubmissionRef = oldSubmissionId ? db.collection("submissions").doc(oldSubmissionId) : null;
    const newSubmissionRef = oldSubmissionRef
        ? db.collection("submissions").doc()
        : db.collection("submissions").doc(`first_${studentUsername}_${newSubmissionData.articleKey}`);

    return await db.runTransaction(async (transaction) => {
        // 1. 【讀取階段】
        const [userDoc, articleDoc, targetSubDoc, oldSubDoc] = await Promise.all([
            transaction.get(userRef),
            transaction.get(articleRef),
            transaction.get(newSubmissionRef),
            oldSubmissionRef ? transaction.get(oldSubmissionRef) : Promise.resolve(null)
        ]);

        if (!userDoc.exists) throw new Error("找不到學生帳戶資料！");
        const latestData = userDoc.data();

        if (latestData.isLocked) {
            throw new Error("您的帳號已被鎖定，無法提交作答紀錄！");
        }

        if (!articleDoc.exists || articleDoc.data().status === 'draft') {
            throw new Error("此篇章不存在或已下架，無法提交作答！");
        }
        if (oldSubmissionRef && articleDoc.data().allowRetake !== true) {
            throw new Error("此篇章目前未開放重做！");
        }

        // 同場作答防重 Nonce 檢核
        if (newSubmissionData.submissionNonce && latestData.lastSubmissionNonce === newSubmissionData.submissionNonce) {
            throw new Error("此測驗結果已成功送出，請勿重複提交！");
        }

        if (oldSubmissionRef) {
            if (!oldSubDoc || !oldSubDoc.exists || oldSubDoc.data().isActive === false) {
                throw new Error("此重做任務已提交過，請勿重複提交！");
            }
        } else if (targetSubDoc.exists && targetSubDoc.data().isActive !== false) {
            throw new Error("您已完成過此篇章的挑戰，請勿重複提交！");
        }

        const netDelta = earnedPoints - oldScoreToDeduct;
        if ((latestData.currentPoints || 0) + netDelta < 0) {
            throw new Error('積分餘額不足以抵扣前次重做分數，請確認商店兌換狀態');
        }

        // 2. 【寫入階段】
        if (oldSubmissionRef) {
            transaction.update(oldSubmissionRef, { isActive: false });
        }

        const prevAttemptNum = (oldSubDoc && oldSubDoc.exists)
            ? (Number(oldSubDoc.data().attemptNumber) || 1)
            : 0;

        const enrichedSubmissionData = {
            ...newSubmissionData,
            initialOptionsPicked: (Array.isArray(newSubmissionData.initialOptionsPicked) && newSubmissionData.initialOptionsPicked.length > 0)
                ? [...newSubmissionData.initialOptionsPicked]
                : (Array.isArray(newSubmissionData.optionsPicked) ? [...newSubmissionData.optionsPicked] : []),
            isFirstAttempt: !oldSubmissionRef,
            attemptNumber: oldSubmissionRef ? (prevAttemptNum + 1) : 1
        };

        const finalTotal = Math.max(0, (latestData.totalPoints || 0) + netDelta);
        const finalCurrent = (latestData.currentPoints || 0) + netDelta;
        const userUpdates = {
            totalPoints: finalTotal,
            currentPoints: finalCurrent
        };
        if (newSubmissionData.submissionNonce) {
            userUpdates.lastSubmissionNonce = newSubmissionData.submissionNonce;
        }

        transaction.set(newSubmissionRef, enrichedSubmissionData);
        transaction.update(userRef, userUpdates);

        return {
            submissionId: newSubmissionRef.id,
            newTotalPoints: finalTotal,
            newCurrentPoints: finalCurrent,
            enrichedSubmission: enrichedSubmissionData
        };
    });
}

// 強制綁定到 window，避免前端 UI 找不到函數


/**
 * 批次寫入獎品兌換紀錄與扣除點數
 * @param {string} studentUsername - 學生帳號
 * @param {object} newRedemptionData - 新的兌換紀錄資料
 * @param {number} newCurrentPoints - 扣除後的新可用點數
 * @returns {Promise<string>} 回傳新建立的兌換紀錄 ID
 */
/**
 * 交易式獎品兌換（伺服器端即時檢查庫存、狀態與最新積分，徹底防超賣）
 */

async function dbBatchRedeemReward(studentUsername, newRedemptionData, fallbackCost) {
    if (typeof window.isSandboxMode === 'function' && window.isSandboxMode()) {
        const currentPts = (typeof currentUser !== 'undefined' && currentUser && currentUser.currentPoints !== undefined && currentUser.currentPoints !== null) ? currentUser.currentPoints : 0;
        const actualCost = Number(fallbackCost) || 0;
        if (currentPts < actualCost) {
            throw new Error(`可用積分不足！模擬帳號目前積分為 ${currentPts} 分，需要 ${actualCost} 分。`);
        }
        newRedemptionData.costNum = actualCost;
        return {
            redemptionId: 'sandbox_redemp_' + Date.now(),
            newCurrentPoints: currentPts - actualCost,
            actualCost: actualCost
        };
    }
    const userRef = db.collection("users").doc(studentUsername);

    const rewardRef = db.collection("store_items").doc(newRedemptionData.rewardId);
    const redemptionRef = db.collection("redemptions").doc();

    return await db.runTransaction(async (transaction) => {
        // 1. 【讀取階段】同時讀取最新學生資料與獎品庫存
        const [userDoc, rewardDoc] = await Promise.all([
            transaction.get(userRef),
            transaction.get(rewardRef)
        ]);

        if (!userDoc.exists) throw new Error("找不到學生帳戶！");
        if (!rewardDoc.exists) throw new Error("該獎品已不存在！");

        const userData = userDoc.data();
        const rewardData = rewardDoc.data();

        // 檢查上架狀態與兌換時段
        if (rewardData.status !== 'published') {
            throw new Error("抱歉，該獎品剛剛已下架！");
        }
        const nowMs = Date.now();
        const startMs = rewardData.startDate ? window.parseTimestampMs(rewardData.startDate) : 0;
        const endMs = rewardData.endDate ? window.parseTimestampMs(rewardData.endDate) : 0;
        if (startMs > 0 && startMs > nowMs) {
            throw new Error("該獎品尚未開放兌換！");
        }
        if (endMs > 0 && endMs < nowMs) {
            throw new Error("抱歉，該獎品兌換時間已結束！");
        }

        // 檢查伺服器即時剩餘庫存
        const initialStock = parseInt(rewardData.initialStock) || 0;
        const redeemedCount = parseInt(rewardData.redeemedCount) || 0;
        if (initialStock - redeemedCount <= 0) {
            throw new Error("手慢一步！該獎品剛剛已被全數兌換完畢！");
        }

        // 檢查伺服器最新可用積分
        const latestCost = parseInt(rewardData.cost) || fallbackCost;
        const currentPts = userData.currentPoints || 0;
        if (currentPts < latestCost) {
            throw new Error(`可用積分不足！您目前最新積分為 ${currentPts} 分，需要 ${latestCost} 分。`);
        }

        // 2. 【寫入階段】
        const newCurrentPoints = currentPts - latestCost;
        newRedemptionData.costNum = latestCost;

        transaction.set(redemptionRef, newRedemptionData);
        transaction.update(userRef, {
            currentPoints: newCurrentPoints,
            pendingRedemptionCount: (userData.pendingRedemptionCount || 0) + 1
        });

        transaction.update(rewardRef, { redeemedCount: redeemedCount + 1 });

        return {
            redemptionId: redemptionRef.id,
            newCurrentPoints: newCurrentPoints,
            actualCost: latestCost
        };
    });
}



async function dbFetchUser(username) {
    return await db.collection("users").doc(username).get();
}

/**
 * 驗證使用者登入密碼（優先讀取 user_secrets；若仍為舊版 users.password 則驗證後自動遷移並清除明文欄位）
 */
async function dbVerifyUserLogin(username, password) {
    const [userDoc, secretDoc] = await Promise.all([
        db.collection("users").doc(username).get(),
        db.collection("user_secrets").doc(username).get()
    ]);

    if (!userDoc.exists) {
        return { valid: false, userDoc: null };
    }

    const userData = userDoc.data();

    // 1. 優先比對獨立密碼庫 user_secrets
    if (secretDoc.exists && secretDoc.data().password !== undefined) {
        const isMatch = String(secretDoc.data().password) === String(password);
        return { valid: isMatch, userDoc };
    }

    // 2. 向下相容舊帳號：若 users 仍存有 password，比對成功後自動遷移至 user_secrets 並從 users 刪除
    if (userData.password !== undefined) {
        const isMatch = String(userData.password) === String(password);
        if (isMatch) {
            try {
                const batch = db.batch();
                batch.set(db.collection("user_secrets").doc(username), { password: String(password) }, { merge: true });
                batch.update(db.collection("users").doc(username), {
                    password: firebase.firestore.FieldValue.delete()
                });
                await batch.commit();
            } catch (migrateErr) {
                console.warn("登入時自動遷移密碼至 user_secrets 失敗（不影響本次登入）：", migrateErr);
            }
        }
        return { valid: isMatch, userDoc };
    }

    return { valid: false, userDoc };
}

async function dbFetchStudentInitialData(username) {
    return await Promise.all([
        db.collection('articles').where('status', 'in', ['published', 'scheduled']).get(),
        db.collection('submissions').where('username', '==', username).get(),
        db.collection('store_items').where('status', '==', 'published').get(),
        db.collection('redemptions').where('username', '==', username).get()
    ]);
}

window.dbBatchSubmitQuiz = dbBatchSubmitQuiz;
window.dbBatchRedeemReward = dbBatchRedeemReward;
window.dbFetchUser = dbFetchUser;
window.dbVerifyUserLogin = dbVerifyUserLogin;
async function dbFetchLeaderboard() {
    const snap = await db.collection('users').get();
    return snap.docs.map(doc => doc.data());
}

window.dbFetchStudentInitialData = dbFetchStudentInitialData;
window.dbFetchLeaderboard = dbFetchLeaderboard;


