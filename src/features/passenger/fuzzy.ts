/** Subjective preference model, not an estimate of accident/crime risk. */
export type CompositionPreference='none'|'more_women'|'more_men';
export interface FuzzyInputs {
 rating:number|null; ratedTrips:number|null; waitSeconds:number|null;
 menCount:number|null; womenCount:number|null; preference:CompositionPreference;
}
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
function triangle(x:number,a:number,b:number,c:number){if(x<a||x>c)return 0;if(x===b)return 1;return x<b?(x-a)/(b-a):(c-x)/(c-b);}
// Explicit shoulders avoid division by zero at universe boundaries.
function trap(x:number,a:number,b:number,c:number,d:number){if(x<a||x>d)return 0;if(x>=b&&x<=c)return 1;return x<b?(x-a)/(b-a):(d-x)/(d-c);}
export function compositionScore(preference:CompositionPreference,men:number|null,women:number|null):number{
 if(preference==='none'||men===null||women===null||!Number.isFinite(men)||!Number.isFinite(women)||men<0||women<0||men+women===0)return 0;
 const share=(women-men)/(men+women);return preference==='more_women'?share:-share;
}
/** 81 Mamdani rules: min implication/AND, max aggregation, discrete centroid. */
export function fuzzySafety(input:FuzzyInputs):number{
 const knownRating=input.rating!==null&&Number.isFinite(input.rating)&&input.ratedTrips!==null&&Number.isFinite(input.ratedTrips)&&input.ratedTrips>0;
 const x=knownRating?clamp(input.rating!,0,5):null;
 const n=input.ratedTrips!==null&&Number.isFinite(input.ratedTrips)?clamp(input.ratedTrips,0,50):0;
 const c=compositionScore(input.preference,input.menCount,input.womenCount);
 const t=input.waitSeconds!==null&&Number.isFinite(input.waitSeconds)?clamp(input.waitSeconds/60,0,60):null;
 const stars=x===null?[0,1,0]:[triangle(x,0,0,2.5),triangle(x,1.5,2.75,4),triangle(x,3,5,5)];
 const trips=[trap(n,0,0,3,10),triangle(n,5,15,30),trap(n,20,35,50,50)];
 const composition=[triangle(c,-1,-1,0),triangle(c,-.5,0,.5),triangle(c,0,1,1)];
 const wait=t===null?[0,1,0]:[trap(t,0,0,5,15),triangle(t,10,25,40),trap(t,30,50,60,60)];
 const firing=[0,0,0];
 for(let r=0;r<3;r++)for(let v=0;v<3;v++)for(let s=0;s<3;s++)for(let w=0;w<3;w++){
  let level=r;
  if(v===0)level=Math.min(level,1); // Limited history tempers high stars.
  if(s===0)level=Math.max(0,level-1); // Relative to the user's own preference.
  if(s===2&&v===2&&level>0)level=Math.min(2,level+1);
  if(w===2)level=Math.max(0,level-1); // A long wait lowers perceived comfort.
  firing[level]=Math.max(firing[level],Math.min(stars[r],trips[v],composition[s],wait[w]));
 }
 let area=0,moment=0;
 for(let y=0;y<=100;y++){
  const mu=Math.max(Math.min(firing[0],triangle(y,0,0,45)),Math.min(firing[1],triangle(y,25,50,75)),Math.min(firing[2],triangle(y,55,100,100)));
  area+=mu;moment+=mu*y;
 }
 return area?moment/area:50;
}
