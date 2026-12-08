# Brief Figma — Dashboard ChainWaste (redesign dari dashboard web yang sudah ada)

Siap dipakai saat Figma dibuka: kirim link file Figma yang sudah ada, atau minta
Marigold membuat file baru dari brief ini. Brief ini **bukan** desain baru dari
nol — ia memetakan dashboard web lokal yang sudah jadi (`web/public/index.html`,
`web/public/app.js`, `web/public/styles.css`) ke frame Figma, supaya tampilannya
konsisten untuk demo UAS.

## Sumber kebenaran

- Dashboard web lokal: `web/` — sudah punya Manifest, Jejak audit, Verifikasi,
  Jaringan, Mode demo, dan MetaMask.
- Alur & data demo: `docs/video-rundown.md` dan `docs/testing-results.md`.
- Kontrak: `contracts/ChainWasteRegistry.sol` — status
  `Created -> InTransit -> Received -> Treated`, toleransi berat 5% (500 bps),
  flag anomali dibuka oleh `AnomalyDetected`, hanya Auditor yang bisa
  `resolveFlag`, pengolahan diblokir `FlagStillOpen` selama flag terbuka.
- Jaringan: Besu QBFT, 7 validator + 1 RPC, `chainId: 31370`, blok tiap 2 detik,
  quorum 5 dari 7, RPC `http://127.0.0.1:8545`, dashboard lokal
  `http://127.0.0.1:4173/`.

## Token desain (ambil persis dari `web/public/styles.css`)

- Warna: ink `#19382f`, pine `#126249`, muted `#54665d`, line `#d7ddd2`,
  paper `#f6f5ef`, tint `#eef5eb`, rust/anomali `#a1451d`, aksen oranye
  `#d56931` (bar berat bermasalah), hijau bar `#528569`.
- Tipografi: body `15px/1.5 "Segoe UI", system-ui, sans-serif`; judul besar
  `Georgia, serif` 30–46px.
- Bahasa UI: Indonesia (sesuai dashboard web).

## Frame yang dibuat (desktop 1440px, satu file, 5 frame)

### 1. Manifest — pelacakan (frame utama)
- Header: logo ChainWaste, nav Manifest / Jejak audit / Verifikasi / Jaringan,
  tombol "Hubungkan MetaMask", status koneksi "Besu lokal · Chain ID 31370".
- Kartu manifest: label `B3-DEMO`, `Manifest #2`, pill status `Diolah (Treated)`.
- Timeline 4 tahap: Dibuat → Dalam perjalanan → Diterima → Diolah, dengan
  tahap aktif terisi.
- Perbandingan berat (bar): Dideklarasikan 10.000 kg, Diambil 10.000 kg,
  Diterima 9.800 kg; keterangan "Selisih 2% · toleransi 5%".
- Panel kanan "Langkah berikutnya": dropdown Peran aktif (6 peran: Pabrik
  penghasil, Pengangkut, Pengolah, Oracle timbangan, Auditor, Regulator),
  alamat akun aktif, tombol "Kirim transaksi", area receipt (txHash).
- Tombol: "▷ Mode demo" dan "＋ Manifest baru", lookup berdasarkan ID +
  "Terbaru".

### 2. Manifest — skenario anomali (varian frame 1, bukan frame baru dari nol)
- Data yang sama, manifest anomali: 10.000 kg → 1.000 kg, selisih 90%.
- Notice rust: "Anomali terdeteksi — selisih 90% melebihi toleransi 5%";
  status `Diterima` dengan flag terbuka; tombol "Uji aturan pengolahan"
  menampilkan `FlagStillOpen`; setelah langkah Auditor (resolve), status
  menjadi `Diolah`.

### 3. Jejak audit
- Tabel/list event dengan filter: Semua event / Perubahan status /
  Anomali & resolusi.
- Contoh baris: `ManifestCreated`, `WeightRecorded`, `StatusChanged`,
  `AnomalyDetected`, `FlagResolved`, `TreatmentRecorded` — masing-masing
  dengan blok, txHash, pengirim, dan waktu ISO-8601.
- Catatan: jejak audit direkonstruksi dari event log, bukan dari database.

### 4. Verifikasi dokumen
- Penjelasan singkat: "Bandingkan isi file dengan hash Keccak-256 yang
  dicatat saat manifest dibuat. Maksimal 1 MiB."
- Dua hasil berdampingan: contoh asli → "Hash cocok" (`matches: true`);
  contoh diubah → "Hash berbeda" (`matches: false`, exit code 1).
- File contoh: `cli/demo/manifest-asli.txt` vs `cli/demo/manifest-diubah.txt`.

### 5. Jaringan — Besu QBFT
- Kartu metrik: Blok terbaru (naik tiap ~2 detik), Chain ID 31370,
  Total manifest, Validator terdaftar 7.
- Daftar 7 validator: `val-regulator`, `val-gakkum`, `val-industri`,
  `val-pengolah-a`, `val-pengolah-b`, `val-auditor`, `val-universitas`;
  keterangan quorum "5 dari 7 tanda tangan; tahan 2 validator mati".
- Kartu "Kontrak di Remix IDE": alamat `ChainWasteRegistry` +
  `ValidatorGovernance`, tombol unduh ABI, langkah At Address di Remix.

## Yang tidak perlu dibuat di Figma

- Alur baru di luar dashboard web (tidak ada keranjang, profil, atau settings).
- Data Besu live — Figma hanya mockup; angka blok/validator diisi contoh
  dari `docs/testing-results.md` (mis. blok 693 → 706 untuk manifest #7).
- Jangan mengubah nama peran, status, atau toleransi 5% — itu sudah
  terkunci di smart contract.

## Keputusan yang masih di tangan pengguna

1. Kirim link file Figma yang sudah ada, **atau** minta Marigold membuat
   file Figma baru dari brief ini.
2. Kalau demo Besu di laptop didahulukan, Figma bisa menunggu — checklist
   Besu sudah ada di `docs/video-rundown.md` §2 dan `network/README.md`
   (Docker Desktop mode Linux containers, `node network/start.mjs`,
   lalu `node network/deploy.mjs`).
