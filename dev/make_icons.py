import sys
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]
def light(size, pad):
    S = size*4  # supersample
    img = Image.new("RGBA", (S, S), (0, 0, 0, 255))
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    s = S*(1-2*pad)  # usable
    ox = S*pad
    cx = S/2
    w = s*0.62; h = s*0.42
    top = ox + s*0.24; base_y = top + h
    # glow blobs
    g.ellipse([cx-w*0.95, top-h*0.35, cx+0.05*w, base_y+h*0.35], fill=(40,110,255,200))
    g.ellipse([cx-0.05*w, top-h*0.35, cx+w*0.95, base_y+h*0.35], fill=(255,40,40,200))
    glow = glow.filter(ImageFilter.GaussianBlur(S*0.07))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)
    # dome: left blue, right red
    r = w/2
    dome = [cx-r, top, cx+r, top+2*h]
    d.pieslice(dome, 180, 270, fill=(30,120,255))
    d.pieslice(dome, 270, 360, fill=(255,35,35))
    d.rectangle([cx-r, top+h, cx+r, base_y+h*0.05], fill=(0,0,0))  # trim lower half of ellipse
    # bright cores
    core = Image.new("RGBA", (S, S), (0,0,0,0)); c = ImageDraw.Draw(core)
    c.ellipse([cx-r*0.62, top+h*0.35, cx-r*0.12, top+h*0.95], fill=(170,215,255,230))
    c.ellipse([cx+r*0.12, top+h*0.35, cx+r*0.62, top+h*0.95], fill=(255,190,170,230))
    core = core.filter(ImageFilter.GaussianBlur(S*0.025))
    img = Image.alpha_composite(img, core)
    d = ImageDraw.Draw(img)
    d.line([cx, top, cx, top+h], fill=(20,20,20), width=max(2,int(S*0.008)))
    # base
    bw = w*1.15; bh = h*0.32
    d.rounded_rectangle([cx-bw/2, top+h, cx+bw/2, top+h+bh], radius=bh*0.3, fill=(70,70,76))
    d.rounded_rectangle([cx-bw/2, top+h, cx+bw/2, top+h+bh*0.35], radius=bh*0.15, fill=(110,110,118))
    return img.resize((size, size), Image.LANCZOS).convert("RGB")
for size, name, pad in [(512,"icon-512.png",0.06),(192,"icon-192.png",0.06),(180,"apple-touch-icon.png",0.06),(32,"favicon-32.png",0.0),(512,"maskable-512.png",0.16)]:
    light(size, pad).save(f"{out}/{name}")
