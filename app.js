
// ============================================
// 1. KONFIGURASI SUPABASE
// ============================================

const SUPABASE_URL = "https://udttxgwovwhbcmoqokyr.supabase.co";
const SUPABASE_KEY = "sb_publishable_75k9vyC8uDiVSXFzmPG-ZA_kHKlAxYP";

const { createClient } = supabase;

const supabaseClient = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// Default role: murid.
// Hak akses guru hanya diberikan setelah role dikonfirmasi.
let currentUserRole = "murid";

// Menyimpan instance grafik yang sedang aktif.
let scoreChartInstance = null;

// Periode yang sedang dibuka
let activePeriod = "TO-1";

// ID data yang sedang diedit.
// null berarti sedang menambahkan data baru.
let editingRecordId = null;


// ============================================
// 2. INISIALISASI APLIKASI
// ============================================

async function initApp() {
    console.log("Initializing app...");

    const roleBadge = document.getElementById("role-badge");
    const inputSection = document.getElementById("teacher-input-section");

    try {
        // A. Periksa session login
        const {
            data: { session },
            error: sessionError
        } = await supabaseClient.auth.getSession();

        if (sessionError) {
            throw sessionError;
        }

        // Jika belum login, arahkan ke login.html
        if (!session) {
            window.location.href = "login.html";
            return;
        }

        const userEmail = session.user.email;

        console.log("Logged in:", userEmail);


        // B. Ambil role dari tabel profiles
        const {
            data: profile,
            error: profileError
        } = await supabaseClient
            .from("profiles")
            .select("role")
            .eq("email", userEmail)
            .maybeSingle();

        if (profileError) {
            throw profileError;
        }

        if (!profile) {
            throw new Error("Profil pengguna tidak ditemukan.");
        }


        // C. Normalisasi role
        // Contoh: "Guru ", "GURU", dan "guru" menjadi "guru".
        const normalizedRole = String(profile.role ?? "")
            .trim()
            .toLowerCase();


        // D. Atur tampilan berdasarkan role
        if (normalizedRole === "guru") {

            currentUserRole = "guru";

            inputSection.classList.remove("hidden");

            roleBadge.textContent =
                `Login sebagai Guru (${userEmail})`;

        } else if (normalizedRole === "murid") {

            currentUserRole = "murid";

            inputSection.classList.add("hidden");

            roleBadge.textContent =
                `Login sebagai Murid (${userEmail})`;

        } else {

            throw new Error(
                `Role tidak dikenali: "${profile.role}"`
            );
        }


        console.log("Current role:", currentUserRole);


        // E. Muat riwayat nilai
        await loadScoreHistory();

        console.log("App successfully initialized!");

    } catch (error) {

        console.error("Initialization error:", error);

        roleBadge.textContent = "Gagal memuat akun.";

        alert("Gagal menginisialisasi aplikasi: " + error.message);
    }
}


// ============================================
// 3. MEMUAT DAN MENAMPILKAN RIWAYAT NILAI
// ============================================

async function loadScoreHistory(searchKeyword = "") {

    const scoreListElement = document.getElementById("scoreList");
    const summaryElement = document.getElementById("scoreSummary");

    scoreListElement.innerHTML = `
        <li class="py-3 text-slate-500 text-sm">
            Memuat data...
        </li>
    `;

    // Query awal ke Supabase
    let query = supabaseClient
        .from("tryout_records")
        .select("*")
        .eq("period", activePeriod)
        .order("created_at", { ascending: false });


    // Filter berdasarkan nama siswa
    const keyword = searchKeyword.trim();

    if (keyword !== "") {
        query = query.ilike(
            "student_name",
            `%${keyword}%`
        );
    }


    const { data, error } = await query;


    // Jika gagal mengambil data
    if (error) {

        console.error("Gagal memuat riwayat:", error);

        summaryElement.textContent = "Gagal memuat statistik.";

        scoreListElement.innerHTML = `
            <li class="py-3 text-red-500 text-sm">
                Gagal memuat data dari server.
            </li>
        `;

        hideProgressChart();

        return;
    }


    // Jika belum ada data
    if (!data || data.length === 0) {

        summaryElement.textContent =
            "Total Data: 0 | Rata-rata Skor: 0";

        scoreListElement.innerHTML = `
            <li class="py-3 text-slate-500 text-sm">
                Belum ada data nilai tryout yang tersimpan.
            </li>
        `;

        hideProgressChart();

        return;
    }


    // Hitung statistik
    const totalSkor = data.reduce(
        (sum, item) => sum + Number(item.score || 0),
        0
    );

    const rataRata = (totalSkor / data.length).toFixed(1);

    summaryElement.textContent =
        `Total Data: ${data.length} | Rata-rata Skor: ${rataRata}`;


    // Kosongkan daftar sebelum mengisi ulang
    scoreListElement.innerHTML = "";


    // Tampilkan setiap data
    data.forEach((item) => {

        const listItem = document.createElement("li");

        listItem.className =
            "py-3 flex justify-between items-center gap-3";


        // Informasi siswa
        const info = document.createElement("div");

        const name = document.createElement("span");
        name.className = "font-bold text-slate-800";
        name.textContent = item.student_name;

        const period = document.createElement("span");
        period.className =
            "text-xs font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded";

        period.textContent = item.period;

        const score = document.createElement("strong");
        score.className = "text-blue-600 text-base";
        score.textContent = item.score;

        info.append(
            name,
            document.createTextNode(" • "),
            period,
            document.createTextNode(" • Skor: "),
            score
        );


        listItem.appendChild(info);


        // Tombol hapus hanya ditampilkan kepada guru
        if (currentUserRole === "guru") {

            const actionContainer = document.createElement("div");
            actionContainer.className = "flex gap-2";

            // Tombol Edit
            const editButton = document.createElement("button");

            editButton.textContent = "Edit";
            editButton.className =
                "bg-blue-500 hover:bg-blue-600 text-white text-xs px-3 py-1.5 rounded-md";

            editButton.addEventListener("click", () => {
                editScore(item);
            });

            // Tombol Hapus
            const deleteButton = document.createElement("button");

            deleteButton.textContent = "Hapus";
            deleteButton.className =
                "bg-red-500 hover:bg-red-600 text-white text-xs px-3 py-1.5 rounded-md";

            deleteButton.addEventListener("click", () => {
                deleteScore(item.id);
            });

            actionContainer.append(editButton, deleteButton);
            listItem.appendChild(actionContainer);
        }


        scoreListElement.appendChild(listItem);
    });


    // Perbarui grafik
    renderProgressChart(data, keyword);
}


// ============================================
// 4. GRAFIK PERKEMBANGAN NILAI
// ============================================

function hideProgressChart() {

    const chartContainer = document.getElementById("chartContainer");

    chartContainer.classList.add("hidden");

    if (scoreChartInstance) {
        scoreChartInstance.destroy();
        scoreChartInstance = null;
    }
}


function renderProgressChart(data, searchKeyword) {

    const chartContainer = document.getElementById("chartContainer");
    const chartTitle = document.getElementById("chartTitle");
    const canvas = document.getElementById("progressChart");


    // Grafik hanya muncul jika pencarian tidak kosong
    if (!searchKeyword || data.length === 0) {

        hideProgressChart();

        return;
    }


    // Pastikan hasil pencarian hanya berisi satu siswa.
    // Jika ada beberapa siswa dengan nama yang mirip,
    // jangan gabungkan nilai mereka dalam satu grafik.
    const studentNames = [
        ...new Set(
            data.map(item =>
                String(item.student_name).trim().toLowerCase()
            )
        )
    ];

    if (studentNames.length !== 1) {

        hideProgressChart();

        return;
    }


    // Urutkan data dari paling lama ke paling baru
    // Urutkan berdasarkan periode tryout, bukan waktu input
    const sortedData = [...data].sort((a, b) => {
        const periodA = Number(a.period.replace("TO-", ""));
        const periodB = Number(b.period.replace("TO-", ""));

        return periodA - periodB;
    });


    // Buat label dan data grafik
    const labels = sortedData.map(
        item => item.period
    );

    const scores = sortedData.map(
        item => Number(item.score)
    );


    // Tampilkan grafik
    chartContainer.classList.remove("hidden");

    chartTitle.textContent =
        `Grafik Perkembangan Skor: ${sortedData[0].student_name}`;


    // Hapus grafik sebelumnya
    if (scoreChartInstance) {
        scoreChartInstance.destroy();
    }


    // Buat grafik baru
    scoreChartInstance = new Chart(canvas, {

        type: "line",

        data: {

            labels: labels,

            datasets: [{

                label: "Skor TryOut UTBK",

                data: scores,

                borderColor: "#2563eb",

                backgroundColor: "rgba(37, 99, 235, 0.15)",

                borderWidth: 3,

                pointBackgroundColor: "#1d4ed8",

                pointRadius: 5,

                tension: 0.3,

                fill: true
            }]
        },

        options: {

            responsive: true,

            maintainAspectRatio: true,

            plugins: {

                legend: {
                    display: true
                }
            },

            scales: {

                y: {
                    beginAtZero: false,
                    suggestedMin: 300,
                    suggestedMax: 800
                }
            }
        }
    });
}


// FUNGSI EDIT
function editScore(item) {

    if (currentUserRole !== "guru") return;

    editingRecordId = item.id;

    document.getElementById("studentName").value =
        item.student_name;

    document.getElementById("studentScore").value =
        item.score;

    document.getElementById("examPeriod").value = 
        item.period;

    const saveButton = document.getElementById("saveScoreBtn");

    saveButton.textContent = "Simpan Perubahan";

    // Tampilkan tombol batal
    document.getElementById("cancelEditBtn").classList.remove("hidden");

    // Arahkan halaman ke form
    document.getElementById("teacher-input-section")
        .scrollIntoView({ behavior: "smooth" });
}

// fungsi batal edit
function cancelEdit() {

    editingRecordId = null;

    document.getElementById("studentName").value = "";
    document.getElementById("studentScore").value = "";

    document.getElementById("saveScoreBtn").textContent =
        "Simpan Nilai ke Database";

    document.getElementById("cancelEditBtn").classList.add("hidden");
}

// ============================================
// 5. MENYIMPAN NILAI BARU
// KHUSUS GURU
// ============================================


async function saveTryoutScore() {

    if (currentUserRole !== "guru") {
        alert("Akses ditolak.");
        return;
    }

    const nameInput = document.getElementById("studentName");
    const scoreInput = document.getElementById("studentScore");
    const periodSelect = document.getElementById("examPeriod");

    const studentName = nameInput.value.trim();
    const studentScore = Number(scoreInput.value);
    const examPeriod = periodSelect.value;

    // Validasi input
    if (
        studentName === "" ||
        scoreInput.value === "" ||
        !Number.isInteger(studentScore) ||
        studentScore < 0
    ) {
        alert("Harap isi nama siswa dan skor dengan benar!");
        return;
    }

    const saveButton = document.getElementById("saveScoreBtn");

    saveButton.disabled = true;
    saveButton.textContent = "Memproses...";

    try {

        // ==================================
        // A. MODE EDIT
        // ==================================

        if (editingRecordId !== null) {

            // Periksa apakah ada record lain
            // dengan nama dan periode yang sama.

            const { data: duplicate, error: checkError } =
                await supabaseClient
                    .from("tryout_records")
                    .select("id")
                    .ilike("student_name", studentName)
                    .eq("period", examPeriod)
                    .neq("id", editingRecordId);

            if (checkError) throw checkError;

            if (duplicate.length > 0) {
                alert(
                    `${studentName} sudah memiliki nilai pada ${examPeriod}.`
                );
                return;
            }

            // UPDATE data berdasarkan ID record lama

            const { error: updateError } = await supabaseClient
                .from("tryout_records")
                .update({
                    student_name: studentName,
                    score: studentScore,
                    period: examPeriod
                })
                .eq("id", editingRecordId);

            if (updateError) throw updateError;

            alert(
                `Berhasil! Nilai ${studentName} pada ${examPeriod} telah diperbarui.`
            );

        }

        // ==================================
        // B. MODE INPUT BARU
        // ==================================

        else {

            // Periksa duplikasi sebelum INSERT

            const { data: existingRecord, error: checkError } =
                await supabaseClient
                    .from("tryout_records")
                    .select("id")
                    .ilike("student_name", studentName)
                    .eq("period", examPeriod);

            if (checkError) throw checkError;

            if (existingRecord.length > 0) {
                alert(
                    `${studentName} sudah memiliki nilai pada ${examPeriod}.\n\nGunakan tombol Edit untuk memperbarui nilainya.`
                );
                return;
            }

            // INSERT record baru

            const { error: insertError } = await supabaseClient
                .from("tryout_records")
                .insert([{
                    student_name: studentName,
                    score: studentScore,
                    period: examPeriod
                }]);

            if (insertError) throw insertError;

            alert(
                `Berhasil! Nilai ${studentName} pada ${examPeriod} telah tersimpan.`
            );
        }

        // ==================================
        // C. RESET FORM
        // ==================================

        cancelEdit();

        // Perbarui daftar nilai

        const currentSearch =
            document.getElementById("searchStudent").value;

        await loadScoreHistory(currentSearch);

    } catch (error) {

        console.error("Gagal menyimpan nilai:", error);

        if (error.code === "23505") {
            alert(
                `Siswa ini sudah memiliki nilai pada ${examPeriod}.`
            );
        } else {
            alert("Gagal menyimpan nilai: " + error.message);
        }

    } finally {

        saveButton.disabled = false;

        // Pertahankan mode edit jika proses gagal
        if (editingRecordId !== null) {
            saveButton.textContent = "Simpan Perubahan";
        } else {
            saveButton.textContent = "Simpan Nilai ke Database";
        }
    }
}




// ============================================
// 6. MENGHAPUS NILAI
// KHUSUS GURU
// ============================================

async function deleteScore(recordId) {

    if (currentUserRole !== "guru") {
        alert("Akses ditolak.");
        return;
    }


    const yakin = confirm(
        "Yakin ingin menghapus data nilai ini?"
    );

    if (!yakin) {
        return;
    }


    try {

        const { error } = await supabaseClient
            .from("tryout_records")
            .delete()
            .eq("id", recordId);


        if (error) {
            throw error;
        }


        // Perbarui daftar setelah penghapusan
        const currentSearch =
            document.getElementById("searchStudent").value;

        await loadScoreHistory(currentSearch);


    } catch (error) {

        console.error("Gagal menghapus data:", error);

        alert("Gagal menghapus data: " + error.message);
    }
}


// ============================================
// 7. EVENT LISTENERS
// ============================================


// Tombol simpan
document
    .getElementById("saveScoreBtn")
    .addEventListener("click", saveTryoutScore);


// Pencarian siswa
document
    .getElementById("searchStudent")
    .addEventListener("input", (event) => {

        loadScoreHistory(event.target.value);

    });


// Tombol logout
document
    .getElementById("btn-logout")
    .addEventListener("click", async () => {

        const { error } = await supabaseClient.auth.signOut();

        if (error) {
            alert("Gagal logout: " + error.message);
            return;
        }

        window.location.href = "login.html";
    });

document.querySelectorAll(".period-tab").forEach((tab) => {
    tab.addEventListener("click", async () => {

        // Ganti periode aktif
        activePeriod = tab.dataset.period;

        // Ubah tampilan tab
        document.querySelectorAll(".period-tab").forEach((item) => {
            item.classList.remove("active");
        });

        tab.classList.add("active");

        // Perbarui label
        document.getElementById("active-period-label").textContent =
            `Menampilkan data ${activePeriod}`;

        // Reset pencarian
        document.getElementById("searchStudent").value = "";

        // Muat data periode baru
        await loadScoreHistory();
    });

document
    .getElementById("cancelEditBtn")
    .addEventListener("click", cancelEdit);
});


// ============================================
// 8. JALANKAN APLIKASI
// ============================================

initApp();
