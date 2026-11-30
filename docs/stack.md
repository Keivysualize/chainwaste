# Arsitektur dan toolchain ChainWaste

ChainWaste menelusuri manifest limbah B3 dari pabrik sampai pengolahan.
Dashboard web dan CLI memakai kontrak serta jaringan Besu lokal yang sama.

```mermaid
flowchart LR
  Browser["Dashboard web"] -->|"HTTP + JSON"| Server["API Node.js lokal"]
  Server -->|"ethers.js + JSON-RPC"| Besu["Besu RPC"]
  CLI["CLI ChainWaste"] -->|"ethers.js + JSON-RPC"| Besu
  Besu --> Chain["Kontrak EVM dan blok QBFT"]
```

## Tools dan fungsi

| Bagian | Yang dipakai | Fungsi di proyek |
| --- | --- | --- |
| Frontend | HTML, CSS, JavaScript browser | Merender status dan timeline manifest, memilih akun demo, mengunggah file, serta menampilkan receipt, audit, dan hasil hash. |
| Server web | Node.js 24, modul bawaan `node:http` | Melayani file frontend dan API HTTP berformat JSON pada `http://127.0.0.1:4173`. Memeriksa input dan menjalankan panggilan kontrak. |
| Klien Ethereum | ethers.js v6 | Membaca kontrak dari ABI, menghitung Keccak-256, menandatangani transaksi dengan wallet demo, dan membaca receipt serta event. |
| RPC blockchain | JSON-RPC Besu di `http://127.0.0.1:8545` | Melayani permintaan seperti `eth_blockNumber`, `eth_call`, `eth_sendRawTransaction`, dan `qbft_getValidatorsByBlockNumber`. |
| Blockchain | Hyperledger Besu 26.2.0, EVM London | Menjalankan kontrak dan mencatat state serta event. Chain demo memakai chain ID 31370. |
| Konsensus | QBFT, 7 validator dan 1 node RPC | Mengatur kesepakatan blok. Quorum blok untuk 7 validator adalah 5 tanda tangan. Node RPC melayani klien tanpa voting. |
| Infrastruktur | Docker Desktop dan Docker Compose | Menjalankan 8 container Besu secara lokal dengan konfigurasi jaringan dan volume. Skrip Node menghasilkan genesis, konfigurasi, dan akun demo. |
| Smart contract | Solidity 0.8.34 dan OpenZeppelin AccessControl | `ChainWasteRegistry` mengatur role, urutan status, serta flag anomali. `ValidatorGovernance` menyimulasikan keputusan tata kelola validator pada tingkat aplikasi. |
| Pengembangan dan tes | Hardhat 3, Solidity, Mocha/Chai, TypeScript | Kompilasi dan pengujian kontrak serta alur integrasi dalam jaringan EVM lokal. CLI TypeScript dan tes CLI tambahan diajukan lewat PR #8. |
| Dependensi dan kolaborasi | npm, PowerShell, Git/GitHub | `npm ci` memasang dependensi dari lockfile. PowerShell menjalankan setup dan demo di Windows. Git/GitHub menyimpan versi, PR, dan atribusi kontribusi. |

## Dua jalur API

Browser memanggil API ChainWaste pada origin yang sama dengan halaman dashboard.
Server kemudian memanggil RPC Besu lewat ethers.js. CLI memakai ethers.js
langsung ke RPC Besu.

| Endpoint aplikasi | Hasil |
| --- | --- |
| `GET /api/state` | Chain ID, tinggi blok, set validator, total manifest, akun demo, dan status pembacaan RPC. |
| `GET /api/manifests/recent` | Maksimal 8 manifest terbaru dari kontrak. |
| `GET /api/manifests/:id` dan `GET /api/manifests/:id/audit` | State manifest dan event per ID beserta aktor, blok, waktu, dan hash transaksi. |
| `POST /api/actions/:action` | Validasi data, tanda tangan lokal, pengiriman transaksi, serta receipt yang memuat block, gas, dan event. |
| `POST /api/check-treatment` | Pemeriksaan read-only melalui `eth_call`. Saat flag terbuka, kontrak mengembalikan `FlagStillOpen`. |
| `POST /api/verify` | Perbandingan hash byte file dengan hash manifest yang tercatat. |

Contoh pembuatan manifest: pabrik memilih file, browser mengirim data ke API,
server menghitung Keccak-256, ethers.js menandatangani transaksi dengan wallet
demo pabrik, lalu node RPC meneruskannya ke jaringan. Saat transaksi masuk
blok, dashboard menampilkan ID manifest, nomor blok, gas, dan hash transaksi.

State aplikasi tersimpan di ledger Besu. Isi dokumen berada off-chain.
Hash menunjukkan kecocokan byte dokumen dengan catatan, sedangkan kebenaran
timbangan fisik tetap bergantung pada sumber data. Akun oracle pada prototipe
mengirim angka simulasi. Kunci wallet berada di mesin lokal, di luar Git dan
di luar respons API browser.
