from hashlib import sha256
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
import time
expected={"134":"3d0cb71c42230a78c3084fa072bd1d2838f7e29f434a6017864127969fa98c78","135":"1bf69a342c0a61a85d2077879818b2e941bf0ce1600d86577e52c5b1501f09eb","136":"78eaa513bf43c561e58a94e7110a7825e31c6c58debc0f38e214701354c7c88e","137":"1077d1cb2db3a908b242aab8abfbcec88186365ca013aaff907b54e616712c1c","138":"ab327e2ed058094b0a5a34f3c38c37e8cef00ff4a7b736e8c62163d98d6ed6cd","139":"1b74566a150cf680b830f6b927ff9e9291c831c798924ab3056769c7ec24fc9c","140":"c07c581a90eee57018d45b287827c2b41ba63c5cb9145d967c055e219bd19022","141":"bcb7443f231d5a92f45312fb47ea0411f0fe7492eeca90b7938948921577837d","142":"88193b175e4877b8e9cfa7c0d7dc11ae480e8df7d07a9ddd484922996efee7dd","143":"6a998a974448a7ad00a83d892b74fff1ac9e07088949c1278380bfb10a909ad2","144":"0a5179f69356d6a6099ea99e3f5c36a8f3b57fa59abe1806be54b65c85b30ea4","145":"55922d3ea65143581714e79f3d16c403679e531d0453f0b6648f7039d8aee3bd","146":"28aa4d71e4f4dfaf0e77d5b9edd57e8bf112cd86ab193c8fb2c571940c4c877f","147":"1078dd5df333e9c56fb39ad16b7c2b20d9c4546c99d2265088174be7e9e6e384","148":"07812b8ef80b768da2c5f8579c95a5971a0ab3e048297da4b6a1aeb9bd8e7239","149":"4d7ebf47a6a16bcdadc1905397b624bfd9e9e74b469bd0fecfd264f5ea18f8dd","150":"e2878c69138d068a4199faefa365a8a211bbb246cace1b7ab014129f746b003e","151":"fdf21f671c14c1a1c8210a0814e51840659bffda8ae7c1f7a85e276162df9f5f","152":"94915ac83af138bf7b5241b124ad0c1b3206f45d02337e2be3230d47e98f6a0e","153":"ae480be85a56ac7a6a983162f5921939faded79359e674fae469ada477e5783c","154":"9a670eb4faa8779811315295fb3e1fdbccc313197e710f65898dac334eba3c48","155":"ee1bd4cbf283ab03a07179dcdd24a4a262404f4ec892e3e94ebb8f75901da677","156":"36e4a51e1e05f9bc5232478545e19f0de877acd695ede1dff3805910c48650b7","157":"2e910cd9f7ffd52ba699cf448d01505ec6e8f629905b2343c55721d35c14c8a1","158":"bd09648d8563de812fc93558ec3cf576a21ff715bb51fa20bab0302a5f203402"}
root='https://www.rinancommons.com/books/'
for attempt in range(15):
 html=urlopen(root+'index.html',timeout=20).read().decode()
 if all('assets/covers/'+k+'.webp?v='+v[:10] in html for k,v in expected.items()): break
 time.sleep(8)
else: raise RuntimeError('New site build not yet served')
def check(k):
 v=expected[k]
 data=urlopen(root+'assets/covers/'+k+'.webp?v='+v[:10],timeout=30).read()
 if sha256(data).hexdigest()!=v:
  print('Mismatch',k,len(data),sha256(data).hexdigest()[:10],v[:10])
  return None
 return k
with ThreadPoolExecutor(4) as pool: print('Verified live book covers:',sum(bool(k) for k in pool.map(check,expected)))
