import json, os, subprocess, sys, concurrent.futures
from urllib.parse import quote
ROOT=os.path.expanduser('~/workspace/cctvid-nextjs')
cams=json.load(open(f'{ROOT}/data/cameras.json'))
have={f[:-4] for f in os.listdir(f'{ROOT}/public/thumbs') if f.endswith('.jpg')}
limit=int(sys.argv[1]) if len(sys.argv)>1 else 0
miss=[c for c in cams if c['id'] not in have and not c.get('radio')]
if limit: miss=miss[:limit]
def cap(c):
    out=f"{ROOT}/public/thumbs/{c['id']}.jpg"
    sesi=f"sesi={quote(c['id'])}&" if c.get('sesi') else ""
    urls=[f"https://cctvid-nextjs.vercel.app/api/proxy?{sesi}url={quote(c['url'],safe='')}"]
    for u in urls:
        try:
            r=subprocess.run(['ffmpeg','-v','error','-rw_timeout','15000000','-i',u,
                '-frames:v','1','-vf','scale=640:-2','-q:v','5','-y',out],
                capture_output=True,timeout=25)
            if r.returncode==0 and os.path.exists(out) and os.path.getsize(out)>3000:
                return (c['id'],'ok',os.path.getsize(out))
        except Exception:
            pass
        if os.path.exists(out): os.remove(out)
    return (c['id'],'fail',0)
ok=fail=0
with concurrent.futures.ThreadPoolExecutor(16) as ex:
    for id_,st,sz in ex.map(cap,miss):
        if st=='ok': ok+=1
        else: fail+=1; print('FAIL',id_,flush=True)
print(f'DONE ok={ok} fail={fail} total={len(miss)}')
