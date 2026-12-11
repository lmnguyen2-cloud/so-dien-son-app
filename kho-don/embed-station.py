# Nhúng mã Trạm check (core.js + station.js đã rút gọn) vào kho-don/Index.html, giữa /*STN*/ và /*END*/
import json,re,sys,os
d=os.path.dirname(os.path.abspath(__file__)); p=os.path.join(d,'Index.html')
src=open(sys.argv[1],encoding='utf-8').read().strip()
assert '__KHO_URL__' in src and '__KHO_PIN__' in src, 'mất chỗ thay URL/PIN sau khi rút gọn'
h=open(p,encoding='utf-8').read()
h2=re.sub(r'/\*STN\*/.*?/\*END\*/',lambda m:'/*STN*/'+json.dumps(src,ensure_ascii=False)+'/*END*/',h,count=1,flags=re.S)
assert h2!=h or json.dumps(src,ensure_ascii=False) in h
open(p,'w',encoding='utf-8').write(h2); print('station nhúng',len(src),'ký tự')
