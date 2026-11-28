# Tĩnh Tâm

Nhật ký thiền cá nhân dạng web app cài lên màn hình chính iPhone: bấm giờ, chuỗi ngày liên tiếp, biểu đồ ngày/tuần/năm, tâm trạng sau buổi thiền, song ngữ Việt/Anh, dùng được khi không có mạng.

- **Cài lên iPhone:** mở trang GitHub Pages của repo này bằng Safari → Chia sẻ → *Thêm vào MH chính*.
- **Dữ liệu:** chỉ lưu trên điện thoại. Sao lưu trong *Cài đặt → Xuất file sao lưu*.
- **Nhắc nhở hằng ngày:** cần một máy chủ Cloudflare Worker miễn phí, xem [`server/HUONG-DAN.md`](server/HUONG-DAN.md).

## Cấu trúc

- `index.html`, `sw.js`, `manifest.webmanifest`, `icon-*.png`: app đã build, được GitHub Pages phục vụ trực tiếp.
- `src/app.html`: mã nguồn app. Sau khi sửa, chạy `python3 src/build.py` để build lại các file ở thư mục gốc.
- `server/worker.js`: máy chủ gửi thông báo nhắc nhở (Cloudflare Worker).
