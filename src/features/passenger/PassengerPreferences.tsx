import type {CompositionPreference} from './fuzzy';
import {CRITERIA,ratioMatrix,analyze,type Matrix} from './decision';

const PRIORITY_LABELS=['Mayor prioridad','Segunda prioridad','Tercera prioridad','Menor prioridad'];
const OPTION_LABELS=['Caminar menos','Llegar antes al destino','Pagar un menor aporte','Seguridad percibida'];

export function PassengerPreferences({matrix,onChange,compositionPreference,onCompositionChange}:{matrix:Matrix;onChange:(m:Matrix)=>void;compositionPreference:CompositionPreference;onCompositionChange:(p:CompositionPreference)=>void}){
 const {weights}=analyze(matrix);
 const order=CRITERIA.map((_,index)=>index).sort((a,b)=>weights[b]-weights[a]);
 function changePriority(position:number,criterion:number){
  const next=[...order];
  const previousPosition=next.indexOf(criterion);
  [next[position],next[previousPosition]]=[next[previousPosition],next[position]];
  const values=Array<number>(CRITERIA.length);
  next.forEach((index,rank)=>{values[index]=CRITERIA.length-rank;});
  onChange(ratioMatrix(values));
 }
 return <div className="flex flex-col gap-4">
  <p className="text-base text-text-secondary">Ordena lo que más te importa para este viaje, de mayor a menor prioridad.</p>
  {PRIORITY_LABELS.map((label,position)=><label key={label} className="block text-base font-bold">{label}
   <select autoFocus={position===0} className="mt-1 min-h-11 w-full rounded-lg border border-border-default bg-bg-surface p-3 text-base font-normal" value={order[position]} onChange={e=>changePriority(position,Number(e.target.value))}>
    {OPTION_LABELS.map((option,index)=><option key={option} value={index}>{option}</option>)}
   </select>
  </label>)}
  <p className="text-sm text-text-secondary">Cada criterio ocupa un lugar. Al elegir uno, intercambia su posición con el anterior.</p>
  <label className="block text-base font-bold">Composición de pasajeros que prefieres
   <select className="mt-1 min-h-11 w-full rounded-lg border border-border-default bg-bg-surface p-3 text-base font-normal" value={compositionPreference} onChange={e=>onCompositionChange(e.target.value as CompositionPreference)}>
    <option value="none">Sin preferencia</option><option value="more_women">Mayor proporción de mujeres</option><option value="more_men">Mayor proporción de hombres</option>
   </select>
  </label>
  <p className="text-sm text-text-secondary">La seguridad percibida combina calificaciones, viajes calificados, composición y espera estimada. Es una estimación subjetiva. Sin preferencia, la composición es neutral.</p>
 </div>;
}
