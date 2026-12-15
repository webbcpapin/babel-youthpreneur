# Penilaian juri BYP 2026 — dua challenge

Perubahan 15 Desember 2026: tiga karya tetap dikumpulkan, tetapi hanya ada dua lembar penilaian per tim per juri.

1. Digital Marketing Strategy (digital): kreativitas dan inovasi konten digital 20%; kualitas dan implementasi strategi 20%; analisis dan potensi dampak 40%; penyampaian ide dan presentasi 20%.
2. Best Catalog Product & Best Innovative Business Idea (catalog_innovation): katalog — kelengkapan dan akurasi informasi 20%, kreativitas dan desain visual 20%; ide bisnis — analisis pengembangan ide bisnis 35%, presentasi dan argumentasi tim 25%. Total satu skor berbobot 0–100 (input bilangan bulat 1–100). Katalog menyumbang maksimum 40 poin, ide bisnis 60 poin.

Server menghitung skor berbobot. Rekap panitia mengakumulasi skor per challenge; empat juri × 10 tim × dua challenge = 80 lembar. Peringkat sementara bukan pengumuman juara. Jangan menggunakan kategori catalog atau innovation yang lama untuk nilai baru.

- Deploy versi terbaru apps-script/monitoring-backend.gs pada deployment Apps Script yang sama. Cek ?action=test: judgeScoringSchema harus two-challenges-v2, judgeCategories harus digital dan catalog_innovation. Jangan jalankan seed ulang. Kolom criteria_json ditambahkan saat penyimpanan penilaian pertama.
- Panitia mengaktifkan email Google juri yang sah. Juri login melalui Google, pilih tim dan challenge, isi empat kriteria dan simpan. Pada challenge kedua tersedia tautan kedua karya. Simpan ulang memperbarui lembar yang sama.
- Mode simulasi /#/uji-juri menggunakan empat profil dummy dan 10 tim fiktif, data lokal browser, 80 lembar. Penyimpanan simulasi v2 terpisah dari v1. Tidak menulis ke backend resmi.
- Gunakan perangkat/sesi terpisah per juri, pastikan izin akses karya, dan uji simpan serta rekap sebelum penilaian resmi.
