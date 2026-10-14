/** Stateful linear PCM resampler; preserves fractional phase across worklet blocks. */
export class PcmResampler {
  private pending:number[]=[];
  private base=0;
  private nextOutput=0;
  constructor(private readonly inputRate:number,private readonly outputRate:number) {
    if(!(inputRate>0&&outputRate>0))throw new Error('Positive sample rates required');
  }
  push(chunk:Int16Array):Int16Array {
    if(this.inputRate===this.outputRate)return chunk;
    this.pending.push(...chunk);const result:number[]=[];
    const numerator=()=>this.nextOutput*this.inputRate-this.base*this.outputRate;
    while(numerator()+this.outputRate<this.pending.length*this.outputRate){const n=numerator(),i=Math.floor(n/this.outputRate),f=(n%this.outputRate)/this.outputRate;result.push(Math.round(this.pending[i]*(1-f)+this.pending[i+1]*f));this.nextOutput++;}
    const drop=Math.min(Math.floor(numerator()/this.outputRate),this.pending.length);this.pending.splice(0,drop);this.base+=drop;
    return Int16Array.from(result);
  }
}
