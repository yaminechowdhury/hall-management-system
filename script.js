const SUPABASE_URL = 'https://hdgewfuvlendrgizqqbz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_k2fY0Ppy4HkjwMF3HI8bIw_9_vc1ziW';

function getSupabaseClient() {
    if (window.supabase && typeof window.supabase.createClient === 'function') {
        return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    return null;
}

let db = getSupabaseClient();

const roomConfig = [
    { room: '101', beds: 2 }, { room: '201', beds: 2 }, { room: '202', beds: 3 },
    { room: '203', beds: 2 }, { room: '204', beds: 2 }, { room: '205', beds: 1 },
    { room: '206', beds: 2 }, { room: '207', beds: 2 }, { room: '208', beds: 1 },
    { room: '209', beds: 2 }, { room: '210', beds: 1 }, { room: '211', beds: 2 },
    { room: '212', beds: 3 }, { room: '213', beds: 3 }, { room: '301', beds: 2 },
    { room: '302', beds: 2 }, { room: '303', beds: 3 }, { room: '304', beds: 4 },
    { room: '401', beds: 2 }, { room: '402', beds: 3 }, { room: '403', beds: 2 },
    { room: '404', beds: 3 }, { room: '405', beds: 2 }, { room: '406', beds: 3 }
];

let appState = {
    students: [],
    managerPass: '1234',
    provostPass: '1234',
    currentManagers: [],
    managerStartDate: '',
    managerEndDate: '',
    managerCash: 0,
    specialMealThreshold: 20,
    specialMealRate: 120,
    bazarLogs: [],
    mealLogs: [],
    previousMonths: [],
    notices: [],
    loggedInStudent: null,
    generatedOtp: null,
    uploadedPicDataUrl: '',
    uploadedNewStudentPicDataUrl: '',
    uploadedNoticeImgDataUrl: '',
    editingNoticeId: null
};


function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function jsStr(v) {
    return "'" + String(v ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/</g, '\\x3c') + "'";
}
function todayLocal() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
}
function fmt(n) { return (Number(n) || 0).toLocaleString('en-IN'); }

let tempSelectedStudent = null;
let overallChartInstance = null;
let stChartInstance = null;

function refreshAllUI() {
    renderRooms();
    renderMealsPage();
    renderBazarPage();
    renderAnalyticsChart();
    renderNotices();
    renderPreviousMonthsPage();
    populateProvostManagerSelect();
    populateMealMoneyStudentSelect();
    updateManagerBannerUI();
    renderProvostStudentTable();
    renderManagerToggleTable();
    renderSummaryAndDue();
    renderStudentSearch();
}

document.addEventListener('DOMContentLoaded', async () => {
    initNavigation();
    initSpecialMealUI();
    initNoticeFileUpload();
    initNewStudentForm();
    refreshAllUI();

    if (!db) {
        await new Promise(resolve => setTimeout(resolve, 400));
        db = getSupabaseClient();
    }

    if (db) {
        await loadDataFromSupabase();
        refreshAllUI();
    }
});

async function loadDataFromSupabase() {
    if (!db) return;
    try {
        const { data: stData, error: stErr } = await db.from('hostel_students').select('*');
        if (stErr) console.error('Students fetch error:', stErr);
        appState.students = Array.isArray(stData)
            ? stData.map(s => ({
                id: String(s.id),
                name: s.name || '',
                dept: s.dept || '',
                room: String(s.room ?? ''),
                seat: Number(s.seat) || 0,
                district: s.district || '',
                phone: s.phone || '',
                blood: s.blood || 'N/A',
                pass: s.pass || '1234',
                pic: s.pic || '',
                mealOn: s.meal_on ?? true,
                isExternal: s.is_external ?? false,
                mealsTaken: Number(s.meals_taken) || 0,
                totalPaid: Number(s.total_paid) || 0,
                mealPaid: Number(s.meal_paid) || 0,
                note: s.note || ''
            }))
            : [];

        const { data: setArr, error: setErr } = await db.from('hostel_settings').select('*').eq('id', 1);
        if (setErr) console.error('Settings fetch error:', setErr);
        if (setArr && setArr[0]) {
            const s = setArr[0];
            appState.managerPass = s.manager_pass || '1234';
            appState.provostPass = s.provost_pass || '1234';
            appState.currentManagers = Array.isArray(s.current_managers) ? s.current_managers : [];
            appState.managerStartDate = s.manager_start_date || '';
            appState.managerEndDate = s.manager_end_date || '';
            appState.managerCash = Number(s.manager_cash) || 0;
            appState.specialMealThreshold = Number(s.special_meal_threshold) || 20;
            appState.specialMealRate = Number(s.special_meal_rate) || 120;
        }

        const { data: bData, error: bErr } = await db.from('hostel_bazar_logs').select('*').order('id', { ascending: false });
        if (bErr) console.error('Bazar fetch error:', bErr);
        appState.bazarLogs = Array.isArray(bData)
            ? bData.map(b => ({
                id: b.id,
                timestamp: b.timestamp || '',
                items: b.items || '',
                cost: Number(b.cost) || 0
            }))
            : [];

        const { data: mData, error: mErr } = await db.from('hostel_meal_logs').select('*').order('id', { ascending: false });
        if (mErr) console.error('Meals fetch error:', mErr);
        appState.mealLogs = Array.isArray(mData)
            ? mData.map(m => ({
                id: m.id,
                date: m.date,
                shift: m.shift,
                status: m.status,
                rawCount: Number(m.raw_count) || 0,
                weightedCount: Number(m.weighted_count) || 0,
                stolen: Number(m.stolen) || 0,
                menu: m.menu || '',
                note: m.note || ''
            }))
            : [];

        const { data: nData, error: nErr } = await db.from('hostel_notices').select('*').order('id', { ascending: false });
        if (nErr) console.error('Notices fetch error:', nErr);
        appState.notices = Array.isArray(nData)
            ? nData.map(n => ({
                id: n.id,
                timestamp: n.timestamp,
                text: n.text,
                img: n.img || '',
                updated: n.updated || false
            }))
            : [];

        const { data: pData, error: pErr } = await db.from('hostel_prev_months').select('*');
        if (pErr) console.error('Prev months fetch error:', pErr);
        appState.previousMonths = Array.isArray(pData)
            ? pData.map(p => ({
                month: p.month,
                manager: p.manager,
                duration: p.duration,
                totalMeals: Number(p.total_meals) || 0,
                totalBazar: Number(p.total_bazar) || 0,
                rate: Number(p.rate) || 0
            }))
            : [];
    } catch (err) {
        console.error('Unexpected Supabase connection error:', err);
    }
}

async function updateSettingsSupabase() {
    if (!db) return;
    const { error } = await db.from('hostel_settings').upsert({
        id: 1,
        manager_pass: appState.managerPass,
        provost_pass: appState.provostPass,
        current_managers: appState.currentManagers,
        manager_start_date: appState.managerStartDate,
        manager_end_date: appState.managerEndDate,
        manager_cash: appState.managerCash,
        special_meal_threshold: appState.specialMealThreshold,
        special_meal_rate: appState.specialMealRate
    });
    if (error) console.error('Settings save error:', error);
}

function initNavigation() {
    const drawer = document.getElementById('drawer');
    const overlay = document.getElementById('drawerOverlay');

    document.getElementById('menuToggleBtn').addEventListener('click', () => {
        drawer.classList.add('active');
        overlay.classList.add('active');
    });

    document.getElementById('drawerCloseBtn').addEventListener('click', closeDrawer);
    overlay.addEventListener('click', closeDrawer);

    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetPage = link.getAttribute('data-page');

            document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
            document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

            link.classList.add('active');
            document.getElementById(targetPage).classList.add('active');
            closeDrawer();

            if (targetPage === 'page-analytics') renderAnalyticsChart();
            if (targetPage === 'page-meals') renderMealsPage();
            if (targetPage === 'page-notice') renderNotices();
            if (targetPage === 'page-student-portal' && appState.loggedInStudent) loadStudentDashboard();
        });
    });
}

function closeDrawer() {
    document.getElementById('drawer').classList.remove('active');
    document.getElementById('drawerOverlay').classList.remove('active');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
}

function getShiftWeightFactor(shift) {
    return shift === 'Lunch' ? 1.2 : 0.8;
}

function getManagerFreeSharePercent() {
    const count = appState.currentManagers.length;
    if (count <= 0) return 0;
    return Number((100 / count).toFixed(2));
}

function getManagerChargedFactor() {
    const count = appState.currentManagers.length;
    if (count <= 0) return 1;
    const freeRatio = 1 / count;
    return Math.max(0, 1 - freeRatio);
}

function calculateWeightedMeals(activeStudentList, extraCount = 0, shift = 'Lunch') {
    const factor = getShiftWeightFactor(shift);
    const mgrChargedFactor = getManagerChargedFactor();
    let weighted = 0;

    activeStudentList.forEach(st => {
        const isManager = appState.currentManagers.includes(st.name);
        const personalMealUnit = isManager ? mgrChargedFactor : 1.0;
        weighted += personalMealUnit * factor;
    });

    weighted += (Number(extraCount) || 0) * factor;
    return Number(weighted.toFixed(2));
}

function initNewStudentForm() {
    const roomSel = document.getElementById('newStRoom');
    const seatSel = document.getElementById('newStSeat');
    roomSel.innerHTML = '';

    roomConfig.forEach(rc => {
        const opt = document.createElement('option');
        opt.value = rc.room;
        opt.innerText = `Room ${rc.room} (${rc.beds} seats)`;
        roomSel.appendChild(opt);
    });

    function populateSeatsForRoom() {
        const chosenRoom = roomConfig.find(r => r.room === roomSel.value);
        const totalSeats = chosenRoom ? chosenRoom.beds : 2;
        seatSel.innerHTML = '';
        for (let s = 1; s <= totalSeats; s++) {
            const opt = document.createElement('option');
            opt.value = s;
            opt.innerText = `Seat ${s}`;
            seatSel.appendChild(opt);
        }
    }

    roomSel.addEventListener('change', populateSeatsForRoom);
    populateSeatsForRoom();

    const picInp = document.getElementById('newStPicFile');
    picInp.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) {
            appState.uploadedNewStudentPicDataUrl = '';
            return;
        }
        const reader = new FileReader();
        reader.onload = function (evt) {
            appState.uploadedNewStudentPicDataUrl = evt.target.result;
        };
        reader.readAsDataURL(file);
    });
}

document.getElementById('btnAddNewStudent').addEventListener('click', async () => {
    const name = document.getElementById('newStName').value.trim();
    const id = document.getElementById('newStId').value.trim();
    const dept = document.getElementById('newStDept').value.trim();
    const room = document.getElementById('newStRoom').value;
    const seat = parseInt(document.getElementById('newStSeat').value, 10);
    const district = document.getElementById('newStDistrict').value.trim();
    const phone = document.getElementById('newStPhone').value.trim();
    const blood = document.getElementById('newStBlood').value.trim() || 'N/A';

    if (!name || !id || !dept || !district || !phone) {
        alert('Please fill in Name, Student ID, Department, Home District, and Phone Number.');
        return;
    }

    const seatOccupied = appState.students.some(s => !s.isExternal && s.room === room && s.seat === seat);
    if (seatOccupied) {
        alert(`Room ${room}, Seat ${seat} is already occupied! Please choose another seat.`);
        return;
    }

    const idDuplicate = appState.students.some(s => s.id === id);
    if (idDuplicate) {
        alert(`Student ID ${id} already exists!`);
        return;
    }

    const newStudentRecord = {
        id: id,
        name: name,
        dept: dept,
        room: room,
        seat: seat,
        district: district,
        phone: phone,
        blood: blood,
        pass: '1234',
        pic: appState.uploadedNewStudentPicDataUrl || '',
        meal_on: true,
        is_external: false,
        meals_taken: 0,
        total_paid: 0,
        meal_paid: 0,
        note: ''
    };

    if (db) {
        const { error } = await db.from('hostel_students').insert([newStudentRecord]);
        if (error) {
            alert('Database Error inserting student: ' + error.message);
            return;
        }
        await loadDataFromSupabase();
    } else {
        appState.students.push({
            ...newStudentRecord,
            mealOn: newStudentRecord.meal_on,
            isExternal: newStudentRecord.is_external,
            mealsTaken: newStudentRecord.meals_taken,
            totalPaid: newStudentRecord.total_paid,
            mealPaid: newStudentRecord.meal_paid
        });
    }

    appState.uploadedNewStudentPicDataUrl = '';
    document.getElementById('newStName').value = '';
    document.getElementById('newStId').value = '';
    document.getElementById('newStDept').value = '';
    document.getElementById('newStDistrict').value = '';
    document.getElementById('newStPhone').value = '';
    document.getElementById('newStBlood').value = '';
    document.getElementById('newStPicFile').value = '';

    refreshAllUI();
    alert(`Added ${name} (${id}) to Room ${room}, Seat ${seat}!`);
});

function renderRooms() {
    const container = document.getElementById('roomGridContainer');
    container.innerHTML = '';

    let totalBedsCount = 0;
    let occupiedBedsCount = 0;

    roomConfig.forEach(conf => {
        totalBedsCount += conf.beds;
        const roomCard = document.createElement('div');
        roomCard.className = 'room-card';

        let bedsHtml = '';
        for (let b = 1; b <= conf.beds; b++) {
            const student = appState.students.find(s => !s.isExternal && s.room === conf.room && s.seat === b);
            if (student) {
                occupiedBedsCount++;
                bedsHtml += `<div class="bed-badge occupied" role="button" tabindex="0" title="${esc(student.name)}" onclick="showStudentModal(${jsStr(student.id)})"><i class="fa-solid fa-user"></i> Seat ${b}<span class="bed-name">${esc(student.name)}</span></div>`;
            } else {
                bedsHtml += `<div class="bed-badge vacant"><i class="fa-solid fa-bed"></i> Seat ${b}</div>`;
            }
        }

        roomCard.innerHTML = `
            <div class="room-title"><i class="fa-solid fa-door-closed"></i> Room ${conf.room}</div>
            <div class="beds-container">${bedsHtml}</div>
        `;
        container.appendChild(roomCard);
    });

    document.getElementById('statTotalBeds').innerText = totalBedsCount;
    document.getElementById('statOccupiedBeds').innerText = occupiedBedsCount;
    document.getElementById('statVacantBeds').innerText = totalBedsCount - occupiedBedsCount;
}

function showStudentModal(stId) {
    const student = appState.students.find(s => s.id === stId);
    if (!student) return;

    document.getElementById('popStPic').src = student.pic || 'https://via.placeholder.com/150';
    document.getElementById('popStName').innerText = student.name;
    document.getElementById('popStDept').innerText = student.dept;
    document.getElementById('popStID').innerText = student.id;
    document.getElementById('popStRoomSeat').innerText = `Room ${student.room}, Seat ${student.seat}`;
    document.getElementById('popStDistrict').innerText = student.district;
    document.getElementById('popStPhone').innerText = student.phone;
    document.getElementById('popStBlood').innerText = student.blood;

    document.getElementById('studentDetailModal').classList.add('active');
}

function renderStudentSelectList(filter) {
    const listContainer = document.getElementById('studentSelectList');
    listContainer.innerHTML = '';
    const q = (filter || '').trim().toLowerCase();
    const list = appState.students.filter(st => !q || st.name.toLowerCase().includes(q) || String(st.id).toLowerCase().includes(q) || String(st.room).includes(q));
    if (!list.length) listContainer.innerHTML = '<div class="empty-state">No student found.</div>';
    list.forEach(st => {
        const item = document.createElement('div');
        item.style.padding = '10px';
        item.style.borderBottom = '1px solid #e2e8f0';
        item.style.cursor = 'pointer';
        item.innerHTML = `<strong>${esc(st.name)}</strong> <span style="font-size:12px; color:gray;">(${st.isExternal ? 'External' : 'Room ' + esc(st.room)})</span>`;
        item.onclick = () => {
            tempSelectedStudent = st;
            document.getElementById('selectedStudentLabel').innerText = st.name;
            closeModal('studentSelectModal');
        };
        listContainer.appendChild(item);
    });
}
document.getElementById('btnOpenStudentSelect').addEventListener('click', () => {
    renderStudentSelectList(document.getElementById('studentSelectSearch').value);
    document.getElementById('studentSelectModal').classList.add('active');
});

document.getElementById('btnStudentLogin').addEventListener('click', () => {
    if (!tempSelectedStudent) { alert('Please select a student name'); return; }
    const pass = document.getElementById('studentPasswordInput').value;
    if (pass === tempSelectedStudent.pass) {
        appState.loggedInStudent = tempSelectedStudent;
        appState.uploadedPicDataUrl = '';
        document.getElementById('studentAuthContainer').style.display = 'none';
        document.getElementById('forgotPassSection').style.display = 'none';
        document.getElementById('studentDashboard').style.display = 'block';
        loadStudentDashboard();
    } else {
        alert('Incorrect Password! (Default is 1234)');
    }
});

document.getElementById('linkForgotPassword').addEventListener('click', (e) => {
    e.preventDefault();
    if (!tempSelectedStudent) { alert('Please select your student name first!'); return; }
    document.getElementById('forgotPassSection').style.display = 'block';
});

document.getElementById('btnSendOtp').addEventListener('click', () => {
    if (!tempSelectedStudent) return;
    appState.generatedOtp = Math.floor(1000 + Math.random() * 9000).toString();
    document.getElementById('otpPhoneDisplay').innerText = tempSelectedStudent.phone;
    document.getElementById('otpInputGroup').style.display = 'block';
    alert(`[SMS Gateway Demo] Verification Code sent to ${tempSelectedStudent.phone}\nCode: ${appState.generatedOtp}`);
});

document.getElementById('btnConfirmResetPass').addEventListener('click', async () => {
    const inputCode = document.getElementById('otpCodeInput').value;
    const newPass = document.getElementById('newStudentPassInput').value;

    if (inputCode === appState.generatedOtp && newPass) {
        tempSelectedStudent.pass = newPass;
        if (db) {
            await db.from('hostel_students').update({ pass: newPass }).eq('id', tempSelectedStudent.id);
        }
        alert('Password changed successfully! You can now login with your new password.');
        document.getElementById('forgotPassSection').style.display = 'none';
        document.getElementById('otpInputGroup').style.display = 'none';
        document.getElementById('studentPasswordInput').value = newPass;
    } else {
        alert('Invalid Verification Code or empty password!');
    }
});

document.getElementById('stLogoutBtn').addEventListener('click', () => {
    appState.loggedInStudent = null;
    document.getElementById('studentDashboard').style.display = 'none';
    document.getElementById('studentAuthContainer').style.display = 'block';
    document.getElementById('studentPasswordInput').value = '';
    document.getElementById('currentUserDisplay').innerText = 'Public View';
});

function loadStudentDashboard() {
    const st = appState.loggedInStudent;
    if (!st) return;
    document.getElementById('stDashName').innerText = st.name + ' - Dashboard';
    document.getElementById('currentUserDisplay').innerText = st.name;
    document.getElementById('stDashFullName').innerText = st.name;
    document.getElementById('stDashDept').innerText = st.dept;
    document.getElementById('stDashID').innerText = st.id;
    document.getElementById('stDashDistrict').innerText = st.district;
    document.getElementById('stDashPhone').innerText = st.phone;
    document.getElementById('stDashBlood').innerText = st.blood;
    document.getElementById('stDashMealsTaken').innerText = st.mealsTaken;
    document.getElementById('stDashTotalPaid').innerText = `${st.totalPaid} BDT`;
    document.getElementById('stDashMealPaid').innerText = `${st.mealPaid} BDT`;
    document.getElementById('stDashPic').src = st.pic || 'https://via.placeholder.com/150';

    const tbody = document.getElementById('studentMealHistoryTable');
    tbody.innerHTML = '';
    appState.mealLogs.forEach(log => {
        const isOff = log.status === 'OFF';
        const isMgr = appState.currentManagers.includes(st.name);
        const baseUnit = isOff || !st.mealOn ? 0 : (isMgr ? getManagerChargedFactor() : 1);
        const lunchVal = !isOff && log.shift === 'Lunch' ? (baseUnit * 1.2).toFixed(2) : '0.00';
        const dinnerVal = !isOff && log.shift === 'Dinner' ? (baseUnit * 0.8).toFixed(2) : '0.00';
        const totalRowVal = (Number(lunchVal) + Number(dinnerVal)).toFixed(2);

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${esc(log.date)}</td>
            <td>${lunchVal}</td>
            <td>${dinnerVal}</td>
            <td>${totalRowVal}</td>
        `;
        tbody.appendChild(tr);
    });

    const ctx = document.getElementById('studentMealChart').getContext('2d');
    if (stChartInstance) stChartInstance.destroy();
    if (typeof Chart === 'undefined') return;
    stChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: appState.mealLogs.map(l => `${l.date} (${l.shift})`),
            datasets: [{
                label: 'Weighted Meal (1.2x Lunch / 0.8x Dinner)',
                data: appState.mealLogs.map(l => {
                    if (l.status === 'OFF' || !st.mealOn) return 0;
                    const unit = appState.currentManagers.includes(st.name) ? getManagerChargedFactor() : 1;
                    return Number((unit * getShiftWeightFactor(l.shift)).toFixed(2));
                }),
                backgroundColor: '#3b82f6'
            }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

document.getElementById('stPicFileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (evt) {
        appState.uploadedPicDataUrl = evt.target.result;
        document.getElementById('stDashPic').src = appState.uploadedPicDataUrl;
    };
    reader.readAsDataURL(file);
});

document.getElementById('btnUpdateStPic').addEventListener('click', async () => {
    if (appState.uploadedPicDataUrl && appState.loggedInStudent) {
        appState.loggedInStudent.pic = appState.uploadedPicDataUrl;
        if (db) {
            await db.from('hostel_students').update({ pic: appState.uploadedPicDataUrl }).eq('id', appState.loggedInStudent.id);
        }
        renderRooms();
        alert('Profile picture uploaded and updated successfully!');
    } else {
        alert('Please choose an image file from your PC or mobile first.');
    }
});

function renderMealsPage() {
    const activeList = document.getElementById('listActiveMeal');
    const extList = document.getElementById('listExternalMeal');
    const offList = document.getElementById('listOffMeal');

    activeList.innerHTML = ''; extList.innerHTML = ''; offList.innerHTML = '';
    let activeCount = 0, extCount = 0, offCount = 0;

    const freeShare = getManagerFreeSharePercent();
    const mgrNamesText = appState.currentManagers.length ? appState.currentManagers.join(', ') : 'None';

    appState.students.forEach(st => {
        const isMgr = appState.currentManagers.includes(st.name);
        const mgrBadge = isMgr ? ` <span class="pill pill-warning">Manager (${freeShare}% Free)</span>` : '';
        const li = document.createElement('li');
        li.style.padding = '5px 0';
        li.innerHTML = `<i class="fa-solid fa-user-circle"></i> ${esc(st.name)}${mgrBadge} ${st.isExternal ? '' : '(Room ' + esc(st.room) + ')'} - Meals: <strong>${st.mealsTaken}</strong> | Meal Paid: <strong>${fmt(st.mealPaid)} BDT</strong>`;

        if (st.mealOn && !st.isExternal) {
            activeList.appendChild(li);
            activeCount++;
        } else if (st.mealOn && st.isExternal) {
            extList.appendChild(li);
            extCount++;
        } else {
            offList.appendChild(li);
            offCount++;
        }
    });

    document.getElementById('countActiveMeal').innerText = activeCount;
    document.getElementById('countExternalMeal').innerText = extCount;
    document.getElementById('countOffMeal').innerText = offCount;
    document.getElementById('managerFreeShareInfo').innerText = `Managers (${mgrNamesText}): ${freeShare}% Free Each (100% Total Split)`;
    document.getElementById('specialThresholdDisplay').innerText = appState.specialMealThreshold;
    document.getElementById('specialRateDisplay').innerText = appState.specialMealRate;

    const currentHour = new Date().getHours();
    const shiftAlert = document.getElementById('activeShiftText');
    if (currentHour >= 5 && currentHour < 17) {
        shiftAlert.innerText = 'Current Meal Window: LUNCH (Shows Lunch details until 5:00 PM | Weight: 60% / 1.2x)';
    } else {
        shiftAlert.innerText = 'Current Meal Window: DINNER (Shows Dinner details until 5:00 AM | Weight: 40% / 0.8x)';
    }

    let totalBazar = appState.bazarLogs.reduce((acc, curr) => acc + Number(curr.cost), 0);
    let totalWeightedMeals = appState.mealLogs.reduce((acc, curr) => acc + (curr.status === 'OFF' ? 0 : (curr.weightedCount || 0)), 0);
    let rate = totalWeightedMeals > 0 ? (totalBazar / totalWeightedMeals).toFixed(2) : '0.00';

    document.getElementById('calculatedMealRate').innerText = rate;
    document.getElementById('statManagerCash').innerText = `${appState.managerCash} BDT`;
    document.getElementById('statTotalMealsMonth').innerText = totalWeightedMeals.toFixed(2);

    let totalStolen = appState.mealLogs.reduce((acc, curr) => acc + (curr.stolen || 0), 0);
    document.getElementById('statStolenMeals').innerText = totalStolen;

    const tbody = document.getElementById('mealLogsTableBody');
    tbody.innerHTML = '';
    appState.mealLogs.forEach(log => {
        const isOff = log.status === 'OFF';
        const statusPill = isOff
            ? `<span class="pill pill-danger">Meal OFF</span>`
            : (log.status === 'Special' ? `<span class="pill pill-warning">Special Meal</span>` : `<span class="pill pill-success">Active</span>`);

        const detailsText = isOff
            ? `<strong>Reason:</strong> ${esc(log.note || 'Not specified')}`
            : `${esc(log.menu || 'Standard Meal')}${log.note ? ' | <em>' + esc(log.note) + '</em>' : ''}`;

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${esc(log.date)}</td>
            <td><strong>${esc(log.shift)}</strong></td>
            <td>${statusPill}</td>
            <td>${isOff ? 0 : (log.rawCount ?? 0)}</td>
            <td><strong>${isOff ? '0.00' : (log.weightedCount ?? 0)}</strong></td>
            <td><span style="color:red;">${log.stolen || 0}</span></td>
            <td>${detailsText}</td>
        `;
        tbody.appendChild(tr);
    });
}

function renderBazarPage() {
    const tbody = document.getElementById('bazarTableBody');
    tbody.innerHTML = appState.bazarLogs.length ? '' : '<tr><td colspan="3" class="empty-state">No bazar entries yet.</td></tr>';
    let total = 0;
    appState.bazarLogs.forEach(item => {
        total += Number(item.cost);
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${esc(item.timestamp)}</td>
            <td>${esc(item.items)}</td>
            <td>${fmt(item.cost)} BDT</td>
        `;
        tbody.appendChild(tr);
    });
    document.getElementById('totalBazarCostCell').innerText = `${fmt(total)} BDT`;
}

function renderAnalyticsChart() {
    const rangeLabel = (appState.managerStartDate && appState.managerEndDate)
        ? `${appState.managerStartDate} to ${appState.managerEndDate}`
        : 'Set by Manager';
    document.getElementById('analyticsTermRange').innerText = rangeLabel;
    document.getElementById('analyticsMgrSplit').innerText = `Manager Free Split (${appState.currentManagers.length || 0} mgr): ${getManagerFreeSharePercent()}% each`;

    const ctx = document.getElementById('overallMealAnalyticsChart').getContext('2d');
    if (overallChartInstance) overallChartInstance.destroy();
    if (typeof Chart === 'undefined') return;

    const dateMap = {};
    appState.mealLogs.forEach(l => {
        if (!dateMap[l.date]) dateMap[l.date] = { lunch: 0, dinner: 0 };
        const val = l.status === 'OFF' ? 0 : (Number(l.weightedCount) || 0);
        if (l.shift === 'Lunch') dateMap[l.date].lunch += val;
        if (l.shift === 'Dinner') dateMap[l.date].dinner += val;
    });

    const dates = Object.keys(dateMap).sort();
    const lunchSeries = dates.map(d => dateMap[d].lunch);
    const dinnerSeries = dates.map(d => dateMap[d].dinner);

    overallChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: dates,
            datasets: [
                {
                    label: 'Lunch Weighted Meals (60% / 1.2x)',
                    data: lunchSeries,
                    backgroundColor: '#2563eb'
                },
                {
                    label: 'Dinner Weighted Meals (40% / 0.8x)',
                    data: dinnerSeries,
                    backgroundColor: '#0ea5e9'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { stacked: false },
                y: { stacked: false, beginAtZero: true }
            }
        }
    });
}

function renderNotices() {
    const container = document.getElementById('noticeContainer');
    container.innerHTML = appState.notices.length ? '' : '<div class="custom-form empty-state">No notices yet.</div>';
    appState.notices.forEach(n => {
        const card = document.createElement('div');
        card.className = 'notice-card';
        card.innerHTML = `
            <div class="notice-header">
                <span><i class="fa-solid fa-user-shield"></i> Provost Office${n.updated ? ' <em>(Updated)</em>' : ''}</span>
                <span>${esc(n.timestamp)}</span>
            </div>
            <div class="notice-body">${esc(n.text)}</div>
            ${n.img ? `<img src="${esc(n.img)}" class="notice-img" alt="Notice Attachment" loading="lazy">` : ''}
        `;
        container.appendChild(card);
    });
}

function renderPreviousMonthsPage() {
    const tbody = document.getElementById('prevMonthsTableBody');
    tbody.innerHTML = appState.previousMonths.length ? '' : '<tr><td colspan="6" class="empty-state">No previous month records yet.</td></tr>';
    appState.previousMonths.forEach(m => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${esc(m.month)}</strong></td>
            <td>${esc(m.manager)}</td>
            <td>${esc(m.duration)}</td>
            <td>${m.totalMeals}</td>
            <td>${fmt(m.totalBazar)} BDT</td>
            <td><strong style="color: var(--primary-light);">${(Number(m.rate) || 0).toFixed(2)} BDT</strong></td>
        `;
        tbody.appendChild(tr);
    });
}

function initSpecialMealUI() {
    const toggle = document.getElementById('specialMealToggle');
    const fields = document.getElementById('specialMealFields');
    toggle.addEventListener('change', () => {
        fields.style.display = toggle.checked ? 'block' : 'none';
    });

    document.getElementById('offMealDate').value = todayLocal();
    document.getElementById('specialMealThresholdInput').value = appState.specialMealThreshold;
    document.getElementById('mgrPersonalStartDate').value = appState.managerStartDate || '';
    document.getElementById('mgrPersonalEndDate').value = appState.managerEndDate || '';
}

document.getElementById('btnSaveMgrDates').addEventListener('click', async () => {
    const sDate = document.getElementById('mgrPersonalStartDate').value;
    const eDate = document.getElementById('mgrPersonalEndDate').value;
    if (!sDate || !eDate) {
        alert('Please set both your start date and end date.');
        return;
    }
    appState.managerStartDate = sDate;
    appState.managerEndDate = eDate;
    await updateSettingsSupabase();

    updateManagerBannerUI();
    renderAnalyticsChart();
    alert('Your manager start and end dates have been updated.');
});

function populateMealMoneyStudentSelect() {
    const sel = document.getElementById('mgrMealMoneyStudentSelect');
    const prev = sel.value;
    sel.innerHTML = '';
    appState.students.forEach(st => {
        const opt = document.createElement('option');
        opt.value = st.id;
        opt.innerText = `${st.name} (Current Meal Paid: ${st.mealPaid} BDT)`;
        sel.appendChild(opt);
    });
    if (prev) sel.value = prev;
}

document.getElementById('btnUpdateMealMoney').addEventListener('click', async () => {
    const stId = document.getElementById('mgrMealMoneyStudentSelect').value;
    const amt = parseFloat(document.getElementById('mgrMealMoneyAmount').value);
    if (!stId || isNaN(amt) || amt <= 0) {
        alert('Please select a student and enter a valid amount.');
        return;
    }
    const st = appState.students.find(s => s.id === stId);
    if (st) {
        st.mealPaid = (Number(st.mealPaid) || 0) + amt;
        appState.managerCash += amt;

        if (db) {
            await db.from('hostel_students').update({ meal_paid: st.mealPaid }).eq('id', st.id);
        }
        await updateSettingsSupabase();

        document.getElementById('mgrMealMoneyAmount').value = '';
        populateMealMoneyStudentSelect();
        renderMealsPage();
        renderManagerToggleTable();
        if (appState.loggedInStudent && appState.loggedInStudent.id === st.id) loadStudentDashboard();
        alert(`Added ${amt} BDT meal money for ${st.name}.`);
    }
});

document.getElementById('btnLogMealOff').addEventListener('click', async () => {
    const dateVal = document.getElementById('offMealDate').value || todayLocal();
    const shiftVal = document.getElementById('offMealShift').value;
    const reasonVal = document.getElementById('offMealReason').value.trim();

    if (!reasonVal) {
        alert('Please enter the reason why the meal is OFF.');
        return;
    }

    const newOffLog = {
        date: dateVal,
        shift: shiftVal,
        status: 'OFF',
        raw_count: 0,
        weighted_count: 0,
        stolen: 0,
        menu: 'Meal OFF',
        note: reasonVal
    };

    if (db) {
        const { error } = await db.from('hostel_meal_logs').insert([newOffLog]);
        if (error) {
            alert('Error saving OFF meal: ' + error.message);
            return;
        }
        await loadDataFromSupabase();
    } else {
        appState.mealLogs.unshift({
            ...newOffLog,
            rawCount: newOffLog.raw_count,
            weightedCount: newOffLog.weighted_count
        });
    }

    document.getElementById('offMealReason').value = '';
    renderMealsPage();
    renderAnalyticsChart();
    alert(`${dateVal} (${shiftVal}) marked as Meal OFF with reason.`);
});

document.getElementById('btnSaveSpecialMeal').addEventListener('click', async () => {
    const shiftVal = document.getElementById('specialMealShift').value;
    const collectedFund = parseFloat(document.getElementById('specialCollectedAmount').value) || 0;
    const externalRate = parseFloat(document.getElementById('specialExternalRate').value) || appState.specialMealRate;
    const threshold = parseInt(document.getElementById('specialMealThresholdInput').value) || 0;
    const extraNames = document.getElementById('specialExtraNames').value.trim();
    const extraCount = parseInt(document.getElementById('specialExtraMealCount').value) || 0;

    appState.specialMealThreshold = threshold;
    appState.specialMealRate = externalRate;

    const todayStr = todayLocal();
    const activeStudents = appState.students.filter(s => s.mealOn);

    const lowMealRegularStudents = appState.students.filter(
        s => !s.isExternal && s.mealOn && (Number(s.mealsTaken) || 0) < threshold
    );

    const lowMealNames = lowMealRegularStudents.map(s => s.name);
    const specialRateChargeFromLowRegular = lowMealRegularStudents.length * externalRate;
    const totalSpecialFundAdded = collectedFund + specialRateChargeFromLowRegular;

    const weighted = calculateWeightedMeals(activeStudents, extraCount, shiftVal);

    if (totalSpecialFundAdded > 0) {
        appState.managerCash += totalSpecialFundAdded;
        if (db) {
            await db.from('hostel_bazar_logs').insert([{
                timestamp: new Date().toLocaleString(),
                items: `Special Meal (${shiftVal}) Fund Added (Rate: ${externalRate} BDT; Low-meal (<${threshold}) regular count: ${lowMealRegularStudents.length})`,
                cost: totalSpecialFundAdded
            }]);
        }
    }

    const extraInfo = [
        `Special/External Rate: ${externalRate} BDT`,
        `Threshold: <${threshold} meals (${lowMealNames.length ? lowMealNames.join(', ') : 'None'})`,
        extraNames ? `Extra Mealers: ${extraNames}` : '',
        extraCount > 0 ? `Extra Meals: ${extraCount}` : ''
    ].filter(Boolean).join(' | ');

    if (db) {
        await db.from('hostel_meal_logs').insert([{
            date: todayStr,
            shift: shiftVal,
            status: 'Special',
            raw_count: activeStudents.length + extraCount,
            weighted_count: weighted,
            stolen: 0,
            menu: 'Special Meal',
            note: extraInfo
        }]);
        await updateSettingsSupabase();
        await loadDataFromSupabase();
    } else {
        appState.mealLogs.unshift({
            date: todayStr,
            shift: shiftVal,
            status: 'Special',
            rawCount: activeStudents.length + extraCount,
            weightedCount: weighted,
            stolen: 0,
            menu: 'Special Meal',
            note: extraInfo
        });
    }

    renderMealsPage();
    renderBazarPage();
    renderAnalyticsChart();
    alert(`Special meal updated! Low-meal (<${threshold}) regular students charged ${externalRate} BDT special rate.`);
});

document.getElementById('btnManagerLogin').addEventListener('click', () => {
    const pass = document.getElementById('managerPassInput').value;
    if (pass === appState.managerPass) {
        document.getElementById('managerAuthForm').style.display = 'none';
        document.getElementById('managerConsole').style.display = 'block';
        updateManagerBannerUI();
        document.getElementById('mgrShiftPopupModal').classList.add('active');
    } else {
        alert('Invalid Manager Password! (Default is 1234)');
    }
});

function updateManagerBannerUI() {
    const mgrText = appState.currentManagers.length ? appState.currentManagers.join(', ') : 'None';
    const freeShare = getManagerFreeSharePercent();
    const periodText = (appState.managerStartDate && appState.managerEndDate)
        ? `${appState.managerStartDate} to ${appState.managerEndDate}`
        : 'Not Set by Manager';

    document.getElementById('mgrActiveList').innerText = mgrText;
    document.getElementById('mgrFreeShareBadge').innerText = `Free Share (${appState.currentManagers.length || 0} mgr): ${freeShare}% each`;
    document.getElementById('mgrPeriodDisplay').innerText = periodText;
    document.getElementById('currentManagerBanner').innerText = `Appointed Managers (1–3): ${mgrText} | Free Meal Split: ${freeShare}% each`;
    const sd = document.getElementById('mgrPersonalStartDate');
    const ed = document.getElementById('mgrPersonalEndDate');
    if (document.activeElement !== sd) sd.value = appState.managerStartDate || '';
    if (document.activeElement !== ed) ed.value = appState.managerEndDate || '';
    const th = document.getElementById('specialMealThresholdInput');
    if (document.activeElement !== th) th.value = appState.specialMealThreshold;
}

document.getElementById('btnSaveMgrPersonalPass').addEventListener('click', async () => {
    const newP = document.getElementById('mgrPersonalPassInput').value;
    if (newP) {
        appState.managerPass = newP;
        await updateSettingsSupabase();
        alert('Your personal manager password for this month has been set successfully!');
        document.getElementById('mgrPersonalPassInput').value = '';
    }
});

document.getElementById('btnSubmitShiftUpdate').addEventListener('click', async () => {
    const stolen = parseInt(document.getElementById('shiftStolenCount').value) || 0;
    const overrideRaw = parseInt(document.getElementById('shiftTotalOverride').value);
    const reason = document.getElementById('shiftExcessReason').value;

    const currentHour = new Date().getHours();
    const currentShift = (currentHour >= 5 && currentHour < 17) ? 'Lunch' : 'Dinner';
    const factor = getShiftWeightFactor(currentShift);

    const activeStudents = appState.students.filter(s => s.mealOn);

    for (const s of activeStudents) {
        s.mealsTaken = (Number(s.mealsTaken) || 0) + 1;
        if (db) {
            await db.from('hostel_students').update({ meals_taken: s.mealsTaken }).eq('id', s.id);
        }
    }

    const baseWeighted = calculateWeightedMeals(activeStudents, stolen, currentShift);
    const finalWeighted = !isNaN(overrideRaw) && overrideRaw > 0
        ? Number((overrideRaw * factor).toFixed(2))
        : baseWeighted;

    const rawTotal = !isNaN(overrideRaw) && overrideRaw > 0
        ? overrideRaw
        : activeStudents.length + stolen;

    const todayStr = todayLocal();
    const already = appState.mealLogs.some(l => l.date === todayStr && l.shift === currentShift && l.status !== 'OFF');
    if (already && !confirm(todayStr + ' ' + currentShift + ' meal is already logged. Add again? Meals taken will increase again.')) return;

    if (db) {
        const { error } = await db.from('hostel_meal_logs').insert([{
            date: todayStr,
            shift: currentShift,
            status: 'Active',
            raw_count: rawTotal,
            weighted_count: finalWeighted,
            stolen: stolen,
            menu: 'Daily Standard Meal',
            note: reason
        }]);
        if (error) {
            alert('Error publishing shift update: ' + error.message);
            return;
        }
        await loadDataFromSupabase();
    } else {
        appState.mealLogs.unshift({
            date: todayStr,
            shift: currentShift,
            status: 'Active',
            rawCount: rawTotal,
            weightedCount: finalWeighted,
            stolen: stolen,
            menu: 'Daily Standard Meal',
            note: reason
        });
    }

    renderMealsPage();
    renderManagerToggleTable();
    renderAnalyticsChart();
    closeModal('mgrShiftPopupModal');
    alert('Shift Meal details publicly updated!');
});

document.getElementById('btnMgrAddCash').addEventListener('click', async () => {
    const val = parseFloat(document.getElementById('mgrCashAmount').value);
    if (!(val > 0)) { alert('Enter a valid amount.'); return; }
    if (val > 0) {
        appState.managerCash += val;
        await updateSettingsSupabase();
        renderMealsPage();
        alert(`Added ${val} BDT to Manager Cash.`);
    }
});

document.getElementById('btnMgrRemoveCash').addEventListener('click', async () => {
    const val = parseFloat(document.getElementById('mgrCashAmount').value);
    if (!(val > 0)) { alert('Enter a valid amount.'); return; }
    if (val > appState.managerCash) { alert('Not enough cash in hand.'); return; }
    if (val > 0 && val <= appState.managerCash) {
        appState.managerCash -= val;
        await updateSettingsSupabase();
        renderMealsPage();
        alert(`Withdrew ${val} BDT from Manager Cash.`);
    }
});

document.getElementById('btnSubmitBazar').addEventListener('click', async () => {
    const items = document.getElementById('mgrBazarItems').value.trim();
    const cost = parseFloat(document.getElementById('mgrBazarCost').value);
    if (!items || !(cost > 0)) { alert('Enter bazar items and a valid cost.'); return; }
    if (items && cost > 0) {
        const now = new Date().toLocaleString();
        if (db) {
            const { error } = await db.from('hostel_bazar_logs').insert([{ timestamp: now, items: items, cost: cost }]);
            if (error) {
                alert('Database Bazar Save Error: ' + error.message);
                return;
            }
            appState.managerCash -= cost;
            await updateSettingsSupabase();
            await loadDataFromSupabase();
        } else {
            appState.bazarLogs.unshift({ timestamp: now, items: items, cost: cost });
            appState.managerCash -= cost;
        }

        renderBazarPage();
        renderMealsPage();
        alert('Bazar log added successfully!');
        document.getElementById('mgrBazarItems').value = '';
        document.getElementById('mgrBazarCost').value = '';
    }
});

document.getElementById('btnAddExternalStudent').addEventListener('click', async () => {
    const name = document.getElementById('extName').value.trim();
    const dept = document.getElementById('extDept').value.trim();
    const phone = document.getElementById('extPhone').value.trim();
    const deposit = parseFloat(document.getElementById('extDeposit').value) || 0;

    if (name) {
        const newExtObj = {
            id: 'EXT-' + Date.now(),
            name: name + ' (Outside)',
            dept: dept,
            room: 'N/A',
            seat: 0,
            district: 'External',
            phone: phone,
            blood: 'N/A',
            pass: '1234',
            pic: '',
            meal_on: true,
            is_external: true,
            meals_taken: 0,
            total_paid: 0,
            meal_paid: deposit,
            note: 'Added by Manager'
        };

        if (db) {
            const { error } = await db.from('hostel_students').insert([newExtObj]);
            if (error) {
                alert('Error adding external student: ' + error.message);
                return;
            }
            await loadDataFromSupabase();
        } else {
            appState.students.push({
                ...newExtObj,
                mealOn: newExtObj.meal_on,
                isExternal: newExtObj.is_external,
                mealsTaken: newExtObj.meals_taken,
                totalPaid: newExtObj.total_paid,
                mealPaid: newExtObj.meal_paid
            });
        }

        populateMealMoneyStudentSelect();
        renderMealsPage();
        renderManagerToggleTable();
        document.getElementById('extName').value = '';
        document.getElementById('extDept').value = '';
        document.getElementById('extPhone').value = '';
        document.getElementById('extDeposit').value = '';
        alert('External Student Added!');
    } else {
        alert('Enter the external student name.');
    }
});

function renderManagerToggleTable() {
    const tbody = document.getElementById('mgrMealToggleTable');
    tbody.innerHTML = '';
    appState.students.forEach(st => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${esc(st.name)}</td>
            <td>${st.isExternal ? 'External' : 'Resident'}</td>
            <td><strong>${st.mealsTaken}</strong></td>
            <td><strong>${st.mealPaid} BDT</strong></td>
            <td><span class="pill ${st.mealOn ? 'pill-success' : 'pill-danger'}">${st.mealOn ? 'ON' : 'OFF'}</span></td>
            <td><button class="btn btn-sm ${st.mealOn ? 'btn-danger' : 'btn-success'}" onclick="toggleMeal(${jsStr(st.id)})">${st.mealOn ? 'Turn OFF' : 'Turn ON'}</button></td>
        `;
        tbody.appendChild(tr);
    });
}

async function toggleMeal(stId) {
    const st = appState.students.find(s => s.id === stId);
    if (st) {
        st.mealOn = !st.mealOn;
        if (db) {
            await db.from('hostel_students').update({ meal_on: st.mealOn }).eq('id', st.id);
        }
        renderManagerToggleTable();
        renderMealsPage();
    }
}

document.getElementById('btnProvostLogin').addEventListener('click', () => {
    const pass = document.getElementById('provostPassInput').value;
    if (pass === appState.provostPass) {
        document.getElementById('provostAuthForm').style.display = 'none';
        document.getElementById('provostConsole').style.display = 'block';
        renderProvostStudentTable();
        renderProvostNoticeList();
    } else {
        alert('Invalid Provost Admin Password! (Default is 1234)');
    }
});

document.getElementById('btnSaveProvostOwnPass').addEventListener('click', async () => {
    const newP = document.getElementById('provostOwnPassInput').value;
    if (newP) {
        appState.provostPass = newP;
        await updateSettingsSupabase();
        alert('Provost console password changed successfully!');
        document.getElementById('provostOwnPassInput').value = '';
    }
});

function populateProvostManagerSelect() {
    const select = document.getElementById('provostManagerSelect');
    const prev = Array.from(select.selectedOptions).map(o => o.value);
    select.innerHTML = '';
    appState.students.filter(s => !s.isExternal).forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.name;
        opt.innerText = s.name;
        opt.selected = prev.includes(s.name);
        select.appendChild(opt);
    });
}

document.getElementById('btnAssignManager').addEventListener('click', async () => {
    const select = document.getElementById('provostManagerSelect');
    const selectedNames = Array.from(select.selectedOptions).map(o => o.value);

    if (selectedNames.length < 1 || selectedNames.length > 3) {
        alert('Please select between 1 and 3 Meal Managers.');
        return;
    }

    appState.currentManagers = selectedNames;
    appState.managerPass = '1234';
    await updateSettingsSupabase();

    updateManagerBannerUI();
    renderMealsPage();
    renderAnalyticsChart();
    alert(`Appointed ${selectedNames.join(', ')} as Meal Manager(s). Manager(s) can set their start/end dates in their portal.`);
});

document.getElementById('btnEndManagerTerm').addEventListener('click', async () => {
    appState.currentManagers = [];
    await updateSettingsSupabase();
    updateManagerBannerUI();
    renderMealsPage();
    renderAnalyticsChart();
    alert('Manager appointment removed.');
});

function renderProvostStudentTable() {
    const tbody = document.getElementById('provostStudentTable');
    if (!tbody) return;
    tbody.innerHTML = '';
    const residents = appState.students.filter(s => !s.isExternal);
    if (residents.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">No resident students added yet.</td></tr>`;
        return;
    }

    residents.forEach(st => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${esc(st.name)}</strong><br><small>${esc(st.id)}</small></td>
            <td>${esc(st.room)}-${st.seat}</td>
            <td><strong style="color: var(--success);">${st.totalPaid} BDT</strong></td>
            <td style="display:flex; gap:6px; align-items:center;">
                <input type="number" id="addPayInput_${st.id}" class="form-control" style="width: 90px;" placeholder="+ Taka">
                <button class="btn btn-success btn-sm" onclick="addStudentPayment(${jsStr(st.id)})">Update</button>
            </td>
            <td style="display:flex; gap:6px; align-items:center;">
                <input type="text" id="noteInput_${esc(st.id)}" value="${esc(st.note)}" class="form-control" placeholder="Side note..." oninput="updateNoteLocal(${jsStr(st.id)}, this.value)">
                <button class="btn btn-sm" onclick="saveNoteInstant(${jsStr(st.id)})">Save</button>
            </td>
            <td><button type="button" class="btn btn-danger btn-sm" onclick="removeStudent(${jsStr(st.id)})">Expel / Remove</button></td>
        `;
        tbody.appendChild(tr);
    });
}

async function addStudentPayment(stId) {
    const inp = document.getElementById(`addPayInput_${stId}`);
    const addedAmt = parseFloat(inp.value);
    if (isNaN(addedAmt) || addedAmt <= 0) {
        alert('Enter a valid payment amount to update Total Paid.');
        return;
    }
    const st = appState.students.find(s => s.id === stId);
    if (st) {
        st.totalPaid = (Number(st.totalPaid) || 0) + addedAmt;
        if (db) {
            await db.from('hostel_students').update({ total_paid: st.totalPaid }).eq('id', st.id);
        }

        inp.value = '';
        renderProvostStudentTable();
        if (appState.loggedInStudent && appState.loggedInStudent.id === st.id) loadStudentDashboard();
        alert(`Total Paid updated for ${st.name}: ${st.totalPaid} BDT`);
    }
}

function updateNoteLocal(stId, val) {
    const st = appState.students.find(s => s.id === stId);
    if (st) st.note = val;
}

async function saveNoteInstant(stId) {
    const inp = document.getElementById(`noteInput_${stId}`);
    const st = appState.students.find(s => s.id === stId);
    if (st && inp) {
        st.note = inp.value;
        if (db) {
            await db.from('hostel_students').update({ note: st.note }).eq('id', st.id);
        }
        alert(`Note saved for ${st.name}.`);
    }
}

async function removeStudent(stId) {
    const target = appState.students.find(s => String(s.id) === String(stId));
    const label = target ? `${target.name} (${target.id})` : stId;
    if (!confirm(`Are you sure you want to remove/expel ${label} from the hostel?`)) return;

    if (db) {
        const { error } = await db.from('hostel_students').delete().eq('id', stId);
        if (error) {
            alert('Database Error removing student: ' + error.message);
            return;
        }
        await loadDataFromSupabase();
    } else {
        appState.students = appState.students.filter(s => String(s.id) !== String(stId));
    }

    appState.currentManagers = appState.currentManagers.filter(m => target && m !== target.name);
    await updateSettingsSupabase();

    if (appState.loggedInStudent && String(appState.loggedInStudent.id) === String(stId)) {
        appState.loggedInStudent = null;
        document.getElementById('studentDashboard').style.display = 'none';
        document.getElementById('studentAuthContainer').style.display = 'block';
    }

    refreshAllUI();
    alert(`${label} removed successfully.`);
}

function initNoticeFileUpload() {
    const fileInp = document.getElementById('noticeImgFileInput');
    fileInp.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) {
            appState.uploadedNoticeImgDataUrl = '';
            return;
        }
        const reader = new FileReader();
        reader.onload = function (evt) {
            appState.uploadedNoticeImgDataUrl = evt.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function renderProvostNoticeList() {
    let listBox = document.getElementById('provostManageNoticesBox');
    if (!listBox) {
        listBox = document.createElement('div');
        listBox.id = 'provostManageNoticesBox';
        listBox.className = 'custom-form';
        document.getElementById('provostConsole').appendChild(listBox);
    }

    let rowsHtml = appState.notices.map(n => `
        <div style="border-bottom:1px solid #e2e8f0; padding:10px 0; display:flex; justify-content:space-between; align-items:center; gap:10px;">
            <div>
                <small style="color:var(--text-muted);">${esc(n.timestamp)}</small>
                <div style="font-size:14px;">${esc(n.text)}</div>
            </div>
            <button class="btn btn-sm" onclick="startEditNotice(${jsStr(n.id)})">Edit Notice</button>
        </div>
    `).join('');

    listBox.innerHTML = `<h3>Published Notices (Click Edit to Update)</h3>${rowsHtml || '<p>No notices.</p>'}`;
}

function startEditNotice(id) {
    const target = appState.notices.find(n => String(n.id) === String(id));
    if (!target) return;
    appState.editingNoticeId = id;
    appState.uploadedNoticeImgDataUrl = target.img || '';
    document.getElementById('noticeFormTitle').innerText = 'Update Existing Notice';
    document.getElementById('noticeMsgInput').value = target.text;
    document.getElementById('noticeImgFileInput').value = '';
    document.getElementById('btnPublishNotice').style.display = 'none';
    document.getElementById('btnUpdateNotice').style.display = 'inline-block';
    document.getElementById('btnCancelEditNotice').style.display = 'inline-block';
}

function resetNoticeForm() {
    appState.editingNoticeId = null;
    appState.uploadedNoticeImgDataUrl = '';
    document.getElementById('noticeFormTitle').innerText = 'Publish New Notice';
    document.getElementById('noticeMsgInput').value = '';
    document.getElementById('noticeImgFileInput').value = '';
    document.getElementById('btnPublishNotice').style.display = 'inline-block';
    document.getElementById('btnUpdateNotice').style.display = 'none';
    document.getElementById('btnCancelEditNotice').style.display = 'none';
}

document.getElementById('btnCancelEditNotice').addEventListener('click', resetNoticeForm);

document.getElementById('btnPublishNotice').addEventListener('click', async () => {
    const text = document.getElementById('noticeMsgInput').value.trim();
    if (!text) {
        alert('Please write notice content.');
        return;
    }
    const timestamp = new Date().toLocaleString();
    const newNotice = {
        id: Date.now(),
        timestamp: timestamp,
        text: text,
        img: appState.uploadedNoticeImgDataUrl || '',
        updated: false
    };

    if (db) {
        const { error } = await db.from('hostel_notices').insert([newNotice]);
        if (error) {
            alert('Error publishing notice: ' + error.message);
            return;
        }
        await loadDataFromSupabase();
    } else {
        appState.notices.unshift(newNotice);
    }

    resetNoticeForm();
    renderNotices();
    renderProvostNoticeList();
    alert('Notice published!');
});

document.getElementById('btnUpdateNotice').addEventListener('click', async () => {
    const text = document.getElementById('noticeMsgInput').value.trim();
    if (!text || appState.editingNoticeId === null) return;
    const target = appState.notices.find(n => n.id === appState.editingNoticeId);
    if (target) {
        const updatedNoticeData = {
            text: text,
            timestamp: new Date().toLocaleString(),
            updated: true
        };
        if (appState.uploadedNoticeImgDataUrl) {
            updatedNoticeData.img = appState.uploadedNoticeImgDataUrl;
        }

        if (db) {
            const { error } = await db.from('hostel_notices').update(updatedNoticeData).eq('id', appState.editingNoticeId);
            if (error) {
                alert('Error updating notice: ' + error.message);
                return;
            }
            await loadDataFromSupabase();
        } else {
            Object.assign(target, updatedNoticeData);
        }
    }

    resetNoticeForm();
    renderNotices();
    renderProvostNoticeList();
    alert('Notice updated and reflected for students!');
});
function mealRateValue() {
    const totalBazar = appState.bazarLogs.reduce((a, c) => a + (Number(c.cost) || 0), 0);
    const totalWeighted = appState.mealLogs.reduce((a, c) => a + (c.status === 'OFF' ? 0 : (Number(c.weightedCount) || 0)), 0);
    return totalWeighted > 0 ? totalBazar / totalWeighted : 0;
}

function studentBalance(st) {
    const rate = mealRateValue();
    const isMgr = appState.currentManagers.includes(st.name);
    const unit = isMgr ? getManagerChargedFactor() : 1;
    const cost = (Number(st.mealsTaken) || 0) * unit * rate;
    return { cost: cost, balance: (Number(st.mealPaid) || 0) - cost };
}

function renderSummaryAndDue() {
    const totalBazar = appState.bazarLogs.reduce((a, c) => a + (Number(c.cost) || 0), 0);
    const totalDeposit = appState.students.reduce((a, s) => a + (Number(s.mealPaid) || 0), 0);
    const active = appState.students.filter(s => s.mealOn).length;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
    set('sumTotalBazar', fmt(totalBazar) + ' BDT');
    set('sumTotalDeposit', fmt(totalDeposit) + ' BDT');
    set('sumActiveStudents', active);
    set('sumMealRate', mealRateValue().toFixed(2) + ' BDT');

    const tbody = document.getElementById('dueTableBody');
    if (!tbody) return;
    const rows = appState.students.map(st => ({ st: st, b: studentBalance(st) }))
        .sort((x, y) => x.b.balance - y.b.balance);
    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No students yet.</td></tr>';
        return;
    }
    tbody.innerHTML = rows.map(r => {
        const due = r.b.balance < -0.5;
        return '<tr class="' + (due ? 'row-due' : '') + '"><td><strong>' + esc(r.st.name) + '</strong>' +
            (r.st.isExternal ? ' <span class="pill pill-warning">External</span>' : ' <small>Room ' + esc(r.st.room) + '</small>') + '</td>' +
            '<td>' + (Number(r.st.mealsTaken) || 0) + '</td>' +
            '<td>' + fmt(Math.round(r.b.cost)) + ' BDT</td>' +
            '<td>' + fmt(r.st.mealPaid) + ' BDT</td>' +
            '<td><strong class="' + (due ? 'text-danger' : 'text-success') + '">' + fmt(Math.round(r.b.balance)) + ' BDT</strong></td>' +
            '<td>' + (due ? '<span class="pill pill-danger">Due</span>' : '<span class="pill pill-success">Clear</span>') + '</td></tr>';
    }).join('');
}

function downloadCsv(name, rows) {
    const csv = rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function exportBazarCsv() {
    const rows = [['Date & Time', 'Items', 'Cost (BDT)']];
    appState.bazarLogs.forEach(b => rows.push([b.timestamp, b.items, b.cost]));
    downloadCsv('bazar-report.csv', rows);
}

function exportMealCsv() {
    const rows = [['Date', 'Shift', 'Status', 'Raw Meals', 'Weighted Meals', 'Stolen', 'Menu / Note']];
    appState.mealLogs.forEach(l => rows.push([l.date, l.shift, l.status, l.rawCount, l.weightedCount, l.stolen, (l.menu || '') + (l.note ? ' | ' + l.note : '')]));
    downloadCsv('meal-report.csv', rows);
}

function exportDueCsv() {
    const rows = [['Name', 'Room', 'Meals Taken', 'Estimated Cost (BDT)', 'Meal Paid (BDT)', 'Balance (BDT)']];
    appState.students.forEach(st => {
        const b = studentBalance(st);
        rows.push([st.name, st.isExternal ? 'External' : st.room, st.mealsTaken, Math.round(b.cost), st.mealPaid, Math.round(b.balance)]);
    });
    downloadCsv('due-balance-report.csv', rows);
}

function renderStudentSearch() {
    const box = document.getElementById('studentSearchResults');
    const input = document.getElementById('studentSearchInput');
    if (!box || !input) return;
    const q = input.value.trim().toLowerCase();
    if (!q) { box.innerHTML = ''; return; }
    const list = appState.students.filter(st =>
        st.name.toLowerCase().includes(q) || String(st.id).toLowerCase().includes(q) ||
        String(st.room).includes(q) || (st.dept || '').toLowerCase().includes(q) ||
        (st.phone || '').includes(q));
    box.innerHTML = list.length ? list.map(st =>
        '<div class="search-item" role="button" tabindex="0" onclick="showStudentModal(' + jsStr(st.id) + ')">' +
        '<strong>' + esc(st.name) + '</strong> <small>' + esc(st.id) + ' | ' +
        (st.isExternal ? 'External' : 'Room ' + esc(st.room) + ' Seat ' + st.seat) + ' | ' + esc(st.dept) + '</small></div>'
    ).join('') : '<div class="empty-state">No student found.</div>';
}

function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('hallTheme', theme); } catch (e) {}
    const btn = document.getElementById('themeToggleBtn');
    if (btn) btn.innerHTML = theme === 'dark' ? '<i class="fa-solid fa-sun"></i>' : '<i class="fa-solid fa-moon"></i>';
}

document.addEventListener('DOMContentLoaded', () => {
    let saved = 'light';
    try { saved = localStorage.getItem('hallTheme') || 'light'; } catch (e) {}
    applyTheme(saved);
    const t = document.getElementById('themeToggleBtn');
    if (t) t.addEventListener('click', () => {
        applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
    const s = document.getElementById('studentSearchInput');
    if (s) s.addEventListener('input', renderStudentSearch);
    const ss = document.getElementById('studentSelectSearch');
    if (ss) ss.addEventListener('input', () => renderStudentSelectList(ss.value));
    document.querySelectorAll('.modal').forEach(m => {
        m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal.active').forEach(m => m.classList.remove('active'));
            closeDrawer();
        }
    });
});
