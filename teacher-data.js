// teacher-data.js
// 專責處理教師端的 Firebase 資料庫讀寫邏輯 (Pure Data Layer)

function _isAdminSandbox() {
    return typeof window.isAdminTestMode === 'function' && window.isAdminTestMode();
}

// ==========================================
// 1. 學生管理 API
// ==========================================

async function dbDeleteStudent(username) {
    if (_isAdminSandbox()) return true;
    const batch = db.batch();
    batch.delete(db.collection("users").doc(username));
    batch.delete(db.collection("user_secrets").doc(username));
    return await batch.commit();
}

async function dbBatchDeleteStudents(usernamesToDelete) {
if (_isAdminSandbox()) return true;
    const CHUNK_SIZE = 200;
    for (let i = 0; i < usernamesToDelete.length; i += CHUNK_SIZE) {
        const chunk = usernamesToDelete.slice(i, i + CHUNK_SIZE);
        const batch = db.batch();
        chunk.forEach(username => {
            batch.delete(db.collection("users").doc(username));
            batch.delete(db.collection("user_secrets").doc(username));
        });
        await batch.commit();
    }
}

async function dbToggleStudentLock(username, lockState) {
if (_isAdminSandbox()) return true;
    return await db.collection("users").doc(username).update({ isLocked: lockState });
}

async function dbBatchSetStudentLock(usernamesToUpdate, lockState) {
if (_isAdminSandbox()) return true;
    const CHUNK_SIZE = 400;
    for (let i = 0; i < usernamesToUpdate.length; i += CHUNK_SIZE) {
        const chunk = usernamesToUpdate.slice(i, i + CHUNK_SIZE);
        const batch = db.batch();
        chunk.forEach(username => {
            batch.update(db.collection("users").doc(username), { isLocked: lockState });
        });
        await batch.commit();
    }
}

// ==========================================
// 2. 篇章管理 API
// ==========================================

// 修改後
async function dbDeleteArticle(key) {
    if (_isAdminSandbox()) {
        if (typeof window.getSandboxPatch === 'function' && typeof window.saveSandboxPatch === 'function') {
            var patch = window.getSandboxPatch();
            delete patch.articles[key];
            if (patch.deletedArticles.indexOf(key) === -1) patch.deletedArticles.push(key);
            window.saveSandboxPatch(patch);
        }
        return true;
    }
    return await db.collection("articles").doc(key).delete();
}

async function dbUpdateArticleStatus(key, newStatus) {
    if (_isAdminSandbox()) {
        if (typeof window.getSandboxPatch === 'function' && typeof window.saveSandboxPatch === 'function') {
            var patch = window.getSandboxPatch();
            var baseArt = patch.articles[key] || (typeof articlesCache !== 'undefined' && articlesCache[key] ? articlesCache[key] : {});
            patch.articles[key] = Object.assign({}, baseArt, { status: newStatus });
            window.saveSandboxPatch(patch);
        }
        return true;
    }
    return await db.collection("articles").doc(key).update({ status: newStatus });
}

async function dbSaveArticle(key, articleData) {
    if (_isAdminSandbox()) {
        if (typeof window.getSandboxPatch === 'function' && typeof window.saveSandboxPatch === 'function') {
            var patch = window.getSandboxPatch();
            patch.articles[key] = articleData;
            patch.deletedArticles = patch.deletedArticles.filter(function(k) { return k !== key; });
            window.saveSandboxPatch(patch);
        }
        return true;
    }
    return await db.collection("articles").doc(key).set(articleData);
}

// ==========================================
// 追加到 teacher-data.js 的 API (篇章儲存)
// ==========================================

// 產生一個全新的篇章 Document ID
function dbGetNewArticleKey() {
if (_isAdminSandbox()) return 'test_art_' + Date.now();
    return db.collection("articles").doc().id;
}

// ==========================================
// 追加到 teacher-data.js 的 API (學生儲存與匯入)
// ==========================================

// 1. 單筆儲存/更新學生 (密碼獨立寫入 user_secrets，公開 users 集合不存 password)
async function dbSaveStudent(username, studentData, editingUsername = null) {
if (_isAdminSandbox()) {
        const { password, ...publicData } = studentData || {};
        return { action: editingUsername ? 'updated' : 'created', data: { totalPoints: 0, currentPoints: 0, isLocked: false, ...publicData } };
    }
    const userRef = db.collection("users").doc(username);
    const secretRef = db.collection("user_secrets").doc(username);
    const { password, ...publicStudentData } = studentData;
    const hasNewPassword = password !== undefined && password !== '' && password !== '********';

    if (editingUsername) {
        // 【編輯模式】
        if (editingUsername !== username) {
            const oldUserRef = db.collection("users").doc(editingUsername);
            const oldSecretRef = db.collection("user_secrets").doc(editingUsername);
            const [oldDoc, oldSecretDoc] = await Promise.all([oldUserRef.get(), oldSecretRef.get()]);
            const oldData = oldDoc.exists ? oldDoc.data() : {};
            const { password: legacyOldPwd, ...cleanOldData } = oldData;

            const mergedData = {
                totalPoints: 0,
                currentPoints: 0,
                isLocked: false,
                ...cleanOldData,
                ...publicStudentData
            };

            const inheritedPassword = hasNewPassword
                ? String(password)
                : (oldSecretDoc.exists ? oldSecretDoc.data().password : legacyOldPwd);

            const batch = db.batch();
            batch.set(userRef, mergedData);
            batch.delete(oldUserRef);
            if (inheritedPassword) {
                batch.set(secretRef, { password: String(inheritedPassword) }, { merge: true });
            }
            batch.delete(oldSecretRef);
            await batch.commit();

            return { action: 'recreated', data: mergedData };
        } else {
            // 帳號未變：直接更新公開資料，若有輸入新密碼則更新 user_secrets
            const batch = db.batch();
            batch.update(userRef, {
                ...publicStudentData,
                password: firebase.firestore.FieldValue.delete()
            });
            if (hasNewPassword) {
                batch.set(secretRef, { password: String(password) }, { merge: true });
            }
            await batch.commit();
            return { action: 'updated', data: publicStudentData };
        }
    } else {
        // 【新增模式】
        const docSnap = await userRef.get();
        const batch = db.batch();
        if (hasNewPassword) {
            batch.set(secretRef, { password: String(password) }, { merge: true });
        }

        if (docSnap.exists) {
            batch.update(userRef, {
                ...publicStudentData,
                password: firebase.firestore.FieldValue.delete()
            });
            await batch.commit();
            return { action: 'updated_existing', data: publicStudentData };
        } else {
            const fullNewStudent = {
                ...publicStudentData,
                totalPoints: 0,
                currentPoints: 0,
                isLocked: false
            };
            batch.set(userRef, fullNewStudent);
            await batch.commit();
            return { action: 'created', data: fullNewStudent };
        }
    }
}

// 2. 批量儲存/更新學生 (支援文字與 Excel 匯入，自動分片並將密碼隔離至 user_secrets)
async function dbBatchSaveStudents(studentsPayload) {
if (_isAdminSandbox()) {
        return (studentsPayload || []).map(item => ({ action: item.isExisting ? 'updated' : 'created', data: item.data, username: item.username }));
    }
    const results = [];
    const CHUNK_SIZE = 200; // 每批最多 200 位學生（400 筆寫入），避免超過 Firestore 500 筆上限

    for (let i = 0; i < studentsPayload.length; i += CHUNK_SIZE) {
        const chunk = studentsPayload.slice(i, i + CHUNK_SIZE);
        const batch = db.batch();

        chunk.forEach(item => {
            const userRef = db.collection("users").doc(item.username);
            const secretRef = db.collection("user_secrets").doc(item.username);
            const { password, ...publicData } = item.data;

            if (password !== undefined && password !== '' && password !== '********') {
                batch.set(secretRef, { password: String(password) }, { merge: true });
            }

            if (item.isExisting) {
                batch.update(userRef, {
                    ...publicData,
                    password: firebase.firestore.FieldValue.delete()
                });
                results.push({ action: 'updated', data: publicData, username: item.username });
            } else {
                const fullNewStudent = {
                    ...publicData,
                    totalPoints: 0,
                    currentPoints: 0,
                    isLocked: false
                };
                batch.set(userRef, fullNewStudent);
                results.push({ action: 'created', data: fullNewStudent, username: item.username });
            }
        });

        await batch.commit();
    }

    return results;
}

// 3. 一次性遷移工具：將舊有 users 文件中的 password 全數搬移至 user_secrets 並清除 users.password
async function dbMigrateAllPasswordsToSecrets() {
    const snap = await db.collection("users").get();
    const toMigrate = snap.docs.filter(doc => doc.data().password !== undefined);
    if (toMigrate.length === 0) {
        console.log("✅ 所有帳號密碼均已安全隔離於 user_secrets，users 集合無明文密碼。");
        return 0;
    }

    const CHUNK_SIZE = 200;
    for (let i = 0; i < toMigrate.length; i += CHUNK_SIZE) {
        const chunk = toMigrate.slice(i, i + CHUNK_SIZE);
        const batch = db.batch();
        chunk.forEach(doc => {
            const pwd = String(doc.data().password);
            batch.set(db.collection("user_secrets").doc(doc.id), { password: pwd }, { merge: true });
            batch.update(doc.ref, { password: firebase.firestore.FieldValue.delete() });
        });
        await batch.commit();
    }

    console.log(`🎉 遷移完成！已將 ${toMigrate.length} 個帳號的密碼移至 user_secrets 並從 users 移除。`);
    return toMigrate.length;
}

// ==========================================
// 3. 紙本極速錄入與成績 API
// ==========================================

// 批量寫入紙本成績並發放積分 (自動偵測舊紀錄進行重做扣抵與標記，防雙重給分)
async function dbBatchSavePaperRecords(recordsPayload) {
if (_isAdminSandbox()) return (recordsPayload || []).map((_, idx) => 'test_paper_' + Date.now() + '_' + idx);
    if (!Array.isArray(recordsPayload) || recordsPayload.length === 0) return [];
    const CHUNK_SIZE = 80; // 每批最多 80 筆，預留讀取舊紀錄與寫入的額度
    const allGeneratedIds = [];

    for (let i = 0; i < recordsPayload.length; i += CHUNK_SIZE) {
        const chunk = recordsPayload.slice(i, i + CHUNK_SIZE);

        // 預先查詢這批學生在對應篇章中是否已有 active 的舊紀錄
        const autoOldRefsMap = {};
        await Promise.all(chunk.map(async (record, idx) => {
            if (record.oldSubmissionId) {
                autoOldRefsMap[idx] = [db.collection('submissions').doc(record.oldSubmissionId)];
                return;
            }
            const aKey = record.submissionData && record.submissionData.articleKey;
            if (record.username && aKey) {
                const snap = await db.collection('submissions')
                    .where('username', '==', record.username)
                    .where('articleKey', '==', aKey)
                    .get();
                const activeRefs = snap.docs
                    .filter(d => d.data().isActive !== false)
                    .map(d => d.ref);
                if (activeRefs.length > 0) {
                    autoOldRefsMap[idx] = activeRefs;
                }
            }
        }));

        const chunkIds = await db.runTransaction(async (transaction) => {
            const uniqueUsernames = Array.from(new Set(chunk.map(r => r.username).filter(Boolean)));
            const userRefs = uniqueUsernames.map(uname => db.collection('users').doc(uname));

            // 收集所有需讀取的舊紀錄 Ref
            const allOldRefs = [];
            Object.values(autoOldRefsMap).forEach(refs => {
                refs.forEach(r => allOldRefs.push(r));
            });

            const [userDocs, oldSubDocs] = await Promise.all([
                Promise.all(userRefs.map(ref => transaction.get(ref))),
                Promise.all(allOldRefs.map(ref => transaction.get(ref)))
            ]);

            const userBalances = {};
            userDocs.forEach((doc, idx) => {
                const uname = uniqueUsernames[idx];
                if (!doc.exists) throw new Error(`找不到學生帳號「${uname}」，請確認學生名冊後再試！`);
                const data = doc.data();
                userBalances[uname] = {
                    ref: userRefs[idx],
                    totalPoints: data.totalPoints || 0,
                    currentPoints: data.currentPoints || 0
                };
            });

            const oldSubDocMap = {};
            oldSubDocs.forEach(doc => {
                if (doc.exists) oldSubDocMap[doc.id] = doc;
            });

            const generatedIds = [];
            chunk.forEach((record, idx) => {
                const subRef = db.collection('submissions').doc();
                const rawSub = record.submissionData || {};
                const pickedArr = Array.isArray(rawSub.optionsPicked) ? [...rawSub.optionsPicked] : [];

                const matchedRefs = autoOldRefsMap[idx] || [];
                let oldScore = 0;
                let hasOldActive = false;

                matchedRefs.forEach(ref => {
                    const oldDoc = oldSubDocMap[ref.id];
                    if (oldDoc && oldDoc.data().isActive !== false) {
                        hasOldActive = true;
                        oldScore += Number(record.oldScoreToDeduct !== undefined ? record.oldScoreToDeduct : oldDoc.data().score) || 0;
                        transaction.update(oldDoc.ref, { isActive: false });
                    }
                });

                const isRetake = Boolean(hasOldActive || record.oldSubmissionId || record.isRetake || rawSub.isFirstAttempt === false);
                const normalizedSub = {
                    ...rawSub,
                    optionsPicked: pickedArr,
                    initialOptionsPicked: (Array.isArray(rawSub.initialOptionsPicked) && rawSub.initialOptionsPicked.length > 0)
                        ? [...rawSub.initialOptionsPicked]
                        : [...pickedArr],
                    isFirstAttempt: !isRetake
                };
                transaction.set(subRef, normalizedSub);
                generatedIds.push(subRef.id);

                const delta = (Number(record.scoreToAdd) || 0) - oldScore;
                const target = userBalances[record.username];
                if (target.currentPoints + delta < 0) {
                    throw new Error(`學生「${record.username}」可用積分不足以抵扣重做差額！`);
                }
                target.totalPoints = Math.max(0, target.totalPoints + delta);
                target.currentPoints = target.currentPoints + delta;
            });

            Object.values(userBalances).forEach(target => {
                transaction.update(target.ref, {
                    totalPoints: target.totalPoints,
                    currentPoints: target.currentPoints
                });
            });

            return generatedIds;
        });

        allGeneratedIds.push(...chunkIds);
    }
    return allGeneratedIds;
}



// 查詢指定學生陣列中仍處於 pending（未領取）狀態的兌換申請文件參照
async function dbGetPendingRedemptionsByUsers(usernames) {
    const uniqueUsers = Array.from(new Set((usernames || []).filter(Boolean)));
    const resultMap = {};
    if (uniqueUsers.length === 0) return resultMap;

    const snaps = await Promise.all(
        uniqueUsers.map(uname => db.collection("redemptions").where("username", "==", uname).get())
    );

    snaps.forEach((snap, idx) => {
        const uname = uniqueUsers[idx];
        const pendingRefs = snap.docs
            .filter(d => d.data().status === 'pending')
            .map(d => d.ref);
        if (pendingRefs.length > 0) {
            resultMap[uname] = pendingRefs;
        }
    });

    return resultMap;
}

// 刪除作答紀錄並扣回積分（若刪除的是重做紀錄，自動恢復前一次有效作答紀錄並回補該次分數）
async function dbDeleteSubmission(docId, username, pointsToDeduct) {
if (_isAdminSandbox()) return { newTotal: 0, newCurrent: 0, reactivatedSubmissionId: null, restoredScore: 0, netDelta: 0 };
    const subRef = db.collection("submissions").doc(docId);
    const preSubSnap = await subRef.get();
    if (!preSubSnap.exists) {
        throw new Error("該作答紀錄已被刪除，請勿重複操作！");
    }

    const preSubData = preSubSnap.data();
    const targetUsername = preSubData.username || username;
    const userRef = targetUsername ? db.collection("users").doc(targetUsername) : null;

    // 若刪除的是有效測驗作答紀錄，預先查詢同一學生在該篇章中是否有被覆蓋的舊紀錄（isActive === false）
    let candidatePrevRef = null;
    if (preSubData.isActive !== false && preSubData.diff !== 'manual_bonus' && targetUsername && preSubData.articleKey) {
        const sameArtSnap = await db.collection("submissions")
            .where("username", "==", targetUsername)
            .where("articleKey", "==", preSubData.articleKey)
            .get();

        const getMs = (str) => (typeof window.parseTimestampMs === 'function')
            ? window.parseTimestampMs(str)
            : (new Date(String(str || '').replace(/\//g, '-').replace(' ', 'T')).getTime() || 0);

        const inactiveDocs = sameArtSnap.docs
            .filter(d => d.id !== docId && d.data().isActive === false && d.data().diff !== 'manual_bonus')
            .sort((a, b) => getMs(b.data().submittedAt) - getMs(a.data().submittedAt));

        if (inactiveDocs.length > 0) {
            candidatePrevRef = inactiveDocs[0].ref;
        }
    }

    const pendingMap = targetUsername ? await dbGetPendingRedemptionsByUsers([targetUsername]) : {};
    const pendingRefs = (targetUsername && pendingMap[targetUsername]) ? pendingMap[targetUsername] : [];

    return await db.runTransaction(async (transaction) => {
        // 1. 【讀取階段】同時讀取當前作答紀錄、前一次舊紀錄、學生最新餘額與未領取兌換單
        const [subDoc, prevSubDoc, userDoc, ...pendingDocs] = await Promise.all([
            transaction.get(subRef),
            candidatePrevRef ? transaction.get(candidatePrevRef) : Promise.resolve(null),
            userRef ? transaction.get(userRef) : Promise.resolve(null),
            ...pendingRefs.map(ref => transaction.get(ref))
        ]);

        if (!subDoc.exists) {
            throw new Error("該作答紀錄已被刪除，請勿重複操作！");
        }

        const subData = subDoc.data();
        const isCurrentActive = (subData.isActive !== false);
        const actualDeduct = isCurrentActive
            ? Math.max(0, Number(subData.score !== undefined ? subData.score : pointsToDeduct) || 0)
            : 0;

        // 確認是否可恢復前一次舊紀錄
        const shouldReactivatePrev = Boolean(
            isCurrentActive &&
            prevSubDoc &&
            prevSubDoc.exists &&
            prevSubDoc.data().isActive === false
        );
        const restoredScore = shouldReactivatePrev
            ? Math.max(0, Number(prevSubDoc.data().score) || 0)
            : 0;

        // 淨積分變動：恢復舊紀錄分數 - 刪除當前紀錄分數（負值代表淨扣分，正值代表淨回補）
        const netDelta = restoredScore - actualDeduct;

        let newTotal = 0;
        let newCurrent = 0;
        if (userDoc && userDoc.exists) {
            const userData = userDoc.data();
            const currentPts = userData.currentPoints || 0;
            const pendingCount = userData.pendingRedemptionCount || 0;

            if (netDelta < 0 && currentPts < Math.abs(netDelta)) {
                const activePending = pendingDocs
                    .filter(d => d.exists && d.data().status === 'pending')
                    .map(d => d.data());

                if (pendingCount > 0 || activePending.length > 0) {
                    const itemsSummary = activePending.length > 0
                        ? activePending.map(p => `「${p.item || '未命名獎品'}」(${p.costNum || 0}分)`).join('、')
                        : `${pendingCount} 筆待審核獎品`;
                    const studentLabel = `${userData.name || targetUsername} (${targetUsername})`;
                    throw new Error(
                        `無法刪除此作答紀錄！\n\n學生 ${studentLabel} 目前可用積分為 ${currentPts} 分，不足扣除本次淨差額 ${Math.abs(netDelta)} 分，且尚有未領取（待審核）的兌換申請：${itemsSummary}。\n\n請先前往「📋 兌換審核與退分管理」拒絕上述兌換申請並退回積分後，再執行刪除扣分。`
                    );
                }
            }

            newTotal = Math.max(0, (userData.totalPoints || 0) + netDelta);
            newCurrent = Math.max(0, currentPts + netDelta);
        }

        // 2. 【寫入階段】
        transaction.delete(subRef);
        if (shouldReactivatePrev) {
            transaction.update(prevSubDoc.ref, { isActive: true });
        }
        if (userDoc && userDoc.exists) {
            transaction.update(userRef, { totalPoints: newTotal, currentPoints: newCurrent });
        }

        return {
            newTotal,
            newCurrent,
            reactivatedSubmissionId: shouldReactivatePrev ? prevSubDoc.id : null,
            restoredScore,
            netDelta
        };
    });
}

// ==========================================
// 4. 批量操作擴充 API (解耦 UI 與 db.batch)
// ==========================================

// 批量套用篇章設定
async function dbBatchApplyArticleSettings(selectedKeys, updatesPayload) {
if (_isAdminSandbox()) return true;
    const CHUNK_SIZE = 400;
    for (let i = 0; i < selectedKeys.length; i += CHUNK_SIZE) {
        const chunk = selectedKeys.slice(i, i + CHUNK_SIZE);
        const batch = db.batch();
        chunk.forEach(key => {
            batch.update(db.collection("articles").doc(key), updatesPayload);
        });
        await batch.commit();
    }
    return true;
}


// 批量寫入自選加分與作答紀錄 (含安全分片 + Transaction 內防 TOCTOU 檢查)
async function dbBatchAddBonusPoints(usersToUpdate, pts, reason, timeStr, academicYear) {
    if (_isAdminSandbox()) return [];
    const numericPts = Number(pts) || 0;
    if (!Array.isArray(usersToUpdate) || usersToUpdate.length === 0 || numericPts === 0) {
        return [];
    }

    const CHUNK_SIZE = 100; // 每批最多 100 位學生（讀+寫 <= 300 ops），安全低於 Firestore 500 上限
    const allNewRecords = [];

    for (let i = 0; i < usersToUpdate.length; i += CHUNK_SIZE) {
        const chunk = usersToUpdate.slice(i, i + CHUNK_SIZE);
        const targetIds = chunk.map(st => st.id || st.username);
        const pendingMap = numericPts < 0 ? await dbGetPendingRedemptionsByUsers(targetIds) : {};
        const allPendingRefs = Object.values(pendingMap).reduce((acc, arr) => acc.concat(arr), []);

        const chunkRecords = await db.runTransaction(async (transaction) => {
            const userRefs = targetIds.map(id => db.collection("users").doc(id));
            const [userDocs, ...pendingDocs] = await Promise.all([
                Promise.all(userRefs.map(ref => transaction.get(ref))),
                ...allPendingRefs.map(ref => transaction.get(ref))
            ]);

            const activePendingByUser = {};
            pendingDocs.forEach(d => {
                if (d.exists && d.data().status === 'pending') {
                    const pData = d.data();
                    if (!activePendingByUser[pData.username]) activePendingByUser[pData.username] = [];
                    activePendingByUser[pData.username].push(pData);
                }
            });

            const newSubmissionRecords = [];
            userDocs.forEach((doc, idx) => {
                if (!doc.exists) return;
                const st = chunk[idx];
                const userData = doc.data();
                const currentPts = userData.currentPoints || 0;
                const pendingCount = userData.pendingRedemptionCount || 0;

                if (numericPts < 0 && currentPts < Math.abs(numericPts)) {
                    const studentPending = activePendingByUser[st.username] || activePendingByUser[doc.id] || [];
                    if (pendingCount > 0 || studentPending.length > 0) {
                        const itemsSummary = studentPending.length > 0
                            ? studentPending.map(p => `「${p.item || '未命名獎品'}」(${p.costNum || 0}分)`).join('、')
                            : `${pendingCount} 筆待審核獎品`;
                        throw new Error(
                            `無法完成批量扣分！\n\n學生 ${userData.name || st.username} (${st.username}) 目前可用積分為 ${currentPts} 分，不足扣除 ${Math.abs(numericPts)} 分，且尚有未領取（待審核）的兌換申請：${itemsSummary}。\n\n請先前往「📋 兌換審核與退分管理」拒絕上述兌換申請並退回積分後，再執行扣分。`
                        );
                    }
                }

                const newTotal = Math.max(0, (userData.totalPoints || 0) + numericPts);
                const newCurrent = Math.max(0, currentPts + numericPts);

                transaction.update(userRefs[idx], {
                    totalPoints: newTotal,
                    currentPoints: newCurrent
                });

                const submissionRef = db.collection("submissions").doc();
                const newRecord = {
                    username: st.username, name: st.name, class: st.class, seat: st.seat,
                    academicYear: academicYear,
                    articleKey: `<i class="fa-solid fa-hand-holding-heart"></i> [教師激勵] ${reason}`,
                    diff: 'manual_bonus', timeSec: 0, score: numericPts, isPerfect: false,
                    submittedAt: timeStr, isActive: true, optionsPicked: []
                };
                transaction.set(submissionRef, newRecord);
                newSubmissionRecords.push({ id: submissionRef.id, ...newRecord });
            });

            return newSubmissionRecords;
        });

        allNewRecords.push(...chunkRecords);
    }

    return allNewRecords;
}


// ==========================================
// 5. 商店與兌換管理 API (Teacher Data Layer)
// ==========================================

// 單筆核發獎品（同步遞減 pendingRedemptionCount）
async function dbFulfillSingleRedemption(safeId, nowTime) {
if (_isAdminSandbox()) return true;
    const redRef = db.collection("redemptions").doc(safeId);
    await db.runTransaction(async (transaction) => {
        const doc = await transaction.get(redRef);
        if (!doc.exists) throw new Error("找不到該兌換紀錄！");
        const data = doc.data();
        if (data.status !== 'pending') {
            throw new Error(`此申請狀態已變更為「${data.status}」，請勿重複操作！`);
        }

        const userRef = data.username ? db.collection("users").doc(data.username) : null;
        const userDoc = userRef ? await transaction.get(userRef) : null;

        transaction.update(redRef, { status: 'completed', fulfillTime: nowTime });
        if (userDoc && userDoc.exists) {
            const curPending = userDoc.data().pendingRedemptionCount || 0;
            transaction.update(userRef, {
                pendingRedemptionCount: Math.max(0, curPending - 1)
            });
        }
    });
}


// 單筆拒絕並退回積分
// 單筆拒絕並退回積分（已修復漏寫 return，並同步遞減 pendingRedemptionCount）
async function dbRejectSingleRedemption(safeId, username, costValue, nowTime) {
if (_isAdminSandbox()) return { username, refundPoints: Number(costValue) || 0, rewardId: null, releasedStock: false };
    const redRef = db.collection("redemptions").doc(safeId);

    return await db.runTransaction(async (transaction) => {
        const redDoc = await transaction.get(redRef);
        if (!redDoc.exists) throw new Error("找不到該兌換紀錄！");
        const data = redDoc.data();

        if (data.status !== 'pending') {
            throw new Error(`此申請狀態已變更為「${data.status}」，無法重複退分！`);
        }

        const targetUsername = data.username || username;
        const userRef = targetUsername ? db.collection("users").doc(targetUsername) : null;
        const rewardRef = data.rewardId ? db.collection("store_items").doc(data.rewardId) : null;

        const [userDoc, rewardDoc] = await Promise.all([
            userRef ? transaction.get(userRef) : Promise.resolve(null),
            rewardRef ? transaction.get(rewardRef) : Promise.resolve(null)
        ]);

        transaction.update(redRef, { status: 'cancelled', updatedAt: nowTime });

        let actualRefund = 0;
        if (userDoc && userDoc.exists) {
            actualRefund = Math.max(0, parseInt(data.costNum ?? costValue ?? 0) || 0);
            const curPending = userDoc.data().pendingRedemptionCount || 0;
            transaction.update(userRef, {
                currentPoints: firebase.firestore.FieldValue.increment(actualRefund),
                pendingRedemptionCount: Math.max(0, curPending - 1)
            });
        }

        let releasedStock = false;
        if (rewardDoc && rewardDoc.exists && (rewardDoc.data().redeemedCount || 0) > 0) {
            transaction.update(rewardRef, {
                redeemedCount: firebase.firestore.FieldValue.increment(-1)
            });
            releasedStock = true;
        }

        return { username: targetUsername, refundPoints: actualRefund, rewardId: data.rewardId, releasedStock: releasedStock };
    });
}


// 批量核發獎品（含安全分片與同步遞減 pendingRedemptionCount）
async function dbBatchFulfillRedemptions(selectedIds, nowTime) {
if (_isAdminSandbox()) return true;
    const CHUNK_SIZE = 150;
    for (let i = 0; i < selectedIds.length; i += CHUNK_SIZE) {
        const chunkIds = selectedIds.slice(i, i + CHUNK_SIZE);
        await db.runTransaction(async (transaction) => {
            const redRefs = chunkIds.map(id => db.collection("redemptions").doc(id));
            const redDocs = await Promise.all(redRefs.map(ref => transaction.get(ref)));

            const userFulfillCounts = {};
            const validRefs = [];
            redDocs.forEach((doc, idx) => {
                if (doc.exists && doc.data().status === 'pending') {
                    validRefs.push(redRefs[idx]);
                    const uname = doc.data().username;
                    if (uname) {
                        userFulfillCounts[uname] = (userFulfillCounts[uname] || 0) + 1;
                    }
                }
            });

            const userList = Object.keys(userFulfillCounts);
            const userDocs = await Promise.all(
                userList.map(u => transaction.get(db.collection("users").doc(u)))
            );

            validRefs.forEach(ref => {
                transaction.update(ref, { status: 'completed', fulfillTime: nowTime });
            });

            userDocs.forEach((uDoc, idx) => {
                if (uDoc.exists) {
                    const uname = userList[idx];
                    const curPending = uDoc.data().pendingRedemptionCount || 0;
                    transaction.update(uDoc.ref, {
                        pendingRedemptionCount: Math.max(0, curPending - userFulfillCounts[uname])
                    });
                }
            });
        });
    }
}

// 批量拒絕並退回積分（已修復漏寫 return、加入分片與同步遞減 pendingRedemptionCount）
async function dbBatchRejectRedemptions(itemsToReject, nowTime) {
if (_isAdminSandbox()) return { processedIds: (itemsToReject || []).map(i => i.id), userRefundTotals: {}, rewardReleaseTotals: {} };
    const CHUNK_SIZE = 100;
    const allProcessedIds = [];
    const allUserRefundTotals = {};
    const allRewardReleaseTotals = {};

    for (let i = 0; i < itemsToReject.length; i += CHUNK_SIZE) {
        const chunkItems = itemsToReject.slice(i, i + CHUNK_SIZE);
        const chunkRes = await db.runTransaction(async (transaction) => {
            const redRefs = chunkItems.map(item => db.collection("redemptions").doc(item.id));
            const redDocs = await Promise.all(redRefs.map(ref => transaction.get(ref)));

            const validEntries = [];
            const uniqueUsernames = new Set();
            const uniqueRewardIds = new Set();

            redDocs.forEach((doc, idx) => {
                if (doc.exists && doc.data().status === 'pending') {
                    const data = doc.data();
                    const uname = data.username || chunkItems[idx].username;
                    const cost = Math.max(0, parseInt(data.costNum ?? chunkItems[idx].cost ?? 0) || 0);
                    validEntries.push({ ref: redRefs[idx], username: uname, rewardId: data.rewardId, cost });
                    if (uname) uniqueUsernames.add(uname);
                    if (data.rewardId) uniqueRewardIds.add(data.rewardId);
                }
            });

            const userList = Array.from(uniqueUsernames);
            const rewardList = Array.from(uniqueRewardIds);

            const [userDocs, rewardDocs] = await Promise.all([
                Promise.all(userList.map(u => transaction.get(db.collection("users").doc(u)))),
                Promise.all(rewardList.map(r => transaction.get(db.collection("store_items").doc(r))))
            ]);

            const userPendingMap = {};
            userDocs.forEach(d => {
                if (d.exists) userPendingMap[d.id] = d.data().pendingRedemptionCount || 0;
            });

            const rewardStockMap = {};
            rewardDocs.forEach(d => {
                if (d.exists) rewardStockMap[d.id] = parseInt(d.data().redeemedCount) || 0;
            });

            const userRefundTotals = {};
            const userRejectCounts = {};
            const rewardReleaseTotals = {};

            validEntries.forEach(entry => {
                if (entry.username && userPendingMap[entry.username] !== undefined) {
                    userRefundTotals[entry.username] = (userRefundTotals[entry.username] || 0) + entry.cost;
                    userRejectCounts[entry.username] = (userRejectCounts[entry.username] || 0) + 1;
                }
                if (entry.rewardId && rewardStockMap[entry.rewardId] !== undefined) {
                    rewardReleaseTotals[entry.rewardId] = (rewardReleaseTotals[entry.rewardId] || 0) + 1;
                }
            });

            const processedIds = [];
            validEntries.forEach(entry => {
                transaction.update(entry.ref, { status: 'cancelled', updatedAt: nowTime });
                processedIds.push(entry.ref.id);
            });

            Object.keys(userRejectCounts).forEach(uname => {
                const totalRefund = userRefundTotals[uname] || 0;
                const newPending = Math.max(0, userPendingMap[uname] - userRejectCounts[uname]);
                const updates = { pendingRedemptionCount: newPending };
                if (totalRefund > 0) {
                    updates.currentPoints = firebase.firestore.FieldValue.increment(totalRefund);
                }
                transaction.update(db.collection("users").doc(uname), updates);
            });

            const actualReleasedByReward = {};
            Object.entries(rewardReleaseTotals).forEach(([rid, releaseCount]) => {
                const actualRelease = Math.min(releaseCount, rewardStockMap[rid]);
                if (actualRelease > 0) {
                    transaction.update(db.collection("store_items").doc(rid), {
                        redeemedCount: firebase.firestore.FieldValue.increment(-actualRelease)
                    });
                    actualReleasedByReward[rid] = actualRelease;
                }
            });

            return { processedIds, userRefundTotals, rewardReleaseTotals: actualReleasedByReward };
        });

        allProcessedIds.push(...chunkRes.processedIds);
        Object.entries(chunkRes.userRefundTotals).forEach(([u, pts]) => {
            allUserRefundTotals[u] = (allUserRefundTotals[u] || 0) + pts;
        });
        Object.entries(chunkRes.rewardReleaseTotals).forEach(([rid, cnt]) => {
            allRewardReleaseTotals[rid] = (allRewardReleaseTotals[rid] || 0) + cnt;
        });
    }

    return {
        processedIds: allProcessedIds,
        userRefundTotals: allUserRefundTotals,
        rewardReleaseTotals: allRewardReleaseTotals
    };
}


// 儲存或更新獎品
async function dbSaveRewardItem(rewardData, editingId) {
if (_isAdminSandbox()) return editingId || ('test_reward_' + Date.now());
    if (editingId) {
        await db.collection("store_items").doc(editingId).update(rewardData);
        return editingId;
    } else {
        const newRef = await db.collection("store_items").add(rewardData);
        return newRef.id;
    }
}







/**
 * 刪除獎品商店項目
 * @param {string} rewardId - 要刪除的獎品 ID
 */
async function dbDeleteRewardItem(rewardId) {
if (_isAdminSandbox()) return true;
    try {
        await db.collection('store_items').doc(rewardId).delete();
        console.log(`Successfully deleted reward item: ${rewardId}`);
        return true;
    } catch (error) {
        console.error("Error deleting reward item in Data Layer:", error);
        throw error;
    }
}

// ==========================================
// 6. 核心數據讀取 API (Auth Fetching)
// ==========================================


async function dbFetchTeacherInitialData() {
    return await Promise.all([
        db.collection('users').get(),
        db.collection('articles').get(),
        db.collection('submissions').get(),
        db.collection('store_items').get(),
        db.collection('redemptions').get()
    ]);
}




// ==========================================
// 將所有 Data Layer API 綁定到 window 確保全域可用
// ==========================================

// 商店與兌換相關
window.dbSaveRewardItem = dbSaveRewardItem;
window.dbBatchFulfillRedemptions = dbBatchFulfillRedemptions;
window.dbBatchRejectRedemptions = dbBatchRejectRedemptions;
window.dbFulfillSingleRedemption = dbFulfillSingleRedemption;
window.dbRejectSingleRedemption = dbRejectSingleRedemption;
window.dbDeleteRewardItem = dbDeleteRewardItem;

// 學生與名冊相關
window.dbDeleteStudent = dbDeleteStudent;
window.dbBatchDeleteStudents = dbBatchDeleteStudents;
window.dbToggleStudentLock = dbToggleStudentLock;
window.dbBatchSetStudentLock = dbBatchSetStudentLock;
window.dbSaveStudent = dbSaveStudent;
window.dbBatchSaveStudents = dbBatchSaveStudents;
window.dbMigrateAllPasswordsToSecrets = dbMigrateAllPasswordsToSecrets;

// 篇章管理相關
window.dbDeleteArticle = dbDeleteArticle;
window.dbUpdateArticleStatus = dbUpdateArticleStatus;
window.dbSaveArticle = dbSaveArticle;
window.dbGetNewArticleKey = dbGetNewArticleKey;
window.dbBatchApplyArticleSettings = dbBatchApplyArticleSettings;

// 成績與作答紀錄相關
window.dbBatchSavePaperRecords = dbBatchSavePaperRecords;
window.dbDeleteSubmission = dbDeleteSubmission;
window.dbBatchAddBonusPoints = dbBatchAddBonusPoints;

// 系統核心載入相關
window.dbFetchUser = dbFetchUser;
window.dbFetchTeacherInitialData = dbFetchTeacherInitialData;
window.dbFetchStudentInitialData = dbFetchStudentInitialData;

