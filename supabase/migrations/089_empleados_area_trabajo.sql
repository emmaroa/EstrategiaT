BEGIN;
ALTER TABLE public.empleados ADD COLUMN IF NOT EXISTS area_trabajo text;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.empleados'::regclass AND conname='empleados_area_trabajo_valida') THEN
  ALTER TABLE public.empleados ADD CONSTRAINT empleados_area_trabajo_valida CHECK (
   area_trabajo IS NULL OR area_trabajo IN ('Administrativo','Recepción Vehicular','Coordinadores','Almacén','Llantera','Diésel','Gasolina','Motos','Lubricación','Unidades eléctricas')
  );
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
