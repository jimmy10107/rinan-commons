"""Optional offline acoustic evidence. Audio stays local. Run on trusted local PCM or audio."""
from pathlib import Path
import hashlib, json, subprocess, sys
import numpy as np
import onnxruntime as ort

def decode(audio):
    data = subprocess.check_output(['ffmpeg','-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',str(Path(audio).resolve(strict=True)),'-t','481','-ac','1','-ar','16000','-f','f32le','-'])
    return np.frombuffer(data, '<f4')

def emissions(audio, folder):
    path = Path(folder)
    for name, checksum in [('model_quantized.onnx','3d1479b5c70836645a4310902479f7f7e8bbc8c16c58745d918804f4f6f9d120'), ('vocab.json','d732ab2456c0c017930001dc9af0b41b3b93d25b2eb9740bf9d925508d7d87d0')]:
        with open(path/name,'rb') as f:
            if hashlib.file_digest(f,'sha256').hexdigest()!=checksum: raise ValueError('Wrong model file: '+name)
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=3
    model=ort.InferenceSession(str(path/'model_quantized.onnx'),opts,providers=['CPUExecutionProvider'])
    vocab={idx:phon for phon,idx in json.loads((path/'vocab.json').read_text()).items()}
    sample=decode(audio)
    if len(sample)>480*16000:raise ValueError('錄音限 8 分鐘')
    if len(sample)<6400 or np.max(abs(sample))<1e-4: raise ValueError('錄音太短或無聲')
    step=16000*10
    result=[]
    for start in range(0,len(sample),step):
        offset=max(0,start-16000)
        x=sample[offset:start+step+16000]
        x=(x-x.mean())/np.sqrt(x.var()+1e-7)
        scores=model.run(None,{'input_values':x[None,:]})[0][0]
        for i,v in enumerate(scores):
            t=offset+i*320
            if not start<=t<start+step:continue
            k=int(np.argmax(v))
            if k<4:continue
            prob=float(1/np.exp(v-v[k]).sum())
            result.append([t//16,vocab[k],round(prob,4)])
    return {'duration':round(len(sample)/16),'frames':result}

if __name__=='__main__':
    if len(sys.argv)!=4:sys.exit('python phones.py audio.wav model-folder new-frames.json')
    data=emissions(sys.argv[1],sys.argv[2])
    with open(sys.argv[3],'x',encoding='utf8') as f:json.dump(data,f,ensure_ascii=False)
    print(len(data['frames']),'phone frames')
