import re, requests, json, io, os, concurrent.futures, base64
from bs4 import BeautifulSoup
from PIL import Image, ImageDraw
from urllib.parse import urljoin
pages=json.load(open('pages.json'))
os.makedirs('proof',exist_ok=True)
def read(url):
 r=requests.get(url,timeout=10)
 r.raise_for_status()
 return r.content
def get(item):
 k,url=item
 try:
  raw=read(url)
  if b'<html' in raw[:5000].lower() or b'<!doctype' in raw[:1000].lower():
   soup=BeautifulSoup(raw,'html.parser')
   meta=soup.select_one('meta[property="og:image"],meta[name="og:image"],meta[name="twitter:image"]')
   if not meta: return k,'no meta'
   src=urljoin(url,meta['content'])
   raw=read(src)
  else: src=url
  img=Image.open(io.BytesIO(raw)).convert('RGB')
  if min(img.size)<95: return k,'small'
  img.thumbnail((400,550))
  img.save('proof/'+k+'.webp',quality=85)
  return k,src
 except Exception as e: return k,type(e).__name__
items=[(n+'-'+str(i),u) for n,v in pages.items() for i,u in enumerate(v)]
with concurrent.futures.ThreadPoolExecutor(6) as pool:
 found=dict(pool.map(get,items))
json.dump(found,open('proof/source.json','w'))
board=Image.new('RGB',(700,170*((len(found)+6)//7)),'white')
draw=ImageDraw.Draw(board)
for i,(k,s) in enumerate(found.items()):
 x=i%7*100;y=i//7*170
 draw.text((x,y),k,fill='black')
 if s.startswith('http'):
  a=Image.open('proof/'+k+'.webp');a.thumbnail((98,150));board.paste(a,(x,y+16))
 else:draw.text((x,y+50),s[:14],fill='black')
board.save('proof/contact.jpg')
print('Covers',sum(s.startswith('http') for s in found.values()))
