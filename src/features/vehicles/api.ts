import { supabase } from "../../lib/supabase";
import type { Vehicle } from "../../types/vehicle";

export async function fetchMyVehicle(driverId: string): Promise<Vehicle | null> {
  const { data, error } = await supabase
    .from("vehicles")
    .select("id, driver_id, placa, modelo, color, asientos, created_at, updated_at")
    .eq("driver_id", driverId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const {data: documents, error: documentsError} = await supabase.from("vehicle_documents")
    .select("licencia_numero, soat_numero").eq("vehicle_id", data.id).maybeSingle();
  if (documentsError) throw documentsError;
  return {...data, licencia_numero: documents?.licencia_numero ?? null, soat_numero: documents?.soat_numero ?? null};
}

export interface UpsertVehicleInput {
  driverId: string;
  placa: string;
  modelo: string;
  color: string;
  asientos: number;
  licencia_numero: string;
  soat_numero: string;
}

export async function upsertVehicle(input: UpsertVehicleInput) {
  const { error } = await supabase.rpc("save_vehicle", {
    p_placa: input.placa.trim().toUpperCase(),
    p_modelo: input.modelo.trim(),
    p_color: input.color.trim(),
    p_asientos: input.asientos,
    p_licencia_numero: input.licencia_numero.trim(),
    p_soat_numero: input.soat_numero.trim(),
  });
  if (error) throw new Error(error.message || "No pudimos guardar el vehículo.");
}
