-- Synthetic trips, document placeholders and ratings exist only in this transaction.
begin;
create temporary table fuzzy_fixture(driver_id uuid,viewer uuid,trip_id uuid,finished_id uuid);
do $$declare t public.trips; ids uuid[]; trip uuid:=gen_random_uuid(); finished uuid:=gen_random_uuid(); i integer;
begin
 select * into strict t from public.trips where vehicle_id is not null and route_duration_seconds is not null order by created_at desc limit 1;
 select array_agg(id) into ids from (select id from public.profiles where id<>t.driver_id and verification_status='verified' and is_passenger order by id limit 4) p;
 if cardinality(ids)<4 then raise exception 'Four verified test passengers required'; end if;
 insert into public.vehicle_documents(vehicle_id,licencia_numero,soat_numero) values(t.vehicle_id,'TEST','TEST') on conflict do nothing;
 for i in 1..2 loop
  insert into public.trips(id,driver_id,origin,destination,route_geom,avenida,departure_time,seats_total,seats_available,vehicle_id,route_duration_seconds)
  values(case i when 1 then trip else finished end,t.driver_id,t.origin,t.destination,t.route_geom,'Fuzzy disposable',now()+interval '1 day',6,6,t.vehicle_id,1200);
 end loop;
 for i in 1..4 loop
  insert into public.pickup_requests(trip_id,passenger_id,pickup_point,dropoff_point,status)
  values(trip,ids[i],st_lineinterpolatepoint(t.route_geom::geometry,.2)::geography,st_lineinterpolatepoint(t.route_geom::geometry,.7)::geography,
   case when i<=2 then 'accepted' when i=3 then 'pending' else 'rejected' end);
 end loop;
 for i in 1..2 loop
  insert into public.pickup_requests(trip_id,passenger_id,pickup_point,dropoff_point,status)
  values(finished,ids[i],st_lineinterpolatepoint(t.route_geom::geometry,.2)::geography,st_lineinterpolatepoint(t.route_geom::geometry,.7)::geography,'accepted');
 end loop;
 update public.trips set status='finished' where id=finished;
 insert into public.ratings(trip_id,rater_id,rated_id,stars) values(finished,ids[1],t.driver_id,5),(finished,ids[2],t.driver_id,4);
 insert into fuzzy_fixture values(t.driver_id,ids[4],trip,finished);
end;$$;
grant select on fuzzy_fixture to authenticated;
select set_config('request.jwt.claim.sub',(select viewer::text from fuzzy_fixture),true);
set local role authenticated;
do $$declare t public.trips; item jsonb; item4 jsonb; a geometry; b geometry; begin
 select * into t from public.trips where id=(select trip_id from fuzzy_fixture);
 a:=st_lineinterpolatepoint(t.route_geom::geometry,.1);b:=st_lineinterpolatepoint(t.route_geom::geometry,.8);
 select e into strict item from jsonb_array_elements(public.journey_options(st_y(a),st_x(a),st_y(b),st_x(b),500)) e where e->>'trip_id'=t.id::text;
 select e into strict item4 from jsonb_array_elements(public.journey_options(st_y(a),st_x(a),st_y(b),st_x(b))) e where e->>'trip_id'=t.id::text;
 if item->'men_count'<>item4->'men_count' or item->'women_count'<>item4->'women_count' or item->'rated_trip_count'<>item4->'rated_trip_count' then raise exception 'Overloads disagree'; end if;
 if (item->>'men_count')::int+(item->>'women_count')::int<>2 then raise exception 'Pending or rejected passenger included'; end if;
 if item ? 'passenger_id' or item ? 'passengers' then raise exception 'Passenger identities leaked'; end if;
end;$$;
reset role;
-- Owner-side expected aggregates; the caller can only see the aggregate in options.
do $$declare t public.trips; a geometry; b geometry; item jsonb; expected bigint; begin
 select * into t from public.trips where id=(select trip_id from fuzzy_fixture);
 a:=st_lineinterpolatepoint(t.route_geom::geometry,.1);b:=st_lineinterpolatepoint(t.route_geom::geometry,.8);
 select e into strict item from jsonb_array_elements(public.journey_options(st_y(a),st_x(a),st_y(b),st_x(b),500)) e where e->>'trip_id'=t.id::text;
 select count(distinct rt.id) into expected from public.ratings r join public.trips rt on rt.id=r.trip_id and rt.driver_id=r.rated_id join public.pickup_requests pr on pr.trip_id=rt.id and pr.passenger_id=r.rater_id and pr.status='accepted' where rt.driver_id=t.driver_id and rt.status='finished';
 if (item->>'rated_trip_count')::bigint<>expected then raise exception 'Counted reviews instead of distinct rated trips'; end if;
 select count(*) into expected from public.pickup_requests r join public.profiles p on p.id=r.passenger_id where r.trip_id=t.id and r.status='accepted' and p.sexo='F';
 if (item->>'women_count')::bigint<>expected then raise exception 'Wrong composition'; end if;
 if has_function_privilege('anon','public.journey_options(double precision,double precision,double precision,double precision,integer)','execute') then raise exception 'Anonymous execution allowed'; end if;
end;$$;
select 'fuzzy composition, distinct rated trips, overloads and permissions passed' as result;
rollback;
