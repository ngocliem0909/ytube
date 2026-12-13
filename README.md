# YTube — Web App Xem Video YouTube Trực Tuyến

Ứng dụng web xem video YouTube phong cách Dark OLED & Liquid Glass, tối ưu cho cả thiết bị di động và máy tính, triển khai serverless trên Cloudflare Pages + Functions.

## Tính năng chính
- **Trang chủ**: Thanh lọc danh mục (`Trang chủ`, `Xu hướng`, `Trực tiếp`, `Phim`, `Âm nhạc`, `Trò chơi`, `Thể thao`, `Công nghệ`, `Podcast`), Hero Carousel tự động chuyển slide, `Video đã xem` (có thanh tiến độ), `Đề xuất cho bạn`, `Danh sách phát nổi bật`.
- **Trình phát YouTube + Mini-Player nổi**: Phát bằng YouTube IFrame Player API, tự lưu tiến độ xem, thu nhỏ thành mini-player liên tục, chỉnh tốc độ (`0.5x–2x`), hẹn giờ tắt, trộn bài / lặp lại, hàng chờ phát, click mốc thời gian trong mô tả.
- **Tìm kiếm trực tiếp**: Gợi ý tìm kiếm YouTube, lọc Video / Trực tiếp / Playlist / Kênh, dán trực tiếp link hoặc ID YouTube để phát ngay.
- **Kênh đăng ký, Playlist & Hồ sơ cá nhân**: Đăng ký kênh, xem trang chi tiết kênh, tạo/quản lý playlist cá nhân, `Xem sau`, `Video đã thích`, đổi vùng (`VN` / `US`), sao lưu & khôi phục JSON.

## Chạy phát triển cục bộ
```bash
npm install
npm run dev
```

## Build & Deploy lên Cloudflare Pages
```bash
npm run build
npx wrangler pages deploy dist --project-name=ytube-app
```
