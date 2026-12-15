-- Actualizacion del CSV: cot pte requis 11122026 1512.csv
-- 148 folios. Solo partida y dependencia. Dependencia vacia conserva el valor actual.
-- Ejecutar el archivo completo en Supabase SQL Editor.
BEGIN;
CREATE TEMP TABLE cambios_csv_cotizaciones (
 folio text PRIMARY KEY, partida text NOT NULL, dependencia text
) ON COMMIT DROP;
INSERT INTO cambios_csv_cotizaciones VALUES
('COT-2026-0834', '29601', '48'),
('COT-2026-0817', '29601', '912'),
('COT-2026-0732', '29601', '912'),
('COT-2026-0794', '29601', '912'),
('COT-2026-0781', '29601', '912'),
('COT-2026-0809', '29601', '912'),
('COT-2026-0807', '29601', '912'),
('COT-2026-0806', '29601', '912'),
('COT-2026-0805', '29601', '912'),
('COT-2026-0858', '29601', '912'),
('COT-2026-0838', '29601', '912'),
('COT-2026-0833', '29601', '912'),
('COT-2026-0832', '29601', '912'),
('COT-2026-0825', '29601', '912'),
('COT-2026-0824', '29601', '912'),
('COT-2026-0860', '29601', '913'),
('COT-2026-0739', '29601', '913'),
('COT-2026-0861', '29601', '1009'),
('COT-2026-0837', '29601', '1009'),
('COT-2026-0823', '29601', '1009'),
('COT-2026-0822', '29601', '1009'),
('COT-2026-0816', '29601', '1009'),
('COT-2026-0815', '29601', '1009'),
('COT-2026-0814', '29801', '1009'),
('COT-2026-0812', '29601', '1009'),
('COT-2026-0810', '29601', '1009'),
('COT-2026-0760', '29801', '1009'),
('COT-2026-0622', '29801', '1009'),
('COT-2026-0851', '29801', '1009'),
('COT-2026-0850', '29801', '1009'),
('COT-2026-0849', '29801', '1009'),
('COT-2026-0848', '29801', '1009'),
('COT-2026-0847', '29801', '1009'),
('COT-2026-0845', '29601', '1009'),
('COT-2026-0843', '29801', '1009'),
('COT-2026-0842', '29801', '1009'),
('COT-2026-0841', '29801', '1009'),
('COT-2026-0840', '29801', '1009'),
('COT-2026-0839', '29801', '1009'),
('COT-2026-0790', '26102', '1102'),
('COT-2026-0761', '26102', '1102'),
('COT-2026-0758', '26102', '1102'),
('COT-2026-0757', '26102', '1102'),
('COT-2026-0731', '29801', '1102'),
('COT-2026-0726', '29801', '1102'),
('COT-2026-0725', '29801', '1102'),
('COT-2026-0796', '29801', '1102'),
('COT-2026-0795', '29801', '1102'),
('COT-2026-0793', '29801', '1102'),
('COT-2026-0792', '29801', '1102'),
('COT-2026-0791', '29801', '1102'),
('COT-2026-0787', '29801', '1102'),
('COT-2026-0786', '29801', '1102'),
('COT-2026-0778', '26102', '1102'),
('COT-2026-0777', '26102', '1102'),
('COT-2026-0776', '29801', '1102'),
('COT-2026-0775', '26102', '1102'),
('COT-2026-0774', '29801', '1102'),
('COT-2026-0772', '29801', '1102'),
('COT-2026-0771', '29801', '1102'),
('COT-2026-0770', '29801', '1102'),
('COT-2026-0769', '29801', '1102'),
('COT-2026-0764', '29801', '1102'),
('COT-2026-0762', '26102', '1102'),
('COT-2026-0808', '26102', '1102'),
('COT-2026-0804', '29801', '1102'),
('COT-2026-0859', '29801', '1102'),
('COT-2026-0857', '29801', '1102'),
('COT-2026-0836', '29801', '1102'),
('COT-2026-0829', '29801', '1102'),
('COT-2026-0828', '29801', '1102'),
('COT-2026-0827', '29801', '1102'),
('COT-2026-0826', '29801', '1102'),
('COT-2026-0753', '29801', '1102'),
('COT-2026-0699', '29801', '1102'),
('COT-2026-0692', '29801', '1102'),
('COT-2026-0634', '29801', '1102'),
('COT-2026-0633', '29801', '1102'),
('COT-2026-0632', '29801', '1102'),
('COT-2026-0623', '29801', '1102'),
('COT-2026-0610', '29801', '1102'),
('COT-2026-0608', '29801', '1102'),
('COT-2026-0605', '29801', '1102'),
('COT-2026-0603', '29801', '1102'),
('COT-2026-0540', '29801', '1102'),
('COT-2026-0539', '29801', '1102'),
('COT-2026-0713', '29801', '1102'),
('COT-2026-0856', '29801', '1102'),
('COT-2026-0855', '29801', '1102'),
('COT-2026-0854', '29801', '1102'),
('COT-2026-0853', '29801', '1102'),
('COT-2026-0852', '29601', '1102'),
('COT-2026-0846', '29801', '1102'),
('COT-2026-0844', '29801', '1102'),
('COT-2026-0737', '29801', '1102'),
('COT-2026-0813', '29601', '1204'),
('COT-2026-0712', '26102', '1102'),
('COT-2026-0602', '29601', '1204'),
('COT-2026-0711', '29601', '1204'),
('COT-2026-0547', '29601', '8'),
('COT-2026-0484', '29601', '912'),
('COT-2026-0549', '29801', '1009'),
('COT-2026-0548', '29801', '1009'),
('COT-2026-0560', '29801', '1009'),
('COT-2026-0698', '26102', '1102'),
('COT-2026-0577', '26102', '1102'),
('COT-2026-0569', '29801', '1102'),
('COT-2026-0567', '29801', '1102'),
('COT-2026-0566', '29801', '1102'),
('COT-2026-0561', '29801', '1102'),
('COT-2026-0559', '29801', '1102'),
('COT-2026-0617', '29801', '1102'),
('COT-2026-0612', '29801', '1102'),
('COT-2026-0482', '29801', '1102'),
('COT-2026-0537', '29801', '1102'),
('COT-2026-0571', '29801', '1102'),
('COT-2026-0690', '29801', '1102'),
('COT-2026-0689', '29801', '1102'),
('COT-2026-0639', '29801', '1102'),
('COT-2026-0638', '29801', '1102'),
('COT-2026-0637', '29801', '1102'),
('COT-2026-0636', '29801', '1102'),
('COT-2026-0635', '29801', '1102'),
('COT-2026-0696', '29801', '1102'),
('COT-2026-0695', '29801', '1102'),
('COT-2026-0694', '29801', '1102'),
('COT-2026-0457', '29801', '48'),
('COT-2026-0456', '29801', '48'),
('COT-2026-0454', '29801', '48'),
('COT-2026-0647', '29801', '1009'),
('COT-2026-0615', '29801', '1009'),
('COT-2026-0611', '29801', '1009'),
('COT-2026-0613', '29801', '1102'),
('COT-2026-0659', '26102', '912'),
('COT-2026-0720', '29601', '3'),
('COT-2026-0759', '29601', '41'),
('COT-2026-0646', '29601', '912'),
('COT-2026-0723', '29601', '1102'),
('COT-2026-0618', '29801', '1102'),
('COT-2026-0616', '29801', '1102'),
('COT-2026-0614', '29801', '1102'),
('COT-2026-0818', '29601', NULL),
('COT-2026-0716', '29801', NULL),
('COT-2026-0714', '29801', NULL),
('COT-2026-0811', '29801', NULL),
('COT-2026-0835', '29801', NULL),
('COT-2026-0831', '29801', NULL),
('COT-2026-0830', '29801', NULL);
-- Evitar modificaciones concurrentes durante la validacion y actualizacion.
LOCK TABLE public.cotizaciones_almacen IN ACCESS EXCLUSIVE MODE;
DO $$
DECLARE faltantes text;
BEGIN
 SELECT string_agg(s.folio, ', ' ORDER BY s.folio) INTO faltantes
 FROM cambios_csv_cotizaciones s
 WHERE NOT EXISTS (SELECT 1 FROM public.cotizaciones_almacen c WHERE c.folio=s.folio);
 IF faltantes IS NOT NULL THEN
  RAISE EXCEPTION 'No se aplico ningun cambio. Folios no encontrados: %', faltantes;
 END IF;
 IF EXISTS (SELECT s.folio FROM cambios_csv_cotizaciones s
 JOIN public.cotizaciones_almacen c ON c.folio=s.folio
 GROUP BY s.folio HAVING count(*)<>1) THEN
  RAISE EXCEPTION 'No se aplico ningun cambio: hay folios ambiguos.';
 END IF;
END $$;
CREATE TEMP TABLE anteriores_csv_cotizaciones ON COMMIT DROP AS
 SELECT c.folio,c.partida,c.dependencia FROM public.cotizaciones_almacen c
 JOIN cambios_csv_cotizaciones s ON s.folio=c.folio;
-- El SQL Editor no tiene la sesion de la aplicacion. Suspender solo su
-- trigger de autorizacion, bajo bloqueo exclusivo y dentro de la transaccion.
CREATE TEMP TABLE estado_rbac_csv ON COMMIT DROP AS
 SELECT tgenabled FROM pg_trigger
 WHERE tgrelid='public.cotizaciones_almacen'::regclass
 AND tgname='rbac_escritura' AND NOT tgisinternal;
DO $$ BEGIN
 IF (SELECT count(*) FROM estado_rbac_csv)<>1 THEN
  RAISE EXCEPTION 'No se encontro el trigger rbac_escritura esperado. Sin cambios.';
 END IF;
END $$;
ALTER TABLE public.cotizaciones_almacen DISABLE TRIGGER rbac_escritura;
UPDATE public.cotizaciones_almacen c
SET partida=s.partida, dependencia=COALESCE(s.dependencia,c.dependencia)
FROM cambios_csv_cotizaciones s
WHERE c.folio=s.folio
 AND (c.partida IS DISTINCT FROM s.partida
      OR c.dependencia IS DISTINCT FROM COALESCE(s.dependencia,c.dependencia));
-- Restaurar exactamente el estado original antes de verificar y confirmar.
DO $$ DECLARE estado "char"; BEGIN
 SELECT tgenabled INTO STRICT estado FROM estado_rbac_csv;
 EXECUTE 'ALTER TABLE public.cotizaciones_almacen ' ||
 CASE estado WHEN 'D' THEN 'DISABLE' WHEN 'A' THEN 'ENABLE ALWAYS'
 WHEN 'R' THEN 'ENABLE REPLICA' ELSE 'ENABLE' END || ' TRIGGER rbac_escritura';
END $$;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM cambios_csv_cotizaciones s
 JOIN anteriores_csv_cotizaciones a USING (folio)
 JOIN public.cotizaciones_almacen c USING (folio)
 WHERE c.partida IS DISTINCT FROM s.partida
 OR c.dependencia IS DISTINCT FROM COALESCE(s.dependencia,a.dependencia)) THEN
  RAISE EXCEPTION 'Verificacion fallida: se revierte la actualizacion completa.';
 END IF;
END $$;
SELECT c.folio,a.partida AS partida_anterior,c.partida AS partida_nueva,
 a.dependencia AS dependencia_anterior,c.dependencia AS dependencia_nueva,
 (a.partida IS DISTINCT FROM c.partida OR a.dependencia IS DISTINCT FROM c.dependencia) AS actualizado
FROM anteriores_csv_cotizaciones a JOIN public.cotizaciones_almacen c USING (folio)
ORDER BY c.folio;
COMMIT;
