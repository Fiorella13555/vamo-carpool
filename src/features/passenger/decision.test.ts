import {describe,it,expect} from 'vitest';
import {analyze,ratioMatrix,rankPassengerOptions,PROFILES} from './decision';
describe('decisiones exclusivas del pasajero',()=>{
 it('recupera pesos de una matriz consistente y CR cero',()=>{const r=analyze(ratioMatrix([4,3,2,1]));expect(r.weights).toEqual(expect.arrayContaining([expect.closeTo(.4),expect.closeTo(.3)]));expect(r.cr).toBeLessThan(1e-8);});
 it('no recomienda con juicios inconsistentes',()=>{const m=ratioMatrix([1,1,1,1]);m[0][1]=9;m[1][0]=1/9;m[1][2]=9;m[2][1]=1/9;m[2][0]=9;m[0][2]=1/9;expect(rankPassengerOptions([],m).ahp.consistent).toBe(false);});
 it('rechaza matrices no reciprocas',()=>{const m=ratioMatrix([1,1,1,1]);m[0][1]=4;expect(()=>analyze(m)).toThrow();});
 it('prefiere el aporte menor cuando los otros criterios empatan',()=>{const common={walkingSeconds:120,arrivalSeconds:900,rating:4.8,ratingCount:20};const r=rankPassengerOptions([{id:'expensive',price:9,...common},{id:'cheap',price:3,...common}],ratioMatrix(PROFILES.economy));expect(r.ranking[0].id).toBe('cheap');});
 it('no inventa candidatos con tiempos inválidos',()=>{expect(rankPassengerOptions([{id:'bad',walkingSeconds:NaN,arrivalSeconds:30,price:1,rating:null,ratingCount:0}],ratioMatrix(PROFILES.balanced)).ranking).toEqual([]);});
});

it('integra las cuatro entradas Fuzzy como un único criterio AHP editable',()=>{
 const common={walkingSeconds:120,arrivalSeconds:900,price:5,rating:4.9,ratingCount:60,ratedTrips:40,waitSeconds:120};
 const options=[{id:'women',...common,menCount:0,womenCount:2},{id:'men',...common,menCount:2,womenCount:0}];
 const matrix=ratioMatrix(PROFILES.balanced);
 expect(rankPassengerOptions(options,matrix,'more_women').ranking[0].id).toBe('women');
 expect(rankPassengerOptions(options,matrix,'more_men').ranking[0].id).toBe('men');
 expect(rankPassengerOptions(options,matrix,'none').ranking[0].score).toBe(rankPassengerOptions(options,matrix,'none').ranking[1].score);
});
