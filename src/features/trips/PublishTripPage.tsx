import { LocationSearch, FitJourney } from "../../components/LocationSearch";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { APIProvider, Map, AdvancedMarker, Polyline, useMapsLibrary } from "@vis.gl/react-google-maps";
import { Car } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { isInLima } from "../../lib/geo";
import type { LatLng } from "../../lib/geo";
import { createTrip } from "./api";
import { fetchMyVehicle } from "../vehicles/api";
import type { Vehicle } from "../../types/vehicle";
import { isWatchlistClear } from "../../types/profile";
import { Button, EmptyState, Input, StatusScreen } from "../../components/ui";

import {extractNavigationSteps,type NavigationStep} from '../journey/navigation';

const LIMA_CENTER = { lat: -12.09, lng: -77.02 };

type RouteChoice = {path:LatLng[];seconds:number;steps:NavigationStep[];label:string;meters:number};

type PickMode = "origin" | "destination" | null;

function PublishTripForm() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const routesLibrary = useMapsLibrary("routes");

  const routeVersion = useRef(0);
  const [choices,setChoices]=useState<RouteChoice[]>([]);
  const [selectedChoice,setSelectedChoice]=useState(0);
  const [navigationSteps,setNavigationSteps]=useState<NavigationStep[]>([]);
  const [vehicle, setVehicle] = useState<Vehicle | null | undefined>(undefined);
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [destination, setDestination] = useState<LatLng | null>(null);
  const [route, setRoute] = useState<LatLng[] | null>(null);
  const [pickMode, setPickMode] = useState<PickMode>(null);
  const [routeSeconds, setRouteSeconds] = useState<number | null>(null);
  const [avenida, setAvenida] = useState("");
  const [departureTime, setDepartureTime] = useState("");
  const [seatsTotal, setSeatsTotal] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!profile) return;
    fetchMyVehicle(profile.id).then(setVehicle);
  }, [profile]);

  function handleMapClick(latLng: LatLng) {
    if (!pickMode) return;
    if (!isInLima(latLng)) {
      setError("Ese punto está fuera de Lima Metropolitana. El servicio solo funciona en Lima.");
      return;
    }
    setError(null);
    routeVersion.current++;
    setRoute(null);setChoices([]);
    if (pickMode === "origin") setOrigin(latLng);
    else setDestination(latLng);
    setPickMode(null);
  }

  function chooseRoute(choice:RouteChoice,index:number){
    setSelectedChoice(index);setRoute(choice.path);setRouteSeconds(choice.seconds);setNavigationSteps(choice.steps);
  }

  async function handleCalculateRoute() {
    if (!origin || !destination || !routesLibrary) return;
    setError(null);
    const version = routeVersion.current;
    setCalculatingRoute(true);
    try {
      // google.maps.DirectionsService es la API legacy, ya no habilitada en
      // proyectos nuevos de Google Cloud; Route.computeRoutes es su
      // reemplazo (misma librería "routes", clase distinta).
      const result = await routesLibrary.Route.computeRoutes({
        origin,
        destination,
        travelMode: google.maps.TravelMode.DRIVING,
        computeAlternativeRoutes: true,
        fields: ["path", "durationMillis", "legs", "description", "distanceMeters"],
        language: "es",
      });
      const available:RouteChoice[]=(result.routes??[]).flatMap((candidate,index)=>{
        const path=candidate.path?.map(p=>({lat:p.lat,lng:p.lng}));
        const seconds=(candidate.durationMillis??0)/1000;
        return path&&path.length>=2&&seconds>0?[{path,seconds,steps:extractNavigationSteps(candidate.legs??[],path),label:candidate.description||`Ruta ${index+1}`,meters:candidate.distanceMeters??0}]:[];
      });
      if(version!==routeVersion.current)return;
      if(!available.length){setError("No se pudo calcular una ruta entre esos dos puntos.");return;}
      setChoices(available);chooseRoute(available[0],0);
    } catch {
      setError("No se pudo calcular la ruta. Intenta con otros puntos.");
    } finally {
      setCalculatingRoute(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!origin || !destination) {
      setError("Selecciona el origen y destino, buscando una dirección o usando el mapa.");
      return;
    }
    if (!route || !routeSeconds) {
      setError("Calcula la ruta antes de publicar el viaje.");
      return;
    }
    if (!avenida.trim()) {
      setError("Indica la avenida principal de la ruta.");
      return;
    }
    if (!departureTime) {
      setError("Indica la hora de salida.");
      return;
    }
    if (new Date(departureTime).getTime() <= Date.now()) {
      setError("La hora de salida debe ser en el futuro.");
      return;
    }
    if (!profile) return;

    setSubmitting(true);
    try {
      const tripId = await createTrip({
        navigationSteps,
        routeDurationSeconds:routeSeconds,
        driverId: profile.id,
        origin,
        destination,
        route,
        avenida: avenida.trim(),
        departureTime: new Date(departureTime).toISOString(),
        seatsTotal,
      });
      navigate(`/viaje/${tripId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al publicar el viaje.");
    } finally {
      setSubmitting(false);
    }
  }

  if (profile && !isWatchlistClear(profile.watchlist_status)) {
    return (
      <StatusScreen
        icon={Car}
        title="Estamos verificando tu información"
        description="Te avisaremos apenas termine. Mientras tanto no puedes publicar viajes."
      />
    );
  }

  if (vehicle === undefined) return <p className="p-6 text-text-secondary">Cargando...</p>;

  if (vehicle === null || !vehicle.licencia_numero || !vehicle.soat_numero) {
    return (
      <div className="safe-x mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-bg-page">
        <EmptyState
          icon={Car}
          title={vehicle ? "Completa la documentación de tu vehículo" : "Todavía no registraste tu vehículo"}
          description="Registra placa, modelo, color, asientos, número de licencia de conducir y póliza del SOAT antes de publicar un viaje."
          action={
            <Button onClick={() => navigate("/conductor/vehiculo")} className="mt-3">
              {vehicle ? "Completar mi vehículo" : "Registrar mi vehículo"}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-bg-page pb-28">
      <div className="relative h-[52dvh] min-h-80 w-full">
      <Map
        mapId={import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID"}
        defaultCenter={LIMA_CENTER}
        defaultZoom={12}
        disableDefaultUI
        className="h-full w-full"
        onClick={(e) => e.detail.latLng && handleMapClick(e.detail.latLng)}
      >
        <FitJourney origin={origin} destination={destination} route={route} overlay={false}/>
        {origin && <AdvancedMarker position={origin} title="Origen" />}
        {destination && <AdvancedMarker position={destination} title="Destino" />}
        {choices.map((choice,i)=>i!==selectedChoice&&<Polyline key={i} path={choice.path} strokeColor="#94A3B8" strokeWeight={3}/>)}
        {route && <Polyline path={route} strokeColor="#1D4ED8" strokeWeight={4} />}
      </Map>
      </div>

      <section className="safe-x mx-auto flex max-w-3xl flex-col gap-4 rounded-t-xl bg-bg-surface px-4 py-5">
        <div>
          <h1 className="text-lg font-extrabold text-text-primary">Publicar viaje</h1>
          <p className="text-sm text-text-secondary">
            Busca tu origen y destino o selecciónalos en el mapa. Ambos deben estar dentro de Lima Metropolitana.
          </p>
        </div>

        {pickMode && <p role="status" className="text-sm font-bold text-text-primary">Toca el mapa para elegir {pickMode === "origin" ? "el origen" : "el destino"}. <button type="button" onClick={()=>setPickMode(null)}>Cancelar</button></p>}
        <LocationSearch label="Origen" point={origin} onSelect={point=>{routeVersion.current++;setOrigin(point);setRoute(null);setChoices([]);setPickMode(null);}} onClear={()=>{routeVersion.current++;setOrigin(null);setRoute(null);setChoices([]);}} onMap={()=>setPickMode("origin")}/>
        <LocationSearch label="Destino" point={destination} onSelect={point=>{routeVersion.current++;setDestination(point);setRoute(null);setChoices([]);setPickMode(null);}} onClear={()=>{routeVersion.current++;setDestination(null);setRoute(null);setChoices([]);}} onMap={()=>setPickMode("destination")}/>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={handleCalculateRoute}
            disabled={!origin || !destination || calculatingRoute}
            loading={calculatingRoute}
          >
            Calcular ruta
          </Button>
        </div>

        {choices.length>0&&<fieldset className="flex flex-col gap-2"><legend className="font-bold">Escoge tu ruta</legend>
          {choices.map((choice,i)=><label key={i} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3"><input type="radio" name="route" checked={selectedChoice===i} onChange={()=>chooseRoute(choice,i)}/><span><strong>{choice.label}</strong><br/>{Math.ceil(choice.seconds/60)} min estimados{choice.meters>0?` · ${(choice.meters/1000).toFixed(1)} km`:''}</span></label>)}
          {choices.length===1&&<p className="text-sm">Maps solo encontró una ruta disponible para estos puntos.</p>}
        </fieldset>}
        <p role="note" className="rounded-lg bg-bg-sunken p-3 text-sm">Puedes cambiar de camino, pero debes pasar por todos los puntos de subida y bajada ya aceptados. Un desvío no cambia esos paraderos automáticamente.</p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <p className="rounded-lg bg-bg-sunken p-3 text-sm text-text-secondary">Vamo calcula el aporte de cada pasajero según su tramo compartido. Verás el monto al recibir su solicitud.</p>
          <Input
            label="Avenida principal"
            value={avenida}
            onChange={(e) => setAvenida(e.target.value)}
            placeholder="Av. Javier Prado"
          />
          <Input
            label="Hora de salida"
            type="datetime-local"
            value={departureTime}
            onChange={(e) => setDepartureTime(e.target.value)}
          />
          <Input
            label="Asientos disponibles"
            type="number"
            min={1}
            max={6}
            value={seatsTotal}
            onChange={(e) => setSeatsTotal(Number(e.target.value))}
          />

          {error && <p className="rounded-sm bg-error-soft px-3 py-2 text-sm font-medium text-error">{error}</p>}

          <Button type="submit" loading={submitting}>
            Publicar viaje
          </Button>
        </form>
      </section>
    </div>
  );
}

export function PublishTripPage() {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  return (
    <APIProvider apiKey={apiKey}>
      <PublishTripForm />
    </APIProvider>
  );
}
