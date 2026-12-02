import sys, glob, json
from PIL import Image, ImageDraw, ImageFont
ev = sys.argv[1]
data = json.load(open(f'{ev}/e2e-results.json'))
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 22) if glob.glob('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf') else ImageFont.load_default()
for key, shots in data['strips'].items():
    ims = [Image.open(f"{ev}/{s['file']}").convert('RGB') for s in shots]
    tw = 420
    ims = [im.resize((tw, int(im.height*tw/im.width))) for im in ims]
    h = max(i.height for i in ims) + 44
    out = Image.new('RGB', (tw*len(ims) + 8*(len(ims)-1), h), 'white')
    d = ImageDraw.Draw(out)
    for i,(im,s) in enumerate(zip(ims, shots)):
        x = i*(tw+8); out.paste(im, (x, 0)); d.text((x+6, h-36), s['label'], fill=(36,42,52), font=font)
    out.save(f'{ev}/filmstrip-{key}.png'); print('ok', key, out.size)
