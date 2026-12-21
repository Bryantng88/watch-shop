import type {SystemIconVariant,SystemIdentityIconId} from "./SystemIdentityIcon";
export const SYSTEM_ICON_VARIANTS:readonly {id:SystemIconVariant;label:string;description:string}[]=[
 {id:"line",label:"Nét đơn giản",description:"Gọn, nhường màu cho mục đang chọn và badge."},
 {id:"soft",label:"Nền nhẹ",description:"Nền màu nhạt, biểu tượng cùng tông; phù hợp danh mục."},
 {id:"color",label:"Nền màu",description:"Nền đậm, biểu tượng trắng; dùng cho điểm nhận diện."},
];
export const SYSTEM_ICON_PLACEMENTS:readonly {id:string;label:string;surfaces:string;iconIds:readonly SystemIdentityIconId[];allowed:readonly SystemIconVariant[];recommended:SystemIconVariant;note:string}[]=[
 {id:"mobile-nav",label:"Thanh menu dưới trên điện thoại",surfaces:"Các tab Công việc, Đồng hồ, Kỹ thuật và Media trong Ben.",iconIds:["work","watch","technical","media"],allowed:["line"],recommended:"line",note:"Giữ icon nét đơn giản. Màu xanh xác định tab đang chọn; badge đỏ biểu thị thông báo."},
 {id:"conversation",label:"Avatar hội thoại hệ thống",surfaces:"Danh sách hội thoại và đầu trang hội thoại Thông báo trên web / điện thoại.",iconIds:["notification"],allowed:["line","soft","color"],recommended:"color",note:"Avatar Thông báo hiện dùng Nền màu. Không áp bộ này lên ảnh đại diện của người dùng hoặc nhóm."},
 {id:"shortcut",label:"Lối tắt chọn nghiệp vụ",surfaces:"Màn hình chọn tính năng hoặc danh mục nghiệp vụ trên web / điện thoại.",iconIds:["work","watch","technical","media","order","acquisition"],allowed:["line","soft","color"],recommended:"soft",note:"Ưu tiên Nền nhẹ; Nền màu chỉ dùng khi cần nhận diện một điểm vào nổi bật."},
 {id:"record",label:"Nhận diện loại đối tượng trong danh sách",surfaces:"Biểu tượng phân loại Công việc, Đồng hồ, Kỹ thuật, Media và Đơn hàng.",iconIds:["work","watch","technical","media","order","acquisition"],allowed:["line","soft"],recommended:"soft",note:"Ưu tiên ảnh đối tượng khi có ảnh; icon chỉ bổ trợ phân loại, không thay ảnh sản phẩm."},
];
