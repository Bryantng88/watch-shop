# Thanh toán tại nghiệp vụ gốc và sửa giá đơn chưa hoàn tất

Đơn chưa hoàn tất có thể sửa giá chốt của dòng sản phẩm tại chi tiết đơn hoặc giao dịch liên quan trên Watch. Giá catalog của Watch không thay đổi. Giá dịch vụ tiếp tục thuộc nghiệp vụ dịch vụ.

Lệnh có kiểm tra ORDER_UPDATE, version updatedAt, ID dòng thuộc đúng đơn và trạng thái hiện tại trong transaction Serializable. Đơn COMPLETED/CANCELLED/RETURNING/RETURNED khóa sửa giá. Tiền đã PAID/COLLECTED giữ nguyên; tổng mới không được thấp hơn tiền đã nhận. Chỉ khoản UNPAID được điều chỉnh hoặc hủy khi số còn thu về 0. Tăng giá khi chưa có khoản chờ thu sẽ tạo một khoản còn thu; đơn nháp không phát sinh thanh toán. Cổng hoàn tất đơn và đồng bộ tồn kho hiện có tiếp tục được dùng. Đơn COD đã phát hành mã vận đơn ngoài cần xử lý vận đơn trước khi đổi tiền thu hộ.

Chi tiết đơn, phiếu nhập và lịch sử mua/bán trên Watch mở cùng một hộp thu/chi. Danh sách và tổng lấy từ nguồn hiện tại theo toàn bộ chứng từ, không phân bổ tiền thanh toán cho riêng đồng hồ đang xem. Quyền VIEW/CREATE/UPDATE vẫn thuộc Payment theo loại nghiệp vụ; Watch giữ điều kiện xem tài chính sẵn có. Xác nhận chỉ thực hiện sau khi người dùng xác nhận đã thực nhận/trả tiền; dùng lệnh Payment hiện có, không tự sửa status ở UI. Các khoản COD được xử lý qua vận chuyển. Phần chưa có phiếu thanh toán có thể tạo và ghi nhận cùng lệnh khi người dùng có cả CREATE và UPDATE.

Trạng thái thanh toán, công nợ và hoàn tất đơn lấy cùng nguồn với Vận hành → Thanh toán. Ghi nhận ngay tạo đúng sự kiện PAID và đồng bộ cổng hoàn tất. Các lệnh tạo/hoàn tất dùng transaction Serializable để xử lý đua dữ liệu; trường hợp xung đột báo lỗi để tải lại. Không tự thử lại lệnh ghi tiền.

Không có migration hoặc ghi production trong PR. Bộ kiểm tra DB chỉ cho phép PostgreSQL loopback source_payments_test, kiểm tra giá mới/tiền đã thu, hoàn tác, version cũ, dòng ngoại, trạng thái khóa, thu trùng đồng thời, thu ngay và chi phiếu nhập. Browser fixture kiểm tra UI thực tại 390/1440 với dữ liệu mẫu.

Hộp thanh toán gửi số tiền và phiên bản phiếu đang hiển thị. Lệnh hoàn tất kiểm tra lại trong transaction; đổi giá hoặc cập nhật phiếu sau lúc mở hộp sẽ yêu cầu người dùng xem số mới trước khi xác nhận.
