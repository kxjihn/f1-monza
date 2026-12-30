import glob,subprocess,base64
t=''.join(sorted(set(''.join(open(f,encoding='utf8').read() for f in glob.glob('src/*.js')+['src/index.html']))|set(map(chr,range(32,127)))))
open('/tmp/g.txt','w').write(t)
def sub(i,o):subprocess.check_call(['pyftsubset',i,'--text-file=/tmp/g.txt','--flavor=woff2','--output-file='+o,'--layout-features=kern,liga,tnum']);return base64.b64encode(open(o,'rb').read()).decode()
c="@font-face{font-family:Pretendard;font-weight:45 920;src:url(data:font/woff2;base64,%s)}"%sub('node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2','/tmp/p.woff2')
for w in(600,700,800):
  for s in('normal','italic'):
    if s=='italic' and w<800: continue
    c+="@font-face{font-family:'Barlow Condensed';font-weight:%d;font-style:%s;src:url(data:font/woff2;base64,%s)}"%(w,s,sub(f'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-{w}-{s}.woff2','/tmp/b.woff2'))
open('dist/fonts.css','w').write(c);print(len(c))
