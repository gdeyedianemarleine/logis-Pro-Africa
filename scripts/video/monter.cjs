// Assemble les chapitres filmés : vidéo H.264, voix AAC, sous-titres WebVTT, repères et images du mode d’emploi.
// node monter.cjs <locatif|foncier> <dossier de travail>
const {execFileSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
const [kind,work]=process.argv.slice(2),pub=path.resolve(__dirname,'../../public')
const {titles}=require('./titres.cjs')
const run=(...a)=>execFileSync('ffmpeg',['-v','error','-y',...a],{stdio:['ignore','inherit','inherit']})
const stamp=t=>new Date(Math.round(t*1000)).toISOString().slice(11,23)
let offset=0,before;const list=[],wavs=[],cues=[],chapters=[]
for(const [id] of require('./scenes-'+kind+'.cjs')){
  const s=JSON.parse(fs.readFileSync(path.join(work,'film',id,'scene.json')))
  // Le chapitre s’ouvre sur la dernière image du précédent, même s’il a été refilmé seul.
  if(before&&s.frames[0][0]===0)s.frames[0][1]=before
  before=s.frames.at(-1)[1]
  // Durées en douzièmes de seconde : image et voix restent calées d’un chapitre à l’autre.
  const total=Math.ceil(s.total*12)/12
  chapters.push([id,+offset.toFixed(2)])
  s.frames.forEach(([at,file],i)=>{const d=(s.frames[i+1]?.[0]??total)-at;if(d>0)list.push(`file '${file}'`,`duration ${d.toFixed(4)}`)})
  for(const m of s.marks){
    const at=offset+m.at;wavs.push([m.wav,at])
    // Deux lignes au plus par sous-titre, coupées entre deux mots.
    const parts=[],size=m.text.length/Math.ceil(m.text.length/76)+6;for(const w of m.text.split(' ')){if(parts.length&&(parts.at(-1)+' '+w).length<=size)parts[parts.length-1]+=' '+w;else parts.push(w)}
    let t=at;for(const p of parts){const d=m.d*p.length/parts.join('').length,cut=p.length>42?p.lastIndexOf(' ',Math.ceil(p.length/2)+4):-1
      cues.push(`${stamp(t)} --> ${stamp(t+d-.02)}\n${cut>0?p.slice(0,cut)+'\n'+p.slice(cut+1):p}`);t+=d}
  }
  offset+=total
  // Image de la fiche : l’instant le plus parlant est la fin de l’avant-dernière phrase.
  const m=s.marks[Math.min(1,s.marks.length-1)],shot=s.frames.filter(f=>f[0]<=m.at+m.d*.9).at(-1)[1]
  fs.mkdirSync(path.join(pub,'guide'),{recursive:true})
  run('-i',shot,'-vf','scale=960:-2','-quality','70',path.join(pub,'guide',`${kind}-${id}.webp`))
}
// Piste voix : chaque phrase posée à son instant exact.
const rate=22050,pcm=Buffer.alloc(Math.ceil(offset*rate)*2)
for(const [wav,at] of wavs){const b=fs.readFileSync(wav);if(b.readUInt32LE(24)!==rate)throw Error('Fréquence inattendue');b.copy(pcm,Math.round(at*rate)*2,44)}
fs.writeFileSync(path.join(work,'voix.raw'),pcm);
// ffmpeg ignore la durée de la dernière image : elle est répétée.
list.push(`file '${before}'`);fs.writeFileSync(path.join(work,'images.txt'),list.join('\n'))
const out=path.join(pub,`formation-${kind}.mp4`)
run('-f','concat','-safe','0','-i',path.join(work,'images.txt'),'-f','s16le','-ar',String(rate),'-ac','1','-i',path.join(work,'voix.raw'),
  '-vf','fps=12,format=yuv420p','-c:v','libx264','-profile:v','main','-preset','slower','-crf','32','-g','60','-af','loudnorm=I=-16:TP=-2,alimiter=limit=0.84:level=false','-ar','44100','-c:a','aac','-b:a','64k','-movflags','+faststart','-t',offset.toFixed(3),out)
fs.writeFileSync(path.join(pub,`formation-${kind}.vtt`),'WEBVTT\n\n'+cues.join('\n\n')+'\n')
const file=path.join(pub,'guide-video.js');let all={}
try{all=JSON.parse(fs.readFileSync(file,'utf8').match(/=(\{.*\})/s)[1])}catch{}
all[kind]={duree:+offset.toFixed(2),chapitres:chapters}
fs.writeFileSync(file,'// Repères des vidéos, écrits par scripts/video/monter.cjs.\nglobalThis.LOGIS_VIDEO='+JSON.stringify(all)+'\n')
console.log(kind,(offset/60).toFixed(2)+' min',(fs.statSync(out).size/1048576).toFixed(1)+' Mo',chapters.length+' chapitres',cues.length+' sous-titres')
