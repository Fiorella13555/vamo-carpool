export interface Vehicle {
  licencia_numero?: string | null;
  soat_numero?: string | null;
  id: string;
  driver_id: string;
  placa: string;
  modelo: string;
  color: string;
  asientos: number;
  created_at: string;
  updated_at: string;
}
