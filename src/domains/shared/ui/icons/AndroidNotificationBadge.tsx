/* eslint-disable @next/next/no-img-element -- Display the exact PNG consumed by Android, with no optimization or color transformation. */
import styles from "./SystemIconLibrary.module.css";
export const ANDROID_NOTIFICATION_BADGE="/ben/notification-badge-v1.png";
export function AndroidNotificationBadge(){return <section className={styles.android} aria-label="Icon thông báo Android">
 <h3 className={styles.sectionTitle}>Badge Android · đơn sắc, nền trong suốt</h3>
 <p className={styles.description}>Dùng riêng ở biểu tượng thông báo nhỏ cạnh giờ và vùng thông báo Android. Web Push lấy ảnh này qua trường badge; avatar màu và logo cài ứng dụng dùng riêng.</p>
 <div className={styles.androidSamples} aria-label="Mô phỏng trên nền tối và nền sáng"><div className={styles.statusDark}><span>12:30</span><img src={ANDROID_NOTIFICATION_BADGE} width="24" height="24" alt="Badge chuông trắng trên nền tối"/><small>Mô phỏng nền tối</small></div><div className={styles.statusLight}><span>12:30</span><img src={ANDROID_NOTIFICATION_BADGE} width="24" height="24" alt="Cùng mặt nạ badge trên nền sáng"/><small>Mô phỏng nền sáng</small></div></div>
 <p className={styles.meta}>PNG 96 × 96 · một màu trắng · có kênh alpha · không có nền đặc. Android tự tô màu theo giao diện thiết bị.</p>
 <strong>Kiểm tra Android thật: Chưa thực hiện</strong>
 <p className={styles.meta}>Sau khi phát hành: cập nhật Ben trên điện thoại, mở quyền thông báo và gửi thử khi ứng dụng ở nền. Kiểm tra cạnh giờ, bảng thông báo và màn hình khóa ở chế độ sáng / tối; ghi lại mẫu máy, phiên bản Android, trình duyệt và ảnh kết quả. Bản mô phỏng này không thay thế kiểm tra thiết bị thật.</p>
 </section>;}
