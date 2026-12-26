"""Build the local trial with the standard ShuYu library packer and render muted snapshots."""
from pathlib import Path
import sys,subprocess,json,base64,io,hashlib,shutil
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw,ImageFont,ImageChops,ImageStat
here=Path(__file__).resolve().parent
root=here.parents[1]
dest=root/'output/lecture-motion'
out=dest/'reports'
pkg=dest/'project'
for p in (pkg,out):p.mkdir(exist_ok=True,parents=True)
for f in ['index.html','stage.js','controls.js','land.js','README.md','BRIEF.md','assets/characters.json','retro.json']:
    if (here/f).is_file():
        (pkg/f).parent.mkdir(parents=True,exist_ok=True)
        raw=(here/f).read_text(encoding='utf8')
        if f=='README.md':
            raw=raw.replace('../../output/lecture-motion/reports/','../reports/')
            for folder in ('character/line-actor','motion/runtime'):
                raw=raw.replace('../../'+folder+'/','assets/lib/')
        if f=='index.html':
            for p in ['motion/runtime','character/math-actor','character/line-actor']:
                raw=raw.replace('../../'+p+'/','assets/lib/')
            for source,target in [
                ('../../node_modules/gsap/dist/gsap.min.js','assets/vendor/gsap.min.js'),
                ('../../node_modules/gsap/dist/MotionPathPlugin.min.js','assets/vendor/MotionPathPlugin.min.js'),
                ('../../node_modules/gsap/dist/MorphSVGPlugin.min.js','assets/vendor/MorphSVGPlugin.min.js'),
                ('../../node_modules/kontra/kontra.min.js','assets/vendor/kontra.min.js'),
            ]:
                raw=raw.replace(source,target)
        (pkg/f).write_text(raw,encoding='utf8')
subprocess.run([sys.executable,root/'scripts/prepare-film.py',pkg],cwd=root,check=True)
assert (pkg/'assets/characters.json').read_text(encoding='utf8')==(here/'assets/characters.json').read_text(encoding='utf8')
for f in ['motion/runtime/lecture-motion.js','character/line-actor/lecturer.js','character/math-actor/math-skin.js','character/line-actor/board-actor.js']:
    assert (root/f).read_bytes()==(pkg/'assets/lib'/Path(f).name).read_bytes()
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    page=b.new_page(viewport={'width':1440,'height':970})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('requestfailed',lambda r:errors.append(r.url))
    page.on('console',lambda msg:errors.append(msg.text) if msg.type in ('error','warning') else None)
    page.goto((pkg/'index.html').as_uri())
    assert not errors,errors
    cast=json.loads((pkg/'assets/characters.json').read_text(encoding='utf8'))
    assert cast['schema']=='shuyu-film-characters/v1'
    page.evaluate('''characters=>{
      for(const {id,design} of characters){
        const expected=ShuyuMathModel.model(design).spec,actual=demo.actors[id].model.spec
        if(Object.keys(expected).some(k=>expected[k]!==actual[k]))throw Error('Character record mismatch: '+id)
      }
    }''',cast['characters'])
    page.screenshot(path=str(out/'workshop.jpg'),quality=92)
    def check_js(src):return page.evaluate('()=>{'+src+'}')
    result=check_js("""
      let maxGap=0,marks=0,lifts=0,ankleStep=0,boneError=0,minFoot=999,maxFoot=0,minSep=999
      let minElbow=180,maxElbow=0,backElbow=180,minSpan=Infinity,maxSpan=0,maxRootStep=0
      let frames=0,maxGripError=0,minLean=Infinity,maxLean=-Infinity
      const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
      const check=(a,b,z)=>boneError=Math.max(boneError,Math.abs(dist(a,b)-z))
      const angle=(a,b,c)=>{
        const u=a.map((x,j)=>x-b[j]),v=c.map((x,j)=>x-b[j])
        return Math.acos((u[0]*v[0]+u[1]*v[1])/(dist(a,b)*dist(b,c)))*180/Math.PI
      }
      const source=document.getElementById('canvas'),sample=document.createElement('canvas')
      sample.width=sample.height=9
      const ctx=sample.getContext('2d',{willReadFrequently:true})
      const light=([x,y])=>{
        ctx.drawImage(source,Math.round(x)-4,Math.round(y)-4,9,9,0,0,9,9)
        const rgba=ctx.getImageData(0,0,9,9).data
        let count=0
        for(let i=0;i<rgba.length;i+=4)if(rgba[i]>180&&rgba[i+1]>175)count++
        return count
      }
      const choice=document.getElementById('actor')
      for(const lines of [...demo.formulas,['E=mc^2'],['x^2+y^2=1']]){
        if(!demo.setFormula(lines))throw Error('Formula '+lines)
        for(const id of ['waves','bun']){
          choice.value=id
          let last=null
          for(let i=0;i<317;i++){
            const t=i/60,p=demo.render(0,t),back=p.backState
            frames++
            if(p.contact){
              maxGap=Math.max(maxGap,dist(p.visible.at(-1).at(-1),p.inkTip))
              marks++
            }else if(t>.36&&t<5.04)lifts++
            if(last&&t<=5.04)maxRootStep=Math.max(maxRootStep,Math.abs(last.x-p.bodyRoot.x))
            last=p.bodyRoot
            const bend=angle(p.shoulder,p.arm.joint,p.wrist)
            minElbow=Math.min(minElbow,bend);maxElbow=Math.max(maxElbow,bend)
            backElbow=Math.min(backElbow,angle(back.shoulder,back.elbow,back.wrist))
            minSpan=Math.min(minSpan,p.arm.reach);maxSpan=Math.max(maxSpan,p.arm.reach)
            maxGripError=Math.max(maxGripError,dist(p.gripWrist,p.wrist))
            minLean=Math.min(minLean,p.lean);maxLean=Math.max(maxLean,p.lean)
            const bx=p.knuckle[0]-p.bodyRoot.x,by=p.knuckle[1]-p.bodyRoot.y
            if(bx<10||bx>100||by<240||by>310||back.elbow[0]>=p.bodyRoot.x-120)
              throw Error('Fist outside waist or elbow not visible, '+t)
            if(i%10===0&&(light(p.knuckle)<18||light(p.inkTip)<5))
              throw Error('Rendered chalk or rear fist hidden at '+t+' '+id)
          }
          if(demo.render(0,5.28).front!==true)throw Error('Missing board reveal')
        }
      }
      if(demo.setFormula(['@']))throw Error('Unsupported stroke accepted')
      choice.value='waves'
      demo.setFormula(demo.formulas[0])
      // A model with the same face and different coat/sleeve patterns must
      // change the drawing without moving either hand or the chalk.
      const pose=demo.render(0,3.2)
      const testCanvas=document.createElement('canvas')
      testCanvas.width=source.width;testCanvas.height=source.height
      const testCtx=testCanvas.getContext('2d')
      const {backHead,model}=ShuyuLecturer.create(testCtx)
      function costume(cloth,sleeve){
        const other=ShuyuMathModel.model({...model.spec,cloth,sleeve})
        testCtx.clearRect(0,0,testCanvas.width,testCanvas.height)
        const state=ShuyuBoardActor.create(testCtx,{model:other,backHead}).draw(pose)
        for(const key of ['inkTip','gripWrist','knuckle']){
          if(dist(state[key],pose[key])>.01)throw Error('Costume moved '+key)
        }
        return testCanvas.toDataURL()
      }
      const plain=costume('plain','plain')
      if(plain===costume('symbols','plain')||plain===costume('plain','circles'))
        throw Error('Board actor ignored model clothing')
      let last=null
      for(let i=0;i<=630;i++){
        const p=ShuyuLecture.drift(i/60,demo.actors.waves.model)
        for(let j=0;j<2;j++){
          const l=p.legs[j];check(l.hip,l.knee,130);check(l.knee,l.ankle,126.75)
          if(last)ankleStep=Math.max(ankleStep,dist(l.ankle,last.legs[j].ankle))
          for(const [a,b] of [[-16,17],[49,20],[49,5]]){
            const x=l.ankle[0]+a*Math.cos(l.shoe)-b*Math.sin(l.shoe)
            const y=l.ankle[1]+a*Math.sin(l.shoe)+b*Math.cos(l.shoe)
            const z=382+3*i/60+1.02*(x*Math.sin(p.roll)+y*Math.cos(p.roll))
            minFoot=Math.min(minFoot,z);maxFoot=Math.max(maxFoot,z)
          }
        }
        minSep=Math.min(minSep,dist(...p.legs.map(l=>l.ankle)))
        for(let a of [p.far,p.near]){check(a.shoulder,a.elbow,115);check(a.elbow,a.wrist,110.4)}
        last=p
      }
      let previousArm=Infinity,pivotError=0,armDrift=0
      for(let i=0;i<=840;i++){
        const t=i/60,state=demo.momentState(t),{pivot,center,arm,gravity,zero}=state
        if(dist(center,[710,305])||dist(gravity[0],center)||dist(gravity[1],[710,468]))
          throw Error('Gravity must start at fixed G and point down')
        if(zero!==(t>=10.5)||arm<0||pivot[1]!==center[1])throw Error('Incorrect zero torque')
        armDrift=Math.max(armDrift,Math.abs((center[0]-pivot[0])-arm))
        if(t>=7&&t<=10.5){
          if(arm>previousArm+1e-7)throw Error('Moving-pivot arm must shrink monotonically')
          previousArm=arm
        }
        if(state.pivotMark!=='triangle'||state.centerMark!=='diamond')throw Error('Pivot and centre need different markers')
        if(Math.abs(t-10.5)<1e-8)pivotError=Math.hypot(pivot[0]-center[0],pivot[1]-center[1])
      }
      if(Math.abs(demo.scenes.reduce((n,s)=>n+s.duration,0)-49.3)>.001)throw Error('Trial duration changed without updating the report')
      if(pivotError>.001||armDrift>.001)throw Error('Moving pivot and moment arm disagree')
      for(const [fn,stops] of [[demo.journey,demo.travel]]){
        for(const s of stops)for(const t of [s.at,s.leave]){
           if(dist(fn(t).head,s.point)>.001)throw Error('Missed stop')
        }
      }
      return {maxGap,marks,lifts,ankleStep,boneError,minFoot,maxFoot,minSep,minElbow,maxElbow,backElbow,
        frames,maxGripError,maxRootStep,minSpan,maxSpan,minLean,maxLean,pivotError,armDrift}
    """)
    print(result,flush=True)
    assert result['frames']==3170 and result['maxGap']<.01 and result['marks']>1000 and result['lifts']>80
    assert result['ankleStep']<5 and result['boneError']<.01 and result['maxFoot']<715 and result['minSep']>60
    assert result['maxGripError']<.01 and result['maxRootStep']<4
    assert result['minElbow']>90 and result['maxElbow']<170 and result['backElbow']>90
    assert result['minLean']<0 and result['maxLean']>.1
    assert result['minSpan']>135 and result['maxSpan']<335
    def snapshot(i,t):
        data=page.evaluate("([i,t])=>{demo.render(i,t);return document.getElementById('canvas').toDataURL('image/jpeg',.95).split(',')[1]}",[i,t])
        return base64.b64decode(data)
    (out/'board-detail.jpg').write_bytes(snapshot(0,3.2))
    def board_layer(t,name):
        data=page.evaluate('''([t,name])=>{
          demo.boardLayer(t,name)
          return document.getElementById('canvas').toDataURL('image/png').split(',')[1]
        }''',[t,name])
        return base64.b64decode(data)
    for t in (.8,3.2,5.18,5.28,6.8):
        actor=Image.open(io.BytesIO(board_layer(t,'actor'))).convert('RGBA')
        plate=Image.open(io.BytesIO(board_layer(t,'plate'))).convert('RGBA')
        assert actor.getchannel('A').getextrema()==(0,255)
        assert plate.getchannel('A').getextrema()==(255,255)
        composite=Image.alpha_composite(plate,actor).convert('RGB')
        raw=page.evaluate('''t=>{demo.render(0,t);return document.getElementById('canvas').toDataURL().split(',')[1]}''',t)
        expected=Image.open(io.BytesIO(base64.b64decode(raw))).convert('RGB')
        assert max(ImageStat.Stat(ImageChops.difference(composite,expected)).mean)<.1
    details=Image.new('RGB',(1120,3*320),'#0b0d10')
    for j,t in enumerate((.58,2.36,4.98)):
        frame=Image.open(io.BytesIO(snapshot(0,t))).convert('RGB')
        tx,ty,bx,by=page.evaluate('''t=>{const p=demo.render(0,t)
          return [...p.inkTip,...p.backState.wrist].map(Math.round)}''',t)
        details.paste(frame.resize((560,315)),(0,j*320))
        for col,crop in enumerate(((tx-32,ty-22,tx+108,ty+138),(bx-42,by-80,bx+98,by+80))):
            part=frame.crop(crop).resize((280,320),Image.Resampling.LANCZOS)
            details.paste(part,(560+280*col,j*320))
            if j==1:part.save(out/('board-write-hand.png' if col==0 else 'board-back-hand.png'))
    details.save(out/'board-hands.jpg',quality=96)
    stages=[
        (1.0,'单一支点 O'),
        (2.7,'G 是质心，mg 是重力'),
        (5.3,'d 是垂直距离'),
        (9.1,'只移动支点'),
        (10.8,'支点抵达 G'),
        (12.8,'d = 0，重力矩为零')
    ]
    montage=Image.new('RGB',(1280,3*396),'#101719')
    draw=ImageDraw.Draw(montage)
    font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22)
    for j,(t,title) in enumerate(stages):
        x=(j%2)*640;y=(j//2)*396
        frame=Image.open(io.BytesIO(snapshot(4,t))).convert('RGB').resize((640,360))
        montage.paste(frame,(x,y))
        draw.rectangle((x,y+360,x+640,y+395),fill='#101719')
        draw.text((x+14,y+365),title,fill='#f5f4ec',font=font)
    montage.save(out/'moment-stages.jpg',quality=94)
    for t in (0,.12,.36,2.1,5.06,5.19,5.27):
        f=snapshot(0,t)
        snapshot(0,5.27);snapshot(0,0)
        assert snapshot(0,t)==f,('board seek',t)
    for i in range(5):
        f=snapshot(i,3.67)
        snapshot(i,6.44);snapshot(i,1.05)
        assert snapshot(i,3.67)==f,('non-deterministic',i)
        page.locator('#nav button').nth(i).click()
        page.wait_for_function("Number(document.querySelector('#time').value)>.02")
        page.click('#play')
        page.click('#plus');page.click('#minus')
    page.locator('#nav button').first.click()
    page.click('#play')
    for choice in ['1','2','0']:
        page.select_option('#formula',choice)
        for actor in ['waves','bun']:
            page.select_option('#actor',actor)
            assert not page.locator('#error').inner_text()
            snapshot(0,3);snapshot(0,6)
    page.fill('#tex','E=mc^2')
    page.click('#apply');page.click('#play')
    assert not page.locator('#error').inner_text()
    page.reload()
    page.set_viewport_size(dict(width=390,height=844))
    assert page.evaluate('document.documentElement.scrollWidth<=390')
    page.screenshot(path=str(out/'mobile.jpg'),full_page=True)
    assert not errors,errors
    result.update(reverseSeek=5,boardSeek=7,routeStops=5,designs=2,layerChecks=5,momentDiagram='one rod; support triangle O and centre diamond G; no route markers',errors=errors)
    (out/'checks.json').write_text(json.dumps(result,indent=2),encoding='utf8')
    def archive(path):
        if path.exists():
            version=hashlib.sha256(path.read_bytes()).hexdigest()[:12]
            backup=out/'versions'/f'{path.stem}-{version}{path.suffix}'
            backup.parent.mkdir(exist_ok=True)
            if not backup.exists():shutil.copy2(path,backup)
    if '--render' in sys.argv:
        target=out/'lecture-motion-60fps.mp4'
        temp=out/'lecture-motion.pending.mp4'
        proc=subprocess.Popen(['ffmpeg','-nostdin','-v','error','-y','-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','-','-an','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',str(temp)],stdin=subprocess.PIPE)
        for i,d in enumerate(page.evaluate("demo.scenes.map(s=>s.duration)")):
            for k in range(round(d*60)):proc.stdin.write(snapshot(i,k/60))
            print(i,d,flush=True)
        proc.stdin.close()
        assert proc.wait()==0
        result=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=width,height,avg_frame_rate,nb_frames,duration,codec_type','-of','json',str(temp)]))
        print(result)
        assert len(result['streams'])==1 and int(result['streams'][0]['nb_frames'])==2958
        assert result['streams'][0]['avg_frame_rate']=='60/1'
        archive(target)
        temp.replace(target)
        archive(out/'board-60fps.mp4')
        subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(target),'-frames:v','456',
                        '-an','-c:v','libx264','-crf','15','-movflags','+faststart',str(out/'board-60fps.mp4')],check=True)
        (out/'render.json').write_text(json.dumps(result,indent=2),encoding='utf8')
    if '--layers' in sys.argv:
        folder=out/'board-layers'
        folder.mkdir(exist_ok=True)
        layers={}
        for name,file,codec in [
            ('actor','lecturer.mov',['-c:v','prores_ks','-profile:v','4','-pix_fmt','yuva444p10le','-alpha_bits','16']),
            ('plate','blackboard.mp4',['-c:v','libx264','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart'])
        ]:
            target=folder/file
            temp=folder/('pending-'+file)
            with subprocess.Popen(['ffmpeg','-nostdin','-v','error','-y','-f','image2pipe','-framerate','60',
                    '-vcodec','png','-i','-','-an',*codec,str(temp)],stdin=subprocess.PIPE) as proc:
                for i in range(456):proc.stdin.write(board_layer(i/60,name))
                proc.stdin.close()
                assert proc.wait()==0
            streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
                'stream=width,height,codec_name,pix_fmt,avg_frame_rate,nb_frames,duration,codec_type','-of','json',str(temp)]))['streams']
            assert len(streams)==1 and int(streams[0]['nb_frames'])==456 and streams[0]['avg_frame_rate']=='60/1'
            if name=='actor':assert streams[0]['pix_fmt'].startswith('yuva444p')
            layers[name]=streams[0]
            print(name,streams[0],flush=True)
            archive(target)
            temp.replace(target)
        (folder/'layers.json').write_text(json.dumps(layers,indent=2),encoding='utf8')
    b.close()
