# Demo interview fullstack — WebhookLab

## Pembukaan 30 detik

“WebhookLab adalah proyek belajar fullstack untuk mengamati pengiriman webhook dan penanganan kegagalannya. Saya membangun dashboard Next.js, API Django, dan worker Celery dengan PostgreSQL sebagai sumber status. Demo ini menunjukkan request HTTP sungguhan, retry, signature, dan pencegahan efek ganda pada receiver simulasi.”

Sesuaikan kalimat dengan bagian yang sudah kamu pelajari dan kerjakan. Jelaskan bantuan tooling/AI dengan jujur bila ditanyakan.

## Demo lima menit

1. Buka sandbox. Tunjukkan event pertama, status accepted/pending, kemudian delivered.
2. Klik **Run failure demo**. Buka **Delivery timeline** dan tunjukkan `503 → 503 → 200`. Jelaskan mengapa UI tidak menunggu HTTP receiver selesai.
3. Buka **Payload**. Tunjukkan ID event yang stabil di setiap percobaan.
4. Klik **Replay event**. Tunjukkan jumlah attempts bertambah dan respons `duplicate: true`. Pada tab **Receiver**, effect count tetap satu.
5. Buka **Endpoints**. Pilih **Reject the payload**, kirim event baru, lalu tunjukkan bahwa 400 langsung gagal tanpa retry.
6. Buka **Engineering notes**. Pilih satu keputusan desain dan tunjukkan file serta tesnya di editor.

## Pertanyaan dan arah jawaban

**Mengapa memakai worker?** Request browser cukup memvalidasi dan menyimpan event. Pengiriman ke penerima bisa lambat atau gagal, sehingga dikerjakan terpisah. Konsekuensinya ada antrean, status asynchronous, dan kebutuhan monitoring.

**Bagaimana jika Redis mati setelah API menerima event?** Event pending tetap ada di PostgreSQL. Dispatcher akan memasukkannya lagi ketika broker kembali tersedia. Tunjukkan bahwa penerimaan event tidak memanggil broker langsung.

**Bagaimana jika dua worker mengambil event yang sama?** `select_for_update` dan pemeriksaan lease dalam transaksi membuat hanya satu claim aktif. Tunjukkan tes concurrency PostgreSQL, lalu jelaskan bahwa ini membatasi pengiriman simultan, bukan jaminan exactly-once lintas jaringan.

**Bagaimana jika worker mati sesudah receiver memproses event?** Lease bisa habis dan event dikirim ulang. Receiver menggunakan ID event dan unique receipt sehingga efek yang dicontohkan tidak berulang.

**Mengapa signature mencakup raw body, event ID, dan timestamp?** Agar perubahan payload/identitas/timestamp terdeteksi. Timestamp membatasi penerimaan pesan lama. Pengiriman ulang resmi memakai timestamp/signature baru dengan event ID yang sama.

**Mengapa event belum delivered saat API sudah mengembalikan sukses?** HTTP 202 berarti diterima untuk diproses. Status pengiriman ditampilkan terpisah dan diperbarui lewat polling.

**Mengapa tidak semua respons di-retry?** Proyek ini memperlakukan timeout, 408/425/429, dan 5xx sebagai sementara. Mayoritas 4xx serta redirect dianggap terminal. Ini kebijakan MVP yang eksplisit dan diuji, bukan aturan universal semua provider.

**Apa kekurangan rancangan ini?** Polling, antrean bisa berisi ID duplikat, backoff belum berjitter, receiver terbatas ke simulator, autentikasi hanya sandbox, dan belum ada pengukuran kapasitas produksi. Pilih satu kekurangan dan jelaskan kapan layak diperbaiki.

## Latihan mandiri

- Gambar arsitektur tanpa membuka README.
- Jelaskan perjalanan satu event dalam 90 detik.
- Jalankan satu tes yang gagal, perbaiki perilakunya, lalu jelaskan perubahan.
- Jangan menyebut angka kapasitas, SLA, pengguna, atau latency improvement yang belum kamu ukur.
- Pisahkan pengalaman proyek pribadi ini dari proyek perusahaan. Seluruh source demo ini dapat dibahas; detail internal pekerjaan perusahaan tetap diringkas.
