import {describe,it,expect} from 'vitest';
import {compositionScore,fuzzySafety,type FuzzyInputs} from './fuzzy';
const base:FuzzyInputs={rating:4.9,ratedTrips:40,waitSeconds:120,menCount:1,womenCount:3,preference:'none'};
describe('seguridad percibida Mamdani con cuatro entradas',()=>{
 it('distingue calificación, viajes calificados, espera y composición preferida',()=>{
  const score=fuzzySafety(base);
  expect(score).toBeGreaterThan(fuzzySafety({...base,rating:1}));
  expect(score).toBeGreaterThan(fuzzySafety({...base,ratedTrips:1}));
  expect(score).toBeGreaterThan(fuzzySafety({...base,waitSeconds:3600}));
  expect(fuzzySafety({...base,preference:'more_women'})).toBeGreaterThan(fuzzySafety({...base,preference:'more_men'}));
 });
 it('no favorece un sexo por defecto y respeta preferencias simétricas',()=>{
  expect(fuzzySafety(base)).toBe(fuzzySafety({...base,menCount:3,womenCount:1}));
  expect(fuzzySafety({...base,preference:'more_women'})).toBe(fuzzySafety({...base,menCount:3,womenCount:1,preference:'more_men'}));
  expect(compositionScore('more_women',0,0)).toBe(0);
  expect(compositionScore('more_men',null,null)).toBe(0);
 });
 it('mantiene el rango 0–100 en toda la malla, bordes y datos ausentes',()=>{
  for(const rating of [null,0,1,2.5,4,5])for(const ratedTrips of [null,0,3,15,50,100])for(const waitSeconds of [null,0,600,1800,3600,7200])for(const preference of ['none','more_women','more_men'] as const){
   const v=fuzzySafety({...base,rating,ratedTrips,waitSeconds,preference});expect(Number.isFinite(v)).toBe(true);expect(v).toBeGreaterThanOrEqual(0);expect(v).toBeLessThanOrEqual(100);
  }
 });
 it('trata un conductor sin historial como neutral y sigue considerando la espera',()=>{
  expect(fuzzySafety({...base,rating:null,ratedTrips:0,waitSeconds:0})).toBeCloseTo(50);
  expect(fuzzySafety({...base,rating:null,ratedTrips:0,waitSeconds:3600})).toBeLessThan(50);
 });
 it('satura los universos sin sumar pasajero ni conductor a la composición',()=>{
  expect(fuzzySafety({...base,ratedTrips:100,waitSeconds:7200})).toBe(fuzzySafety({...base,ratedTrips:50,waitSeconds:3600}));
  expect(compositionScore('more_women',2,2)).toBe(0);
  expect(compositionScore('more_women',0,2)).toBe(1);
 });
});
