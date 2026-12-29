/** Time of the frames actually shown to the player. A stalled main thread
 * cannot skip the whole arc, the bounce and the result in one paint. */
export class CastClock {
  elapsed=0
  private last:number|null=null

  reset(){
    this.elapsed=0
    this.hold()
  }
  hold(){
    this.last=null
  }
  // All dice, the impact cue and the reveal receive the same rAF timestamp.
  frame(now:number){
    if(this.last===null)this.last=now
    if(now>this.last){
      this.elapsed+=Math.min(90,now-this.last)
      this.last=now
    }
    return this.elapsed
  }
}
