# Cuts and packs Dennis's hunter sheets (side.png, frontback.png on magenta) into src/assets/hunter/hunter-sheet.png.
# Cuts Dennis's hunter sheets (magenta background) into frames by connected parts.
from PIL import Image, ImageDraw
import numpy as np, json
from scipy import ndimage as nd
def load(n):
  im=np.array(Image.open(n).convert('RGB'))
  r,g,b=[im[...,i].astype(int) for i in range(3)]
  fg=~((g<75)&(r>120)&(b>120)&(abs(r-b)<70))
  return np.dstack([im,(fg*255).astype(np.uint8)]),fg
SHEETS={
 'side.png':[(12,206),(210,398),(408,564),(574,713),(720,866),(866,1026),(1026,1168),(1168,1242)],
 'frontback.png':[(76,327),(348,606),(644,897),(921,1193)],
}
frames=[]
for name,rows in SHEETS.items():
  rgba,fg=load(name)
  for ri,(y0,y1) in enumerate(rows):
    band=fg[y0:y1]
    lab,n=nd.label(nd.binary_dilation(band,iterations=1),structure=np.ones((3,3)))
    objs=nd.find_objects(lab)
    areas=nd.sum(band,lab,range(1,n+1))
    big=[i for i in range(n) if areas[i]>1500]
    widths=[objs[i][1].stop-objs[i][1].start for i in big]
    med=float(np.median(widths))
    boxes=[]
    for i in big:
      xs,xe=objs[i][1].start,objs[i][1].stop
      k=max(1,int(round((xe-xs)/ (med*1.05))))
      if k==1: boxes.append([xs,xe,[i+1]]); continue
      cols=(lab==i+1).sum(0)
      cutsx=[xs]
      for j in range(1,k):
        c=xs+(xe-xs)*j//k; lo,hi=c-int(med*0.3),c+int(med*0.3)
        cutsx.append(lo+int(np.argmin(cols[lo:hi])))
      cutsx.append(xe)
      for j in range(k): boxes.append([cutsx[j],cutsx[j+1],[i+1],True])
    boxes.sort(key=lambda b:b[0])
    for b in boxes:
      x0,x1=b[0],b[1]
      m=np.isin(lab[:,x0:x1],b[2])
      # attach small parts (flashes, arcs) that sit mostly inside this box
      b.append(m)
    # Effects (arcs, flashes) go to the frame whose body is nearest, and may reach past its box.
    W0=fg.shape[1]
    full=[]
    for b in boxes:
      fm=np.zeros_like(band); fm[:,b[0]:b[1]]=b[-1]; full.append(fm)
    dist=[nd.distance_transform_edt(~fm) for fm in full]
    for i in range(n):
      if i in big: continue
      comp=lab==i+1
      j=int(np.argmin([d[comp].min() for d in dist]))
      if min(d[comp].min() for d in dist)<40: full[j]|=comp
    for b,fm in zip(boxes,full):
      xs_=np.where(fm.any(0))[0]; x0,x1=xs_.min(),xs_.max()+1
      m=fm[:,x0:x1]
      f=rgba[y0:y1,x0:x1].copy(); f[...,3]=np.where(m&band[:,x0:x1],255,0)
      a=f[...,3]>0
      yy=np.where(a.any(1))[0]; xx=np.where(a.any(0))[0]
      f=f[yy.min():yy.max()+1, xx.min():xx.max()+1]
      frames.append(dict(sheet=name,row=ri,img=f,bottom=int(y0+yy.max())))
print(len(frames))
W,H,cols=130,200,12
cs=Image.new('RGBA',(W*cols,H*((len(frames)+cols-1)//cols)),(20,24,40,255))
d=ImageDraw.Draw(cs)
for k,fr in enumerate(frames):
  im=Image.fromarray(fr['img'],'RGBA'); w,h=im.size
  x=(k%cols)*W; y=(k//cols)*H
  cs.alpha_composite(im.crop((0,0,min(w,W),min(h,H-12))),(x+max(0,(W-w)//2), y+max(12,H-h)))
  d.text((x+2,y+2),f"{k} {fr['sheet'][0]}{fr['row']}",fill=(0,255,0,255))
cs.save('contact.png')
import pickle; pickle.dump(frames,open('frames.pkl','wb'))

# ---- pack
# Normalises the cut hunter frames: one scale per sheet (standing height 92 px = 46 game px at 0.5),
# feet on one line, body centred; packs them into hunter-sheet.png (112x100 cells).
from PIL import Image, ImageDraw
import numpy as np, pickle
F=pickle.load(open('frames.pkl','rb'))
CW,CH,AX,AY,COLS=112,108,56,104,16
TARGET=92
def scale_for(f): return TARGET/(194 if f['sheet']=='side.png' else 248)
out=[]
for k,f in enumerate(F):
  im=Image.fromarray(f['img'],'RGBA')
  s=scale_for(f)
  im=im.resize((max(1,round(im.size[0]*s)),max(1,round(im.size[1]*s))),Image.LANCZOS)
  a=np.array(im); a[...,3]=np.where(a[...,3]>120,255,0); 
  rgb=a[...,:3].astype(int)
  op=a[...,3]>0
  body=op&~((rgb[...,2]>200)&(rgb[...,1]>170))&~(rgb.min(2)>200)   # not cyan glow / white effects
  rows=np.where(body.sum(1)>=2)[0]; bottom=rows.max()
  cx=int(round(np.average(np.arange(a.shape[1]),weights=body.sum(0)+1e-6)))
  out.append((Image.fromarray(a,'RGBA'),cx,bottom))
n=len(out); rows=(n+COLS-1)//COLS
sheet=Image.new('RGBA',(CW*COLS,CH*rows))
for k,(im,cx,bottom) in enumerate(out):
  cell=Image.new('RGBA',(CW,CH)); cell.alpha_composite(im,(0,0)) if False else None
  cell.paste(im,(AX-cx,AY-bottom),im)
  sheet.paste(cell,((k%COLS)*CW,(k//COLS)*CH))
sheet.save('hunter-sheet-rgba.png')
q=sheet.quantize(colors=255,method=Image.FASTOCTREE,dither=Image.Dither.NONE); q.save('hunter-sheet.png',optimize=True)
pv=Image.new('RGBA',sheet.size,(20,24,40,255)); pv.alpha_composite(sheet)
d=ImageDraw.Draw(pv)
for k in range(n):
  x=(k%COLS)*CW; y=(k//COLS)*CH
  d.text((x+2,y+1),str(k),fill=(0,255,0,255)); d.line([(x+AX-6,y+AY),(x+AX+6,y+AY)],fill=(255,60,60,255))
pv.save('preview.png'); print(sheet.size)
