# Tài liệu đính kèm công việc — chỉ xem

Phạm vi: Personal Work, DOCX/XLSX/PDF. Không hỗ trợ sửa file hoặc DOC/XLS cũ.

## Tái sử dụng luồng ảnh

- Cùng MediaObject, MediaBinding owner TASK_ITEM/TASK_CHECKLIST, role GALLERY và MediaOperation INGEST. Không migration, không thêm hệ thống attachment riêng.
- Cùng mediaStorage adapter, bucket và khóa theo MediaPathPolicy. Mỗi object có UUID, lưu tại `media/work/objects/<uuid>/original/document.docx|xlsx|pdf`, bên cạnh quy tắc ảnh `.../original/image.webp` hiện có. Adapter hiện tại dùng S3 PutObject + stat; prefix là key object, không có lệnh tạo thư mục vật lý riêng. Không tạo thư mục theo tên việc/người dùng; không thêm root NAS hoặc lệnh mkdir ngoài adapter.
- Cùng kiểm tra owner/share, khóa TaskItem, khóa advisory theo owner, receipt UUID/checksum, DRAFT → ATTACHED sau write/stat verification, trạng thái lỗi/thử lại và activity. Công việc đóng/khóa không được thêm/gỡ.
- Profile tài liệu là phần mở rộng của Work Media service, không thay thuật toán resize/EXIF/WebP, endpoint hoặc UI ảnh. Lọc MIME để hai loại không lẫn danh sách/đường đọc. Giới hạn 20 tài liệu riêng, không chiếm 20 ảnh hiện tại; tối đa 10 MB/file.
- Gỡ chỉ chuyển binding REMOVED. Dùng nguyên retention hiện có: giữ tối thiểu 30 ngày, bảo vệ active binding/reference/upload, dry-run mặc định; không tự thêm lịch dọn hay xóa NAS khi người dùng bấm gỡ.
- Generic media/sign, public catalog, ingest và bind sang Watch vẫn chặn prefix work riêng tư. DTO chỉ trả binding ID và endpoint công việc, không trả storage key hoặc URL NAS ký sẵn.

## Xem nội dung

Bấm dòng tài liệu mở native dialog, desktop tối đa 1152px, mobile toàn màn hình, trả focus khi đóng và giữ bản nháp công việc phía sau. Tải bản gốc qua endpoint kiểm tra quyền. File lưu ngay khi attach, không phụ thuộc nút Lưu công việc.

Preview chạy theo yêu cầu trong trình duyệt, không tạo PDF chuyển đổi, derivative, thư mục preview, converter NAS, worker máy chủ hay lifecycle mới:

- DOCX: docx-preview, trang đọc thích ứng chiều rộng. Iframe sandbox không script, link/action, form hoặc nguồn mạng ngoài; không render altChunk HTML. Giữ nội dung, bảng và ảnh; bố cục đọc có thể khác bản in Microsoft Word.
- XLSX: ExcelJS trong Web Worker của trình duyệt, chọn sheet và phân trang 100 dòng. Chỉ render giá trị/text vào React, không HTML, link/macro hoặc tính lại công thức; công thức chưa có kết quả đã lưu được ghi rõ. Bản xem giới hạn 200 cột và báo rõ khi vượt giới hạn, bản gốc không đổi.
- PDF: PDF.js và worker cùng bundle ứng dụng, render từng trang trên canvas, điều hướng/phóng to; tắt eval/XFA. Không dùng trình xem Office/Google bên ngoài hoặc link công khai.

Chỉ tải thư viện khi mở preview. Đóng viewer hủy fetch/render/worker; đổi công việc xóa state cũ; mất quyền khi refresh bỏ dữ liệu và đóng preview. Lỗi định dạng/mật khẩu hiện thông báo và giữ bản gốc để tải xuống.

Upload kiểm tra extension, MIME, chữ ký PDF hoặc cấu trúc ZIP Office trước khi lưu. Office chặn archive có mật khẩu, macro, path traversal, ZIP64/đa đĩa và kích thước giải nén quá giới hạn; xác minh kích thước giải nén thực tế trước khi viewer đọc. Giới hạn preview bảo vệ thiết bị; không thay dữ liệu gốc.

## Kiểm chứng

Chạy lại bộ kiểm tra ảnh và DB/storage hiện có cùng kiểm tra tài liệu: receipt retry, owner/editor/viewer/outsider, thu hồi share, owner đóng, tách MIME/giới hạn, read cross-kind, detach giữ bytes và generic-ingest privacy. Browser dùng file DOCX/XLSX/PDF thật: nội dung Word, sheet/cached formula/text-only Excel, canvas PDF, mobile/desktop, focus/draft, retry và read-only. HTTP/storage fixture không được mô tả là smoke NAS thật.

Không triển khai hoặc đổi cấu hình NAS/production trong PR này. Với staging, cần smoke có đăng nhập bằng ba file đại diện của người dùng sau khi được triển khai theo runbook.
