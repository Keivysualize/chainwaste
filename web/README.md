# Dashboard demo ChainWaste

Dashboard membaca manifest dan set validator dari jaringan Besu lokal yang sama
dengan CLI. Mode demo membuat manifest baru dengan pembacaan berat, segel, dan
dokumen contoh. Klik **Kirim transaksi** pada setiap langkah untuk mengirim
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

Periksa **RPC Besu terhubung**, Chain ID **31370**, dan nomor blok yang naik.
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
klik **Kirim transaksi**. Tunggu receipt sebelum lanjut.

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
tanpa langkah resolusi. Tombol verifikasi contoh muncul ketika manifest sudah
diolah dan dibuat dengan berkas demo bawaan. Jika memakai file sendiri,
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
