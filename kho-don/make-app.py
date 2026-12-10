# Dựng trang cho app điện thoại "Kho Đơn" (kho/src/main/assets/index.html) từ kho-don/Index.html:
# thay call() google.script.run bằng gọi máy chủ qua Native.http (GET ?q={fn,args}), ẩn phần Chủ kho, copy qua Native.
import os,re
d=os.path.dirname(os.path.abspath(__file__)); root=os.path.dirname(d)
h=open(os.path.join(d,'Index.html'),encoding='utf-8').read()
ver=re.search(r'versionName "([^"]+)"',open(os.path.join(root,'kho','build.gradle')).read()).group(1)
URL='https://script.google.com/macros/s/AKfycbx493omj2WjKgbBqoDZY9snFKDjuiZB2epM4It4zZuHrSVbjWafgc2DSWj3tIa--GVS/exec'
old='function call(fn,...a){return new Promise((ok,no)=>google.script.run.withSuccessHandler(ok).withFailureHandler(e=>no(new Error(e&&e.message||String(e))))[fn](...a))}'
assert old in h
new=("const KHO_URL='"+URL+"';let _hn=0;const _hc={};window.__httpDone=(id,st,body)=>{const f=_hc[id];delete _hc[id];f&&f(st,body)};"
 "function call(fn,...a){const url=KHO_URL+'?q='+encodeURIComponent(JSON.stringify({fn,args:a}));"
 "return new Promise((ok,no)=>{const done=(st,body)=>{let j;try{j=JSON.parse(body)}catch(e){return no(new Error('Máy chủ Kho đơn chưa trả lời — thử lại'))}j.ok?ok(j.r):no(new Error(j.err||'Lỗi'))};"
 "if(window.Native&&Native.http){const id='k'+(++_hn);_hc[id]=done;Native.http(id,url)}else fetch(url).then(r=>r.text().then(t=>done(r.status,t))).catch(()=>no(new Error('Không kết nối được — kiểm tra mạng')))})}"
 "if(window.Native&&Native.copy){try{Object.defineProperty(navigator,'clipboard',{value:{writeText:t=>{Native.copy(t);return Promise.resolve()}}})}catch(e){}}"
 "window.__resume=()=>{try{if(PIN&&V&&!$('v-agent').hidden)call('agentInfo',PIN).then(showAgent).catch(()=>{})}catch(e){}};")
h=h.replace(old,new,1)
h=h.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',1)
h=h.replace('</style>','#to-admin{display:none!important}.appver{text-align:center;color:var(--muted);font-size:12px;margin:8px 0}</style>',1)
h=h.replace('<button class="link" id="to-admin">','<div class="appver">Kho Đơn · bản '+ver+'</div><button class="link" id="to-admin">',1)
if not h.lstrip().lower().startswith('<!doctype'):
  h='<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kho Đơn</title></head><body>\n'+h+'\n</body></html>'
out=os.path.join(root,'kho','src','main','assets','index.html'); os.makedirs(os.path.dirname(out),exist_ok=True)
open(out,'w',encoding='utf-8').write(h); print('kho app:',out,ver)
