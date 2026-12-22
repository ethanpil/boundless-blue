"""Pack the CC0 scans of textures/ (needs numpy and Pillow).
Usage: python tools/textures.py srcdir outdir
srcdir holds the 1k JPG maps from Poly Haven as <asset>_Diffuse.jpg, <asset>_nor_gl.jpg and <asset>_AO.jpg
(links: https://api.polyhaven.com/files/<asset>). Layer order and use: src/surfaces.js.
Each surface becomes one greyscale WebP of 2N x 2N holding four N x N planes:
  top left  slope of the height along u      top right  slope along v (v runs down the image)
  bottom left  brightness (mean 0.5)         bottom right  warmth, red against blue (mean 0.5)
Greyscale because WebP and JPEG halve the resolution of colour channels, which ruins normals."""
import sys, os, json
import numpy as np
from PIL import Image
SL = 1.6   # slope range (SURF_SLOPE in surfaces.js)
LAYERS = [('sand','gravelly_sand'),('rubble','coral_mud_01'),('limestone','rock_boulder_dry'),('crag','rock_face_03'),
 ('pitted','rock_pitted_mossy'),('basalt','lichen_rock'),('stone','worn_rock_natural_01'),('coralstone','coral_fort_wall_01'),
 ('rust','rusty_metal_04'),('wood','rough_wood'),('bark','bark_willow_02')]
src, out = sys.argv[1:3]
def low(a, f):   # periodic gaussian low pass, f = cut-off in cycles per tile
    n = a.shape[0]; k = np.fft.fftfreq(n)*n; g = np.exp(-0.5*(k/f)**2)
    return np.fft.ifft2(np.fft.fft2(a)*g[:,None]*g[None,:]).real
def load(p, n, mode): return np.asarray(Image.open(p).convert(mode).resize((n,n), Image.LANCZOS), np.float32)/255
tot = {}
for name, s in LAYERS:
    for n, q in ((1024, 62), (512, 66)):
        d = load(f'{src}/{s}_Diffuse.jpg', n, 'RGB'); nr = load(f'{src}/{s}_nor_gl.jpg', n, 'RGB')*2-1; ao = load(f'{src}/{s}_AO.jpg', n, 'L')
        lin = d**2.2; L = (lin*[0.3,0.55,0.15]).sum(2)*(0.35+0.65*ao)
        L = np.log(L+0.01); L -= 0.8*(low(L,2.5)-L.mean()); L -= L.mean()
        keep = 0.17/max(L.std(),1e-3)              # same contrast for every surface
        L = 0.5+0.5*np.tanh(L*keep*1.6)/1.0*0.75; L += 0.5-L.mean()
        w = np.log((lin[...,0]+0.02)/(lin[...,2]+0.02)); w -= w.mean(); w -= 0.7*low(w,2); W = 0.5+0.5*np.tanh(w*0.9)
        nz = np.maximum(nr[...,2],0.2); su = -nr[...,0]/nz; sv = nr[...,1]/nz
        su -= su.mean(); sv -= sv.mean()
        if n == 1024: print(name, 'slope rms %.2f' % np.sqrt((su**2+sv**2).mean()), 'lum std %.3f' % L.std(), 'warm std %.3f' % W.std())
        enc = lambda x: np.clip(x/SL*0.5+0.5,0,1)
        A = np.block([[enc(su),enc(sv)],[np.clip(L,0,1),np.clip(W,0,1)]])
        os.makedirs(f'{out}/{n}',exist_ok=True); p=f'{out}/{n}/{name}.webp'
        Image.fromarray((A*255+0.5).astype(np.uint8)).convert('RGB').save(p,'WEBP',quality=q,method=6)
        tot[n]=tot.get(n,0)+os.path.getsize(p)
print(tot)
