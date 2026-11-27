# Motores de decisión y ranking

Los tres sistemas son distintos: AHP/Fuzzy ayuda al **pasajero** a elegir un viaje, el asesor ayuda al **conductor** a revisar solicitudes y el ranking describe las valoraciones del **conductor**. Ninguno certifica seguridad ni reemplaza decisiones humanas.

## AHP del pasajero

Implementación activa: `src/features/passenger/decision.ts`, con cuatro criterios: caminata total, tiempo a destino final, aporte y seguridad percibida difusa. Las seis comparaciones por pares forman una matriz positiva y recíproca de orden 4. La interfaz permite razones de 1/9 a 9; los cambios mantienen la reciprocidad.

Se aproxima el vector propio principal por 100 iteraciones normalizadas. Se calcula `lambda_max = media((A w)_i / w_i)`, `CI = (lambda_max - 4)/3`, `CR = CI/0.90`. Solo se usa el orden AHP si CR < 0.10. Los perfiles iniciales son matrices de razones derivadas de prioridades ilustrativas, no de una encuesta validada:

| Perfil | Caminata | Llegada | Aporte | Seguridad percibida |
| --- | --- | --- | --- | --- |
| Equilibrio | 4 | 3 | 2 | 1 |
| Menor aporte | 2 | 3 | 5 | 1 |
| Llegar antes | 2 | 5 | 2 | 1 |

Cada métrica se normaliza min–max entre las alternativas válidas; caminata/tiempo/aporte se invierten. Si todos empatan, ese criterio aporta lo mismo a todos. El puntaje es la suma de pesos por valores normalizados. Es una ponderación AHP de criterios con agregación aditiva de prestaciones observadas; no se elicita una segunda matriz AHP por cada par de viajes. La explicación identifica el criterio con mayor contribución al puntaje.

Un 100/100 significa preferencia relativa dentro de las opciones comparadas, no calidad absoluta. Puede haber inversión de posiciones al cambiar las alternativas; por eso se muestran también las métricas originales. Sin caminata/ETA válida o si no alcanza a llegar al recojo, la opción no entra en el ranking completo. La lista sigue mostrando el motivo y no permite solicitarla como si estuviera lista.

## Fuzzy del pasajero

Implementación activa: `src/features/passenger/fuzzy.ts`. Mamdani con mínimo para AND/implicación, máximo para agregación y centroide discreto en 101 valores (0–100).

| Entrada | Fuente y conjuntos |
| --- | --- |
| Calificación del conductor | Promedio de estrellas recibidas como conductor: baja (0,0,2.5), media (1.5,2.75,4), alta (3,5,5). |
| Viajes calificados | Número de viajes distintos finalizados con al menos una reseña de un pasajero aceptado; no es el número de reseñas. Pocos trap(0,0,3,10), varios tri(5,15,30), muchos trap(20,35,50,50). Se satura en 50. |
| Composición de sexo | Solo conteos agregados de pasajeros aceptados por recoger o a bordo; excluye pendientes, rechazados, cancelados, quienes ya bajaron y al conductor. Se convierte en afinidad -1..1 según la preferencia elegida; sin preferencia, sin pasajeros o sin datos vale 0. Desfavorable (-1,-1,0), neutra (-0.5,0,0.5), favorable (0,1,1). |
| Espera hasta el recojo | `estimateArrival.pickupSeconds / 60`: incluye espera para salir y avance hasta el punto del pasajero; no es solo tiempo hasta la salida. Corto trap(0,0,5,15), medio tri(10,25,40), largo trap(30,50,60,60), saturación 60 min. |

Salida: **Seguridad percibida**, baja tri(0,0,45), media tri(25,50,75), alta tri(55,100,100). Es un indicador subjetivo del prototipo, no una probabilidad ni certificación de seguridad real. No se supone que ningún sexo sea más seguro.

Se generan las 81 combinaciones de los tres conjuntos de cada una de las cuatro entradas. Cada regla parte del nivel de estrellas; pocos viajes limitan una salida alta a media; composición desfavorable para la preferencia reduce un nivel; composición favorable con muchos viajes aumenta un nivel si la base no es baja; espera larga reduce un nivel. Se respetan los límites baja–alta y se agregan las activaciones. Los parámetros son hipótesis académicas pendientes de calibración, no evidencia de riesgo.

Sin historial, estrellas toma pertenencia neutral media, no se inventa una nota; la espera y la preferencia todavía pueden influir. Composición o espera ausentes también se tratan como neutrales y la UI indica estimación parcial. Si no se activa ninguna regla, el resultado es 50. Sin preferencia, intercambiar hombres y mujeres no cambia el resultado; preferencias opuestas tienen comportamiento simétrico.

El resultado alimenta **un solo criterio** AHP junto a caminata, llegada final y aporte. La hora deseada sigue siendo el orden principal y AHP desempata horarios igual de cercanos. La espera participa además en la llegada final: se declara esta relación entre criterios, no se presupone independencia estadística. El servicio Python antiguo se mantiene como material académico y no interviene en la búsqueda unificada.

## Ranking de conductores

Implementado en PostgreSQL (`driver_standing` y `driver_leaderboard`) para que no dependa de que un cliente mande una nota.

`valoración bayesiana = (promedio × n + 3.5 × 5) / (n + 5)`.

La nota 3.5 y cinco observaciones previas son constantes ilustrativas, visibles en la pantalla. Solo se cuentan reseñas de pasajeros aceptados al conductor de **ese mismo viaje finalizado**. La nueva policy exige bajada completada para insertar una reseña; no puede calificarse otra ruta ni editar una reseña enviada. Las valoraciones previas válidas del proyecto se conservan.

Se ordena por media bayesiana entre quienes tienen reseñas; empates por ID para estabilidad. Menos de cinco reseñas se indica como provisional. Los nuevos no tienen puesto. Se muestran hasta cien conductores verificados. Los conteos de viajes finalizados/cancelados se muestran como contexto pero no alteran el puntaje; no se inventan indicadores de puntualidad ni tasa de seguridad.

## Asesor del conductor

Motor de reglas operativo, no AHP/Fuzzy y no ML. Con GPS del conductor válido sobre la ruta y del pasajero reciente, valida paradas ordenadas y aún no superadas, y aporte disponible. Ordena elegibles por aporte descendente o fracción de recojo ascendente, según objetivo elegido. Propone las primeras `min(asientos, floor(presupuesto_minutos))` solicitudes; cada pasajero nuevo consume 1 asiento y 1 minuto estimado en dos paradas de 30 s.

El modelo actual reserva asientos para todo el viaje: no resuelve asignación con reutilización por tramos ni rutas alternativas. Bajo coste de parada uniforme, esa selección maximiza la cantidad factible y el aporte entre las propuestas si se elige ese objetivo. No incorpora precio de gasolina, ingresos garantizados, peatones aún lejos, demoras de tráfico ni tiempos empíricos de parada. Aceptación manual y revalidación del servidor siguen siendo obligatorias.

## Referencias metodológicas

- Saaty, T. L. (1987). *The analytic hierarchy process—what it is and how it is used*. https://doi.org/10.1016/0270-0255(87)90473-8
- Saaty, T. L. (1994). *How to Make a Decision: The Analytic Hierarchy Process*. https://doi.org/10.1287/inte.24.6.19
- PostgreSQL. *Overview of Trigger Behavior*. https://www.postgresql.org/docs/16/trigger-definition.html
- Supabase. *Database functions*. https://supabase.com/docs/guides/database/functions

Las fuentes sustentan métodos y mecanismos; los pesos, funciones difusas, presupuesto de paradas y prior bayesiano son decisiones del prototipo, no parámetros establecidos por esas publicaciones.
