# ChainWaste — Sistem Pelacakan Manifest Limbah B3 Berbasis Konsorsium QBFT

Prototipe pelacakan siklus hidup manifest limbah Bahan Berbahaya dan Beracun (B3) untuk Penilaian Sumatif (UAS) **Blockchain Technology**, **Pradita University**. ChainWaste mengimplementasikan rancangan arsitektur **AF3** ke dalam jaringan privat **Hyperledger Besu QBFT**, smart contract berbasis Role-Based Access Control (RBAC), dan aplikasi **CLI TypeScript + ethers.js** (dilengkapi dashboard web lokal).

---

## 1. Masalah Limbah B3 & Alasan Blockchain Konsorsium

### Permasalahan Pengelolaan Limbah B3
Rantai pasok limbah B3 melibatkan banyak entitas independen: pabrik penghasil (*generator*), perusahaan pengangkut (*transporter*), fasilitas pengolah akhir (*processor*), auditor independen, serta regulator pemerintah (KLHK/penegak hukum). Pada sistem pelaporan konvensional atau basis data terpusat:
1. **Manipulasi Berat & Pembuangan Ilegal (*Fly-Tipping*):** Limbah yang diangkut dari pabrik (misalnya 10.000 kg) dapat dibuang sebagian di tengah jalan dan hanya diterima sebagian kecil (misalnya 1.000 kg) di fasilitas pengolah tanpa deteksi otomatis yang menghentikan proses.
2. **Pemalsuan Dokumen Manifest & Bukti Olah:** Berkas manifest atau berita acara pengolahan dapat diubah secara sepihak setelah serah terima (*post-factum tampering*).
3. **Ketergantungan pada Satu Pengelola (*Single Point of Trust/Failure*):** Basis data terpusat dikendalikan oleh satu administrator yang dapat mengubah riwayat log tanpa konsensus lintas institusi.

### Mengapa Blockchain Konsorsium (Permissioned)?
- **Dibanding Basis Data Terpusat:** Blockchain konsorsium mendistribusikan validasi blok dan penyimpanan state ke tujuh institusi berbeda. Setiap perubahan status manifest dan pencatatan berat direkam melalui transaksi bertanda tangan kriptografis yang tidak dapat dihapus sepihak.
- **Dibanding Blockchain Publik:** Data operasional limbah B3 memerlukan kepatuhan regulasi, identitas aktor yang terverifikasi (melalui pendaftaran oleh Regulator), finalitas blok instan tanpa risiko *fork*, serta biaya gas nol (*free gas*) dengan throughput dan latensi yang terprediksi.

---

## 2. Arsitektur Empat Lapis (AF3)

```mermaid
flowchart TB
    subgraph L1["Lapis 1: Sumber Data & Dokumen Off-Chain"]
        A1["Timbangan Jembatan & Sensor Segel IoT (Simulasi Oracle)"]
        A2["Berkas Fisik/Digital Manifest B3, Segel, & Berita Acara"]
    end

    subgraph L2["Lapis 2: Antarmuka Aplikasi & Integrasi Klien"]
        B1["CLI TypeScript (cli/chainwaste.ts) & ethers.js v6"]
        B2["Dashboard Web Lokal (web/server.mjs) & Penghitung Hash Keccak-256"]
    end

    subgraph L3["Lapis 3: Smart Contract & Tata Kelola Aplikasi (EVM London)"]
        C1["ChainWasteRegistry.sol (RBAC, State Machine Manifest, Deteksi Anomali Berat)"]
        C2["ValidatorGovernance.sol (Voting Proposal Validator 2/3 + 1 & Batas Sektor)"]
    end

    subgraph L4["Lapis 4: Jaringan Konsensus & Penyimpanan Konsorsium"]
        D1["Hyperledger Besu 26.2.0 — Konsensus QBFT (7 Node Validator + 1 Node RPC)"]
        D2["Ledger On-Chain (State Manifest, Hash Keccak-256, & Event Log Audit Trail)"]
    end

    A1 --> B1
    A2 --> B1
    A2 --> B2
    B1 --> C1
    B2 --> C1
    C1 --> D1
    C2 --> D1
    D1 --> D2
```

1. **Lapis 1 — Sumber Data & Penyimpanan Off-Chain:** Timbangan pengambil/penerima dan segel kontainer disimulasikan melalui akun Oracle. Dokumen asli disimpan secara off-chain sementara sidik jari kriptografinya (`keccak256` dari byte file) dikirim ke blockchain.
2. **Lapis 2 — Aplikasi & Klien (`ethers.js`):** CLI TypeScript (`cli/chainwaste.ts`) dan dashboard web memvalidasi input pengguna, menghitung hash dokumen lokal, menandatangani transaksi sesuai peran aktif, serta merekonstruksi jejak audit dari event log dan metadata blok.
3. **Lapis 3 — Smart Contract:**
   - `ChainWasteRegistry.sol`: Mengelola pendaftaran aktor (`AccessControl`), menegakkan urutan siklus hidup manifest `Created -> InTransit -> Received -> Treated` dengan flag audit terpisah (`flagged`), memvalidasi pengangkut/pengolah yang ditugaskan, dan secara otomatis memblokir pengolahan apabila selisih berat pengambilan vs penerimaan melebihi toleransi (default 5% / 500 bps) hingga diselesaikan oleh Auditor.
   - `ValidatorGovernance.sol`: Mencatat keputusan tata kelola konsorsium on-chain, membatasi maksimal 2 validator per sektor, dan mewajibkan 5 suara dari 7 validator awal untuk mengeksekusi perubahan anggota.
4. **Lapis 4 — Jaringan & Konsensus QBFT:** Jaringan privat Docker Compose yang menjalankan 7 node validator QBFT dan 1 node RPC non-validator pada `chainId: 31370`, target EVM `london`, dan `blockperiodseconds: 2`.

---

## 3. Pemetaan Aktor/Role & Mekanisme Konsensus QBFT

### Perbedaan Role di Smart Contract vs Peran Validator/Node di Jaringan
Dalam arsitektur ChainWaste, terdapat pemisahan tegas antara **hak akses transaksi bisnis (layer aplikasi)** dan **pembuat/pemvalidasi blok (layer konsensus jaringan)**:

| Kategori | Entitas / Role | Tanggung Jawab | Implementasi Teknis |
| --- | --- | --- | --- |
| **Role Aplikasi (`ChainWasteRegistry`)** | `REGULATOR_ROLE` | Mendaftarkan/mencabut role aktor dan mengatur persentase toleransi berat (`setTolerance`) | Dikontrol melalui OpenZeppelin `AccessControl` di smart contract |
| **Role Aplikasi (`ChainWasteRegistry`)** | `GENERATOR_ROLE` | Pabrik penghasil limbah yang membuat manifest (`createManifest`) dan menunjuk pengangkut & pengolah | Hanya alamat dengan role aktif yang dapat mengirim transaksi pembuatan |
| **Role Aplikasi (`ChainWasteRegistry`)** | `IOT_ORACLE_ROLE` | Akun oracle yang mensimulasikan timbangan jembatan & sensor segel (`recordPickupWeight`, `recordReceivedWeight`) | Blockchain mencatat data berat dan hash segel yang dikirim oleh akun oracle terdaftar |
| **Role Aplikasi (`ChainWasteRegistry`)** | `TRANSPORTER_ROLE` | Mengonfirmasi pengambilan manifest yang ditugaskan kepadanya (`confirmPickup`) | Diverifikasi terhadap `item.transporter == msg.sender` |
| **Role Aplikasi (`ChainWasteRegistry`)** | `PROCESSOR_ROLE` | Mengonfirmasi penerimaan (`confirmReceipt`) dan penyelesaian pengolahan (`markTreated`) | Diverifikasi terhadap `item.processor == msg.sender` dan `flagged == false` |
| **Role Aplikasi (`ChainWasteRegistry`)** | `AUDITOR_ROLE` | Menandai manifest secara manual (`flagManually`) dan menutup flag anomali (`resolveFlag`) | Satu-satunya peran yang dapat membuka blokir manifest berstatus `flagged` |
| **Node Konsensus (Jaringan Besu)** | **7 Validator QBFT** (`val-regulator`, `val-gakkum`, `val-industri`, `val-pengolah-a`, `val-pengolah-b`, `val-auditor`, `val-universitas`) | Mengusulkan dan menandatangani blok setiap 2 detik melalui konsensus QBFT | Kunci konsensus node didefinisikan pada `extraData` genesis Besu; membatasi maks. 2 validator pada sektor Pengolah |
| **Node Akses (Jaringan Besu)** | **1 Node RPC** (`rpc`) | Mereplikasi blok dan melayani permintaan JSON-RPC klien (`127.0.0.1:8545`) tanpa ikut voting konsensus | Memisahkan beban query aplikasi dari node validator |

### Konsensus QBFT & Quorum 5 dari 7
QBFT (*Quorum Byzantine Fault Tolerance*) memberikan finalitas blok langsung (*instant finality*) dan toleran terhadap hingga $f = \lfloor \frac{N - 1}{3} \rfloor$ node gagal/Byzantine. Dengan $N = 7$ validator:
- **Toleransi Kegagalan Maksimum ($f$):** $\lfloor \frac{7 - 1}{3} \rfloor = 2$ validator.
- **Quorum Minimum:** $\lceil \frac{2 \times 7}{3} \rceil = 5$ (setara dengan $\lfloor \frac{2 \times 7}{3} \rfloor + 1 = 5$) tanda tangan validator.
- Jaringan tetap memproduksi blok saat 1 atau 2 validator mati, dan berhenti memproduksi blok baru saat 3 validator mati (tersisa 4 validator aktif < 5).

---

## 4. Instalasi, Deployment, dan Konfigurasi

### Prasyarat
- **Node.js** v22 atau v24+ dan **npm**
- **Git**
- **Docker Desktop** (mode Linux containers) untuk menjalankan jaringan Besu 8 node

### Langkah Instalasi dari Clone Bersih (Windows PowerShell)

```powershell
git clone https://github.com/Keivysualize/chainwaste.git
Set-Location chainwaste
npm.cmd ci
npx.cmd hardhat test
```

### Menjalankan Jaringan Besu & Deployment Kontrak

```powershell
# 1. Buat genesis, kunci node, akun demo, dan jalankan 8 container Besu
node network/start.mjs

# 2. Deploy ChainWasteRegistry & ValidatorGovernance, seed role aktor, dan buat manifest awal
node network/deploy.mjs
```

### Struktur Konfigurasi Jaringan
- `network/settings.mjs`: Menyimpan konstanta `chainId` (`31370`), `rpcUrl` (`http://127.0.0.1:8545`), image Besu (`hyperledger/besu:26.2.0`), daftar 7 validator beserta sektornya, dan pemetaan role aktor.
- `network/generated/deployment.json` (dibuat otomatis di luar Git): Menyimpan `rpcUrl`, `chainId`, `genesisHash`, alamat kontrak `ChainWasteRegistry` dan `ValidatorGovernance`, daftar alamat akun tiap role, serta `demoManifestId`.
- `network/generated/accounts.json` (dibuat otomatis di luar Git): Menyimpan pasangan alamat dan *private key* lokal untuk masing-masing role demo.

Detail manajemen container dan troubleshooting jaringan tersedia di [`network/README.md`](network/README.md).

---

## 5. Cara Memakai CLI & Dashboard Web

### A. Menjalankan CLI di Hardhat Lokal (Checkpoint 1 — Tanpa Docker)
Mode Hardhat in-process membuat chain simulasi baru di memori untuk setiap proses, sehingga fallback tanpa Docker dijalankan melalui satu perintah `demo-hardhat` yang mengeksekusi seluruh skenario (alur normal, verifikasi dokumen asli vs diubah, anomali berat sampai resolusi auditor, dan penolakan akses) sekaligus. Untuk menjalankan perintah CLI satu per satu secara terpisah (`create`, `show`, `verify`, dll.), gunakan jaringan Besu pada bagian B.

```powershell
node cli/chainwaste.ts demo-hardhat
```

### B. Menjalankan CLI di Jaringan Besu QBFT (Checkpoint 2)

```powershell
# Menampilkan daftar perintah CLI
node cli/chainwaste.ts --help

# Menampilkan konfigurasi RPC, chain ID, alamat kontrak, serta akun dan role aktif
node cli/chainwaste.ts accounts

# Mengambil alamat akun dari konfigurasi deployment
$deployment = Get-Content network/generated/deployment.json -Raw | ConvertFrom-Json

# 1. Alur Normal (10.000 kg -> 9.800 kg, selisih 2% <= 5%)
node cli/chainwaste.ts create $deployment.accounts.transporter $deployment.accounts.processor B3-DEMO 10000 cli/demo/manifest-asli.txt
# (Ganti $id dengan manifestId dari output JSON, misalnya 2)
$id = 2
node cli/chainwaste.ts pickup-weight $id 10000 cli/demo/seal.txt
node cli/chainwaste.ts pickup $id
node cli/chainwaste.ts received-weight $id 9800
node cli/chainwaste.ts receive $id
node cli/chainwaste.ts treat $id cli/demo/proof.txt
node cli/chainwaste.ts show $id
node cli/chainwaste.ts audit $id

# 2. Verifikasi Dokumen (Versi Asli vs Versi yang Diubah)
node cli/chainwaste.ts verify $id cli/demo/manifest-asli.txt     # matches: true
node cli/chainwaste.ts verify $id cli/demo/manifest-diubah.txt   # matches: false (exit code 1)

# 3. Alur Anomali Berat (10.000 kg -> 1.000 kg) & Resolusi Auditor
node cli/chainwaste.ts create $deployment.accounts.transporter $deployment.accounts.processor B3-ANOMALY 10000 cli/demo/manifest-asli.txt
# (Misalkan manifestId baru adalah 3)
$idAnomaly = 3
node cli/chainwaste.ts pickup-weight $idAnomaly 10000 cli/demo/seal.txt
node cli/chainwaste.ts pickup $idAnomaly
node cli/chainwaste.ts received-weight $idAnomaly 1000
node cli/chainwaste.ts receive $idAnomaly                        # Memicu AnomalyDetected & membuka flag
node cli/chainwaste.ts treat $idAnomaly cli/demo/proof.txt       # Ditolak: FlagStillOpen
node cli/chainwaste.ts resolve $idAnomaly cli/demo/resolution.txt
node cli/chainwaste.ts treat $idAnomaly cli/demo/proof.txt       # Berhasil: status Treated

# 4. Contoh Penolakan Akses (Role Salah)
node cli/chainwaste.ts --as transporter create $deployment.accounts.transporter $deployment.accounts.processor B3-ERR 10000 cli/demo/manifest-asli.txt
# Ditolak: AccessControlUnauthorizedAccount: The account does not have the required role.
```

Panduan CLI selengkapnya tersedia di [`cli/README.md`](cli/README.md) dan panduan rundown demo video tersedia di [`docs/video-rundown.md`](docs/video-rundown.md).

### C. Menjalankan Dashboard Web Lokal
Setelah Besu dan kontrak aktif, jalankan `node web/server.mjs` dan buka `http://127.0.0.1:4173/`. Lihat [`web/README.md`](web/README.md).

---

## 6. Cara Menjalankan Tes & Hasil Pengujian

### Menjalankan Unit Test & Integration Test (Hardhat)

```powershell
npx.cmd hardhat test
```

Seluruh **20 pengujian** lulus (3 Solidity test + 17 Mocha/TypeScript test):
- **`test/ChainWasteRegistry.ts` (7 tes):** Siklus hidup manifest `Created -> Treated`, penolakan akun tanpa role/dicabut, validasi input berat/hash nol, penegakan aktor yang ditugaskan & urutan status, batas toleransi tepat 5%, pemblokiran otomatis saat anomali berat hingga resolusi auditor, serta flag manual auditor.
- **`test/ValidatorGovernance.ts` (3 tes):** Pembatasan maksimal 2 validator per sektor, kewajiban 5 suara unik dari 7 validator, pencegahan eksekusi ulang, dan pembatalan proposal lama (*stale proposal*) saat keanggotaan berubah.
- **`test/ChainWasteCli.ts` (5 tes):** Validasi input CLI sebelum kirim transaksi, pendaftaran aktor oleh regulator & daftar akun aktif, eksekusi CLI end-to-end hingga `Treated` + audit trail + verifikasi file asli vs diubah, penanganan anomali berat `10.000 kg -> 1.000 kg` hingga resolusi auditor, serta pesan error yang jelas untuk role salah (`AccessControlUnauthorizedAccount`), aktor tidak ditugaskan (`WrongActor`), dan status salah (`WrongStatus`).
- **Tes Template Counter (5 tes):** 3 tes Solidity (`Counter.t.sol`) dan 2 tes Mocha (`Counter.ts`).

### Hasil Benchmark & Eksperimen Konsensus Besu (dari Wahyu)

Untuk menjalankan ulang eksperimen di jaringan Besu yang sedang aktif:

```powershell
node scripts/experiments/benchmark.mjs
node scripts/experiments/quorum.mjs
```

1. **Konsumsi Gas & Latensi (30 Sampel Transaksi pada 5 Manifest sampai `Treated`):**
   - `createManifest`: rata-rata **267.530 gas** (latensi rata-rata **4.200 ms**)
   - `recordPickupWeight`: rata-rata **81.662 gas** (latensi rata-rata **4.191 ms**)
   - `confirmPickup`: rata-rata **60.183 gas** (latensi rata-rata **4.207 ms**)
   - `recordReceivedWeight`: rata-rata **58.796 gas** (latensi rata-rata **4.210 ms**)
   - `confirmReceipt`: rata-rata **48.011 gas** (latensi rata-rata **4.206 ms**)
   - `markTreated`: rata-rata **65.305 gas** (latensi rata-rata **4.199 ms**)
   - Rentang latensi keseluruhan (pengiriman transaksi hingga receipt): minimum **4.140 ms**, rata-rata **4.202 ms**, maksimum **4.266 ms** pada `chainId: 31370` dengan `blockperiodseconds: 2`. Biaya transaksi adalah **0 wei** karena konfigurasi *free gas*, namun `gasUsed` tetap diukur secara akurat dari receipt.
2. **Uji Konsensus QBFT (*Crash Fault*):**
   - Semua 7 validator aktif: blok bertambah (`217 -> 218`).
   - 1 validator dihentikan (6 aktif): blok bertambah (`219 -> 220`).
   - 2 validator dihentikan (5 aktif, tepat di ambang quorum): blok bertambah (`221 -> 222`).
   - 3 validator dihentikan (4 aktif, di bawah quorum 5/7): nomor blok **tetap di 222** selama 25 detik jendela observasi.
   - Ketiga validator dinyalakan kembali: blok baru (**blok 223**) teramati sekitar **71 detik** setelah observasi pemulihan dimulai.

Rincian lengkap tersedia di [`docs/testing-results.md`](docs/testing-results.md) dan pembagian kontribusi anggota tercatat di [`CONTRIBUTIONS.md`](CONTRIBUTIONS.md).

---

## 7. Keterbatasan Prototipe

1. **Simulasi Oracle Timbangan & Segel:** Akun `IOT_ORACLE_ROLE` mensimulasikan pembacaan jembatan timbang dan sensor segel. Blockchain menjamin integritas dan keterlacakan data setelah dicatat on-chain, namun keaslian pembacaan fisik awal di dunia nyata tetap memerlukan perangkat keras IoT berpenandatangan kriptografis (*secure enclave*).
2. **Pemisahan Tata Kelola Kontrak dan Header Blok Besu:** `ValidatorGovernance.sol` mencatat proposal dan pemungutan suara validator di layer aplikasi, namun pergantian set validator aktif pada konsensus QBFT Besu masih mengikuti daftar validator pada header blok/konfigurasi node dan belum dihubungkan ke mode *smart contract validator selection* Besu.
3. **Kontrol Akses Jaringan Lokal:** Endpoint JSON-RPC diikat ke `127.0.0.1:8545` dan komunikasi antar-node menggunakan daftar `static-nodes.json` pada subnet Docker terisolasi dengan `--discovery-enabled=false`. Fitur *node/account permissioning allowlist* tingkat protokol Besu dan *rate limiting* RPC belum diaktifkan pada lingkungan demo lokal.
4. **Cakupan Uji Konsensus:** Eksperimen penghentian container validator menguji skenario *crash fault* (node berhenti merespons) pada satu mesin host, bukan serangan Byzantine aktif dengan pengiriman pesan konsensus palsu.

---

## 8. Lisensi Proyek

File smart contract Solidity (`contracts/ChainWasteRegistry.sol` dan `contracts/ValidatorGovernance.sol`) mencantumkan header `SPDX-License-Identifier: MIT`. Untuk repositori proyek secara keseluruhan, belum ada berkas `LICENSE` terpisah di root karena proyek ini disusun sebagai prototipe akademik penilaian sumatif (UAS) Blockchain Technology di Pradita University.
