/** Display labels only: authorization always uses the original role code/id. */
const labels:Readonly<Record<string,string>>={ADMIN:"Quản trị",MANAGER:"Quản lý",STAFF:"Nhân viên",SALE:"Bán hàng",SALES:"Bán hàng",SALE_ADMIN:"Quản lý bán hàng",ACCESSORY_MANAGER:"Phụ kiện",MEDIA:"Media",TECHNICAL:"Kỹ thuật",TECHNICIAN:"Kỹ thuật",ACCOUNTANT:"Kế toán",CONTENT:"Nội dung",EXTERNAL_VENDOR_TECHNICIAN:"Kỹ thuật đối tác"};
export function roleDisplayName(value:string,fallback=""){const name=value.trim();return labels[name.toUpperCase()]||(/^[A-Z][A-Z0-9_]*$/.test(name)?fallback:name);}
export function roleDisplayNames(roles:readonly {name:string}[],fallback=""){return [...new Set(roles.map(role=>roleDisplayName(role.name,fallback)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"vi"));}
