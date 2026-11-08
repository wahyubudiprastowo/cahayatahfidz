# Midtrans sandbox verification matrix

Kode aplikasi sekarang menggunakan Snap popup dari server (`/api/payments/midtrans/create`) dan mengaktifkan channel sesuai pilihan pengguna. Build dan endpoint bisa diverifikasi lokal, tetapi status “lulus transaksi” harus dibuktikan dengan transaksi sandbox pada akun Midtrans yang channel-nya aktif.

| Channel | Snap/API value | Skenario wajib | Bukti lulus |
| --- | --- | --- | --- |
| QRIS | `gopay`/QRIS | Buat invoice, QR tampil di popup, bayar dari simulator, terima webhook settlement | `payments.status=paid`, `subscriptions` aktif, audit webhook |
| VA | `bca_va`, `bni_va`, `bri_va`, `permata_va`/bank aktif | Buat invoice, nomor VA muncul di popup, lakukan pembayaran simulator, terima settlement | Nomor VA, event webhook, status invoice dan PRO konsisten |
| E-wallet | `gopay`, `shopeepay` bila aktif | Uji QR/deeplink sesuai device, pending lalu settlement, dan expired | Semua transisi webhook tidak menggandakan subscription |
| Kartu | `credit_card` | Uji success, deny, dan 3DS bila tersedia di simulator | Kartu tidak pernah diproses di client; status berasal dari webhook/status API |

## Catatan keamanan dan UX

- Popup Snap adalah alur yang tepat untuk QR/VA/e-wallet/kartu; nomor VA dan QR dinamis memang baru ada setelah token transaksi dibuat. QR dinamis tidak boleh diganti dengan QR statis.
- Redirect ke tab baru hanya diperlukan bila merchant memilih Snap Redirect/VT-Web. Aplikasi ini memakai `snap.pay`, sehingga target yang diharapkan adalah popup pada halaman yang sama.
- Untuk GoPay/ShopeePay, Midtrans dapat memilih QR atau deeplink berdasarkan device. `gopayMode`/`uiMode` harus diuji pada desktop dan mobile.
- Jangan mengaktifkan `MIDTRANS_IS_PRODUCTION=true` sebelum empat skenario di atas terekam di sandbox dan webhook production sudah diarahkan ke `/api/webhooks/midtrans`.

## Payout affiliate

Payout affiliate berbeda dari penerimaan pembayaran Snap. Otomatisasi membutuhkan produk Midtrans Iris, API key Iris, saldo Iris, dan proses creator/approver. Sampai `MIDTRANS_IRIS_API_KEY` dikonfigurasi dan sandbox payout diuji, UI harus menyebut payout sebagai manual/requested dan tidak boleh menyebutnya otomatis.
