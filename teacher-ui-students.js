function escapeStudentUiHtml(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeStudentUiJsStr(str) {
    if (typeof window.escapeJsStr === 'function') return window.escapeJsStr(str);
    return escapeStudentUiHtml(
        String(str == null ? '' : str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
    );
}
/* ========================================================
   [Tab 4: 自選加分] (Bonus Points)
======================================================== */
function filterStudentCheckboxList(val) { renderStudentCheckboxList(); }
    
function toggleSelectAllStudents(val) { document.querySelectorAll('.bonus-st-chk').forEach(c => c.checked = val); }

function renderStudentCheckboxList() {
    const container = document.getElementById('student-checkbox-container');
    if (!container) return;
    
    const filterRaw = document.getElementById('bonus-filter-class').value;
    const filterC = filterRaw ? filterRaw.toUpperCase().trim() : 'ALL';

    let list = (allUsersCache || []).filter(st => {
        if (filterC === 'ALL') return true;
        const stClass = String(st.class || '').toUpperCase().trim();
        return stClass === filterC;
    });

    list.sort((a, b) => {
        const classA = String(a.class || '').toUpperCase().trim();
        const classB = String(b.class || '').toUpperCase().trim();
        
        if (classA !== classB) {
            return classA.localeCompare(classB);
        }
        
        const seatA = parseInt(a.seat, 10) || 0;
        const seatB = parseInt(b.seat, 10) || 0;
        return seatA - seatB;
    });

    const itemsHtml = list.map(st => {
        const safeUser = escapeStudentUiHtml(st.username);
        const safeClass = escapeStudentUiHtml(st.class);
        const safeSeat = escapeStudentUiHtml(st.seat);
        const safeName = escapeStudentUiHtml(st.name);
        return `
            <label for="chk-st-${safeUser}" style="display: flex; align-items: center; gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px; border-radius: 6px; cursor: pointer; margin: 0; transition: all 0.2s;" onmouseover="this.style.borderColor='#93c5fd'" onmouseout="this.style.borderColor='#e2e8f0'">
                <input type="checkbox" id="chk-st-${safeUser}" value="${safeUser}" class="bonus-st-chk" style="margin: 0; transform: scale(1.2);">
                <div style="font-weight: normal; font-size: 0.9em; color: #334155; line-height: 1.3;">
                    <strong>${safeClass} ${safeSeat}號</strong><br>
                    ${safeName} <span style="color:#94a3b8; font-size:0.85em;">(${safeUser})</span>
                </div>
            </label>
        `;
    });

    container.innerHTML = `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px;">${itemsHtml.join('')}</div>`;
}

async function handleMultiCheckBonus(e) {
    e.preventDefault();
    const form = e.target.closest('form');
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 正在寫入資料庫...';

    try {
        const pts = parseInt(document.getElementById('bonus-multi-points').value) || 0;
        const reason = document.getElementById('bonus-multi-reason').value.trim();

        if (!reason || pts <= 0) throw new Error("請輸入正數的點數與加分原因！");
        
        const selectedUsernames = Array.from(document.querySelectorAll('.bonus-st-chk:checked')).map(chk => chk.value);
        if (selectedUsernames.length === 0) throw new Error('請至少選擇一位同學！');

        const timeStr = typeof getFormattedCurrentDate === 'function' ? getFormattedCurrentDate() : new Date().toLocaleString('sv-SE').replace('T', ' ');
        const academicYear = typeof getCurrentAcademicYear === 'function' ? getCurrentAcademicYear() : '2023-2024';

// 建立 username -> 學生物件 Map 索引，將批量查找由 O(N*U) 降至 O(U+N)
        const userByUsernameMap = new Map((allUsersCache || []).map(u => [u.username, u]));

        // 收集需要更新的學生基本資料傳給 Data Layer
        const usersToUpdate = [];
        selectedUsernames.forEach(username => {
            const st = userByUsernameMap.get(username);
            if (st && st.id) {
                usersToUpdate.push(st);
            }
        });

        if (usersToUpdate.length === 0) throw new Error("找不到任何可更新的學生。");
        
        // 呼叫 Data Layer API 處理 Batch 寫入
        const newSubmissionRecords = await dbBatchAddBonusPoints(usersToUpdate, pts, reason, timeStr, academicYear);

        // 更新前端快取
        if (!Array.isArray(studentSubmissionsCache)) {
            studentSubmissionsCache = [];
        }

        newSubmissionRecords.forEach(record => {
            const st = userByUsernameMap.get(record.username);
            if (st) {
                st.totalPoints = Math.max(0, (st.totalPoints || 0) + record.score);
                st.currentPoints = Math.max(0, (st.currentPoints || 0) + record.score);
            }
            studentSubmissionsCache.unshift(record);
        });
        submissionsCache = studentSubmissionsCache;

        alert(`✅ 寫入成功！已為 ${selectedUsernames.length} 位同學增加 ${pts} 點積分！`);
        toggleSelectAllStudents(false);
        if (typeof renderRosterPreview === 'function') renderRosterPreview();

    } catch (error) {
        console.error("自選加分時發生錯誤：", error);
        alert(`❌ 操作失敗：${error.message}`);
    } finally {
        button.disabled = false;
        button.innerHTML = '✔️ 確認加分';
    }
}

/* ========================================================
   [Tab 5: 名冊管理] (Student Management)
======================================================== */
function downloadImportTemplate() {
    let csvContent = "\uFEFF帳號,姓名,班別,班號,密碼\nma_jw,馬俊威,1A,20,123456\nlee_ss,李思思,1A,21,123456\nchan_tm,陳大文,1B,01,123456\n";
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "學生批量匯入範本.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}

function toggleAllRosterCheckboxes(checked) {
    document.querySelectorAll('.roster-select-chk').forEach(c => c.checked = checked);
}

function renderRosterPreview() {
    const tbody = document.getElementById('roster-preview-tbody');
    if (!tbody) return;
    
    const filterRaw = document.getElementById('roster-class-filter').value;
    const filter = filterRaw ? filterRaw.toUpperCase().trim() : 'ALL';
    
    const searchInput = document.getElementById('roster-search-input');
    const search = searchInput ? searchInput.value.toLowerCase().trim() : '';
    
    const myRole = currentUser.role;

let list = (allUsersCache || []).filter(st => { 
        const stClass = String(st.class || '').toUpperCase().trim();
        const matchesC = (filter === 'ALL' || stClass === filter);
        const matchesS = (!search || String(st.name || '').toLowerCase().includes(search) || String(st.username || '').toLowerCase().includes(search));
        return matchesC && matchesS;
    });

    if (String(myRole || '').toUpperCase() !== 'ADMIN') {
        list = list.filter(st => {
            const checkClass = String(st.class || '').toUpperCase().trim();
            return checkClass !== 'TEACHER' && checkClass !== 'ADMIN';
        });
    }

    list.sort((a,b) => {
        const classA = String(a.class || '').toUpperCase().trim();
        const classB = String(b.class || '').toUpperCase().trim();

        if (classA !== classB) {
            return classA.localeCompare(classB);
        }

        const seatA = parseInt(a.seat, 10) || 0;
        const seatB = parseInt(b.seat, 10) || 0;
        return seatA - seatB;
    });

    let html = '';
    if (list.length === 0) {
        html = `<tr><td colspan="7" style="text-align:center; color:#64748b; padding:20px;">無符合條件的名單。</td></tr>`;
    } else {
        html = list.map(st => {
            const safeUserHtml = escapeStudentUiHtml(st.username);
            const safeUserJs = escapeStudentUiJsStr(st.username);
            const safeName = escapeStudentUiHtml(st.name);
            const safeClass = escapeStudentUiHtml(st.class);
            const safeSeat = st.seat ? `(${escapeStudentUiHtml(st.seat)}號)` : '';
            const isLocked = Boolean(st.isLocked);
            const isNotAdmin = st.username !== 'admin';

            return `<tr>
                <td style="text-align:center;"><input type="checkbox" class="roster-select-chk" value="${safeUserHtml}"></td>
                <td><code>${safeUserHtml}</code></td>
                <td>${safeName}</td>
                <td><strong>${safeClass}</strong> ${safeSeat}</td>
                <td>${isLocked ? '<span class="status-tag tag-locked">鎖定</span>' : '<span class="status-tag tag-published">正常</span>'}</td>
                <td>${Number(st.totalPoints) || 0} / ${Number(st.currentPoints) || 0}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-secondary" onclick="editStudent('${safeUserJs}')">✏️ 編輯</button>
                    ${isNotAdmin ? `<button type="button" class="btn btn-sm ${isLocked ? 'btn-success' : 'btn-warning'}" onclick="toggleSingleStudentLock('${safeUserJs}', ${!isLocked})">${isLocked ? '🔓 解鎖' : '🔒 鎖定'}</button>` : ''}
                    ${isNotAdmin ? `<button type="button" class="btn btn-sm" style="background:#ef4444; color:white;" onclick="deleteStudent('${safeUserJs}')">🗑️ 刪除</button>` : ''}
                </td>
            </tr>`;
        }).join('');
    }
    tbody.innerHTML = html;
    const countEl = document.getElementById('roster-total-count');
    if(countEl) countEl.innerText = list.length;
}

function editStudent(username) {
    const st = allUsersCache.find(r => r.username === username);
    if (!st) return;

    editingUsername = username;
    document.getElementById('student-form-title').innerText = `✏️ 編輯：${st.name}`;
    
    const usernameInput = document.getElementById('add-username');
    usernameInput.value = st.username;
    usernameInput.readOnly = true; 

    document.getElementById('add-fullname').value = st.name;
    document.getElementById('add-class').value = st.class;
    document.getElementById('add-seat').value = st.seat;

    document.getElementById('add-password').value = '********'; 
    document.getElementById('save-student-btn').innerText = '儲存修訂';
    document.getElementById('cancel-edit-btn').style.display = 'block';
}

function resetStudentForm() {
    editingUsername = null;
    document.getElementById('student-form-title').innerText = '➕ 新增 / 編輯學生';
    
    const usernameInput = document.getElementById('add-username');
    usernameInput.readOnly = false;

    document.getElementById('cancel-edit-btn').style.display = 'none';
    document.getElementById('save-student-btn').innerText = '儲存學生資料';
    document.querySelector('#teacher-manage-students form').reset();
    document.getElementById('add-password').value = '123456';
}

async function handleSaveStudent(e) {
    e.preventDefault();
    const button = e.target.querySelector('button[type="submit"]') || e.target;
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 正在寫入資料庫...';

    try {
        const username = document.getElementById('add-username').value.trim().toLowerCase();
        const name = document.getElementById('add-fullname').value.trim();
        const className = document.getElementById('add-class').value.trim();
        const seat = document.getElementById('add-seat').value.trim();
        const password = document.getElementById('add-password').value.trim();

        if (!username || !name || !className || !seat || !password) {
            throw new Error("請填寫所有學生資料欄位！");
        }

        const isSuperAdmin = String((currentUser && currentUser.role) || '').toLowerCase() === 'admin';
        if (!isSuperAdmin && (className.toUpperCase() === 'TEACHER' || className.toUpperCase() === 'ADMIN')) {
            throw new Error('權限不足：只有超級管理員可以新增或修改教師帳號！');
        }

        // 嚴格禁止修改既有學生的 username 主鍵，避免產生孤兒作答紀錄
        if (editingUsername && editingUsername !== username) {
            alert('⚠️ 禁止修改既有學生的帳號 (Username)，以免產生孤兒作答紀錄！');
            return;
        }

        const studentData = { username, name, class: className, seat };
        if (password !== '********' && password !== '') {
            studentData.password = password;
        }

        const result = await dbSaveStudent(username, studentData, editingUsername);

        // 寫入記憶體快取前，一律剔除明文 password（含 result.data 與 studentData）
        const { password: _omittedPwd, ...publicStudentData } = studentData;
        const { password: _omittedResPwd, ...safeResultData } = (result.data || {});

        if (result.action === 'recreated') {
            allUsersCache = allUsersCache.filter(r => r.username !== editingUsername && r.username !== username);
            allUsersCache.push({ id: username, ...safeResultData });
            alert(`✅ 成功修訂學生 [${username}] 的資料！`);
        } else if (result.action === 'updated') {
            const st = allUsersCache.find(r => r.username === username);
            if (st) Object.assign(st, publicStudentData);
            alert(`✅ 成功修訂學生 [${username}] 的資料！`);
        } else if (result.action === 'updated_existing') {
            const exist = allUsersCache.find(r => r.username === username);
            if (exist) Object.assign(exist, publicStudentData);
            alert(`✅ 已更新現有學生 [${username}] 的資料，歷史積分完整保留！`);
        } else if (result.action === 'created') {
            const existingIdx = allUsersCache.findIndex(r => r.username === username);
            if (existingIdx !== -1) {
                Object.assign(allUsersCache[existingIdx], { id: username, ...safeResultData });
            } else {
                allUsersCache.push({ id: username, ...safeResultData });
            }
            alert(`🎉 成功新增學生 [${username}] 並已同步到雲端！`);
        }

        resetStudentForm();
        updateRosterClassFilters();
        renderRosterPreview();
        populateTeacherStudentPickers();
        renderStudentCheckboxList();

    } catch (error) {
        console.error("儲存學生時發生錯誤:", error);
        alert(`❌ 操作失敗：${error.message}`);
    } finally {
        button.disabled = false;
        button.innerText = '儲存學生資料';
    }
}

async function deleteStudent(username) {
    const st = allUsersCache.find(r => r.username === username);
    if (!st) return;

    if (!confirm(`⚠️【刪除學生確認】\n\n您確定要永久刪除學生 [${st.name} (${st.username})] 嗎？\n此操作無法撤回，且會從雲端資料庫中永久刪除！`)) {
        return;
    }

    try {
        await dbDeleteStudent(username);

        allUsersCache = allUsersCache.filter(r => r.username !== username);
        if (editingUsername === username) resetStudentForm();

        renderRosterPreview();
        populateTeacherStudentPickers();
        renderStudentCheckboxList();
        renderMultiClassAnalytics();
        updateRosterClassFilters();

        alert(`✅ 學生 [${st.name} (${username})] 已成功從雲端及名冊中永久刪除！`);
    } catch (error) {
        console.error("刪除學生時發生錯誤:", error);
        alert(`❌ 刪除失敗，請檢查網路連線：${error.message}`);
    }
}

async function batchDeleteStudents() {
    const checks = document.querySelectorAll('.roster-select-chk:checked');
    if (checks.length === 0) {
        alert('請至少勾選一位欲刪除的學生！');
        return;
    }

    const count = checks.length;
    if (!confirm(`⚠️【批量刪除確認】\n\n確定要永久刪除所選的 ${count} 位學生嗎？\n此動作將一併從雲端資料庫中移除，無法恢復！`)) {
        return;
    }

    try {
        const usernamesToDelete = Array.from(checks).map(c => c.value);

        await dbBatchDeleteStudents(usernamesToDelete);

        allUsersCache = allUsersCache.filter(st => !usernamesToDelete.includes(st.username));

        document.getElementById('roster-chk-all').checked = false;
        renderRosterPreview();
        populateTeacherStudentPickers();
        renderStudentCheckboxList();
        renderMultiClassAnalytics();
        updateRosterClassFilters();

        alert(`✅ 批量處理完成！已成功從雲端刪除 ${count} 位學生。`);
    } catch (error) {
        console.error("批量刪除學生時發生錯誤:", error);
        alert(`❌ 批量刪除失敗：${error.message}`);
    }
}

async function toggleSingleStudentLock(username, lockState) {
    const st = allUsersCache.find(r => r.username === username);
    if (!st) return;

    try {
        await dbToggleStudentLock(username, lockState);

        st.isLocked = lockState;
        renderRosterPreview();
        renderMultiClassAnalytics();

        alert(`已成功將學生 [${st.name} (${st.username})] 設為：${lockState ? '🔒 鎖定 (禁止登入使用平台)' : '🔓 解鎖 (恢復正常使用)'}`);
    } catch (error) {
        console.error("更新鎖定狀態時發生錯誤:", error);
        alert(`❌ 設定失敗：${error.message}`);
    }
}

async function batchSetStudentLock(lockState) {
    const checks = document.querySelectorAll('.roster-select-chk:checked');
    if (checks.length === 0) {
        alert('請至少勾選一位學生！');
        return;
    }

    const count = checks.length;
    const actionText = lockState ? '鎖定' : '解鎖';
    
    if (!confirm(`確定要批量【${actionText}】所選的 ${count} 位學生嗎？`)) {
        return;
    }

    try {
        const usernamesToUpdate = Array.from(checks).map(c => c.value);

        await dbBatchSetStudentLock(usernamesToUpdate, lockState);

        usernamesToUpdate.forEach(username => {
            const st = allUsersCache.find(r => r.username === username);
            if (st) st.isLocked = lockState;
        });

        document.getElementById('roster-chk-all').checked = false; 
        renderRosterPreview();
        renderMultiClassAnalytics();

        alert(`✅ 批量處理完成！已成功${actionText} ${count} 位學生。`);
    } catch (error) {
        console.error(`批量${actionText}學生時發生錯誤:`, error);
        alert(`❌ 批量${actionText}失敗：${error.message}`);
    }
}

async function handleBatchImportStudents(e) {
    const evt = e || (typeof event !== 'undefined' ? event : null);
    const button = (evt && evt.target) ? evt.target.closest('button') : null;
    if (button) {
        button.disabled = true;
        button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 正在批量寫入...';
    }
    
    try {
        const input = document.getElementById('batch-student-input').value.trim();
        if (!input) throw new Error('請貼上學生資料！');
        
        const isSuperAdmin = String((currentUser && currentUser.role) || '').toLowerCase() === 'admin';
        const existingUserMap = new Map((allUsersCache || []).map(u => [u.username, u]));
        const lines = input.split('\n');
        let successCount = 0;
        let errorLines = [];
        const studentsPayload = []; 

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (!line.trim()) continue;
            
            const parts = line.split(',');
            if (parts.length < 5) {
                errorLines.push(i + 1);
                continue;
            }
            
            const [username, name, className, seat, password] = parts.map(p => p.trim());
            if (!username || !name || !className || !seat || !password) {
                errorLines.push(i + 1);
                continue;
            }
            if (!isSuperAdmin && (className.toUpperCase() === 'TEACHER' || className.toUpperCase() === 'ADMIN')) {
                errorLines.push(`${i + 1}(無權限匯入教師/管理員)`);
                continue;
            }

            const lowerUsername = username.toLowerCase();
            const studentData = { username: lowerUsername, name, class: className, seat, password };
            const isExisting = existingUserMap.has(lowerUsername);
            
            studentsPayload.push({ username: lowerUsername, data: studentData, isExisting });
            successCount++;
        }
        
if (studentsPayload.length > 0) {
            const results = await dbBatchSaveStudents(studentsPayload);
            const latestUserMap = new Map((allUsersCache || []).map(u => [u.username, u]));

            results.forEach(res => {
                const existingUser = latestUserMap.get(res.username);
                if (existingUser) {
                    Object.assign(existingUser, res.data);
                } else {
                    const newUserObj = { id: res.username, ...res.data };
                    allUsersCache.push(newUserObj);
                    latestUserMap.set(res.username, newUserObj);
                }
            });
        }

        if (errorLines.length > 0) {
            alert(`處理完成！成功向資料庫導入/更新 ${successCount} 位學生。略過格式錯誤的行數：${errorLines.join(', ')}`);
        } else {
            alert(`🎉 處理完成！成功向資料庫導入/更新 ${successCount} 位學生。`);
        }

        updateRosterClassFilters();
        renderRosterPreview();
        populateTeacherStudentPickers();
        renderStudentCheckboxList();
        document.getElementById('batch-student-input').value = '';

    } catch (error) {
        console.error("批量導入學生時發生錯誤:", error);
        alert(`❌ 操作失敗：${error.message}`);
    } finally {
        if (button) {
            button.disabled = false;
            button.innerText = '🚀 文字批量導入';
        }
    }
}

function handleExcelImport(event) {
    const file = event.target.files[0];
    if (!file) return;
    const inputElement = event.target;
    inputElement.disabled = true;

    const reader = new FileReader();

    reader.onload = async function(e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            const json = XLSX.utils.sheet_to_json(worksheet);
            
            let successCount = 0;
            let errorLog = [];
            const studentsPayload = []; 

            json.forEach((row, index) => {
                const rowNum = index + 2;
                
                const username = row['帳號'] || row['Username'] || row['username'] || row['帳戶'];
                const name = row['姓名'] || row['Name'] || row['name'] || row['學生姓名'];
                const className = row['班別'] || row['Class'] || row['class'] || row['班級'];
                const seat = row['座號'] || row['班號'] || row['Seat'] || row['seat'];
                const password = row['密碼'] || row['Password'] || row['password'];

                const missingFields = [];
                if (!username) missingFields.push('帳號');
                if (!name) missingFields.push('姓名');
                if (!className) missingFields.push('班別');
                if (!seat) missingFields.push('座號');
                if (!password) missingFields.push('密碼');

                if (missingFields.length === 5) return;
                if (missingFields.length > 0) {
                    const displayName = name || username || '未知名稱';
                    errorLog.push(`第 ${rowNum} 列 [${displayName}] 缺少：${missingFields.join(', ')}`);
                    return;
                }

                const isSuperAdmin = String((currentUser && currentUser.role) || '').toLowerCase() === 'admin';
                const cleanClassName = String(className).trim();
                if (!isSuperAdmin && (cleanClassName.toUpperCase() === 'TEACHER' || cleanClassName.toUpperCase() === 'ADMIN')) {
                    errorLog.push(`第 ${rowNum} 列 [${String(name).trim()}] 權限不足（僅管理員可匯入教師帳號）`);
                    return;
                }

                const lowerUsername = String(username).trim().toLowerCase();
                const studentData = {
                    username: lowerUsername,
                    name: String(name).trim(),
                    class: cleanClassName,
                    seat: String(seat).trim(),
                    password: String(password).trim()
                };
                
                const isExisting = !!allUsersCache.find(r => r.username === lowerUsername);
                studentsPayload.push({ username: lowerUsername, data: studentData, isExisting });
                successCount++;
            });

if (studentsPayload.length > 0) {
                const results = await dbBatchSaveStudents(studentsPayload);

                results.forEach(res => {
                    const index = allUsersCache.findIndex(u => u.username === res.username);
                    if (index !== -1) {
                        Object.assign(allUsersCache[index], res.data);
                    } else {
                        allUsersCache.push({ id: res.username, ...res.data });
                    }
                });
            }

            let finalMessage = `📊 Excel 匯入成功！\n\n✅ 已向資料庫寫入/更新：${successCount} 位學生。`;
            if (errorLog.length > 0) {
                finalMessage += `\n\n❌ 發現 ${errorLog.length} 筆異常資料未匯入：\n`;
                finalMessage += (errorLog.length > 10 ? errorLog.slice(0, 10).join('\n') + `\n... (及其他 ${errorLog.length - 10} 筆錯誤)` : errorLog.join('\n'));
                finalMessage += `\n\n請修正 Excel 檔案後再次重新匯入。`;
            }
            alert(finalMessage);
            
            if (typeof updateRosterClassFilters === 'function') updateRosterClassFilters();
            renderRosterPreview();
            if (typeof populateTeacherStudentPickers === 'function') populateTeacherStudentPickers();
            if (typeof renderStudentCheckboxList === 'function') renderStudentCheckboxList();

        } catch (err) {
            alert('讀取或寫入 Excel 資料時發生嚴重錯誤，請檢查檔案格式或聯繫技術支援。');
            console.error("Excel Import Error:", err);
        } finally {
            inputElement.value = '';
            inputElement.disabled = false;
        }
    };

    reader.readAsArrayBuffer(file);
}

/* ========================================================
   [隱藏模組: 紙本錄入] (Paper Grading)
======================================================== */
let paperUploadDataCache = []; 

function handlePaperCSVUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const text = e.target.result;
        const lines = text.split('\n').map(l => l.trim()).filter(l => l);
        
const artMap = getArticleCodeMap();
        paperUploadDataCache = [];
        const rowsHtml = [];
        let hasError = false;
        const seenInCsvSet = new Set();

        const getMs = (str) => (typeof parseTimestampMs === 'function')
            ? parseTimestampMs(str)
            : (new Date(String(str || '').replace(/\//g, '-').replace(' ', 'T')).getTime() || 0);

        const studentByCodeMap = new Map();
        (allUsersCache || []).forEach(st => {
            const cCode = getClassCode(st.class);
            const sNum = parseInt(st.seat, 10);
            if (cCode && !isNaN(sNum)) {
                studentByCodeMap.set(`${cCode}_${sNum}`, st);
            }
        });

        const activeSubsByUserArtMap = new Map();
        (studentSubmissionsCache || []).forEach(sub => {
            if (sub.isActive === false || sub.diff === 'manual_bonus' || !sub.username || !sub.articleKey) return;
            const compositeKey = `${sub.username}__${sub.articleKey}`;
            if (!activeSubsByUserArtMap.has(compositeKey)) {
                activeSubsByUserArtMap.set(compositeKey, []);
            }
            activeSubsByUserArtMap.get(compositeKey).push(sub);
        });
        activeSubsByUserArtMap.forEach(list => {
            list.sort((a, b) => getMs(b.submittedAt) - getMs(a.submittedAt));
        });

        for (let i = 2; i < lines.length; i++) {
            const line = lines[i];
            if (line.startsWith('---') || line.startsWith('【')) break; 
            if (line === ',,') continue; 

            const cols = line.split(',');
            if (cols.length < 3) continue;

            const stCode = cols[0].trim();
            const artCode = cols[1].trim();
            const ansCode = cols[2].trim();
            
            if (!stCode && !artCode && !ansCode) continue;

            let status = '✅ 正常';
            let statusColor = '#16a34a';
            let errMsg = '';
            let existingSubToReplace = null;
            
            let targetStudent = null;
            if (stCode.length >= 3) {
                const classPrefix = stCode.substring(0, 2); 
                const seatSuffix = parseInt(stCode.substring(2), 10); 
                if (!isNaN(seatSuffix)) {
                    targetStudent = studentByCodeMap.get(`${classPrefix}_${seatSuffix}`) || null;
                }
            }
            if (!targetStudent) { errMsg += '找不到該學生; '; }

            const targetArt = artMap[artCode];
            if (!targetArt) { errMsg += '文章代碼錯誤; '; }

            if (targetStudent && targetArt) {
                const compositeKey = `${targetStudent.username}__${targetArt.key}`;
                if (seenInCsvSet.has(compositeKey)) {
                    errMsg += '同一檔案內重複錄入該生此篇章; ';
                } else {
                    seenInCsvSet.add(compositeKey);
                }

                const existingSubs = activeSubsByUserArtMap.get(compositeKey) || [];
                const artData = articlesCache[targetArt.key];
                
                if (existingSubs.length >= 2) {
                    errMsg += '該生已達作答上限(含重做已達2次); ';
                } else if (existingSubs.length === 1) {
                    const lastSubMs = getMs(existingSubs[0].submittedAt);
                    const articleModMs = getMs(artData.lastModified);
                    if (!artData.allowRetake) {
                        errMsg += '該生已作答過，且目前未開放重做; ';
                    } else if (lastSubMs >= articleModMs) {
                        errMsg += '該生已完成重做，無法再次匯入; ';
                    } else {
                        existingSubToReplace = existingSubs[0];
                    }
                }
            }

            let diff = '';
            if (ansCode.length === 3) diff = 'low';
            else if (ansCode.length === 4) diff = 'medium';
            else if (ansCode.length === 5) diff = 'high';
            else { errMsg += '答案長度錯誤(必須是3,4或5碼); '; }

            let score = 0;
            let optionsPicked = [];
            let ansDisplay = '';

            if (targetArt && diff && !errMsg) {
                const articleData = articlesCache[targetArt.key];
                const quizzes = (articleData.quizzes && articleData.quizzes[diff]) ? articleData.quizzes[diff] : [];
                
                if (quizzes.length !== ansCode.length) {
                    errMsg += `該文章沒有${diff === 'low'?'初':(diff==='medium'?'進':'高')}階題目; `;
                } else {
                    for (let q = 0; q < ansCode.length; q++) {
                        const ansChar = ansCode[q];
                        let pickedIndex = null;
                        
                        if (ansChar === '1') { pickedIndex = 0; ansDisplay += 'A '; }
                        else if (ansChar === '2') { pickedIndex = 1; ansDisplay += 'B '; }
                        else if (ansChar === '3') { pickedIndex = 2; ansDisplay += 'C '; }
                        else if (ansChar === '4') { pickedIndex = 3; ansDisplay += 'D '; }
                        else if (ansChar === '0') { pickedIndex = null; ansDisplay += '- '; }
                        else { errMsg += '答案包含無效數字; '; break; }

                        optionsPicked.push(pickedIndex);
                        if (pickedIndex !== null && pickedIndex === quizzes[q].correct) {
                            score += 10;
                        }
                    }
                }
            }

            if (!errMsg && existingSubToReplace) {
                const oldScore = Number(existingSubToReplace.score) || 0;
                if ((Number(targetStudent.currentPoints) || 0) + (score - oldScore) < 0) {
                    errMsg += `可用積分不足抵扣重做舊分(${oldScore}分); `;
                }
            }

            if (errMsg) {
                status = '❌ 錯誤';
                statusColor = '#dc2626';
                hasError = true;
            } else {
                if (existingSubToReplace) {
                    status = '🔄 重做覆蓋';
                    statusColor = '#d97706';
                }
                paperUploadDataCache.push({
                    student: targetStudent,
                    articleKey: targetArt.key,
                    diff: diff,
                    optionsPicked: optionsPicked,
                    score: score,
                    existingSubmission: existingSubToReplace
                });
            }

            const studentHtml = targetStudent
                ? `<strong>${escapeStudentUiHtml(targetStudent.class)}</strong> ${escapeStudentUiHtml(targetStudent.name)}`
                : '未知學生';
            const artTitleHtml = targetArt ? escapeStudentUiHtml(targetArt.title) : '未知';
            const oldScoreHint = existingSubToReplace
                ? `<br><small style="color:#d97706;">(扣抵舊分 -${Number(existingSubToReplace.score) || 0})</small>`
                : '';

            rowsHtml.push(`<tr>
                <td style="color: ${statusColor}; font-weight: bold;">${status}<br><small>${escapeStudentUiHtml(errMsg)}</small></td>
                <td>${studentHtml} <small style="color:#64748b;">(${escapeStudentUiHtml(stCode)})</small></td>
                <td>${artTitleHtml} <small>(${escapeStudentUiHtml(artCode)})</small></td>
                <td>${diff === 'low' ? '初階' : (diff === 'medium' ? '進階' : (diff === 'high' ? '高階' : '未知'))}</td>
                <td>${escapeStudentUiHtml(ansDisplay || ansCode)}</td>
                <td><strong style="color: #2563eb;">+${score} 分</strong>${oldScoreHint}</td>
            </tr>`);
        }

        document.getElementById('paper-preview-tbody').innerHTML = rowsHtml.join('') || '<tr><td colspan="6" style="text-align:center;">無有效資料</td></tr>';
        document.getElementById('paper-preview-section').style.display = 'block';
        
        const confirmBtn = document.getElementById('paper-confirm-btn');
        if (hasError || paperUploadDataCache.length === 0) {
            document.getElementById('paper-preview-title').innerHTML = '⚠️ 預覽資料有誤，請修正 CSV 後重新上傳';
            document.getElementById('paper-preview-title').style.color = '#dc2626';
            confirmBtn.style.display = 'none';
        } else {
            document.getElementById('paper-preview-title').innerHTML = `✅ 檢查通過！共 ${paperUploadDataCache.length} 筆資料準備寫入`;
            document.getElementById('paper-preview-title').style.color = '#16a34a';
            confirmBtn.style.display = 'inline-block';
        }
    };
    reader.readAsText(file, 'UTF-8');
    event.target.value = ''; 
}

let isPaperSubmitting = false;

async function confirmPaperUpload() {
    if (isPaperSubmitting || paperUploadDataCache.length === 0) return;
    if (!confirm(`確定要為這 ${paperUploadDataCache.length} 筆紙本紀錄發放積分嗎？\n系統會自動寫入作答紀錄與 PIRLS 維度。`)) return;
    
    isPaperSubmitting = true;
    document.body.style.cursor = 'wait';
    const btn = document.getElementById('paper-confirm-btn');
    if (btn) {
        btn.disabled = true;
        btn.innerText = '寫入中...';
    }
    
    try {
        const formattedTime = (typeof getFormattedCurrentDate === 'function') 
            ? getFormattedCurrentDate() 
            : new Date().toLocaleString('sv-SE').replace('T', ' '); 
        const academicYear = (typeof getCurrentAcademicYear === 'function')
            ? getCurrentAcademicYear()
            : '2023-2024';
        
const recordsPayload = [];

        paperUploadDataCache.forEach(data => {
            const st = data.student;
            const isRetake = Boolean(data.existingSubmission);
            const subData = {
                username: st.username,
                name: st.name || '',      
                class: st.class || '',
                seat: st.seat || '',
                academicYear: academicYear,
                articleKey: data.articleKey,
                diff: data.diff,
                score: data.score,
                optionsPicked: data.optionsPicked,
                submittedAt: formattedTime,
                source: 'paper',
                isActive: true,
                isFirstAttempt: !isRetake,
                isPerfect: (data.score === (data.optionsPicked.length * 10)) 
            };

            const payloadItem = {
                submissionData: subData,
                username: st.username,
                scoreToAdd: data.score
            };
            if (isRetake && data.existingSubmission.id) {
                payloadItem.oldSubmissionId = data.existingSubmission.id;
                payloadItem.oldScoreToDeduct = Number(data.existingSubmission.score) || 0;
                payloadItem.isRetake = true;
            }
            recordsPayload.push(payloadItem);
        });

        const generatedIds = await dbBatchSavePaperRecords(recordsPayload);

        // 同步更新本地快取（重做時同步扣抵舊分並將舊紀錄標記為 isActive = false，杜絕雙重給分）
        if (!Array.isArray(studentSubmissionsCache)) {
            studentSubmissionsCache = [];
        }
        const userByUsernameMap = new Map((allUsersCache || []).map(u => [u.username, u]));
        const subByIdMap = new Map(studentSubmissionsCache.map(s => [s.id, s]));

        recordsPayload.forEach((record, idx) => {
            const oldScore = Number(record.oldScoreToDeduct) || 0;
            const delta = (Number(record.scoreToAdd) || 0) - oldScore;
            const stCache = userByUsernameMap.get(record.username);
            if (stCache) {
                stCache.totalPoints = Math.max(0, (stCache.totalPoints || 0) + delta);
                stCache.currentPoints = Math.max(0, (stCache.currentPoints || 0) + delta);
            }
            if (record.oldSubmissionId) {
                const oldSub = subByIdMap.get(record.oldSubmissionId);
                if (oldSub) oldSub.isActive = false;
            }
            const newId = generatedIds[idx] || `paper_${Date.now()}_${idx}`;
            const newSubObj = { id: newId, ...record.submissionData };
            studentSubmissionsCache.unshift(newSubObj);
            subByIdMap.set(newId, newSubObj);
        });
        submissionsCache = studentSubmissionsCache;

        if (typeof renderRosterPreview === 'function') renderRosterPreview();
        
        alert(`🎉 成功寫入 ${paperUploadDataCache.length} 筆紀錄並發放積分！`);
        document.getElementById('paper-preview-section').style.display = 'none';
        paperUploadDataCache = [];

    } catch (error) {
        console.error('寫入紙本紀錄失敗:', error);
        alert(`❌ 寫入失敗: ${error.message}`);
    } finally {
        document.body.style.cursor = 'default';
        isPaperSubmitting = false;
        if (btn) {
            btn.disabled = false;
            btn.innerText = '✔️ 3. 確認無誤並寫入資料庫';
        }
    }
}

async function submitSinglePaper(e) {
    if (isPaperSubmitting) return;

    const stCode = document.getElementById('single-paper-stcode').value.trim();
    const artCode = document.getElementById('single-paper-artcode').value.trim();
    const ansCode = document.getElementById('single-paper-ans').value.trim();
    
    if (!stCode || !artCode || !ansCode) {
        alert("⚠️ 請完整填寫「學生代碼」、「文章代碼」及「學生答案」！");
        return;
    }
    
    const evt = e || (typeof event !== 'undefined' ? event : null);
    const btn = (evt && evt.target) ? evt.target.closest('button') : null;
    isPaperSubmitting = true;
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 批改中...';
    }
    
    try {
        const artMap = getArticleCodeMap(); 
        
        let targetStudent = null;
        if (stCode.length >= 3) {
            const classPrefix = stCode.substring(0, 2); 
            const seatSuffix = parseInt(stCode.substring(2), 10);
            targetStudent = allUsersCache.find(st => getClassCode(st.class) === classPrefix && parseInt(st.seat, 10) === seatSuffix);
        }
        if (!targetStudent) throw new Error("找不到該學生代碼，請確認班別座號。");
        
        const targetArt = artMap[artCode];
        if (!targetArt) throw new Error("文章代碼錯誤，請查閱代碼對照表。");
        
        const getMs = (str) => (typeof parseTimestampMs === 'function')
            ? parseTimestampMs(str)
            : (new Date(String(str || '').replace(/\//g, '-').replace(' ', 'T')).getTime() || 0);

        const existingSubs = (studentSubmissionsCache || [])
            .filter(sub =>
                sub.username === targetStudent.username &&
                sub.articleKey === targetArt.key &&
                sub.isActive !== false &&
                sub.diff !== 'manual_bonus'
            )
            .sort((a, b) => getMs(b.submittedAt) - getMs(a.submittedAt));
        const artData = articlesCache[targetArt.key];
        let existingSubToReplace = null;
        
        if (existingSubs.length >= 2) {
            throw new Error("該生已達作答上限 (含重做已達2次)！");
        } else if (existingSubs.length === 1) {
            const lastSubMs = getMs(existingSubs[0].submittedAt);
            const articleModMs = getMs(artData.lastModified);
            if (!artData.allowRetake) {
                throw new Error("該生已作答過此篇，且目前未開放重做。");
            } else if (lastSubMs >= articleModMs) {
                throw new Error("該生已完成重做，無法再次錄入。");
            } else {
                existingSubToReplace = existingSubs[0];
            }
        }
        
        let diff = '';
        if (ansCode.length === 3) diff = 'low';
        else if (ansCode.length === 4) diff = 'medium';
        else if (ansCode.length === 5) diff = 'high';
        else throw new Error("答案長度錯誤 (必須是3, 4或5碼)！");
        
        let score = 0;
        let optionsPicked = [];
        const quizzes = (artData.quizzes && artData.quizzes[diff]) ? artData.quizzes[diff] : [];
        
        if (quizzes.length !== ansCode.length) {
            throw new Error(`該文章沒有相對應的 ${diff === 'low'?'初':(diff==='medium'?'進':'高')}階題目！`);
        }
        
        for (let q = 0; q < ansCode.length; q++) {
            const ansChar = ansCode[q];
            let pickedIndex = null;
            if (ansChar === '1') pickedIndex = 0;
            else if (ansChar === '2') pickedIndex = 1;
            else if (ansChar === '3') pickedIndex = 2;
            else if (ansChar === '4') pickedIndex = 3;
            else if (ansChar === '0') pickedIndex = null;
            else throw new Error("答案包含無效數字 (只能填寫 0~4)！");
            optionsPicked.push(pickedIndex);
            if (pickedIndex !== null && pickedIndex === quizzes[q].correct) {
                score += 10;
            }
        }
        
        const formattedTime = (typeof getFormattedCurrentDate === 'function') 
            ? getFormattedCurrentDate() 
            : new Date().toLocaleString('sv-SE').replace('T', ' '); 
        const academicYear = (typeof getCurrentAcademicYear === 'function')
            ? getCurrentAcademicYear()
            : '2023-2024';
            
        const isRetake = Boolean(existingSubToReplace);
        const subData = {
            username: targetStudent.username,
            name: targetStudent.name || '',
            class: targetStudent.class || '',
            seat: targetStudent.seat || '',
            academicYear: academicYear,
            articleKey: targetArt.key,
            diff: diff,
            score: score,
            optionsPicked: optionsPicked,
            submittedAt: formattedTime,
            source: 'paper',
            isActive: true,
            isFirstAttempt: !isRetake,
            isPerfect: (score === (optionsPicked.length * 10))
        };

        const payloadItem = {
            submissionData: subData,
            username: targetStudent.username,
            scoreToAdd: score
        };
        if (isRetake && existingSubToReplace.id) {
            payloadItem.oldSubmissionId = existingSubToReplace.id;
            payloadItem.oldScoreToDeduct = Number(existingSubToReplace.score) || 0;
            payloadItem.isRetake = true;
        }

        const generatedIds = await dbBatchSavePaperRecords([payloadItem]);
        
        const oldScore = isRetake ? (Number(existingSubToReplace.score) || 0) : 0;
        const delta = score - oldScore;
        const stCache = allUsersCache.find(u => u.username === targetStudent.username);
        if (stCache) {
            stCache.totalPoints = Math.max(0, (stCache.totalPoints || 0) + delta);
            stCache.currentPoints = Math.max(0, (stCache.currentPoints || 0) + delta);
        }

        if (isRetake && existingSubToReplace) {
            existingSubToReplace.isActive = false;
        }
        
        if (generatedIds.length > 0) {
            studentSubmissionsCache.unshift({ id: generatedIds[0], ...subData });
            submissionsCache = studentSubmissionsCache;
        }

        if (typeof renderRosterPreview === 'function') renderRosterPreview();

        const retakeSummary = isRetake
            ? `\n重做模式：已扣回舊分 -${oldScore} 分（淨變動 ${delta >= 0 ? '+' : ''}${delta} 分）`
            : '';
        alert(`✅ 成功錄入！\n\n學生：${targetStudent.class} ${targetStudent.name}\n文章：${artData.title}\n難度：${diff}\n自動批改得分：+${score} 分！${retakeSummary}`);
        
        document.getElementById('single-paper-stcode').value = '';
        document.getElementById('single-paper-artcode').value = '';
        document.getElementById('single-paper-ans').value = '';

    } catch (error) {
        alert(`❌ 錄入失敗: ${error.message}`);
    } finally {
        isPaperSubmitting = false;
        if (btn) {
            btn.disabled = false;
            btn.innerText = "🚀 立即自動批改並寫入";
        }
    }
}


function downloadPaperTemplate() {
    let csv = "\uFEFF"; 
    csv += "--- 本檔案為系統專用上傳格式，請勿刪除此行 ---\n";
    csv += "學生代碼(班+座),文章代碼,學生答案(1=A/2=B/3=C/4=D/0=空)\n";
    csv += ",,\n"; 

    csv += "\n\n--- 以下為參考對照表 (上傳時系統會自動忽略) ---\n";
    csv += "【班級代碼對照】\n";
    csv += "1A=11, 1B=12, 1C=13, 1D=14\n";
    csv += "2A=21, 2B=22, 2C=23, 2D=24\n";
    csv += "3A=31, 3B=32, 3C=33, 3D=34\n";
    csv += "4A=41, 4B=42, 4C=43, 4D=44\n";
    csv += "5A=51, 5B=52, 5C=53, 5D=54\n";
    csv += "6A=61, 6B=62, 6C=63, 6D=64\n\n";

    csv += "【文章代碼對照】\n代碼,文章名稱\n";
    const artMap = getArticleCodeMap();
    Object.keys(artMap).forEach(code => {
        let safeTitle = String(artMap[code].title || '');
        if (/^[=+\-@\t\r]/.test(safeTitle)) safeTitle = "'" + safeTitle;
        csv += `${code},"${safeTitle.replace(/"/g, '""')}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "紙本工作紙_極速輸入模板.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}
