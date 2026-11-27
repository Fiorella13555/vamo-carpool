import {fuzzySafety,type CompositionPreference} from './fuzzy';
/** Passenger-only AHP (Saaty eigenvector) + Mamdani perceived-safety inference.
 * Prototype preferences; no claim of accident risk or personal safety. */
export const CRITERIA=['Caminata','Llegada final','Aporte','Seguridad percibida'] as const;
export type Matrix=number[][];
export const PROFILES={balanced:[4,3,2,1],economy:[2,3,5,1],fast:[2,5,2,1]} as const;
export function ratioMatrix(values:readonly number[]):Matrix{return values.map(a=>values.map(b=>a/b));}
export function analyze(matrix:Matrix){
 const n=matrix.length;
 if(n!==4||matrix.some((row,i)=>row.length!==n||row.some((v,j)=>!Number.isFinite(v)||v<1/9-1e-9||v>9+1e-9||Math.abs(v*matrix[j]?.[i]-1)>1e-6)) )throw new Error('La matriz debe ser positiva, recíproca y usar la escala 1/9 a 9.');
 let weights=Array(n).fill(1/n) as number[];
 for(let k=0;k<100;k++){const next=matrix.map(row=>row.reduce((sum,v,j)=>sum+v*weights[j],0));const sum=next.reduce((a,b)=>a+b,0);weights=next.map(v=>v/sum);}
 const lambda=matrix.reduce((sum,row,i)=>sum+row.reduce((s,v,j)=>s+v*weights[j],0)/weights[i],0)/n;
 const cr=Math.max(0,(lambda-n)/(n-1)/0.90);
 return {weights,cr,consistent:cr<0.10};
}
export interface PassengerMetrics{id:string;walkingSeconds:number;arrivalSeconds:number;price:number;rating:number|null;ratingCount:number;ratedTrips?:number|null;waitSeconds?:number|null;menCount?:number|null;womenCount?:number|null}
export function rankPassengerOptions(options:PassengerMetrics[],matrix:Matrix,preference:CompositionPreference='none'){
 const ahp=analyze(matrix);
 if(!ahp.consistent)return {ahp,ranking:[]};
 const valid=options.filter(o=>[o.walkingSeconds,o.arrivalSeconds,o.price].every(v=>Number.isFinite(v)&&v>=0));
 const rows=valid.map(o=>({option:o,raw:[o.walkingSeconds,o.arrivalSeconds,o.price,fuzzySafety({rating:o.rating,ratedTrips:o.ratedTrips??null,waitSeconds:o.waitSeconds??null,menCount:o.menCount??null,womenCount:o.womenCount??null,preference})]}));
 const ranking=rows.map(row=>{
  const normalized=row.raw.map((v,i)=>{if(i===3)return v/100;const values=rows.map(r=>r.raw[i]),lo=Math.min(...values),hi=Math.max(...values);if(hi===lo)return 1;return i===3?(v-lo)/(hi-lo):1-(v-lo)/(hi-lo);});
  const contributions=normalized.map((v,i)=>v*ahp.weights[i]);
  const top=contributions.indexOf(Math.max(...contributions));
  return {id:row.option.id,score:contributions.reduce((a,b)=>a+b,0),fuzzy:row.raw[3],explanation:`Mayor aporte al puntaje: ${CRITERIA[top].toLowerCase()} (${Math.round(ahp.weights[top]*100)}% de peso).`,contributions};
 }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 return {ahp,ranking};
}
