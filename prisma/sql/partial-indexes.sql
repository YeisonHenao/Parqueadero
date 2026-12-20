-- Garantiza que una misma placa no pueda registrarse dos veces adentro
-- al mismo tiempo en el mismo parqueadero.
CREATE UNIQUE INDEX IF NOT EXISTS parking_sessions_active_plate_unique
ON parking_sessions (parking_id, plate)
WHERE status = 'ACTIVE' AND plate IS NOT NULL;
