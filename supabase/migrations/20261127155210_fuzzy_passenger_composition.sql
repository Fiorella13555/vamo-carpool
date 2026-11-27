-- Only aggregate accepted passengers; no names, identifiers or positions.
create or replace function public.journey_options(p_origin_lat double precision,p_origin_lng double precision,p_dest_lat double precision,p_dest_lng double precision,p_max_distance_m integer)
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
 if auth.uid() is null or not public.is_verified() then raise exception 'Verifica tu cuenta para comparar viajes'; end if;
 if p_max_distance_m is null or p_max_distance_m not between 50 and 2000 then raise exception 'Elige una distancia entre 50 y 2000 metros'; end if;
 return (select coalesce(jsonb_agg(e.value||jsonb_build_object(
 'standing',public.driver_standing((e.value->>'driver_id')::uuid),
 'men_count',(select count(distinct r.passenger_id) from public.pickup_requests r join public.profiles p on p.id=r.passenger_id where r.trip_id=(e.value->>'trip_id')::uuid and r.status='accepted' and r.journey_stage<>'completed' and p.sexo='M'),
 'women_count',(select count(distinct r.passenger_id) from public.pickup_requests r join public.profiles p on p.id=r.passenger_id where r.trip_id=(e.value->>'trip_id')::uuid and r.status='accepted' and r.journey_stage<>'completed' and p.sexo='F'),
 'rated_trip_count',(select count(distinct t.id) from public.ratings rating join public.trips t on t.id=rating.trip_id and t.driver_id=rating.rated_id join public.pickup_requests r on r.trip_id=t.id and r.passenger_id=rating.rater_id and r.status='accepted' where t.driver_id=(e.value->>'driver_id')::uuid and t.status='finished')
 ) order by e.ordinality),'[]'::jsonb)
 from jsonb_array_elements(public.journey_options_base(p_origin_lat,p_origin_lng,p_dest_lat,p_dest_lng,p_max_distance_m)) with ordinality e(value,ordinality));
end; $$;
create or replace function public.journey_options(p_origin_lat double precision,p_origin_lng double precision,p_dest_lat double precision,p_dest_lng double precision)
returns jsonb language sql stable security invoker set search_path=public as $$
 select public.journey_options(p_origin_lat,p_origin_lng,p_dest_lat,p_dest_lng,150);
$$;
revoke all on function public.journey_options(double precision,double precision,double precision,double precision),public.journey_options(double precision,double precision,double precision,double precision,integer) from public,anon;
grant execute on function public.journey_options(double precision,double precision,double precision,double precision),public.journey_options(double precision,double precision,double precision,double precision,integer) to authenticated;
notify pgrst,'reload schema';
