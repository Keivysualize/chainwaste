# ChainWaste CLI (TypeScript & ethers.js)

Antarmuka baris perintah (CLI) ChainWaste ditulis dalam **TypeScript** (`cli/chainwaste.ts`) dengan kompatibilitas wrapper `cli/chainwaste.mjs` dan menggunakan **ethers.js v6**.

CLI membaca konfigurasi jaringan (`rpcUrl`, `chainId`, alamat kontrak `ChainWasteRegistry`, dan akun demo) dari `network/generated/deployment.json` serta `network/generated/accounts.json`, atau dapat dijalankan langsung pada simulasi **Hardhat lokal** tanpa memerlukan container Docker menggunakan perintah `demo-hardhat` atau opsi `--network hardhat`.

## Berkas Demo yang Tersedia

Folder `cli/demo/` telah menyediakan berkas uji siap pakai untuk verifikasi dokumen (Keccak-256) dan pencatatan bukti:

| Berkas | Fungsi |
| --- | --- |
| `cli/demo/manifest-asli.txt` | Dokumen manifest B3 versi asli (10.000 kg) untuk pencatatan `docHash` on-chain |
| `cli/demo/manifest-diubah.txt` | Dokumen manifest B3 versi yang sudah dimanipulasi off-chain (berat diubah menjadi 1.000 kg) untuk uji deteksi pemalsuan (`matches: false`) |
| `cli/demo/seal.txt` | Berkas segel fisik kontainer saat pengambilan limbah oleh pengangkut |
| `cli/demo/proof.txt` | Berita acara bukti pengolahan limbah B3 (`treatmentProofHash`) |
| `cli/demo/reason.txt` | Catatan alasan penandaan manual oleh auditor (`flagManually`) |
| `cli/demo/resolution.txt` | Berita acara resolusi anomali berat oleh auditor (`resolveFlag`) |

## Daftar Perintah

Jalankan dari root repositori:

```powershell
node cli/chainwaste.ts --help
```

| Perintah | Aktor Default | Deskripsi |
| --- | --- | --- |
| `accounts` | — (Read) | Menampilkan konfigurasi jaringan aktif (`rpcUrl`, `chainId`, alamat kontrak) beserta alamat akun dan status role |
| `register <role> <address>` | Regulator | Mendaftarkan alamat akun ke role (`generator`, `transporter`, `processor`, `auditor`, atau `oracle`) |
| `create <transporter> <processor> <waste-code> <kg> <document>` | Pabrik (`generator`) | Membuat manifest baru, menghitung `keccak256` dari file dokumen, dan menampilkan ID manifest baru |
| `pickup-weight <id> <kg> <seal-file>` | Oracle (`oracle`) | Mencatat berat timbangan saat pengambilan dan hash file segel |
| `pickup <id>` | Pengangkut (`transporter`) | Mengonfirmasi pengambilan limbah (`Created -> InTransit`) |
| `received-weight <id> <kg>` | Oracle (`oracle`) | Mencatat berat timbangan saat limbah tiba di fasilitas pengolah |
| `receive <id>` | Pengolah (`processor`) | Mengonfirmasi penerimaan (`InTransit -> Received`); memicu `AnomalyDetected` & membuka flag jika selisih > toleransi 5% |
| `treat <id> <proof-file>` | Pengolah (`processor`) | Mengonfirmasi penyelesaian pengolahan (`Received -> Treated`) dengan hash bukti pengolahan |
| `flag <id> <reason-file>` | Auditor (`auditor`) | Menandai manifest secara manual untuk audit dengan hash alasan |
| `resolve <id> <note-file>` | Auditor (`auditor`) | Menutup flag anomali dengan hash catatan berita acara resolusi |
| `show <id>` | — (Read) | Menampilkan detail lengkap manifest berdasarkan ID |
| `audit <id>` | — (Read) | Menampilkan jejak audit (histori event) menurut urutan blok/log, jenis aksi, alamat pengirim (`tx.from`), dan waktu blok ISO-8601 |
| `verify <id> <document>` | — (Read) | Menghitung `keccak256` dari byte file dokumen dan mencocokkannya dengan `docHash` on-chain |
| `demo-hardhat` | Semua Peran | Menjalankan seluruh skenario demo end-to-end (alur normal, verifikasi dokumen asli vs diubah, anomali berat sampai resolusi, dan penolakan akses) di Hardhat lokal |

### Opsi Tambahan

- `--network <besu|hardhat>`: Memilih jaringan target (`besu` secara default, atau `hardhat` untuk simulasi in-memory). **Catatan:** Mode `hardhat` membuat instance jaringan in-process baru setiap kali proses Node dijalankan dan tidak menyimpan state antar-perintah terpisah. Gunakan satu perintah `node cli/chainwaste.ts demo-hardhat` untuk fallback demonstrasi lengkap tanpa Docker, dan gunakan jaringan Besu untuk perintah CLI yang dijalankan satu per satu secara terpisah.
- `--as <role>`: Mengoverride akun penandatangan transaksi (berguna untuk mendemokan penolakan akses ketika role tidak sesuai atau pengangkut/pengolah tidak ditugaskan pada manifest tersebut).

---

## 1. Menjalankan Alur Dasar di Hardhat Lokal (Tanpa Docker)

Karena jaringan simulasi in-process Hardhat bersifat sementara (*ephemeral* per proses), fallback tanpa Docker dijalankan melalui satu perintah terpadu `demo-hardhat` (untuk menjalankan langkah CLI satu per satu secara terpisah seperti `create`, `show`, atau `verify`, gunakan jaringan Besu pada Bagian 2):

```powershell
node cli/chainwaste.ts demo-hardhat
```

Perintah tersebut secara otomatis mendeploy `ChainWasteRegistry`, menyiapkan seluruh role aktor, dan mengeksekusi:
1. Pemeriksaan akun dan role aktif (`accounts`).
2. Alur manifest normal #1 (`10.000 kg -> 9.800 kg`, selisih 2% <= 5%) dari `Created` hingga `Treated` beserta jejak audit (`audit`).
3. Verifikasi dokumen asli (`cli/demo/manifest-asli.txt` -> `matches: true`) dan dokumen yang diubah (`cli/demo/manifest-diubah.txt` -> `matches: false`).
4. Alur anomali berat #2 (`10.000 kg -> 1.000 kg`, selisih 90% > 5%) yang memicu `AnomalyDetected`, menolak `treat` dengan `FlagStillOpen`, diselesaikan auditor lewat `resolve`, lalu berhasil `treat`.
5. Skenario penolakan hak akses (`--as transporter` mencoba membuat manifest -> ditolak dengan `AccessControlUnauthorizedAccount`).

---

## 2. Menjalankan Alur Demo di Jaringan Besu QBFT

Pastikan jaringan Besu sudah berjalan dan kontrak telah dideploy (`node network/start.mjs` dan `node network/deploy.mjs`).

### A. Cek Konfigurasi Jaringan, Akun, dan Role Aktif

```powershell
node cli/chainwaste.ts accounts
$deployment = Get-Content network/generated/deployment.json -Raw | ConvertFrom-Json
```

### B. Skenario 1: Alur Normal sampai `Treated` (10.000 kg -> 9.800 kg)

```powershell
node cli/chainwaste.ts create $deployment.accounts.transporter $deployment.accounts.processor B3-DEMO 10000 cli/demo/manifest-asli.txt
```

Catat `manifestId` dari output JSON (misalnya `$id = 2`), lalu jalankan tahapan berikutnya secara berurutan:

```powershell
$id = 2
node cli/chainwaste.ts pickup-weight $id 10000 cli/demo/seal.txt
node cli/chainwaste.ts pickup $id
node cli/chainwaste.ts received-weight $id 9800
node cli/chainwaste.ts receive $id
node cli/chainwaste.ts treat $id cli/demo/proof.txt
node cli/chainwaste.ts show $id
node cli/chainwaste.ts audit $id
```

### C. Skenario 2: Verifikasi Dokumen Asli vs Dokumen yang Diubah

```powershell
# Versi asli: matches = true (exit code 0)
node cli/chainwaste.ts verify $id cli/demo/manifest-asli.txt

# Versi yang diubah: matches = false (exit code 1)
node cli/chainwaste.ts verify $id cli/demo/manifest-diubah.txt
```

### D. Skenario 3: Anomali Berat (10.000 kg -> 1.000 kg) dan Resolusi Auditor

```powershell
node cli/chainwaste.ts create $deployment.accounts.transporter $deployment.accounts.processor B3-ANOMALY 10000 cli/demo/manifest-asli.txt
```

Misalkan menghasilkan `$id = 3`:

```powershell
$id = 3
node cli/chainwaste.ts pickup-weight $id 10000 cli/demo/seal.txt
node cli/chainwaste.ts pickup $id
node cli/chainwaste.ts received-weight $id 1000
node cli/chainwaste.ts receive $id

# Percobaan pengolahan saat flag terbuka -> Ditolak dengan FlagStillOpen
node cli/chainwaste.ts treat $id cli/demo/proof.txt

# Auditor menyelesaikan flag anomali dengan berita acara resolusi
node cli/chainwaste.ts resolve $id cli/demo/resolution.txt

# Pengolah melanjutkan pengolahan hingga Treated
node cli/chainwaste.ts treat $id cli/demo/proof.txt
node cli/chainwaste.ts show $id
node cli/chainwaste.ts audit $id
```

### E. Skenario 4: Penolakan Hak Akses (Role Salah / Status Tidak Sesuai)

```powershell
# Pengangkut mencoba membuat manifest (hanya GENERATOR_ROLE yang diizinkan)
node cli/chainwaste.ts --as transporter create $deployment.accounts.transporter $deployment.accounts.processor B3-DENIED 10000 cli/demo/manifest-asli.txt
# Output: AccessControlUnauthorizedAccount: The account does not have the required role.

# Pengolah mencoba mengonfirmasi pengolahan kembali pada manifest yang sudah Treated
node cli/chainwaste.ts treat $id cli/demo/proof.txt
# Output: WrongStatus: The manifest is at the wrong stage for this action.
```
