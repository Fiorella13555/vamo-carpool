import {supabase} from '../../lib/supabase';
import type {LatLng} from '../../lib/geo';
import type {JourneyOption,JourneyRoom,JourneyVehicle} from './types';
import {requireGps} from './gps';
import type {GpsReading} from './gps';
export {requireGps} from './gps';
export type {GpsReading} from './gps';
export async function options(origin:LatLng,destination:LatLng,maxDistance=150):Promise<JourneyOption[]>{
 const {data,error}=await supabase.rpc('journey_options',{p_origin_lat:origin.lat,p_origin_lng:origin.lng,p_dest_lat:destination.lat,p_dest_lng:destination.lng,...(maxDistance===150?{}:{p_max_distance_m:maxDistance})});
 if(error)throw new Error(error.code==='PGRST202'?'La base de datos necesita actualizarse para usar esa distancia. Todavía no se ha aplicado la migración del selector de metros.':error.message||'No pudimos consultar los viajes.');return data??[];
}
export async function request(option:JourneyOption,origin:LatLng,destination:LatLng,maxDistance=150){
 const gps=await requireGps();
 const {error}=await supabase.rpc('request_journey',{p_trip_id:option.trip_id,p_origin_lat:origin.lat,p_origin_lng:origin.lng,p_dest_lat:destination.lat,p_dest_lng:destination.lng,p_gps_lat:gps.lat,p_gps_lng:gps.lng,p_accuracy:gps.accuracyM,p_recorded_at:gps.recordedAt,p_expected_price:option.price,...(maxDistance===150?{}:{p_max_distance_m:maxDistance})});
 if(error)throw new Error(error.message||'No pudimos solicitar el asiento.');
}
export async function room(id:string):Promise<JourneyRoom>{
 const {data,error}=await supabase.rpc('journey_room',{p_trip_id:id});if(error)throw error;
 const result:JourneyRoom={...data,vehicle:null};
 // Use the vehicle linked to this trip, under the existing trips/vehicles RLS.
 // A vehicle lookup failure must not interrupt GPS updates or trip controls.
 if(!result.is_driver&&result.requests.some(r=>r.status==='accepted')){
  try{
   const {data:trip,error:vehicleError}=await supabase.from('trips')
    .select('vehicle:vehicles!trips_vehicle_id_fkey(placa,modelo,color)').eq('id',id)
    .maybeSingle<{vehicle:JourneyVehicle|null}>();
   if(!vehicleError)result.vehicle=trip?.vehicle??null;
  }catch{ /* Retried with the next room refresh. */ }
 }
 return result;
}
export async function heartbeat(id:string,gps:GpsReading){const {error}=await supabase.rpc('journey_gps',{p_trip_id:id,p_lat:gps.lat,p_lng:gps.lng,p_accuracy:gps.accuracyM,p_recorded_at:gps.recordedAt});if(error)throw error;}
export async function stage(id:string,value:'onboard'|'completed'){const {error}=await supabase.rpc('journey_stage',{p_request_id:id,p_stage:value});if(error)throw error;}

export async function cancelJourney(tripId:string,requestId?:string){
 const {error}=await supabase.rpc('cancel_journey',{p_trip_id:tripId,p_request_id:requestId??null});
 if(error)throw error;
}
