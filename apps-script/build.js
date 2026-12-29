'use strict';
// node apps-script/build.js <Ma.gs gốc> <tệp kết quả>
// Bỏ doGet cũ (kèm giao diện web và link bản đang chạy), thêm cổng cho app. Logic bán hàng giữ nguyên.
const fs=require('fs'),path=require('path');
function patch(src,extra){
  const lines=src.split('\n'),a=lines.indexOf('function doGet(){'),b=lines.findIndex((l,i)=>i>a&&l==='}');
  if(a<0||b<0)throw Error('Không tìm thấy doGet');
  lines.splice(a,b-a+1);
  const out=lines.join('\n')+'\n\n'+extra;
  if(/script\.google\.com\/macros/.test(out))throw Error('Vẫn còn link web app cũ');
  return out;
}
if(require.main===module){const [,,i,o]=process.argv;fs.writeFileSync(o,patch(fs.readFileSync(i,'utf8'),fs.readFileSync(path.join(__dirname,'alpha.js'),'utf8')))}
module.exports=patch;
