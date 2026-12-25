# Admin Kasir

Aplikasi kasir statis berbahasa Indonesia. Saat ini aplikasi berjalan dalam mode lokal tanpa koneksi Firebase. Checkout pelanggan menggunakan WhatsApp. Akun dan data kasir hanya tersimpan di browser/perangkat ini, tidak tersinkron lintas perangkat, dan bukan perlindungan admin yang aman untuk situs publik.

Identitas toko pada antarmuka dan struk: **Batagor & Siomay Bandung Mang Ujang Padaherang**. Logo vektor berada di `assets/mang-ujang-logo.svg`. Asisten lokal dapat menjelaskan bahwa toko menjual mie ayam dan batagor di pusat Padaherang, dekat rumah makan nasi Padang; detail alamat jalan dan nomor telepon belum tersedia. Rating 5,0 dari 4 ulasan berasal dari informasi yang diberikan dan bisa berubah.

## Mode lokal

Pada penggunaan pertama, buat akun admin lokal dari form login. Etalase pembeli membaca katalog produk yang tersimpan di browser yang sama. Dalam mode lokal, pengunjung juga dapat menambah, mengedit, dan menghapus menu langsung dari halaman pesanan tanpa login; perubahan hanya berlaku pada browser tersebut dan bukan katalog bersama lintas perangkat. Jangan publikasikan mode lokal untuk katalog toko yang harus terlindungi. Foto produk disimpan di IndexedDB browser yang sama. Lupa kata sandi lokal? Pilih **Atur ulang akun lokal** dari form login; data penjualan lokal tetap tersimpan. Keluar hanya menutup sesi. Untuk memakai mode lokal, buka aplikasi melalui Live Server atau `http://localhost`, bukan `file://`.

Mode lokal cocok untuk demo atau pemakaian satu perangkat saja. Jika aplikasi dipublikasikan secara umum, login lokal tidak dapat melindungi data admin dari pengunjung situs.

Nomor WhatsApp toko untuk checkout diatur pada `storeWhatsAppNumber` dalam `firebase-config.js`. Tanpa Firebase, tombol checkout hanya membuka WhatsApp dengan rincian pesanan; pesanan tidak muncul otomatis di inbox admin dan pelanggan harus menekan **Kirim**. Jika Firebase dikonfigurasi, pesanan juga masuk ke inbox online admin. Pesanan inbox bukan transaksi lunas: admin harus memeriksa ketersediaan, harga, dan pembayaran sebelum mencatat transaksi. Endpoint pesanan publik Firebase tetap dapat menerima spam; tinjau pesanan sebelum memproses dan aktifkan Firebase App Check untuk perlindungan tambahan.

Gunakan **Live Server** atau `http://localhost` untuk pengembangan lokal, karena browser memblokir sebagian modul ES dari `file://`. Firebase yang telah dikonfigurasi hanya menerima akun admin yang dibuat di Firebase Console. Dalam mode lokal, akun pertama dibuat pada browser tersebut dan perubahan email/kata sandi tersimpan lokal.

Jika ditemukan workspace lokal lama dengan email yang sama, aplikasi mencoba menyalinnya ke Firebase saat workspace online pertama kali dibuat. Data lokal asli tidak dihapus. Data profil lokal lama yang tidak cocok tetap berada di browser dan perlu dipindahkan secara manual.

## Data penjualan dan keuangan

- Dashboard, grafik, produk terlaris, dan laporan dihitung dari transaksi serta pengeluaran yang dicatat. Nilai awal penjualan adalah nol; katalog awal tetap berisi contoh produk dan stok yang perlu disesuaikan dengan usaha.
- Dashboard admin dan halaman pembeli menampilkan prakiraan BMKG untuk Desa Padaherang, Kecamatan Padaherang, Kabupaten Pangandaran. Perlu koneksi internet; data BMKG diperbarui dua kali sehari dan aplikasi memeriksa pembaruan berkala. Jika layanan gagal, panel memberi tahu bahwa prakiraan tidak tersedia.
- Dashboard admin dan halaman pembeli menampilkan Google Maps berdasarkan titik dari tautan yang diberikan. Asisten AI menyediakan tautan ke peta dan rute. Peta memerlukan internet; jika embed tidak tampil, gunakan tombol untuk membuka Maps langsung. Pin tersebut adalah titik yang dibagikan, bukan alamat jalan toko yang telah diverifikasi.
- Atribusi BMKG ditampilkan pada panel cuaca. Ketentuan BMKG mensyaratkan izin tertulis untuk penggunaan ulang/integrasi data pada aplikasi pihak ketiga atau tujuan komersial; urus izin tersebut sebelum menjual atau menggunakan aplikasi secara komersial.
- Pajak awal belum diatur dan karena itu bernilai nol. Atur kewajiban pajak usaha secara terpisah sebelum dipakai untuk pembukuan resmi.
- QRIS dan transfer hanya dicatat setelah kasir mencentang konfirmasi bahwa pembayaran diterima; aplikasi tidak memverifikasi pembayaran.
- “Sisa setelah biaya” mengurangi penjualan dengan pengeluaran yang dicatat, tetapi belum menghitung harga pokok barang atau laba akuntansi.

## Publikasikan dengan GitHub Pages

1. Buat repository GitHub dan unggah file aplikasi ke folder utama.
2. Buka **Settings > Pages**.
3. Pilih **Deploy from a branch**, branch `main`, folder `/(root)`, lalu klik **Save**.
4. Buka URL GitHub Pages setelah deployment selesai.

## Fitur

- CRUD produk (tambah, lihat, ubah, hapus) termasuk unggah foto JPG/PNG/WebP maksimal 4 MB, pengelolaan stok masuk/keluar/koreksi, keranjang, pembayaran, pelanggan, pengeluaran, laporan aktual, ekspor CSV, dan struk unduhan.
- Etalase menu dan checkout pelanggan dengan CRUD katalog lokal dari halaman pesanan; checkout langsung membuka WhatsApp dan tidak menggunakan inbox pesanan online.
- Etalase 3D interaktif yang menampilkan harga, kategori, serta stok dari katalog aktual; memilih menu langsung memasukkannya ke keranjang kasir dan tetap memeriksa ketersediaan stok.
- Transaksi pelanggan terhubung ke profil pelanggan; mengubah nama pelanggan memperbarui riwayat transaksi dan struk/laporan yang diekspor.
- Jam dan tanggal admin mengikuti waktu lokal perangkat. Halaman pembeli dan jawaban AI menggunakan zona waktu Asia/Jakarta (WIB), termasuk waktu saat ini dan waktu prakiraan cuaca Padaherang.
- Login admin lokal untuk satu browser/perangkat; data kasir tidak tersinkron lintas perangkat dan login ini tidak aman untuk melindungi situs online.
- Asisten tersedia di halaman admin dan pembeli, menggunakan pencocokan perintah lokal dan fitur ucapan browser, bukan layanan AI eksternal. Di halaman pembeli, asisten hanya membaca menu dan keranjang pembeli, menjawab ketersediaan/stok/harga menu, serta informasi cuaca, waktu, dan lokasi publik.
- Metode tunai/QRIS/transfer hanya dicatat sebagai transaksi; aplikasi tidak memproses pembayaran sungguhan.
