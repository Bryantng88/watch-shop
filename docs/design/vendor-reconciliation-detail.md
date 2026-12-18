# Đối chiếu NCC theo chứng từ và từng lần thanh toán

Portal `/vendor/reconciliation` dùng shared AdminPage, AdminDataTable, thumbnail 48px, badge, footer và dialog. Mở mặc định tất cả giao dịch. Danh sách cho biết đúng chiều shop mua/bán/ký gửi, từng đồng hồ/SKU/ảnh, đơn giá giao dịch và số lượng; số đã trả/còn trả luôn theo toàn bộ chứng từ.

Bộ lọc ngày dùng ngày giao dịch gốc: acquiredAt của phiếu mua/ký gửi, createdAt của đơn bán hoặc phiếu kỹ thuật/dịch vụ. Từ ngày và đến hết ngày tính UTC+7. Khoản thanh toán cập nhật đến lúc đọc; đây không phải báo cáo khóa sổ lịch sử hoặc số dư đầu kỳ. Các loại tiền và hai chiều phải trả tách riêng, không tự bù trừ. Khoản chưa chốt và MIXED có nhãn riêng.

Bấm mã chứng từ mở chi tiết tại chỗ: trạng thái chứng từ, ba số tiền cấp phiếu, bảng dòng (ảnh, tên, SKU, số lượng, đơn giá, thành tiền), chênh lệch tổng dòng/tổng chứng từ khi đủ số liệu, khoản trả dư và từng phiếu thu/chi. Đơn giá lấy từ dòng chứng từ, không dùng giá catalog hiện tại. Giá trị không biết hiển thị chưa chốt, không đổi thành 0. Không phân bổ tiền đã trả xuống từng watch.

Lịch sử thanh toán phân trang 20 phiếu, có mã phiếu, ngày tạo, ngày thực thu/chi, phương thức, số tiền, tiền tệ, trạng thái và cho biết có tính vào đã thanh toán hay chưa. UNPAID/CANCELED/FAILED và khác loại tiền không tính như PAID/COLLECTED. Không thay ngày thanh toán trống bằng ngày tạo. Tổng số phiếu chính xác cả khi yêu cầu trang trống.

Chi tiết dùng cùng GET riêng tư `/api/vendor/reconciliation` với cặp documentKind/documentId và paymentPage. Vendor và Customer lấy từ tài khoản được cấp quyền, không từ query. Chứng từ được tìm qua ledger nguồn đã scope đúng vendor/customer trước khi truy vấn receipt. Không nới ingress hoặc quyền truy cập; không có endpoint ghi. Không trả ghi chú nội bộ, thông tin khách hàng, lãi vốn, staff hoặc khóa media. Ảnh tiếp tục qua endpoint private gắn đúng document/item. Mất quyền đóng chi tiết và xóa số liệu khỏi màn hình.

Không có migration hoặc tự liên kết hồ sơ Khách hàng–Vendor. Shop phải chọn hồ sơ liên kết rõ ràng trước khi portal có đủ đơn bán. Kiểm tra PGlite chạy SQL thực về scope, đơn giá, receipt và bộ lọc; browser dùng component thật ở 320/390/768/1440 với dữ liệu mẫu và ảnh lỗi dự phòng.
