# Auro POS v1.0.5

App bán hàng cài được trên Android và iOS (PWA), nối với script bán hàng của AURO.

- `config.js`: địa chỉ bản triển khai "AURO app" của script.
- `theme.js`: chọn giao diện sáng, tối trước khi vẽ. `fonts/`: chữ tiêu đề đã cắt gọn (giấy phép OFL). `splash/`: màn hình chờ khi mở app trên iPhone, iPad.
- `sw.js`: tăng `VERSION` mỗi lần đổi giao diện, để máy đã cài nhận bản mới.
- `apps-script/gateway.js`: cổng kết nối, là tệp `app-gateway.gs` trong script. `Mã.gs` giữ nguyên. Bản web cũ đã đóng, `doGet` chỉ trả về link app.
- Báo cáo ngày cũ: app gửi `report` kèm `day`, `dayReport_` trong cổng chỉ đọc, không tạo dòng mới.
- Đổi `Mã.gs` hoặc `app-gateway.gs` thì phải cập nhật bản triển khai "AURO app" lên phiên bản mới, link không đổi.

Không đưa dữ liệu bán hàng, mã PIN hay Script Properties vào repo này.
