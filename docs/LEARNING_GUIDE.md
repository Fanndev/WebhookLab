# Belajar clean code melalui WebhookLab

Tujuannya: kamu mampu menjelaskan perubahan satu fitur dari browser sampai database, menulis tesnya, dan menyebutkan batas pendekatannya. Pelajari perilaku program sebelum menghafal nama pattern.

## 1. Ikuti satu request

Mulai dari `frontend/src/components/event-composer.tsx`:

1. Pengguna memasukkan event type dan JSON.
2. Frontend memvalidasi bentuk dasar untuk memberi feedback cepat.
3. `lib/api.ts` mengirim request ke BFF Next.js.
4. BFF membaca token dari cookie HttpOnly dan meneruskannya ke Django.
5. `views.events` meminta `CreateEventSerializer` memvalidasi input lagi.
6. Query project selalu dibatasi ke pengguna yang terautentikasi.
7. `services.create_event` menyimpan event dalam transaksi.
8. Dispatcher dan worker memproses event tanpa menahan request browser.

Validasi frontend membantu UX; backend tetap bertanggung jawab atas integritas dan hak akses.

Latihan: ubah payload menjadi array. Perhatikan pesan frontend. Lalu kirim array langsung ke API dan perhatikan bahwa backend juga menolaknya.

## 2. Single responsibility dengan batas yang konkret

`views.py` menangani HTTP. `services.py` menangani perubahan state. `selectors.py` menangani pembacaan data dengan scope pengguna. `transport.py` menangani HTTP keluar.

Contoh: menambahkan tipe error retry baru seharusnya cukup mengubah kebijakan di `domain.py` dan tesnya. Kamu tidak perlu menyentuh tampilan, autentikasi, atau model database.

Tanggung jawab bukan berarti satu fungsi harus satu baris. Pisahkan saat ada alasan perubahan yang berbeda atau ketika pemisahan mempermudah pengujian.

## 3. Functional core, imperative shell

`decide_delivery(status_code, attempt)` adalah fungsi murni: input yang sama menghasilkan keputusan yang sama. Ia tidak membaca database, waktu, environment variable, ataupun jaringan.

```python
decision = decide_delivery(503, attempt=2)
# status = retrying; retry_after = 4
```

`process_delivery` adalah bagian yang berinteraksi dengan dunia luar: mengambil data, mengirim HTTP, membaca waktu, lalu menyimpan hasil. Pemisahan ini memudahkan kamu menulis tes kebijakan tanpa menjalankan Redis atau server.

Latihan: tambahkan kasus untuk status 502. Tulis ekspektasi sebelum mengubah fungsi. Setelah itu, jelaskan mengapa 400 dan 503 diperlakukan berbeda.

## 4. Dependency injection dan adapter

Perhatikan parameter `transport` pada `process_delivery`:

```python
process_delivery(event_id, transport=FakeTransport(503))
```

Kode produksi menggunakan `HttpWebhookTransport`; tes memasukkan objek lain yang memiliki method `send`. Pengujian bisa menentukan hasil secara pasti tanpa mengandalkan internet.

Ini contoh dependency injection yang sederhana. Tidak memerlukan framework container, interface untuk setiap class, atau lapisan repository yang hanya membungkus ORM.

Latihan: buat transport yang mengembalikan timeout, lalu buktikan event masuk status retrying.

## 5. Invariant lebih kuat daripada komentar

Invariant adalah aturan yang harus selalu benar:

- Satu endpoint + idempotency key hanya memiliki satu event.
- Satu event + nomor percobaan hanya memiliki satu attempt.
- Satu event hanya mempunyai satu receipt penerima.
- Pengguna hanya boleh membaca dan mengubah project miliknya.

Tiga aturan pertama dijaga unique constraint database. Aturan akses dijaga query dengan scope owner. Tes mencoba melanggar aturan tersebut, bukan sekadar memastikan fungsi terpanggil.

Latihan: jelaskan mengapa `if not exists: create()` saja bisa gagal saat dua request datang bersamaan, lalu tunjukkan constraint dan transaksi yang digunakan proyek ini.

## 6. Transaksi dan jaringan

Worker melakukan tiga tahap:

1. Transaksi pendek untuk mengunci event, memeriksa status, dan membuat lease.
2. Mengirim HTTP di luar transaksi.
3. Transaksi pendek untuk menyimpan hasil, selama worker masih memiliki attempt yang berlaku.

Request HTTP bisa lambat. Menahannya di dalam transaksi membuat lock bertahan lebih lama. Lease memberi batas waktu kepemilikan pekerjaan dan memungkinkan pemulihan setelah worker berhenti.

Latihan: baca `test_worker_recovers_expired_lease` dan `test_two_workers_cannot_claim_the_same_delivery`. Jelaskan perbedaan skenario yang dibuktikan keduanya.

## 7. Clean frontend

`dashboard.tsx` mengoordinasikan state dan view. Event composer, event list, endpoint editor, overview, dan delivery detail berada di komponen sendiri. `use-workspace.ts` mengelola polling dan status koneksi. `lib/api.ts` menyatukan penanganan error HTTP.

Jangan membuat komponen baru hanya berdasarkan jumlah baris. Cari bagian dengan interaksi, state, atau tanggung jawab yang bisa diberi nama jelas. Event detail mempunyai state tab/replay sendiri; endpoint editor mempunyai state form/mutation sendiri.

Latihan: tambahkan pencarian berdasarkan event type dan ID. Pastikan hasilnya tetap mengikuti filter project serta status, kemudian coba di keyboard dan layar kecil.

## 8. Urutan belajar yang disarankan

| Sesi | Baca | Hasil yang harus bisa dijelaskan |
|---|---|---|
| 1 | `models.py`, `docs/API.md` | Relasi data, accepted vs delivered |
| 2 | `serializers.py`, `views.py`, `selectors.py` | Validasi dan ownership |
| 3 | `domain.py`, `test_domain.py` | Retry, batas percobaan, error permanen |
| 4 | `services.py`, `transport.py` | Adapter, transaksi, dependency injection |
| 5 | `tasks.py`, tes concurrency | Outbox, lease, duplicated queue jobs |
| 6 | Composer, event list, hook workspace | Alur frontend dan feedback asynchronous |
| 7 | `docs/INTERVIEW.md` | Demo dan penjelasan tanpa membaca script |

## Checklist saat code review

- Apakah nama fungsi menunjukkan tindakan yang dilakukan?
- Apakah input divalidasi pada boundary yang tepat?
- Apakah hak akses diperiksa sebelum mengubah state?
- Apakah state yang tidak boleh terjadi dicegah oleh database atau transaksi?
- Apakah error memberi informasi cukup untuk diperbaiki tanpa membocorkan secret?
- Apakah tes mencakup kegagalan dan request berulang?
- Apakah abstraksi ini menyelesaikan masalah yang benar-benar ada?

Gunakan AI untuk menjelaskan, meninjau, dan membandingkan pendekatan. Untuk menguasainya, modifikasi satu perilaku, tulis tesnya, dan jelaskan sendiri mengapa perubahanmu benar. Jangan mengaku telah merancang atau mengukur sesuatu yang belum kamu pahami atau verifikasi.
