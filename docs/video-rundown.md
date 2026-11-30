# Rundown Video Presentasi & Langkah Demo ChainWaste

Dokumen ini menyusun rundown video presentasi berdurasi **7–10 menit** beserta daftar langkah persiapan dan perintah demo yang dapat diulang secara konsisten oleh **Muhammad Wahyu Hidayat (2310101015)** dan **Jonathan Axel T (2310101012)**.

---

## 1. Pembagian Waktu & Struktur Rundown (Total: ~8–10 Menit)

| Waktu | Durasi | Pembicara | Segmen | Poin Utama yang Ditampilkan & Dijelaskan |
| --- | --- | --- | --- | --- |
| `00:00 - 01:30` | 1,5 menit | **Wahyu** | **Masalah Limbah B3 & Alasan Blockchain Konsorsium** | Menjelaskan risiko manipulasi manifest limbah B3 pada sistem terpusat (tumpahan ilegal/"fly-tipping", selisih timbangan, pemalsuan dokumen) serta alasan memilih jaringan privat konsorsium dibanding blockchain publik maupun database terpusat. |
| `01:30 - 03:00` | 1,5 menit | **Wahyu** | **Arsitektur 4 Lapis AF3, Pemetaan Aktor, & Konsensus QBFT** | Menunjukkan diagram arsitektur 4 lapis (Lapisan Sumber Data/IoT, Lapisan Smart Contract & Aplikasi, Lapisan Konsensus QBFT 7 Validator + 1 RPC, Lapisan Penyimpanan On-Chain & Off-Chain), perbedaan role aplikasi di `ChainWasteRegistry` vs validator di jaringan Besu, serta aturan quorum **5 dari 7 validator** ($2f + 1$). |
| `03:00 - 05:00` | 2,0 menit | **Jonathan** | **Live Demo 1: Akun Aktif & Alur Normal (`Created -> Treated`)** | Menjalankan `accounts` untuk menunjukkan `rpcUrl`, `chainId`, alamat kontrak, dan role aktif. Membuat manifest baru (`10.000 kg`), pencatatan berat pengambilan (`10.000 kg`) + segel, konfirmasi pengangkut (`InTransit`), pencatatan berat tiba (`9.800 kg`, selisih 2% <= 5%), konfirmasi penerimaan (`Received`), hingga penyelesaian pengolahan (`Treated`) beserta receipt, `txHash`, dan `audit` trail. |
| `05:00 - 06:15` | 1,25 menit | **Jonathan** | **Live Demo 2: Penolakan Akses & Verifikasi Dokumen (Asli vs Diubah)** | Mendemokan satu transaksi ditolak karena role tidak sesuai (`--as transporter create ...` -> `AccessControlUnauthorizedAccount`). Mendemokan verifikasi hash Keccak-256 dengan `verify` pada `cli/demo/manifest-asli.txt` (`matches: true`) dan `cli/demo/manifest-diubah.txt` (`matches: false`). |
| `06:15 - 07:45` | 1,5 menit | **Jonathan** | **Live Demo 3: Skenario Anomali Berat (`10.000 kg vs 1.000 kg`) sampai Flag Ditutup** | Membuat manifest anomali (`10.000 kg`), mencatat berat tiba `1.000 kg` (selisih 90% > toleransi 5%). Saat pengolah menjalankan `receive`, event `AnomalyDetected` muncul dan `flagged = true`. Menunjukkan pengolah ditolak saat mencoba `treat` (`FlagStillOpen`), lalu auditor menjalankan `resolve` dengan berita acara resolusi hingga pengolah berhasil menyelesaikan `treat`. |
| `07:45 - 09:15` | 1,5 menit | **Wahyu & Jonathan** | **Bukti Uji Konsensus (Validator Berhenti & Pulih), Benchmark, & Keterbatasan** | Wahyu menampilkan hasil benchmark (30 sampel transaksi, `gasUsed` vs biaya 0 wei, rata-rata latensi ~4,2 detik) dan bukti eksperimen crash fault QBFT (1 & 2 validator mati blok tetap jalan; 3 validator mati blok berhenti di blok 222 karena hanya 4/7 aktif; blok 223 teramati sekitar 71 detik setelah observasi pemulihan dimulai). Keduanya menutup dengan penjelasan keterbatasan prototipe (oracle timbangan disimulasikan, tata kelola validator on-chain terpisah dari header blok Besu). |

---

## 2. Persiapan Sebelum Rekaman (Pre-Flight Checklist)

Jalankan langkah berikut dari terminal PowerShell di root repositori sebelum memulai rekaman agar jaringan, akun uji, seed data, dan berkas dokumen siap tanpa jeda lama:

```powershell
# 1. Pastikan dependensi dan kontrak sudah terkompilasi serta lulus seluruh 20 tes
npm.cmd ci
npx.cmd hardhat test

# 2. Nyalakan jaringan Besu QBFT (7 validator + 1 RPC) dan deploy kontrak + seed
node network/start.mjs
node network/deploy.mjs

# 3. Simpan konfigurasi deployment ke variabel PowerShell untuk kemudahan perintah demo
$deployment = Get-Content network/generated/deployment.json -Raw | ConvertFrom-Json

# 4. Pastikan keenam berkas demo tersedia di cli/demo/
Get-ChildItem cli/demo/
```

> **Catatan Alternatif (Tanpa Docker):** Jika mendemokan Checkpoint 1 (Hardhat lokal) sebelum beralih ke Besu, jalankan satu perintah `demo-hardhat` berikut (karena mode Hardhat membuat chain in-memory baru setiap proses dijalankan):
> ```powershell
> node cli/chainwaste.ts demo-hardhat
> ```

---

## 3. Skrip Perintah Live Demo yang Dapat Diulang (Bagian Jonathan)

### Tahap A — Tampilkan Konfigurasi Jaringan, Akun, dan Role Aktif

```powershell
node cli/chainwaste.ts accounts
```

### Tahap B — Skenario 1: Manifest Normal Mencapai `Treated` (10.000 kg -> 9.800 kg)

```powershell
# 1. Pabrik membuat manifest dengan dokumen asli (10.000 kg)
node cli/chainwaste.ts create $deployment.accounts.transporter $deployment.accounts.processor B3-DEMO 10000 cli/demo/manifest-asli.txt

# Set $idNormal sesuai manifestId yang muncul pada output receipt (misal 2)
$idNormal = 2

# 2. Oracle mencatat berat pengambilan 10.000 kg dan hash segel
node cli/chainwaste.ts pickup-weight $idNormal 10000 cli/demo/seal.txt

# 3. Pengangkut mengonfirmasi pengambilan (Status: Created -> InTransit)
node cli/chainwaste.ts pickup $idNormal

# 4. Oracle mencatat berat tiba di fasilitas pengolah (9.800 kg, selisih 2% <= 5%)
node cli/chainwaste.ts received-weight $idNormal 9800

# 5. Pengolah mengonfirmasi penerimaan (Status: InTransit -> Received, flagged: false)
node cli/chainwaste.ts receive $idNormal

# 6. Pengolah mengonfirmasi pengolahan selesai dengan bukti pengolahan (Status: Received -> Treated)
node cli/chainwaste.ts treat $idNormal cli/demo/proof.txt

# 7. Tampilkan state akhir manifest dan histori event (audit trail)
node cli/chainwaste.ts show $idNormal
node cli/chainwaste.ts audit $idNormal
```

### Tahap C — Skenario 2: Transaksi Ditolak (Akses Ditolak / Role Salah)

```powershell
# Akun pengangkut mencoba memanggil fungsi pembuatan manifest milik pabrik penghasil
node cli/chainwaste.ts --as transporter create $deployment.accounts.transporter $deployment.accounts.processor B3-ILEGAL 10000 cli/demo/manifest-asli.txt
# Menampilkan pesan jelas: AccessControlUnauthorizedAccount: The account does not have the required role.
```

### Tahap D — Skenario 3: Anomali Berat (10.000 kg vs 1.000 kg) sampai Flag Ditutup

```powershell
# 1. Pabrik membuat manifest baru
node cli/chainwaste.ts create $deployment.accounts.transporter $deployment.accounts.processor B3-ANOMALY 10000 cli/demo/manifest-asli.txt

# Set $idAnomaly sesuai manifestId yang muncul pada output receipt (misal 3)
$idAnomaly = 3

# 2. Pengambilan normal 10.000 kg
node cli/chainwaste.ts pickup-weight $idAnomaly 10000 cli/demo/seal.txt
node cli/chainwaste.ts pickup $idAnomaly

# 3. Oracle mencatat berat tiba hanya 1.000 kg (selisih 90% > toleransi 5%)
node cli/chainwaste.ts received-weight $idAnomaly 1000

# 4. Pengolah mengonfirmasi penerimaan -> memicu event AnomalyDetected dan membuka flag
node cli/chainwaste.ts receive $idAnomaly
node cli/chainwaste.ts show $idAnomaly

# 5. Pengolah mencoba langsung mengolah -> DITOLAK karena flag masih terbuka
node cli/chainwaste.ts treat $idAnomaly cli/demo/proof.txt
# Menampilkan pesan jelas: FlagStillOpen: The auditor must resolve the flag before processing can continue.

# 6. Auditor menutup flag anomali dengan berita acara resolusi
node cli/chainwaste.ts resolve $idAnomaly cli/demo/resolution.txt

# 7. Setelah flag ditutup, pengolah berhasil menyelesaikan pengolahan hingga Treated
node cli/chainwaste.ts treat $idAnomaly cli/demo/proof.txt
node cli/chainwaste.ts show $idAnomaly
node cli/chainwaste.ts audit $idAnomaly
```

### Tahap E — Skenario 4: Verifikasi File Asli vs File yang Diubah

```powershell
# 1. Verifikasi dengan dokumen asli -> matches: true
node cli/chainwaste.ts verify $idNormal cli/demo/manifest-asli.txt

# 2. Verifikasi dengan dokumen yang telah diubah isinya -> matches: false (exit code 1)
node cli/chainwaste.ts verify $idNormal cli/demo/manifest-diubah.txt
```

---

## 4. Pemeriksaan Bukti Validator Berhenti & Pulih (Bagian Wahyu)

Untuk menunjukkan bukti uji konsensus QBFT pada video:
1. Tampilkan tabel dan log di [`docs/testing-results.md`](testing-results.md) atau jalankan skrip eksperimen:
   ```powershell
   node scripts/experiments/quorum.mjs
   ```
2. Tunjukkan bahwa saat 1 dan 2 validator dihentikan (tersisa 6 dan 5 validator aktif), blok tetap bertambah karena memenuhi ambang quorum blok QBFT $\lceil \frac{2 \times 7}{3} \rceil = 5$ (atau $\lfloor \frac{2 \times 7}{3} \rfloor + 1 = 5$).
3. Tunjukkan bahwa saat validator ketiga dihentikan (hanya 4 validator aktif), produksi blok berhenti total pada blok 222 selama jendela observasi 25 detik. Setelah ketiga validator dinyalakan kembali, blok baru (blok 223) teramati sekitar 71 detik setelah observasi pemulihan dimulai.
