# Arsip final BYP 2026

- Pengumuman publik di /#/hasil-2026 mengikuti KEP-13/PWK.9/2026. Peringkat hanya tiga pemenang kategori, tanpa skor publik.
- Monitoring: peserta memilih Hasil & Sertifikat. Rekap administrasi dan penilaian juri tetap ada pada sistem lama.
- Sumber arsip privat: ChallengeScores, Teams, TeamMembers, UMKM, AppUsers, KEP-12 dan KEP-13 serta folder sertifikat resmi. Snapshot 18 Desember 2026: 80/80 lembar valid (empat juri, sepuluh tim, dua kategori); 69 berkas sertifikat.
- Variabel sensitif Vercel BYP_2026_PRIVATE_ARCHIVE hanya Production. Jangan masukkan nilainya ke Git, public/, src/, log, atau variabel VITE_. API /api/participant-results menggunakan sesi Google Apps Script yang sama, memverifikasi server-side role/penugasan dan memberikan agregat tim yang cocok serta sertifikat pribadi. Dosen hanya mendapat sertifikat; panitia memiliki rekap lama. Semua respons no-store.
- Nama mahasiswa harus sesuai roster tim dalam KEP-12, termasuk padanan ejaan yang sudah diverifikasi. UMKM dicocokkan dari umkmId yang ditetapkan backend. Dosen dicocokkan dari nama dan kampus resmi. Akun belum aktif/terverifikasi tetap harus diaktifkan panitia.
- Sertifikat dibuka sebagai tautan berkas Drive individu, izin Drive asli tetap berlaku. Jangan mengubah izin folder atau mempublikasikan daftar ID berkas.
- Bila nilai final direvisi secara resmi, hitung ulang snapshot dari empat lembar valid per tim/kategori, validasi kedua kategori, perbarui variabel sensitif dan deploy ulang produksi. Tidak ada penulisan terhadap ChallengeScores.
- GitHub Pages tetap dapat membuka arsip publik. Nilai privat dan sertifikat menggunakan domain produksi babelyouthpreneur.id.
