-- All changes and example document values roll back.
begin;
create temporary table documents_fixture as
 select v.id vehicle_id,v.driver_id,(select id from public.profiles where id<>v.driver_id and verification_status='verified' limit 1) outsider_id
 from public.vehicles v join public.profiles p on p.id=v.driver_id
 where p.verification_status='verified' and p.is_driver and p.watchlist_status in ('clear','cleared_by_admin') limit 1;
do $$begin if not exists(select 1 from documents_fixture where outsider_id is not null) then raise exception 'Verified fixtures required'; end if; end;$$;
delete from public.vehicle_documents where vehicle_id=(select vehicle_id from documents_fixture);
grant select on documents_fixture to authenticated;
select set_config('request.jwt.claim.sub',(select driver_id::text from documents_fixture),true);
set local role authenticated;
do $$declare v public.vehicles; begin
 select * into strict v from public.vehicles where id=(select vehicle_id from documents_fixture);
 -- Must not publish without documents, even through direct SQL/API.
 begin
  insert into public.trips(driver_id,origin,destination,route_geom,avenida,departure_time,seats_total,seats_available,vehicle_id,route_duration_seconds)
  values(v.driver_id,'SRID=4326;POINT(-77.03 -12.1)'::geography,'SRID=4326;POINT(-77.02 -12.08)'::geography,
   'SRID=4326;LINESTRING(-77.03 -12.1,-77.02 -12.08)'::geography,'Document test',now()+interval '1 day',2,2,v.id,1200);
  raise exception 'FAIL: published without documents';
 exception when raise_exception then if sqlerrm not like 'Completa tu número%' then raise; end if; end;
 perform public.save_vehicle(v.placa,v.modelo,v.color,v.asientos,'TEST-LICENSE','TEST-SOAT');
 if not exists(select 1 from public.vehicle_documents where vehicle_id=v.id and licencia_numero='TEST-LICENSE' and soat_numero='TEST-SOAT') then raise exception 'FAIL: documents not saved'; end if;
 -- Invalid replacement cannot partially change the vehicle.
 begin
  perform public.save_vehicle(v.placa,'Changed',v.color,v.asientos,'   ','TEST-SOAT');
  raise exception 'FAIL: accepted blank license';
 exception when raise_exception then if sqlerrm not like 'Indica el número%' then raise; end if; end;
 if (select modelo from public.vehicles where id=v.id)<>v.modelo then raise exception 'FAIL: partial update'; end if;
 insert into public.trips(driver_id,origin,destination,route_geom,avenida,departure_time,seats_total,seats_available,vehicle_id,route_duration_seconds)
 values(v.driver_id,'SRID=4326;POINT(-77.03 -12.1)'::geography,'SRID=4326;POINT(-77.02 -12.08)'::geography,
  'SRID=4326;LINESTRING(-77.03 -12.1,-77.02 -12.08)'::geography,'Document test',now()+interval '1 day',2,2,v.id,1200);
end;$$;
reset role;
select set_config('request.jwt.claim.sub',(select outsider_id::text from documents_fixture),true);
set local role authenticated;
do $$begin
 if exists(select 1 from public.vehicle_documents where vehicle_id=(select vehicle_id from documents_fixture)) then raise exception 'FAIL: another user can read numbers'; end if;
 begin
  insert into public.vehicle_documents(vehicle_id,licencia_numero,soat_numero) select vehicle_id,'FOREIGN','FOREIGN' from documents_fixture;
  raise exception 'FAIL: another user can write numbers';
 exception when insufficient_privilege then null; end;
end;$$;
reset role;
select 'vehicle_documents: owner save, required publication, rollback and RLS passed' as result;
rollback;
