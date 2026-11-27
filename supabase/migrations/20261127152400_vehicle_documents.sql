-- Keep license and policy numbers separate from publicly readable vehicle details.
create table public.vehicle_documents (
 vehicle_id uuid primary key references public.vehicles(id) on delete cascade,
 licencia_numero text not null check (length(btrim(licencia_numero)) between 1 and 80),
 soat_numero text not null check (length(btrim(soat_numero)) between 1 and 80),
 updated_at timestamptz not null default now()
);
alter table public.vehicle_documents enable row level security;
revoke all on public.vehicle_documents from public,anon,authenticated;
grant select,insert,update on public.vehicle_documents to authenticated;
create policy vehicle_documents_owner on public.vehicle_documents for all to authenticated
 using (exists(select 1 from public.vehicles v where v.id=vehicle_id and v.driver_id=(select auth.uid())))
 with check (exists(select 1 from public.vehicles v where v.id=vehicle_id and v.driver_id=(select auth.uid())));

-- Atomic save; existing vehicle RLS also verifies driver ownership and eligibility.
create function public.save_vehicle(p_placa text,p_modelo text,p_color text,p_asientos smallint,p_licencia_numero text,p_soat_numero text)
returns uuid language plpgsql security invoker set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'Inicia sesión para registrar tu vehículo'; end if;
 if p_licencia_numero is null or p_soat_numero is null or length(btrim(p_licencia_numero)) not between 1 and 80 or length(btrim(p_soat_numero)) not between 1 and 80 then
  raise exception 'Indica el número de licencia de conducir y de póliza del SOAT (máximo 80 caracteres)';
 end if;
 insert into public.vehicles(driver_id,placa,modelo,color,asientos)
 values(auth.uid(),upper(btrim(p_placa)),btrim(p_modelo),btrim(p_color),p_asientos)
 on conflict(driver_id) do update set placa=excluded.placa,modelo=excluded.modelo,color=excluded.color,asientos=excluded.asientos,updated_at=now()
 returning id into v_id;
 insert into public.vehicle_documents(vehicle_id,licencia_numero,soat_numero)
 values(v_id,btrim(p_licencia_numero),btrim(p_soat_numero))
 on conflict(vehicle_id) do update set licencia_numero=excluded.licencia_numero,soat_numero=excluded.soat_numero,updated_at=now();
 return v_id;
end; $$;
revoke all on function public.save_vehicle(text,text,text,smallint,text,text) from public,anon;
grant execute on function public.save_vehicle(text,text,text,smallint,text,text) to authenticated;

-- Existing trips remain intact. New publications must have both numbers.
create function public.require_vehicle_documents() returns trigger
language plpgsql security invoker set search_path=public as $$
begin
 if not exists(select 1 from public.vehicle_documents d join public.vehicles v on v.id=d.vehicle_id
  where v.id=coalesce(new.vehicle_id,(select id from public.vehicles where driver_id=new.driver_id)) and v.driver_id=new.driver_id) then
  raise exception 'Completa tu número de licencia de conducir y póliza del SOAT en Mi vehículo antes de publicar';
 end if;
 return new;
end; $$;
revoke all on function public.require_vehicle_documents() from public,anon,authenticated;
create trigger require_vehicle_documents before insert on public.trips for each row execute function public.require_vehicle_documents();
notify pgrst,'reload schema';
