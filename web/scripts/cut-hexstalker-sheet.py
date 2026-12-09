# Cuts Dennis's labelled Hexstalker sheet (magenta background, navy label bars) into a 4x4 grid of
# 500x256 frames for src/assets/hexstalker/hexstalker-sheet.png. Run beside sheet.png.
from PIL import Image
import numpy as np
src=np.array(Image.open('sheet.png').convert('RGB')).astype(float)
r,g,b=src[...,0],src[...,1],src[...,2]
bgmask=(g<75)&(r>120)&(b>120)&(np.abs(r-b)<70)
alpha=(~bgmask).astype(np.uint8)*255
rgba=np.dstack([src.astype(np.uint8),alpha])
ROWS=[(38,275),(307,531),(563,785),(817,1023)]
BOX=[  # (row, x0, x1)
 (0,14,298),(0,317,552),(0,552,800),(0,820,1180),(0,1194,1514),
 (1,11,501),(1,515,831),(1,862,1225),(1,1247,1517),
 (2,22,351),(2,365,709),(2,721,1062),(2,1071,1521),
 (3,12,352),(3,352,709),
]
FW,FH,COLS=500,256,4
AX,AY=250,246
out=Image.new('RGBA',(FW*COLS,FH*4))
info=[]
for k,(ri,x0,x1) in enumerate(BOX):
  y0,y1=ROWS[ri]
  f=rgba[y0:y1,x0:x1].copy()
  a=f[...,3]>0
  # drop specks
  ys=np.where(a.sum(1)>=4)[0]; bottom=ys.max()
  col=f[...,:3].astype(int)
  body=a&(col.max(2)-col.min(2)<110)&(col.sum(2)<520)
  bx=np.where(body.any(0))[0]
  cx=int(np.average(np.arange(f.shape[1]),weights=body.sum(0)+1e-6))
  info.append((k,f.shape,bottom,cx))
  img=Image.fromarray(f,'RGBA')
  px=(k%COLS)*FW+AX-cx; py=(k//COLS)*FH+AY-bottom
  cell=Image.new('RGBA',(FW,FH)); cell.paste(img,(AX-cx,AY-bottom))
  out.paste(cell,((k%COLS)*FW,(k//COLS)*FH))
for i in info: print(i)
out.save('hx-sheet.png',optimize=True)
q=out.quantize(colors=255,method=Image.FASTOCTREE,dither=Image.Dither.NONE); q.save('hx-sheet-final.png',optimize=True)
Image.fromarray(rgba[820:1010,736:944],'RGBA').save('hx-portrait.png')
pv=Image.new('RGBA',out.size,(20,24,40,255)); pv.alpha_composite(out)
from PIL import ImageDraw
d=ImageDraw.Draw(pv)
for k in range(15):
  x=(k%COLS)*FW+AX; y=(k//COLS)*FH+AY
  d.line([(x-8,y),(x+8,y)],fill=(0,255,0)); d.line([(x,y-8),(x,y+2)],fill=(0,255,0))
pv.resize((1000,512)).save('preview.png')

# ---- strips (2026-10-25): cut with scripts/cut-hunter-sheets.py's cutter, then packed:
# Builds the Hexstalker atlas: the 15 frames of Dennis's second sheet (hx2) plus his animation strips
# (sheet.png), scaled to match, anchored on the feet in a 500x256 virtual cell, trimmed and packed.
from PIL import Image
import numpy as np, pickle, json
from scipy import ndimage as nd
CW,CH,AX,AY=500,256,250,246
K=225/146
old=np.array(Image.open('../hx2/hx-sheet.png'))
cells=[]
for k in range(15):
  cells.append(old[(k//4)*CH:(k//4+1)*CH,(k%4)*CW:(k%4+1)*CW].copy())
F=pickle.load(open('frames.pkl','rb'))
strips=[f["img"] for f in F[:53]]
# Row 6 (one-armed stances and loose parts) is cut by hand: its legs split into separate pieces.
src=np.array(Image.open('sheet.png').convert('RGB'))
r,g,b=[src[...,i].astype(int) for i in range(3)]
fgall=~((g<75)&(r>120)&(b>120)&(abs(r-b)<70))
rgba=np.dstack([src,(fgall*255).astype(np.uint8)])
def crop(x0,y0,x1,y1):
  f=rgba[y0:y1,x0:x1].copy(); a=f[...,3]>0
  lab,n=nd.label(nd.binary_dilation(a,iterations=2))
  if n>1:  # keep the main figure plus anything near it
    sizes=nd.sum(a,lab,range(1,n+1)); keep=[i+1 for i in range(n) if sizes[i]>40]
    f[...,3]=np.where(np.isin(lab,keep)&a,255,0)
  a=f[...,3]>0; yy=np.where(a.any(1))[0]; xx=np.where(a.any(0))[0]
  return f[yy.min():yy.max()+1,xx.min():xx.max()+1]
for x0,x1 in [(0,146),(146,302),(302,445),(445,606),(606,762),(762,942),(942,1142)]:
  strips.append(crop(x0,866,x1,1062))
parts=[crop(1150,866,1230,975),crop(1360,866,1440,975)]  # the two loose scythes
def place(img,scale):
  im=Image.fromarray(img,'RGBA')
  im=im.resize((round(im.size[0]*scale),round(im.size[1]*scale)),Image.LANCZOS)
  a=np.array(im); a[...,3]=np.where(a[...,3]>120,255,0)
  rgb=a[...,:3].astype(int); op=a[...,3]>0
  body=op&(rgb.max(2)-rgb.min(2)<130)&(rgb.sum(2)<500)
  rows=np.where(body.sum(1)>=3)[0]; bottom=rows.max()
  cx=int(round(np.average(np.arange(a.shape[1]),weights=body.sum(0)+1e-6)))
  cell=Image.new('RGBA',(CW,CH)); cell.paste(Image.fromarray(a,'RGBA'),(AX-cx,AY-bottom),Image.fromarray(a,'RGBA'))
  return np.array(cell)
for s in strips: cells.append(place(s,K))
print('frames',len(cells))
# Trim and shelf-pack into an atlas.
W=2048; x=y=rowh=0; atlas=[]; meta={}
trims=[]
for k,c in enumerate(cells):
  a=c[...,3]>0
  if not a.any(): a[0,0]=True
  yy=np.where(a.any(1))[0]; xx=np.where(a.any(0))[0]
  t=c[yy.min():yy.max()+1,xx.min():xx.max()+1]
  trims.append((t,int(xx.min()),int(yy.min())))
order=sorted(range(len(trims)),key=lambda k:-trims[k][0].shape[0])
pos={}
for k in order:
  t=trims[k][0]; h,w=t.shape[:2]
  if x+w>W: x=0; y+=rowh+1; rowh=0
  pos[k]=(x,y); x+=w+1; rowh=max(rowh,h)
H=y+rowh
sheet=Image.new('RGBA',(W,H))
for k,(t,ox,oy) in enumerate(trims):
  px,py=pos[k]; h,w=t.shape[:2]
  sheet.paste(Image.fromarray(t,'RGBA'),(px,py))
  meta[str(k)]={'frame':{'x':px,'y':py,'w':w,'h':h},'rotated':False,'trimmed':True,
    'spriteSourceSize':{'x':ox,'y':oy,'w':w,'h':h},'sourceSize':{'w':CW,'h':CH}}
q=sheet.quantize(colors=255,method=Image.FASTOCTREE,dither=Image.Dither.NONE)
q.save('hexstalker-atlas.png',optimize=True)
json.dump({'frames':meta,'meta':{'image':'hexstalker-atlas.png','size':{'w':W,'h':H},'scale':'1'}},open('hexstalker-atlas.json','w'))
# Loose scythe prop, scaled the same.
p=Image.fromarray(parts[0],'RGBA'); p=p.resize((round(p.size[0]*K/2),round(p.size[1]*K/2)),Image.LANCZOS)
pa=np.array(p); pa[...,3]=np.where(pa[...,3]>120,255,0); Image.fromarray(pa,'RGBA').save('hexstalker-scythe.png')
print(W,H)
# preview of new frames
pv=Image.new('RGBA',(CW//2*10,CH//2*((len(cells)+9)//10)),(20,24,40,255))
from PIL import ImageDraw
d=ImageDraw.Draw(pv)
for k,c in enumerate(cells):
  im=Image.fromarray(c,'RGBA').resize((CW//2,CH//2)); pv.alpha_composite(im,((k%10)*CW//2,(k//10)*CH//2)); d.text(((k%10)*CW//2+4,(k//10)*CH//2+2),str(k),fill=(0,255,0,255))
pv.save('preview.png')
