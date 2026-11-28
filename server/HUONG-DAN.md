# Cài nhắc nhở hằng ngày cho Tĩnh Tâm

Chỉ cần làm một lần, mất khoảng 10 phút. Làm trên máy tính sẽ dễ hơn, nhưng làm trên điện thoại cũng được.
Sau khi xong, bạn đặt giờ, đổi giờ, bật hoặc tắt nhắc nhở hoàn toàn trong app Tĩnh Tâm.

**Điều kiện:** iPhone chạy iOS 16.4 trở lên, và Tĩnh Tâm đã được thêm vào màn hình chính (mở từ biểu tượng, không mở trong Safari).

---

## Bước 1. Tạo máy chủ nhắc nhở (miễn phí)

1. Vào **dash.cloudflare.com** và đăng ký tài khoản miễn phí.
2. Ở menu bên trái, chọn **Workers & Pages**, bấm **Create**, chọn **Create Worker** (mẫu "Hello World").
   Đặt tên, ví dụ `tinh-tam-nhac`, rồi bấm **Deploy**.
3. Bấm **Edit code**. Xoá hết code có sẵn, dán toàn bộ nội dung file `worker.js`, rồi bấm **Deploy**.

## Bước 2. Tạo nơi lưu giờ nhắc (KV)

1. Ở menu bên trái, vào **Storage & Databases**, chọn **KV**, bấm **Create**. Đặt tên `tinhtam`.
2. Quay lại worker `tinh-tam-nhac`, vào **Settings**, tìm mục **Bindings** và bấm **Add**, chọn **KV namespace**.
   - Variable name: **`REM`** (viết hoa, đúng 3 chữ này)
   - KV namespace: chọn `tinhtam`
   - Bấm **Save** hoặc **Deploy**.

## Bước 3. Cho máy chủ kiểm tra giờ mỗi phút (Cron)

Trong worker `tinh-tam-nhac`, vào **Settings**, tìm mục **Trigger Events** (hoặc **Triggers**), bấm **Add**, chọn **Cron Triggers**.
Nhập biểu thức **`* * * * *`** (5 dấu sao, cách nhau bởi dấu cách), rồi bấm **Add** hoặc **Save**.

## Bước 4. Lấy địa chỉ máy chủ

Ở trang tổng quan của worker có địa chỉ dạng:
`https://tinh-tam-nhac.<tên-của-bạn>.workers.dev`

Mở địa chỉ đó bằng trình duyệt. Thấy `{"app":"tinh-tam-reminders","ok":true}` là máy chủ đã chạy.
Nếu thấy `missing-kv` thì xem lại Bước 2.

## Bước 5. Bật nhắc nhở trong app

1. Mở **Tĩnh Tâm** từ màn hình chính, vào **Cài đặt**.
2. Mở mục **Máy chủ nhắc nhở**, dán địa chỉ ở Bước 4, bấm **Lưu**.
3. Bật **Nhắc nhở hằng ngày**, bấm **Cho phép** khi iPhone hỏi có cho gửi thông báo không.
4. Chọn giờ ở ô **Nhắc lúc**. App hiện "✓ Đã bật · nhắc lúc … mỗi ngày" là xong.
5. Bấm **Gửi thử thông báo** để kiểm tra.

---

### Cần biết

- Muốn đổi giờ thì chỉ cần đổi trong app, máy chủ tự cập nhật. Nếu lúc đổi giờ bạn đang tắt mạng, app sẽ tự gửi giờ mới lên khi có mạng lại.
- Thông báo cần mạng để đến được iPhone. Nếu đến giờ nhắc mà máy đang tắt mạng, thông báo sẽ đến khi có mạng lại (trong vòng 2 giờ).
- Tuỳ chọn **"Không nhắc nếu hôm đó đã thiền"**: nếu bạn đã thiền trước giờ nhắc, hôm đó sẽ không có thông báo.
- Nếu hôm qua bạn có thiền, thông báo sẽ nhắc bạn giữ chuỗi, ví dụ "Thiền hôm nay để giữ chuỗi 12 ngày."
- Gói miễn phí của Cloudflare dư sức cho mức dùng này.
- Máy chủ chỉ lưu giờ nhắc và địa chỉ nhận thông báo của iPhone. Nhật ký thiền vẫn chỉ nằm trên điện thoại của bạn.
