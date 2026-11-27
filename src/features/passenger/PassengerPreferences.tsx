import type {CompositionPreference} from './fuzzy';
import {CRITERIA,analyze,type Matrix} from './decision';

const COMPARISONS = CRITERIA.flatMap((_, first) =>
 CRITERIA.slice(first + 1).map((__, offset) => [first, first + offset + 1] as const),
);
const INTENSITIES = [1, 3, 5, 7, 9];
const INTENSITY_LABELS = ['Igual importancia', 'Importancia moderada', 'Importancia fuerte', 'Importancia muy fuerte', 'Importancia extrema'];

export function PassengerPreferences({matrix,onChange,compositionPreference,onCompositionChange}:{matrix:Matrix;onChange:(m:Matrix)=>void;compositionPreference:CompositionPreference;onCompositionChange:(p:CompositionPreference)=>void}){
 const analysis = analyze(matrix);
 function compare(first:number,second:number,value:number){
  const next = matrix.map(row => [...row]);
  next[first][second] = value;
  next[second][first] = 1 / value;
  onChange(next);
 }
 return <div className="flex flex-col gap-4">
  <p className="text-base text-text-secondary">Compara cada par de criterios. Elige cuál importa más y con qué intensidad para este viaje.</p>
  {COMPARISONS.map(([first,second]) => <label key={`${first}-${second}`} className="block text-base font-bold">
   {CRITERIA[first]} frente a {CRITERIA[second]}
   <select className="mt-1 min-h-11 w-full rounded-lg border border-border-default bg-bg-surface p-3 text-base font-normal" value={matrix[first][second]} onChange={event => compare(first,second,Number(event.target.value))}>
    <option value={1}>Igual importancia</option>
    {!INTENSITIES.some(value => Math.abs(matrix[first][second]-value)<1e-9 || Math.abs(matrix[first][second]-1/value)<1e-9) && <option value={matrix[first][second]}>Comparación anterior · elige tu preferencia</option>}
    {INTENSITIES.slice(1).flatMap((value,index) => [
     <option key={value} value={value}>{CRITERIA[first]} · {INTENSITY_LABELS[index+1]}</option>,
     <option key={1/value} value={1/value}>{CRITERIA[second]} · {INTENSITY_LABELS[index+1]}</option>,
    ])}
   </select>
  </label>)}
  <p role="status" className={`text-sm ${analysis.consistent?'text-text-secondary':'text-error'}`}>
   {analysis.consistent?'Comparaciones consistentes.':'Revisa tus comparaciones, hay prioridades contradictorias.'} Índice de consistencia relativo (CR): {analysis.cr.toFixed(3)}. Se requiere un valor menor a 0.10.
  </p>
  <label className="block text-base font-bold">Composición de pasajeros que prefieres
   <select className="mt-1 min-h-11 w-full rounded-lg border border-border-default bg-bg-surface p-3 text-base font-normal" value={compositionPreference} onChange={e=>onCompositionChange(e.target.value as CompositionPreference)}>
    <option value="none">Sin preferencia</option><option value="more_women">Mayor proporción de mujeres</option><option value="more_men">Mayor proporción de hombres</option>
   </select>
  </label>
  <p className="text-sm text-text-secondary">La seguridad percibida combina calificaciones, viajes calificados, composición y espera estimada. Es una estimación subjetiva. Sin preferencia, la composición es neutral.</p>
 </div>;
}
