import {asset} from './assets'
import {prefs} from './state'
import type {Game,GameEvent} from './sim'

const gains={card:.58,turn:.62,reveal:.52,dice:.84,die:.82,shake:.44,deal:.6,walk:.62,step:.63,path:.37,thud:.37,build:.6,stone:.42,shine:.46,
  click:.39,hover:.12,close:.43,start:.29,refuse:.3,select:.32,pop:.3,blessing:.45,decay:.32,page:.52,book:.75,bag:.53,fall:.38,research:.34,
  triumph:.69,homecoming:.8,idol:.7}
export type Cue=keyof typeof gains
/** All sources are recorded or pre-rendered audio files. No oscillator/synth. */
class Soundtrack {
  private unlocked=false
  private score?:HTMLAudioElement
  private breeze?:HTMLAudioElement
  private playlist=['tide','lanterns','grove','shrine']
  private closing=false
  private soundsPending=new Set<number>()
  private quiet=false
  private casting=false
  private inMatch=false
  private effects=new Map<Cue,HTMLAudioElement[]>()
  private played=new Map<Cue,number>()
  private steps=0
  private hoverTime=0
  private nextMusic=0
  private voices=new Set<HTMLAudioElement>()
  init(){
    document.addEventListener('visibilitychange',()=>this.levels())
    const resume=()=>{
      if (!this.unlocked) this.unlocked=true
      if(!this.score&&!this.nextMusic) this.setMusic()
      if(!this.breeze){
        this.breeze=this.audio('inlet')
        this.breeze.loop=true
      }
      this.levels()
    }
    window.addEventListener('pointerdown',resume,{capture:true})
    window.addEventListener('keydown',resume,{capture:true})
    document.addEventListener('pointerover',e=>{
      if(e.pointerType!=='mouse'||!(e.target instanceof Element))return
      const el=e.target.closest('button:not(:disabled)')
      if(!el||el.closest('.map-cells')||(e.relatedTarget instanceof Node&&el.contains(e.relatedTarget)))return
      const now=performance.now()
      if(now-this.hoverTime>90){this.hoverTime=now;this.fx('hover')}
    })
  }
  private audio(name:string){
    const a=new Audio(asset('audio/'+name+'.mp3'))
    a.preload='auto'
    return a
  }
  private setMusic(){
    this.nextMusic=0
    if(!this.playlist.length)this.playlist=['tide','grove','lanterns','shrine']
    const shrine=this.playlist.indexOf('shrine')
    const index=this.closing&&shrine>=0?shrine:0
    const a=this.audio(this.playlist.splice(index,1)[0])
    this.score=a
    a.addEventListener('ended',()=>{
      this.score=undefined
      this.nextMusic=window.setTimeout(()=>this.setMusic(),this.inMatch?3800:1300)
    },{once:true})
    this.levels()
  }
  private get enabled(){return this.unlocked&&!document.hidden&&!prefs.muted}
  levels(){
    const play=(a:HTMLAudioElement|undefined,n:number)=>{
      if(!a)return
      a.volume=Math.max(0,Math.min(1,n))
      if(this.enabled&&n>0){
        if(a.paused&&!a.ended)void a.play().catch(()=>{})
      }else if(!a.paused)a.pause()
    }
    play(this.score,(this.quiet?.05:this.casting?.19:this.inMatch?.43:.56)*prefs.music/100)
    play(this.breeze,(this.casting?.3:this.inMatch?.59:.82)*prefs.ambience/100)
    if(!this.enabled||!prefs.sounds)for(const e of this.voices){e.pause();this.voices.delete(e)}
  }
  tension(active:boolean){
    if(this.casting===active)return
    this.casting=active
    if(!active)for(const e of this.effects.get('shake')||[]){e.pause();this.voices.delete(e)}
    this.levels()
  }
  scene(match:boolean){
    this.tension(false)
    for (const id of this.soundsPending)clearTimeout(id)
    this.soundsPending.clear()
    this.quiet=false;this.inMatch=match;this.closing=false;this.levels()
  }
  progress(g:Game){this.closing=g.players.some(p=>p.xp>=14||p.idols>=2)}
  ending(win:boolean){this.quiet=true;this.levels();this.fx(win?'triumph':'homecoming')}
  fx(name:Cue,scale=1){
    if(!this.enabled||!prefs.sounds)return
    const now=performance.now()
    if(now-(this.played.get(name)||-100)<55)return
    this.played.set(name,now)
    const group=this.effects.get(name)||[]
    let a=group.find(b=>b.paused||b.ended)
    if(!a){
      if(group.length>=3)return
      a=this.audio(name)
      const player=a
      player.addEventListener('ended',()=>this.voices.delete(player))
      group.push(a);this.effects.set(name,group)
    }
    a.volume=Math.min(1,gains[name]*scale*prefs.sounds/100)
    a.currentTime=0
    this.voices.add(a)
    void a.play().catch(()=>this.voices.delete(a!))
  }
  events(events:GameEvent[],factor=1){
    const bot=events[0]?.player!==0
    const at=(name:Cue,ms=0)=>{
      if(!ms)return this.fx(name,bot?.5:1)
      const id=window.setTimeout(()=>{
        this.soundsPending.delete(id)
        this.fx(name,bot?.48:1)
      },ms/factor)
      this.soundsPending.add(id)
    }
    if(events.some(e=>e.type==='reveal'))at('reveal')
    if(events.some(e=>e.type==='move')){
      at((++this.steps%2)?'walk':'step',60)
      if(factor<2)at('path',220)
    }
    if(events.some(e=>e.type==='blocked'))at('stone',120)
    if(events.some(e=>e.type==='build'||e.type==='upgrade')){at('build');at('stone',190)}
    if(events.some(e=>e.type==='income'&&e.player===0))at('bag',80)
    if(events.some(e=>e.type==='xp'&&e.player===0))at('shine',260)
    if(events.some(e=>e.type==='death'))at('fall',400)
    if(events.some(e=>e.type==='peek'||e.type==='spell'))at('idol')
    if(events.some(e=>e.type==='turn'&&e.player===0))at('turn')
    if(bot&&events.some(e=>e.type==='check'||e.type==='idol'))at('die',100)
  }
}
export const sound=new Soundtrack()

