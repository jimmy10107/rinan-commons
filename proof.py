import hashlib,json,time
from urllib.request import urlopen, Request
root='https://www.rinancommons.com/books/'
expected={"159":["觀","dd3d518210b9d64e0f199e646db76ed92814ea46a16e563b4a329cc99ca8c160"],"160":["天光","99c512680f858d2537150a012578313edc84606580646ceb933e7c6af29e2ec6"],"161":["普立茲新聞攝影獎80週年展","0f46ad74ae58e71264c6762aa528e15d0c9c526c006fb65f3e1389ca1b3c2628"],"162":["凝視・1095","2291dbb533b6eb387976bb8a36733105c44d2b6bc0a109d209d3aaf9314b36bb"]}
for i in range(25):
 html=urlopen(root+'index.html',timeout=20).read().decode()
 c=json.load(urlopen(Request('https://rinan-library.jimmy10107-tw.workers.dev/api/catalog',headers={'Origin':'https://www.rinancommons.com','User-Agent':'RinanCommons-Catalog-Verification/1.0','Accept':'application/json'}),timeout=15))
 books={b['id']:b for b in c['books']}
 if all('book-'+n in books and v[:10] in html for n,(t,v) in expected.items()): break
 time.sleep(8)
else: raise RuntimeError('Incomplete release')
print('Shelf:',c['summary'])
for n,(t,v) in expected.items():
 b=books['book-'+n]
 card=html.split('data-card="book-'+n+'"')[1].split('</article>')[0]
 assert '12/16・老王種下' in card and t in card
 assert b['title']==t and b['status']=='限館內閱讀' and b['available']==0 and b['copies']==1
 u=root+'assets/covers/'+n+'.webp?v='+v[:10]
 assert hashlib.sha256(urlopen(u).read()).hexdigest()==v
 print('Checked',n,t,b['status'])
assert all(books['book-'+str(i)]['status'] in ('可借閱','已出借') for i in range(134,159))
print('Existing 25 circulating titles preserved')
