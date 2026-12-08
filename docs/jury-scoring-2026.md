# Penilaian juri BYP 2026

Rubrik Digital Marketing Strategy berasal dari halaman 7 juknis (20/20/40/20). Rubrik gabungan halaman 14 (20/20/35/25) digunakan untuk dua lembar terpisah: Best Catalog Product dan Best Innovative Business Idea. Nilai setiap kriteria berupa bilangan bulat 1–100. Server menghitung skor berbobot, dan rekap panitia menampilkan jumlah skor dan jumlah juri yang sudah menilai. Rekap bukan pengumuman juara.

1. Deploy versi baru `apps-script/monitoring-backend.gs` pada deployment Apps Script yang sama. Cek `?action=test`: `judgeScoringReady` harus `true` dan `weeklyReportsCloseAt` tetap bernilai `2026-12-14T17:00:00.000Z`. Jangan jalankan seed ulang. Kolom `criteria_json` ditambahkan saat penyimpanan penilaian pertama.
2. Panitia masuk ke **Penilaian Juri → Siapkan Akun Juri**, lalu mengisi nama serta email Google persis seperti ditampilkan pada akun juri. Verifikasi setiap identitas dan gunakan satu akun per juri. Akun yang sudah memegang peran lain tidak ditimpa.
3. Juri memilih **Lanjutkan dengan Google** tanpa mendaftar, memilih tim dan challenge, lalu menekan **Simpan Penilaian**. Menyimpan ulang memperbarui lembar yang sama. Juri hanya melihat skornya sendiri; rekap seluruh juri hanya untuk panitia.
4. Untuk perangkat bersama, gunakan jendela privat terpisah per juri dan tutup jendelanya setelah keluar. Pastikan tautan karya memberi akses Viewer kepada akun juri. Uji login dan penyimpanan dengan akun uji yang sah sebelum penilaian resmi.
