from pathlib import Path as P
import gzip,zipfile
d=P(__file__).resolve().parent
words=gzip.decompress((d.parent/'scripts/dict.gz').read_bytes()).decode().replace('<',r'\u003c')
app=(d/'app.js').read_text().replace('DICT',words).replace('START','0')
page=(d/'page').read_text().replace('/*APP*/',app)
with zipfile.ZipFile(d/'RinanCommons-studio.zip','w',8) as z:
 z.writestr('index.html',page)
 for path in [d/'README.md',d/'LICENSE.md',*sorted(f for f in d.glob('*/SKILL.md') if f.parent.name!='karaoke')]:z.write(path,path.relative_to(d))
