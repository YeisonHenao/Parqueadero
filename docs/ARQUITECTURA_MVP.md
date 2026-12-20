# Arquitectura MVP — ParqueoBarrio (SaaS para Parqueaderos de Barrio en Colombia)

## 1. Enfoque de Producto

**ParqueoBarrio** es una aplicación web tipo SaaS (mobile-first / PWA) diseñada **exclusivamente para parqueaderos de barrio en Colombia** (10 a 60 cupos aprox., motos, carros y bicicletas).

### Objetivos principales
- **Más rápido que un cuaderno:** registrar ingreso o salida desde un celular Android o PC básico en menos de 3 segundos, sin obligar a comprar hardware.
- **Control total antifraude para el dueño:** patio en vivo desde el celular, auditoría inmutable de anulaciones/descuentos, cierre ciego de caja y validación de tiempos contra la hora del servidor.
- **Costo operativo bajo:** arquitectura multi-tenant en una sola base de datos PostgreSQL.

### Fuera de alcance en el MVP inicial
- Talanqueras/barreras, cámaras LPR o servidores locales.
- Módulo de lavadero o servicios complementarios.
- Facturación electrónica DIAN.
- Tiquetes físicos con QR obligatorio (en Hito 3 se incluye comprobante por WhatsApp y tirilla imprimible 58mm).

---

## 2. Stack Tecnológico (100% TypeScript)

| Capa | Tecnología | Motivo |
| :--- | :--- | :--- |
| **Framework Full-Stack** | Next.js 16 (App Router) + TypeScript | Frontend mobile-first y API backend en un solo proyecto con tipos compartidos. |
| **UI y Estilos** | Tailwind CSS + Lucide Icons | Interfaz rápida, limpia y pensada para uso con una mano en celular. |
| **Base de Datos** | PostgreSQL | Integridad transaccional para dinero, `TIMESTAMPTZ` e índices únicos parciales. |
| **ORM y Validación** | Prisma ORM (6.19.3) + Zod | Migraciones seguras, tipado estático y validación compartida. |
| **Autenticación** | JWT (`jose`, HS256) + cookies `HttpOnly` + `bcryptjs` | Sesión segura en servidor compatible con `src/proxy.ts` de Next.js 16. |
| **Pruebas** | Vitest | Pruebas unitarias rápidas para reglas de placas, tarifas y caja. |

---

## 3. Reglas de Placas para Colombia

La entrada normaliza la placa (mayúsculas, sin espacios ni guiones) y detecta automáticamente el tipo de vehículo:

- **Carro (`CAR`):** `^[A-Z]{3}[0-9]{3}$` (ej. `ABC123`).
- **Moto (`MOTO`):** `^[A-Z]{3}[0-9]{2}[A-Z]$` (ej. `ABC12D`) o formato antiguo `^[A-Z]{3}[0-9]{2}$` (ej. `KLM45`).
- **Bicicleta (`BIKE`):** no exige placa (código interno opcional o descripción).
- **Pesado / Especial (`HEAVY`):** selección manual en un toque.

---

## 4. Modelo de Datos Multi-Tenant (PostgreSQL)

- Todos los montos monetarios se almacenan como **enteros en COP (`INTEGER`)**, sin centavos.
- Todas las fechas operativas usan **`TIMESTAMPTZ`**, calculadas siempre con la hora del servidor en zona horaria `America/Bogota`.
- Todas las tablas operativas incluyen `parking_id` obtenido estrictamente de la sesión autenticada en servidor.

```text
parkings (Tenants / Clientes SaaS)
├── users (SUPER_ADMIN, OWNER, ATTENDANT)
├── tariff_rules (Reglas por tipo de vehículo)
├── monthly_subscriptions (Vecinos con mensualidad o quincena)
├── shifts (Turnos / Cajas)
│   ├── parking_sessions (Entradas y salidas)
│   ├── payments (Cobros de salidas y mensualidades)
│   └── cash_expenses (Gastos menores de caja)
└── audit_logs (Bitácora inmutable antifraude)
```

### Tablas principales
1. **`parkings`**: datos del negocio, capacidad (carros/motos/bicis), pie de tiquete, estado de suscripción (`TRIAL`, `ACTIVE`, `PAST_DUE`, `SUSPENDED`) y fecha de vencimiento.
2. **`users`**: identificador único (correo o celular), hash de contraseña, rol (`SUPER_ADMIN`, `OWNER`, `ATTENDANT`) y estado `is_active`.
3. **`tariff_rules`**: una regla activa por `(parking_id, vehicle_type)`.
4. **`monthly_subscriptions`**: clientes fijos con modalidad `MONTHLY` o `BIWEEKLY`, vigencia y estado.
5. **`shifts`**: apertura con base inicial en efectivo y cierre ciego (`expected_cash_cop`, `counted_cash_cop`, `difference_cop`).
6. **`parking_sessions`**: consecutivo por parqueadero, placa, tipo, entrada/salida, `left_keys`, `helmets_count`, notas, montos calculado/descuento/final y motivo obligatorio para anulación/descuento.
   - **Índice único parcial:** `(parking_id, plate) WHERE status = 'ACTIVE' AND plate IS NOT NULL` (impide ingresar la misma placa dos veces simultáneamente).
7. **`payments`**: cobros asociados a turno, discriminados por método (`CASH`, `NEQUI`, `DAVIPLATA`, `TRANSFER`, `CARD`).
8. **`cash_expenses`**: gastos menores de caja descontados del efectivo esperado del turno.
9. **`audit_logs`**: registro inmutable de anulaciones, descuentos, cambios de tarifa, ediciones de mensualidades, cierres con descuadre y cambios de estado de suscripción.

---

## 5. Reglas del Motor de Tarifas (Hito 2)

El motor vivirá como módulo puro en TypeScript probado con Vitest y se ejecutará en servidor para el cobro definitivo:

1. **Mensualidad vigente:** si la placa tiene suscripción `ACTIVE` vigente → **$0** (igual registra entrada/salida).
2. **Minutos totales:** `Math.ceil((exitAt - entryAt) / 60_000)` usando hora del servidor (`America/Bogota`).
3. **Tiempo de gracia:** si `totalMinutes <= grace_minutes` → **$0**.
4. **Cálculo base:** `MINUTE`, `FRACTION`, `HOUR` o `FLAT`, soportando `first_hour_price_cop` opcional.
5. **Tarifa nocturna (opcional):** aplica valor nocturno configurado cuando corresponde.
6. **Tope diario (`daily_cap_cop`):** por cada bloque de 24h nunca supera la tarifa plena.
7. **Redondeo COP:** redondeo hacia arriba según `rounding_step_cop` (`0`, `50` o `100`).

---

## 6. Mapa de Pantallas del MVP

1. **Patio en Vivo:** ingreso rápido con auto-detección de placa, chips (`Llaves`, `Cascos`, `Nota`), lista de vehículos adentro y modal de cobro con devuelta, comprobante por WhatsApp e impresión 58mm.
2. **Mi Turno / Caja:** apertura con base, gastos menores y cierre ciego antifraude.
3. **Mensualidades:** semáforo (`Al día`, `Por vencer`, `Vencido`), renovación en 2 toques y recordatorio por WhatsApp.
4. **Panel del Dueño:** recaudo en vivo, patio actual, historial de turnos y bandeja de alertas antifraude.
5. **Configuración + Panel Super-Admin:** tarifas/capacidad/usuarios para el dueño y gestión de suscripciones SaaS para el administrador.

---

## 7. Reglas de Seguridad Multi-Tenant

- El `parking_id` **nunca** se confía al cliente; siempre se deriva de la sesión autenticada en servidor.
- `src/proxy.ts` (Next.js 16) protege `/app` y `/admin` redirigiendo según autenticación y rol; además cada Server Component y API route revalida sesión, `isActive` y estado del tenant en BD.
- Un `ATTENDANT` no puede eliminar registros, modificar horas de entrada ni consultar reportes históricos de otros días.
- Los montos finales siempre se calculan/validan en servidor.
- Si un parqueadero está en estado `SUSPENDED`, el acceso operativo se bloquea mostrando pantalla de renovación (`/suspended`) sin borrar sus datos.

---

## 8. Plan por Hitos

1. **Hito 1 — Base del proyecto:** Scaffold Next.js 16 + TS + Tailwind + Prisma + PostgreSQL + Auth multi-tenant + seed demo + dominio de placas.
2. **Hito 2 — Motor de tarifas:** Lógica pura en TS + tests Vitest + pantalla de configuración de tarifas.
3. **Hito 3 — Patio en Vivo:** Ingreso, lista en vivo, salida/cobro con devuelta, comprobante WhatsApp y tirilla 58mm.
4. **Hito 4 — Turnos/Caja y Mensualidades:** Apertura, gastos, cierre ciego y gestión de abonados.
5. **Hito 5 — Panel del Dueño, Super-Admin y PWA:** Dashboard antifraude, gestión de suscripciones SaaS y manifest PWA instalable.
