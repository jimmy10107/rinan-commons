"""One-shot local path for recorded vocals. No network or cloud credentials."""
from tempfile import TemporaryDirectory
from pathlib import Path
from subprocess import run
import argparse,json
from phones import emissions
p=argparse.ArgumentParser()
p.add_argument('text')
p.add_argument('audio')
p.add_argument('model_dir')
p.add_argument('new_output')
a=p.parse_args()
root=Path(__file__).resolve().parent
if Path(a.new_output).exists():p.error('請換一個新資料夾')
with TemporaryDirectory() as temp:
    meta=Path(temp)/'frames.json'
    meta.write_text(json.dumps(emissions(a.audio,a.model_dir)),encoding='utf8')
    run(['node',str(root/'audio.js'),a.text,a.audio,a.new_output,str(meta)],check=True)
    run(['node',str(root/'run.js'),a.text,str(Path(a.new_output)/'demos')],check=True)
    (Path(a.new_output)/'phones.json').write_bytes(meta.read_bytes())
