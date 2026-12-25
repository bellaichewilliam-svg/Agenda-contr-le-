# Fabrique les sons du studio (mixo/app/snd/*.mp3) depuis la banque libre FluidR3 GM (licence MIT, Frank Wen).
# apt-get install fluidsynth fluid-soundfont-gm ; python3 faire-sons.py
# Chaque instrument = un seul fichier : un « clic » repère à 0,05 s, puis une note toutes les D secondes à partir de 0,5 s.
import struct, subprocess, json, os, wave, numpy as np
from concurrent.futures import ThreadPoolExecutor
SF='/usr/share/sounds/sf2/FluidR3_GM.sf2'; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../app/snd'); TMP=os.environ.get('TMPDIR','/tmp')
os.makedirs(OUT,exist_ok=True)
r=lambda a,b,s: list(range(a,b+1,s))
I={ # nom: (programme, notes, durée, débit)
 'piano':(0,r(36,84,4),3.4,'80k'),'epiano':(4,r(36,84,6),3.2,'72k'),'organ':(16,r(36,84,6),3.6,'64k'),
 'nylon':(24,r(40,76,4),2.6,'72k'),'steel':(25,r(40,80,4),2.8,'80k'),'clean':(27,r(40,80,4),2.8,'72k'),
 'mute':(28,r(40,76,6),0.7,'72k'),'drive':(29,r(40,76,4),3.4,'72k'),'strings':(48,r(43,79,6),4.4,'72k'),
 'bass':(33,r(28,55,3),2.6,'64k'),'upright':(32,r(28,55,3),2.2,'64k'),'synbass':(38,r(28,55,4),2.0,'64k')}
DR={'k':(0,36),'s':(0,38),'r':(0,37),'c':(0,39),'h':(0,42),'p':(0,44),'o':(0,46),'d':(0,51),'b':(0,53),'z':(0,49),'t':(0,48),'m':(0,45),'l':(0,41),'e':(0,54),'j':(0,70),
 'g':(0,63),'q':(0,62),'w':(0,64),'v':(0,56),'y':(0,75),'n':(0,60),'u':(0,61),'B':(40,38),'S':(40,40),'K':(25,36),'N':(25,38),'H':(25,42),'M':(0,76),'O':(0,77)}
def vlq(n):
  b=[n&127]; n>>=7
  while n: b.append(n&127|128); n>>=7
  return bytes(b[::-1])
def midi(ev,path): # ev=(t s, octets)
  ev=sorted(ev,key=lambda e:e[0]); d=b''; last=0
  for t,m in ev: k=int(round(t*1000)); d+=vlq(k-last)+m; last=k
  d=b'\x00\xff\x51\x03'+(1000000).to_bytes(3,'big')+d+b'\x00\xff\x2f\x00'
  open(path,'wb').write(b'MThd'+struct.pack('>IHHH',6,0,1,1000)+b'MTrk'+struct.pack('>I',len(d))+d)
def render(name,ev,n,D,rate):
  m,w=f'{TMP}/{name}.mid',f'{TMP}/{name}.wav'; midi(ev,m)
  subprocess.run(['fluidsynth','-ni','-q','-R','0','-C','0','-g','0.7','-r','44100','-F',w,SF,m],check=True,stdout=subprocess.DEVNULL)
  a=np.frombuffer(wave.open(w).readframes(10**9),dtype='<i2').reshape(-1,2).mean(1)/32768
  L=int((.5+n*D)*44100); a=np.pad(a,(0,max(0,L-len(a))))[:L]; a[:int(.45*44100)]=0
  # chaque son commence pile sur sa case, au même niveau, et s'éteint proprement
  o=np.zeros(L)
  for i in range(n):
    s=int((.5+i*D)*44100); x=a[s:s+int(D*44100)].copy(); pk=np.abs(x).max()
    if pk<1e-4: raise SystemExit(f'{name} note {i} muette')
    on=max(0,np.argmax(np.abs(x)>pk*.04)-40); x=x[on:]; f=int(.06*44100); x[-f:]*=np.linspace(1,0,f)
    rms=np.sqrt((x[:int(.35*44100)]**2).mean()); x=x*(min(.8/pk,.13/rms) if name!='drums' else .8/pk); o[s:s+len(x)]=x
  o[int(.05*44100)]=1; o[int(.05*44100)+1]=-1
  wv=wave.open(w,'wb'); wv.setparams((1,2,44100,0,'NONE','')); wv.writeframes((np.clip(o,-1,1)*32767).astype('<i2').tobytes()); wv.close()
  subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-b:a',rate,f'{OUT}/{name}.mp3'],check=True)
def one(k):
  if k=='drums':
    ev=[]; D=1.3
    for i,(p,n) in enumerate(DR.values()):
      t=.5+i*D; ev+=[(t-.05,bytes([0xC9,p])),(t,bytes([0x99,n,112])),(t+D-.1,bytes([0x89,n,0]))]
    render(k,ev,len(DR),D,'80k'); return k,{'d':D,'n':''.join(DR)}
  p,N,D,rt=I[k]; ev=[(0,bytes([0xC0,p]))]
  for i,n in enumerate(N): t=.5+i*D; ev+=[(t,bytes([0x90,n,100])),(t+D-.12,bytes([0x80,n,0]))]
  render(k,ev,len(N),D,rt); return k,{'d':D,'n':N}
with ThreadPoolExecutor(3) as ex: man=dict(ex.map(one,list(I)+['drums']))
print(json.dumps(man,separators=(',',':')))
