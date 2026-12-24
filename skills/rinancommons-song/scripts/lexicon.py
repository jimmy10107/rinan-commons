"""Optional rebuild: pip install taibun==1.1.8 msgpack. Output data CC BY-SA 4.0."""
from taibun.taibun import word_dict,prons_dict
import json,re,gzip,base64,pathlib
def usable(k,v):
    return re.fullmatch('[\u3400-\u9fff]+',k) and len(k)==len(re.split(r'[- ]+',v.strip('-'))) and not re.search('[0-9/]',v)
lex={k:v for k,v in word_dict.items() if usable(k,v)}
for k,v in prons_dict.items():
    if k not in lex and usable(k,v[0]):lex[k]=v[0]
data=[lex,{k:v for k,v in prons_dict.items() if len(v)>1}]
s=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
print(len(lex),len(s))
pathlib.Path('scripts/dict.gz').write_bytes(gzip.compress(s,mtime=0))
