# Naskah Video Presentasi ChainWaste (draf)

Draf naskah yang bisa langsung dibacakan, disusun dari `docs/video-rundown.md`
— bukan rundown baru. Pembagian waktu, pembicara, dan urutan demo sama persis
dengan rundown; angka-angka di bawah diambil dari `docs/testing-results.md`
dan `README.md`, jadi jangan ubah angka saat membacakan.

- **Durasi target:** 8–10 menit (rundown: ~8–10 menit, penutup 07:45–09:15).
- **Kecepatan acuan:** ±130 kata/menit. Narasi di bawah ini ±850 kata ≈ 6,5 menit
  bicara, ditambah waktu tunggu perintah demo (tiap transaksi ±4,2 detik)
  dan jeda antar-segmen — total tetap dalam target 8–10 menit. Kalau saat
  latihan melebihi 10 menit, potong di segmen 1 dan 6 — jangan potong bagian
  demo, karena di situlah bukti utamanya.
- **Pembicara:** Muhammad Wahyu Hidayat (2310101015) dan Jonathan Axel T (2310101012).
- **Sebelum rekaman:** jalankan pre-flight di `docs/video-rundown.md` §2
  (`npm ci`, `npx hardhat test`, `node network/start.mjs`,
  `node network/deploy.mjs`). Kalau Besu di laptop belum jalan, fallback-nya
  `node cli/chainwaste.ts demo-hardhat` — tapi itu mode Hardhat, bukan Besu,
  jadi sebutkan secara jujur di rekaman kalau memakai jalur itu.

---

## 00:00–01:30 — Wahyu: Masalah limbah B3 (1,5 menit)

**Tampilan:** judul ChainWaste + foto/diagram rantai limbah B3.

> Bayangkan satu truk membawa sepuluh ribu kilogram limbah B3 dari sebuah
> pabrik menuju fasilitas pengolah. Di tengah jalan, sebagian limbah itu
> dibuang diam-diam — dan yang sampai di tempat pengolahan tinggal seribu
> kilogram. Di atas kertas, semuanya terlihat beres. Inilah yang disebut
> *fly-tipping*: pembuangan ilegal yang tidak ketahuan karena tidak ada yang
> memeriksa selisih timbangan secara otomatis.
>
> Masalahnya bukan cuma soal berat. Dokumen manifest dan berita acara
> pengolahan bisa diubah setelah serah terima, dan kalau datanya tersimpan di
> satu database terpusat, satu administrator saja cukup untuk mengubah riwayat
> tanpa ada yang bisa membuktikan. Karena itu kami membangun ChainWaste:
> sistem pelacakan manifest limbah B3 di atas blockchain konsorsium, supaya
> setiap perubahan status tercatat, bertanda tangan, dan disepakati bersama —
> bukan oleh satu pihak saja.

## 01:30–03:00 — Wahyu: Arsitektur 4 lapis & QBFT (1,5 menit)

**Tampilan:** diagram arsitektur 4 lapis (AF3); daftar 7 validator.

> Arsitektur kami punya empat lapis. Lapis pertama adalah sumber data:
> timbangan dan dokumen manifest, yang di prototipe ini disimulasikan oleh
> akun oracle. Lapis kedua adalah aplikasi — CLI TypeScript dan dashboard web
> lokal. Lapis ketiga adalah smart contract, dan lapis keempat adalah jaringan
> konsorsiumnya.
>
> Dua hal penting yang jangan sampai tertukar. Pertama, *role* di smart
> contract — regulator, pabrik, pengangkut, pengolah, oracle, dan auditor —
> mengatur siapa boleh melakukan apa di level aplikasi. Kedua, validator di
> jaringan Besu mengatur siapa yang menyepakati blok. Keduanya berbeda.
>
> Jaringan kami memakai Hyperledger Besu dengan konsensus QBFT: tujuh
> validator dari tujuh institusi — regulator, penegak hukum, industri, dua
> pengolah, auditor, dan universitas — plus satu node RPC. Quorum-nya lima
> dari tujuh. Artinya, jaringan tetap membuat blok meski satu atau dua
> validator mati, dan baru berhenti kalau tiga validator mati sekaligus.
> Biaya transaksi nol, karena kami memakai konfigurasi *free gas* — tapi
> `gasUsed` tetap tercatat dan bisa diukur.

## 03:00–05:00 — Jonathan: Demo 1, alur normal (2 menit)

**Tampilan:** terminal CLI + dashboard web. Jalankan `node cli/chainwaste.ts accounts`,
lalu urutan perintah di rundown §3 Tahap B.

> Sekarang demo langsung. Pertama, saya tampilkan konfigurasi aktif: RPC
> lokal, chain ID 31370, alamat kontrak, dan peran yang sedang dipakai.
>
> Pabrik membuat manifest baru seberat sepuluh ribu kilogram, dengan dokumen
> aslinya. Manifest ini dapat ID baru — catat nomornya, karena semua perintah
> berikut memakai ID itu. Oracle lalu mencatat berat pengambilan: sepuluh ribu
> kilogram, lengkap dengan hash segelnya. Pengangkut mengonfirmasi pengambilan,
> status berubah dari Dibuat menjadi Dalam Perjalanan.
>
> Di fasilitas pengolah, oracle mencatat berat tiba: sembilan ribu delapan
> ratus kilogram. Selisihnya dua persen — masih di bawah toleransi lima
> persen, jadi tidak ada flag. Pengolah mengonfirmasi penerimaan, lalu
> menyelesaikan pengolahan dengan bukti olahnya. Status akhir: Diolah.
>
> Terakhir, saya tampilkan state manifest dan jejak auditnya. Setiap langkah
> tadi punya receipt, hash transaksi, dan nomor bloknya sendiri — jejak ini
> direkonstruksi dari event log, bukan dari database biasa.

## 05:00–06:15 — Jonathan: Demo 2, akses ditolak & verifikasi dokumen (1,25 menit)

**Tampilan:** terminal; perintah di rundown §3 Tahap C dan E.

> Berikutnya, dua pengaman. Pertama, penolakan akses. Saya mencoba membuat
> manifest dengan peran pengangkut — padahal membuat manifest itu hak pabrik.
> Transaksi ditolak dengan pesan `AccessControlUnauthorizedAccount`. Jadi
> aturannya ditegakkan oleh kontrak, bukan cuma oleh tampilan aplikasi.
>
> Kedua, verifikasi dokumen. Dokumen asli yang dicatat saat manifest dibuat
> hanya disimpan hash Keccak-256-nya di blockchain. Saya verifikasi file
> aslinya: hasilnya cocok. Lalu saya verifikasi file yang isinya sudah diubah:
> hasilnya tidak cocok, dan perintah keluar dengan kode 1. Jadi dokumen yang
> diubah setelah pencatatan langsung ketahuan — tanpa perlu menyimpan dokumen
> itu sendiri di blockchain.

## 06:15–07:45 — Jonathan: Demo 3, anomali berat sampai ditutup auditor (1,5 menit)

**Tampilan:** terminal; perintah di rundown §3 Tahap D.

> Sekarang skenario yang paling penting: anomali berat. Pabrik membuat
> manifest baru sepuluh ribu kilogram, pengambilan normal sepuluh ribu
> kilogram, pengangkut mengonfirmasi. Tapi berat tiba yang dicatat oracle
> hanya seribu kilogram — selisih sembilan puluh persen, jauh di atas
> toleransi lima persen.
>
> Saat pengolah mengonfirmasi penerimaan, kontrak memicu event
> `AnomalyDetected` dan membuka flag. Dan ini kuncinya: ketika pengolah
> mencoba langsung mengolah, transaksi ditolak dengan `FlagStillOpen`.
> Limbah yang selisihnya tidak wajar tidak bisa diproses begitu saja.
>
> Baru setelah auditor menutup flag dengan berita acara resolusi, pengolah
> bisa menyelesaikan pengolahan sampai status Diolah. Jadi anomali bukan
> cuma dicatat — ia memblokir alur sampai ada manusia yang bertanggung jawab
> menyelesaikannya.

## 07:45–09:15 — Wahyu & Jonathan: Bukti uji, benchmark & keterbatasan (1,5 menit)

**Tampilan:** tabel `docs/testing-results.md`; grafik benchmark bila ada.

> **Wahyu:** Semua klaim tadi kami uji. Dua puluh pengujian Hardhat lolos:
> siklus manifest, penolakan peran, batas toleransi tepat lima persen, sampai
> flag anomali dan resolusi auditor. Di jaringan Besu, kami menjalankan
> benchmark tiga puluh transaksi pada lima manifest: rata-rata latensi sekitar
> 4,2 detik per transaksi, dengan biaya nol wei.
>
> Untuk konsensusnya, kami mematikan validator satu per satu. Satu validator
> mati: blok tetap bertambah. Dua validator mati — tersisa lima, tepat di
> ambang quorum — blok tetap bertambah. Tiga validator mati, tersisa empat:
> blok berhenti di blok 222 selama 25 detik pengamatan. Setelah ketiganya
> dinyalakan kembali, blok 223 teramati sekitar 71 detik kemudian. Hasilnya
> persis seperti teori quorum lima dari tujuh.
>
> **Jonathan:** Sebagai penutup, dua keterbatasan yang kami akui. Pertama,
> oracle timbangan di prototipe ini masih simulasi — keaslian pembacaan fisik
> di dunia nyata butuh perangkat IoT yang menandatangani datanya sendiri.
> Kedua, tata kelola validator di kontrak kami tercatat on-chain, tapi
> pergantian validator di jaringan Besu masih mengikuti konfigurasi node,
> belum terhubung ke kontrak. Itu pekerjaan lanjutan kami. Terima kasih.

---

## Catatan penyunting

- Jangan sebut angka lain selain yang ada di `docs/testing-results.md` dan
  `README.md` — terutama latensi (±4,2 detik), gas per operasi, blok
  217–223 untuk uji quorum, dan blok 693–706 / 780–786 untuk manifest #7–#8.
- Kalau satu demo gagal saat rekaman, jangan pura-pura berhasil: ulangi dari
  pre-flight §2, atau potong ke `demo-hardhat` dan sebutkan pergantiannya.
- Kata yang rawan salah ucap: *fly-tipping*, *Keccak-256*, *QBFT*,
  `FlagStillOpen`, `AccessControlUnauthorizedAccount`. Latih sekali sebelum
  rekaman.
