# Dashboard demo ChainWaste

Dashboard membaca manifest dan set validator dari jaringan Besu lokal yang sama
dengan CLI. Mode demo membuat manifest baru dengan pembacaan berat, segel, dan
dokumen contoh. Klik **Kirim transaksi demo** pada setiap langkah untuk mengirim
transaksi on-chain. Panduan, pilihan akun, dan progres tampilan ada di browser.

## Persiapan di Windows PowerShell

Buka Docker Desktop, pilih Linux containers, dan jalankan dari root repo:

```powershell
npm.cmd ci
npx.cmd hardhat build
node network/start.mjs
node network/deploy.mjs
docker compose -f network/generated/compose.json ps
node web/server.mjs
```

Buka [http://127.0.0.1:4173/](http://127.0.0.1:4173/) dan biarkan terminal server
terbuka. Untuk jaringan yang sudah aktif dan kontrak yang sudah terpasang, cukup
jalankan `node web/server.mjs`. Jika sedang menjalankan versi lama, hentikan
proses dengan Ctrl+C untuk memuat kode terbaru. Port 4173 melayani dashboard
dan API. Port 8545 melayani JSON-RPC Besu.

Buka menu **Jaringan**. Periksa **Besu lokal**, Chain ID **31370**, dan nomor blok yang naik.
Klik **Lihat alamat validator** untuk set QBFT. Untuk status proses container,
gunakan `docker compose ... ps` seperti di atas. Panel validator menampilkan
keanggotaan set di blockchain, sehingga keanggotaan tetap terlihat saat
satu proses validator dihentikan untuk eksperimen.

## Rundown demo web (sekitar 8 menit)

| Waktu | Pembicara | Tampilkan |
| --- | --- | --- |
| 0:00–1:30 | Wahyu | Masalah AF3, perpindahan dari pabrik ke pengolah, set 7 validator, dan quorum 5 tanda tangan di Besu QBFT. |
| 1:30–2:30 | Jonathan | Buka manifest normal yang sudah disiapkan lewat **Terbaru** atau ID. Tunjukkan 10.000 → 9.800 kg, selisih 2%, dan status **Diolah**. |
| 2:30–6:00 | Jonathan | Jalankan **Mode demo → Anomali berat**. Tunjukkan 10.000 → 1.000 kg, penolakan kontrak, resolusi auditor, dan receipt pengolahan. |
| 6:00–7:00 | Jonathan | Bandingkan hash contoh asli dan diubah. Filter **Anomali & resolusi** di panel audit. |
| 7:00–8:00 | Wahyu | Tunjukkan hasil eksperimen quorum dan benchmark yang sudah direkam. Jelaskan bahwa sensor disimulasikan dan kontrak governance terpisah dari konsensus Besu. |

### Alur anomali dari awal sampai selesai

Setelah memilih skenario, tombol pada panel panduan membuka akun yang
dibutuhkan. Gunakan **Pakai berkas demo** setiap kali formulir meminta file dan
klik **Kirim transaksi demo**. Tunggu receipt sebelum lanjut.

1. **Pabrik** membuat manifest 10.000 kg dengan dokumen contoh. Catat ID baru.
2. **Oracle** mencatat berat pengambilan 10.000 kg dan segel contoh.
3. **Pengangkut** mengonfirmasi pengambilan. Status menjadi **Dalam perjalanan**.
4. **Oracle** mencatat penerimaan 1.000 kg. Skenario mengisi nilai ini otomatis.
5. **Pengolah** mengonfirmasi penerimaan. Tunjukkan selisih **90%**, toleransi
   **5%**, dan flag yang terbuka.
6. Klik **Uji aturan pengolahan**. Server menjalankan simulasi `eth_call`
   menggunakan akun pengolah. Tunjukkan `FlagStillOpen`. Pemeriksaan ini
   tidak mengirim transaksi dan tidak mengubah state.
7. **Auditor** mengirim catatan untuk menyelesaikan flag. Kembali ke **Pengolah**
   dan kirim bukti pengolahan hingga status **Diolah**.
8. Klik **Ke verifikasi**, lalu **Cek contoh asli** dan **Cek contoh diubah**.
   Hasil yang diharapkan adalah **Hash cocok** dan **Hash berbeda**. Filter
   audit untuk melihat anomali dan resolusi yang tetap tercatat.

Skenario normal mengikuti alur yang sama dengan berat penerimaan 9.800 kg dan
tanpa langkah resolusi. Tombol verifikasi contoh muncul ketika hash dokumen cocok dengan
berkas demo bawaan, termasuk setelah membuka ulang ID. Jika memakai file sendiri,
pilih file asli dan salinan yang sudah diubah secara manual.

## Batas pemakaian dan pemulihan

- Server mengikat ke loopback dan melayani akun uji dari
  `network/generated/accounts.json`. Pengguna yang dapat membuka server lokal
  dapat memilih peran demo. Pakai jaringan lokal dan akun simulasi.
- Berkas maksimal 1 MiB. API menghitung Keccak-256 dari byte file di memori.
  Blockchain menyimpan hash, berat, status, dan event.
- Jika RPC gagal terbaca, cek Docker Desktop dan status Compose. Bila state
  chain sudah berubah, periksa kesesuaian deployment lokal dengan jaringan
  sebelum membuat transaksi. Jangan jalankan uji penghentian validator ketika
  masih mendemokan transaksi.
- [Panduan jaringan](../network/README.md) mencakup setup Besu dan seed.
  [Panduan CLI](../cli/README.md) menyediakan alur cadangan.
  [Arsitektur dan toolchain](../docs/stack.md) menjelaskan aliran permintaan,
  tanggung jawab komponen, dan endpoint demo.

## MetaMask di komputer yang menjalankan Besu

1. Buka dashboard di browser desktop dengan ekstensi MetaMask. Buat akun khusus uji dan salin alamat publiknya. Jangan memasukkan seed phrase atau private key ke dashboard.
2. Di luar panduan demo, pilih **Manifest → Peran aktif → Regulator** dengan akun demo. Daftarkan alamat tadi sebagai **Pabrik penghasil**. Tunggu konfirmasi. Ini memberi hak di kontrak lokal.
3. Pilih **Hubungkan MetaMask** dan konfirmasi koneksi serta pergantian jaringan di ekstensi. Jika penambahan jaringan otomatis ditolak, tambahkan manual dengan RPC `http://127.0.0.1:8545`, Chain ID `31370`, simbol `ETH`. Pastikan Docker dan Besu berjalan di komputer yang sama.
4. Tutup dialog. Pilih **Manifest baru** atau **Mode demo**. Periksa alamat dan data. Pilih **Konfirmasi di MetaMask**. Dashboard meminta transaksi bernilai nol dengan gas price nol. Bila ekstensi menolak biaya nol, batalkan dan cek jaringan serta pengaturan biaya. Jangan mengirim dana sungguhan.
5. Di **Jejak audit**, cocokkan pengirim dengan alamat wallet. Untuk langkah berikutnya pilih tombol wallet lalu **Pakai akun demo**, atau hubungkan wallet dengan peran berikutnya. Pengangkut dan pengolah harus sesuai penugasan manifest. Setelah pergantian akun, jaringan atau reload, hubungkan ulang. Tombol akun demo mengganti penanda tangan di aplikasi, izin situs di ekstensi tetap dikelola melalui MetaMask.

## Memeriksa kontrak yang sama di Remix

Di **Jaringan**, unduh ABI dan salin alamat ChainWasteRegistry. Buka [Remix IDE](https://remix.ethereum.org), unggah dan aktifkan file .abi. Di Deploy & Run pilih Browser Extension / Injected Provider dan setujui koneksi MetaMask ke chain 31370. Gunakan At Address / Add Contract dengan alamat tadi. Panggil getManifest dengan ID dari dashboard, lalu bandingkan berat, status (0–3), flagged dan docHash. Pembacaan ini tidak memerlukan peran atau transaksi. ValidatorGovernance punya alamat dan ABI sendiri. Pastikan memakai deployment yang sama. Jangan unggah folder network/generated.
