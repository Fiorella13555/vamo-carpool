-- S/ 1.00 por km del tramo compartido, más 20 %. Redondeo al final.
-- Las solicitudes existentes conservan el aporte acordado.
create or replace function public.journey_contribution(p_route geography,p_start double precision default 0,p_end double precision default 1)
returns numeric language plpgsql immutable strict set search_path=public,extensions as $$
declare km numeric;
begin
 if p_start < 0 or p_end > 1 or p_start >= p_end or p_start = 'NaN'::double precision or p_end = 'NaN'::double precision then
  raise exception 'El tramo del aporte no es válido';
 end if;
 km := st_length(st_linesubstring(p_route::geometry,p_start,p_end)::geography)::numeric / 1000;
 return round(km * 1.00 * 1.20,2);
end; $$;
revoke all on function public.journey_contribution(geography,double precision,double precision) from public,anon,authenticated;

