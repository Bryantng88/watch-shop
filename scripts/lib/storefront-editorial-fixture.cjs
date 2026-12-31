/* eslint-disable @typescript-eslint/no-require-imports -- Real public components, isolated synthetic data ports. */
const path = require('node:path');
const fs = require('node:fs/promises');
const http = require('node:http');
const esbuild = require('./admin-fixture-esbuild.cjs');

async function createStorefrontEditorialFixture({ photosRoot } = {}) {
  const root = path.resolve(__dirname, '../..');
  const entry = `
    import React,{useState} from 'react';import{createRoot}from'react-dom/client';
    import HomeView from './src/domains/storefront/content/HomeView';
    import Header from './src/domains/storefront/ui/PublicHeader';
    import{PublicFooterContent}from './src/domains/storefront/ui/PublicFooter';
    import ProductDetailView from './src/domains/storefront/ui/ProductDetailView';
    import Related from './src/domains/storefront/ui/RelatedWatchSuggestions';
    import{StorefrontCartProvider,useStorefrontCart}from './src/domains/storefront/ui/StorefrontCart';
    import{StorefrontLocaleProvider}from './src/domains/storefront/ui/StorefrontLocale';
    import{formatStorefrontWatchMoney}from './src/domains/storefront/shared/locale.utils';
    import{defaultHome,emptyImage}from './src/domains/storefront/content/contract';
    const query=new URLSearchParams(location.search);
    const locale=query.get('locale')==='en'||document.cookie.includes('vintic-locale=en')?'en':'vi';
    const titles=['Champagne dress watch','Silver day-date','Navy vintage diver','Golden rectangle'];
    const slugs=['champagne','silver','navy','rectangle'];
    const cards=titles.map((title,i)=>({productId:'preview-'+i,slug:slugs[i],title,brand:'Vintic Selects',image:{url:'/_preview/photos/'+i+'.svg',alt:title+' — ảnh minh họa',width:800,height:800},hoverImage:null,price:{mode:'SHOW',amount:[4800000,6500000,12500000,7800000][i],currency:'VND'},isCollectible:false,audience:'UNISEX',tag:'VINTAGE',condition:null,availability:'AVAILABLE',orderable:true,updatedAt:'2026-12-31T00:00:00Z'}));
    const home=defaultHome();home.general.contact='Bản xem thiết kế · Dữ liệu và hình ảnh minh họa. Chưa gửi yêu cầu mua hàng thật.';
    home.featured.productIds=cards.map(p=>p.productId);home.hero.caption='Thiết kế vintage, những góc nhìn riêng.';
    const image={...emptyImage(),url:'/_preview/photos/wrist.svg',alt:'Đồng hồ trên cổ tay — ảnh minh họa'};
    const photoMap={hero:image,mobile:image,about:{...image,url:'/_preview/photos/roll.svg'},'collection-0':{...image,url:cards[0].image.url},'collection-1':{...image,url:cards[2].image.url},'collection-2':{...image,url:cards[3].image.url}};
    window.__previewCards=cards;
    function RequestPreview(){const{items,remove}=useStorefrontCart();return <section className="preview-request"><p className="vgc-kicker">BẢN XEM GIAO DIỆN</p><h1>Yêu cầu của bạn</h1><p>Đây là giỏ minh họa dùng để xem thiết kế. Không gửi yêu cầu thật.</p>{items.length?items.map(item=><div className="preview-request-row" key={item.productId}><a href={'/products/'+item.slug}>{item.title}</a><button onClick={()=>remove(item.productId)}>Bỏ khỏi yêu cầu</button></div>):<p>Chưa có đồng hồ trong yêu cầu.</p>}<a className="vg-button" href="/products">Tiếp tục xem đồng hồ ↗</a></section>}
    function App(){const[content,setContent]=useState(home);window.__setHomeTheme=theme=>setContent(c=>({...c,hero:{...c.hero,theme}}));window.__setHomeContent=setContent;
      const slug=location.pathname.split('/')[2];const index=Math.max(0,slugs.indexOf(slug));const base=cards[index];const availability=query.get('availability')||'AVAILABLE';
      const gallery=Array.from({length:Number(query.get('images')||3)},(_,i)=>({...base.image,url:i===0?base.image.url:index===0&&i===1?'/_preview/photos/wrist.svg':'/_preview/photos/'+index+'.svg?frame='+i,alt:base.title+' — ảnh '+(i+1)}));
      const watch={...base,title:query.has('long')?base.title+' · 1970s tuyển chọn, mặt champagne và dây da, thiết kế cổ điển nhiều chi tiết cho một tiêu đề rất dài':base.title,price:query.has('contact')?{mode:'CONTACT',amount:null,currency:'VND'}:base.price,availability,orderable:availability==='AVAILABLE'&&!query.has('contact'),condition:query.has('sparse')?null:'Dấu sử dụng được thể hiện trong bộ ảnh minh họa.',summary:query.has('sparse')?null:'Mặt số champagne, bộ kim thanh mảnh và một tỷ lệ gọn gàng. Một chiếc đồng hồ để bạn nhìn lại những điều giản dị.\\n\\nSắc ấm của mặt số đi cùng dây da nâu, hợp với sơ mi sáng màu hay những ngày mặc đơn giản. Nội dung và ảnh trong preview là minh họa.',gallery:query.has('sparse')?[]:gallery,specs:query.has('sparse')?[]:[{key:'caseSize',label:'Kích thước vỏ',value:index===3?'28 mm':'35 mm'},{key:'movement',label:'Bộ máy',value:'AUTOMATIC'},{key:'bracelet',label:'Dây',value:index===1||index===2?'BRACELET':'LEATHER'},{key:'caseShape',label:'Kiểu vỏ',value:index===3?'RECTANGULAR':'ROUND'},{key:'caseMaterial',label:'Chất liệu vỏ',value:'STAINLESS_STEEL'},{key:'dialColor',label:'Màu mặt số',value:['Champagne','Bạc','Xanh navy','Ngà'][index]}],seo:{title:base.title,description:null}};
      const priceLabel=watch.price.mode==='SHOW'?formatStorefrontWatchMoney(watch.price.amount,locale,26500,watch.isCollectible):locale==='en'?'Contact':'Liên hệ';
      let page=location.pathname.startsWith('/products/')?<ProductDetailView watch={watch} priceLabel={priceLabel} locale={locale} added={false}><Related watches={cards.filter(p=>p.productId!==base.productId)} selectedProductIds={[base.productId]}/></ProductDetailView>:location.pathname==='/request'?<RequestPreview/>:<HomeView content={content} images={photoMap} watches={cards} journal={null}/>;
      return <StorefrontLocaleProvider value={{locale,vndPerUsd:26500,rateSource:'FALLBACK'}}><StorefrontCartProvider><div className="storefront-surface"><div className="preview-notice">PREVIEW · DỮ LIỆU MINH HỌA · KHÔNG ĐẶT HÀNG THẬT</div><Header/><main>{page}</main><PublicFooterContent general={content.general}/></div></StorefrontCartProvider></StorefrontLocaleProvider>}
    createRoot(document.getElementById('root')).render(<App/>);
  `;
  const bundle = await esbuild.build({
    adminScope: false,
    stdin: { contents: entry, loader: 'tsx', resolveDir: root },
    outfile: path.join(root, '.generated/storefront-editorial/app.js'),
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'public-preview-ports',
        setup(build) {
          build.onResolve({ filter: /^next\/(image|navigation)$/ }, (args) => ({
            path: args.path,
            namespace: 'public-preview',
          }));
          build.onResolve({ filter: /^\.\.\/content\/service$/ }, (args) =>
            args.importer.endsWith('PublicFooter.tsx')
              ? { path: 'footer-read', namespace: 'public-preview' }
              : undefined
          );
          build.onLoad(
            { filter: /.*/, namespace: 'public-preview' },
            ({ path: id }) => ({
              loader: 'tsx',
              resolveDir: root,
              contents:
                id === 'next/navigation'
                  ? `export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);export const useRouter=()=>({refresh(){location.reload()},push(url){location.assign(url)}});`
                  : id === 'footer-read'
                    ? `export const readHome=async()=>{throw Error('Server-only read is not used in public preview')};`
                    : `import React,{forwardRef}from'react';export default forwardRef(function Image({fill,unoptimized,priority,fetchPriority,sizes,quality,placeholder,blurDataURL,onLoadingComplete,style,...props},ref){return <img {...props} ref={ref} style={{...(fill?{position:'absolute',inset:0,width:'100%',height:'100%'}:{}),...style}}/>});`,
            })
          );
        },
      },
    ],
  });
  const postcss = require('postcss');
  const tailwind = require('tailwindcss');
  const tailwindConfig = require(path.join(root, 'tailwind.config.js'));
  const globals = await fs.readFile(
    path.join(root, 'src/app/globals.css'),
    'utf8'
  );
  const utilityCss = (
    await postcss([
      tailwind({
        ...tailwindConfig,
        content: [path.join(root, 'src/domains/storefront/**/*.{ts,tsx}')],
      }),
    ]).process(globals, { from: undefined })
  ).css;
  const stylesheet =
    utilityCss +
    '\n' +
    (await fs.readFile(
      path.join(root, 'src/app/(public)/storefront.css'),
      'utf8'
    )) +
    '\n.preview-notice{padding:7px 15px;background:#f6f6f6;color:#777;font:8px Arial;text-align:center;letter-spacing:1px}.preview-request{max-width:1000px;padding:45px 6%;margin:auto}.preview-request h1{font:32px Arial;margin-bottom:25px}.preview-request p{font:13px/1.9 Arial;color:#666;margin:20px 0}.preview-request-row{display:flex;justify-content:space-between;gap:20px;padding:22px 0;border-bottom:1px solid #ddd;font:13px Arial}.preview-request .vg-button{margin-top:35px}';
  const script = bundle.outputFiles.find((file) =>
    file.path.endsWith('.js')
  ).text;
  const optionalPhotos = {};
  if (photosRoot)
    for (const name of [
      'collection.png',
      'champagne-on-wrist.png',
      'watch-roll.jpg',
    ])
      optionalPhotos[name] = await fs.readFile(path.join(photosRoot, name));
  const requests = [];
  function photo(index) {
    if (optionalPhotos['collection.png'] && /^\d$/.test(index)) {
      const i = Number(index),
        x = (i % 2) * 627,
        y = Math.floor(i / 2) * 627;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="${x} ${y} 627 627"><image width="1254" height="1254" href="data:image/png;base64,${optionalPhotos['collection.png'].toString('base64')}"/></svg>`;
    }
    const colors = ['#ddc99d', '#d3d4d2', '#213b50', '#f1e8cb'];
    const i = /^\d$/.test(index) ? Number(index) % 4 : 0;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="#f6f6f6"/><rect x="330" y="32" width="140" height="736" rx="28" fill="${i % 2 ? '#a6a6a4' : '#634834'}"/><circle cx="400" cy="400" r="190" fill="#dededb" stroke="#999" stroke-width="9"/><circle cx="400" cy="400" r="174" fill="${colors[i]}" stroke="#666" stroke-width="2"/>${Array.from({ length: 12 }, (_, n) => `<path d="M400 246v18" stroke="${i === 2 ? '#efe5cf' : '#555'}" stroke-width="5" transform="rotate(${n * 30} 400 400)"/>`).join('')}<path d="M400 400l-75-81m75 81 111-54" fill="none" stroke="${i === 2 ? '#efe5cf' : '#444'}" stroke-width="8"/><circle cx="400" cy="400" r="8" fill="#555"/></svg>`;
  }
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://preview.local');
    if (url.pathname === '/app.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      return res.end(script);
    }
    if (url.pathname === '/style.css') {
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
      return res.end(stylesheet);
    }
    if (url.pathname.startsWith('/_preview/photos/')) {
      const key = path.basename(url.pathname, '.svg');
      const name =
        key === 'wrist'
          ? 'champagne-on-wrist.png'
          : key === 'roll'
            ? 'watch-roll.jpg'
            : null;
      if (name && optionalPhotos[name]) {
        res.writeHead(200, {
          'Content-Type': name.endsWith('.jpg') ? 'image/jpeg' : 'image/png',
        });
        return res.end(optionalPhotos[name]);
      }
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      return res.end(photo(key));
    }
    if (url.pathname.startsWith('/api/')) {
      let body = '';
      for await (const chunk of req) body += chunk;
      requests.push({ path: url.pathname, method: req.method, body });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (url.pathname.includes('related-watches')) {
        const selected = new Set(JSON.parse(body || '{}').productIds || []);
        const items = [
          'Champagne dress watch',
          'Silver day-date',
          'Navy vintage diver',
          'Golden rectangle',
        ]
          .map((title, i) => ({
            productId: 'preview-' + i,
            slug: ['champagne', 'silver', 'navy', 'rectangle'][i],
            title,
            brand: 'Vintic Selects',
            image: {
              url: '/_preview/photos/' + i + '.svg',
              alt: title,
              width: 800,
              height: 800,
            },
            hoverImage: null,
            price: {
              mode: 'SHOW',
              amount: [4800000, 6500000, 12500000, 7800000][i],
              currency: 'VND',
            },
            isCollectible: false,
            audience: 'UNISEX',
            tag: 'VINTAGE',
            condition: null,
            availability: 'AVAILABLE',
            orderable: true,
            updatedAt: '2026-12-31T00:00:00Z',
          }))
          .filter((item) => !selected.has(item.productId));
        return res.end(JSON.stringify({ items }));
      }
      return res.end(JSON.stringify({ ok: true, items: [] }));
    }
    if (
      ![
        '/',
        '/products',
        '/request',
        '/stories',
        '/services',
        '/consign',
        '/privacy-policy',
      ].includes(url.pathname) &&
      !/^\/products\/(champagne|silver|navy|rectangle)\/?$/.test(url.pathname)
    ) {
      res.writeHead(404);
      return res.end('Preview page not found.');
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(
      '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vintic · Storefront preview</title><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>'
    );
  });
  return { server, requests };
}
module.exports = { createStorefrontEditorialFixture };
