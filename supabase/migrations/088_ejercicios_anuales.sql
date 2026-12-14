BEGIN;
-- Serializar toda la instalación antes de tocar pg_proc o cualquier tabla.
-- CREATE OR REPLACE por sí solo no evita carreras entre dos SQL Editors.
SELECT pg_catalog.pg_advisory_xact_lock(202601,88);
CREATE OR REPLACE FUNCTION et_privado.ejercicio_activo() RETURNS integer
LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $$
DECLARE valor text:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'x-et-ejercicio';
 actual integer:=extract(year from now() AT TIME ZONE 'America/Hermosillo')::integer;
BEGIN
 IF valor IS NULL THEN RETURN actual; END IF;
 IF valor !~ '^[0-9]{4}$' OR valor::integer NOT BETWEEN 2000 AND actual+1 THEN
  RAISE EXCEPTION 'Ejercicio inválido' USING ERRCODE='22023';
 END IF;
 RETURN valor::integer;
END $$;
CREATE OR REPLACE FUNCTION et_privado.fila_del_ejercicio(r jsonb) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT NOT (coalesce(r,'{}'::jsonb) ? 'ejercicio_anual') OR (r->>'ejercicio_anual')::integer=et_privado.ejercicio_activo();
$$;
CREATE TABLE IF NOT EXISTS et_privado.tablas_ejercicio(tabla text PRIMARY KEY,fecha text,hereda boolean NOT NULL DEFAULT false);
INSERT INTO et_privado.tablas_ejercicio(tabla,fecha,hereda) VALUES
 ('peticiones','fecha',false),('cotizaciones_almacen','fecha_cotizacion',false),
 ('requis_siif','fecha',false),('oc_siif','fecha',false),('sp_siif','fecha',false),
 ('requisiciones','fecha',false),('requisiciones_siif','fecha_req',false),('importaciones_siif','created_at',false),
 ('acuerdos','fecha',false),('eventos_calendario','fecha_inicio',false),
 ('ingresos_taller','fecha_ingreso',false),('ingresos_taller_pendientes','fecha_ingreso',false),
 ('ordenes_trabajo','fecha_solicitud',false),('inventario_movimientos','created_at',false),
 ('vales','fecha',false),('tramites_administrativos','fecha_inicio',false),
 ('periodos_tiempo_extra','fecha_inicio',false),('cotizaciones_xml','fecha',false),
 ('solicitudes_compra','created_at',false),('cotizaciones','created_at',false),('ordenes_compra','created_at',false),
 ('notificaciones','created_at',false),('auditoria','created_at',false),
 ('solicitudes_cancelacion','created_at',false),
 ('historial_kilometraje','fecha',false),('historial_combustible','fecha',false),('historial_llantas','fecha_instalacion',false),
 ('mantenimiento_programado','fecha_programada',false),
 ('acuerdos_historial','created_at',true),('tiempo_extra_empleados','created_at',true),('tiempo_extra_detalles','fecha',true),
 ('flujo_tramites_siif','desde',true),('flujo_tramites_siif_historial','fecha',true),
 ('cotizaciones_xml_conceptos','created_at',true),('cotizaciones_xml_origen','created_at',true),
 ('orden_trabajo_historial','created_at',true),('orden_trabajo_labor','created_at',true)
 ON CONFLICT(tabla) DO NOTHING;
REVOKE ALL ON et_privado.tablas_ejercicio FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION et_privado.ejercicio_historico(r jsonb,campo text) RETURNS integer
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE valor text;
BEGIN
 FOREACH valor IN ARRAY ARRAY[r->>'periodo_anio',r->>'anio',r->>campo,r->>'fecha',r->>'fecha_inicio',r->>'created_at',r->>'creado_en'] LOOP
  IF valor ~ '^(19|20)[0-9]{2}($|-)' THEN RETURN left(valor,4)::integer; END IF;
 END LOOP;
 -- Los registros heredados sin fecha pertenecen al ejercicio inicial, nunca al año de instalación.
 RETURN 2026;
END $$;

-- Añadir y clasificar sin ejecutar efectos operativos ni alterar las fechas originales.
-- Los CHECK NOT VALID pueden coexistir con datos históricos incompatibles, pero
-- también se evalúan al actualizar únicamente el ejercicio. Suspender solo esos
-- CHECK dentro de esta transacción, con bloqueo exclusivo, y restaurarlos iguales.
CREATE TEMP TABLE ejercicio_checks_heredados(tabla text,nombre text,definicion text) ON COMMIT DROP;
DO $$ DECLARE t record; c record; BEGIN
 FOR t IN SELECT tabla FROM et_privado.tablas_ejercicio ORDER BY tabla LOOP
  IF to_regclass('public.'||t.tabla) IS NULL THEN CONTINUE; END IF;
  EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE',t.tabla);
  FOR c IN SELECT conname,pg_get_constraintdef(oid) definicion FROM pg_constraint
   WHERE conrelid=to_regclass('public.'||t.tabla) AND contype='c' AND NOT convalidated AND conislocal LOOP
   INSERT INTO ejercicio_checks_heredados VALUES(t.tabla,c.conname,c.definicion);
   EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I',t.tabla,c.conname);
  END LOOP;
 END LOOP;
END $$;
DO $$ DECLARE t record; disparador record; anteriores jsonb; d jsonb; BEGIN
 FOR t IN SELECT * FROM et_privado.tablas_ejercicio ORDER BY hereda,tabla LOOP
  IF to_regclass('public.'||t.tabla) IS NULL THEN CONTINUE; END IF;
  EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS ejercicio_anual integer',t.tabla);
  SELECT coalesce(jsonb_agg(jsonb_build_object('nombre',tgname,'estado',tgenabled)),'[]'::jsonb) INTO anteriores
   FROM pg_trigger WHERE tgrelid=to_regclass('public.'||t.tabla) AND NOT tgisinternal;
  FOR d IN SELECT * FROM jsonb_array_elements(anteriores) LOOP
   EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER %I',t.tabla,d->>'nombre');
  END LOOP;
  EXECUTE format('UPDATE public.%I r SET ejercicio_anual=et_privado.ejercicio_historico(to_jsonb(r),%L) WHERE ejercicio_anual IS NULL',t.tabla,t.fecha);
  FOR d IN SELECT * FROM jsonb_array_elements(anteriores) LOOP
   EXECUTE format('ALTER TABLE public.%I %s TRIGGER %I',t.tabla,CASE d->>'estado' WHEN 'D' THEN 'DISABLE' WHEN 'A' THEN 'ENABLE ALWAYS' WHEN 'R' THEN 'ENABLE REPLICA' ELSE 'ENABLE' END,d->>'nombre');
  END LOOP;
 END LOOP;
END $$;

-- Los detalles e historiales se consultan con el año del documento padre.
DO $$ DECLARE f record; anteriores jsonb; d jsonb; BEGIN
 FOR f IN SELECT child.relname tabla,ca.attname campo,parent.relname padre,pa.attname clave
 FROM pg_constraint k JOIN pg_class child ON child.oid=k.conrelid JOIN pg_class parent ON parent.oid=k.confrelid
 JOIN pg_attribute ca ON ca.attrelid=child.oid AND ca.attnum=k.conkey[1]
 JOIN pg_attribute pa ON pa.attrelid=parent.oid AND pa.attnum=k.confkey[1]
 JOIN et_privado.tablas_ejercicio tc ON tc.tabla=child.relname AND tc.hereda
 JOIN et_privado.tablas_ejercicio tp ON tp.tabla=parent.relname AND NOT tp.hereda
 WHERE k.contype='f' AND cardinality(k.conkey)=1 LOOP
  -- Se omite la reclasificación en una segunda ejecución de la migración.
  IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.'||f.tabla) AND tgname='a_ejercicio_guardar') THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('nombre',tgname,'estado',tgenabled)),'[]'::jsonb) INTO anteriores
    FROM pg_trigger WHERE tgrelid=to_regclass('public.'||f.tabla) AND NOT tgisinternal;
   FOR d IN SELECT * FROM jsonb_array_elements(anteriores) LOOP
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER %I',f.tabla,d->>'nombre');
   END LOOP;
   EXECUTE format('UPDATE public.%I c SET ejercicio_anual=p.ejercicio_anual FROM public.%I p WHERE c.%I=p.%I',f.tabla,f.padre,f.campo,f.clave);
   FOR d IN SELECT * FROM jsonb_array_elements(anteriores) LOOP
    EXECUTE format('ALTER TABLE public.%I %s TRIGGER %I',f.tabla,CASE d->>'estado' WHEN 'D' THEN 'DISABLE' WHEN 'A' THEN 'ENABLE ALWAYS' WHEN 'R' THEN 'ENABLE REPLICA' ELSE 'ENABLE' END,d->>'nombre');
   END LOOP;
  END IF;
 END LOOP;
END $$;

-- No validar los datos antiguos ni ampliar los estados admitidos. Tras el
-- backfill, cualquier alta o modificación vuelve a pasar por el CHECK original.
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT * FROM ejercicio_checks_heredados LOOP
  EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I %s',c.tabla,c.nombre,c.definicion);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION et_privado.guardar_ejercicio() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE elegido integer:=et_privado.ejercicio_activo(); r jsonb; f record; padre integer;
BEGIN
 IF TG_OP<>'INSERT' AND OLD.ejercicio_anual<>elegido THEN RAISE EXCEPTION 'Selecciona el ejercicio % para modificar este registro',OLD.ejercicio_anual USING ERRCODE='42501'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF TG_OP='UPDATE' AND NEW.ejercicio_anual IS DISTINCT FROM OLD.ejercicio_anual THEN RAISE EXCEPTION 'No se puede trasladar un registro a otro ejercicio' USING ERRCODE='42501'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.ejercicio_anual IS NOT NULL AND NEW.ejercicio_anual<>elegido THEN RAISE EXCEPTION 'El registro no pertenece al ejercicio seleccionado' USING ERRCODE='42501'; END IF;
  NEW.ejercicio_anual:=elegido;
  IF TG_TABLE_NAME IN ('requis_siif','oc_siif','sp_siif') AND left(to_jsonb(NEW)->>'fecha',4)::integer<>elegido THEN
   RAISE EXCEPTION 'La fecha SIIF no corresponde al ejercicio seleccionado. Cambia de ejercicio antes de importar.' USING ERRCODE='22023';
  END IF;
 END IF;
 r:=to_jsonb(NEW);
 FOR f IN SELECT parent.relname tabla,ca.attname campo,pa.attname clave FROM pg_constraint k
 JOIN pg_class parent ON parent.oid=k.confrelid
 JOIN pg_attribute ca ON ca.attrelid=k.conrelid AND ca.attnum=k.conkey[1]
 JOIN pg_attribute pa ON pa.attrelid=k.confrelid AND pa.attnum=k.confkey[1]
 JOIN et_privado.tablas_ejercicio t ON t.tabla=parent.relname
 WHERE k.conrelid=TG_RELID AND k.contype='f' AND cardinality(k.conkey)=1 LOOP
  IF r->>f.campo IS NULL THEN CONTINUE; END IF;
  EXECUTE format('SELECT ejercicio_anual FROM public.%I WHERE %I::text=$1',f.tabla,f.clave) INTO padre USING r->>f.campo;
  IF padre IS NOT NULL AND padre<>elegido THEN RAISE EXCEPTION 'No se pueden vincular registros de ejercicios diferentes' USING ERRCODE='42501'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION et_privado.guardar_ejercicio() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION et_privado.ejercicio_activo(),et_privado.fila_del_ejercicio(jsonb),et_privado.ejercicio_historico(jsonb,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION et_privado.ejercicio_activo(),et_privado.fila_del_ejercicio(jsonb) TO anon,authenticated;
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT * FROM et_privado.tablas_ejercicio LOOP
  IF to_regclass('public.'||t.tabla) IS NULL THEN CONTINUE; END IF;
  EXECUTE format('ALTER TABLE public.%I ALTER COLUMN ejercicio_anual SET NOT NULL',t.tabla);
  EXECUTE format('ALTER TABLE public.%I ALTER COLUMN ejercicio_anual SET DEFAULT et_privado.ejercicio_activo()',t.tabla);
  EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I(ejercicio_anual)',t.tabla||'_ejercicio_idx',t.tabla);
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t.tabla);
  EXECUTE format('DROP POLICY IF EXISTS ejercicio_seleccionado ON public.%I',t.tabla);
  EXECUTE format('CREATE POLICY ejercicio_seleccionado ON public.%I AS RESTRICTIVE FOR ALL TO anon,authenticated USING (ejercicio_anual=(SELECT et_privado.ejercicio_activo())) WITH CHECK (ejercicio_anual=(SELECT et_privado.ejercicio_activo()))',t.tabla);
  EXECUTE format('DROP TRIGGER IF EXISTS a_ejercicio_guardar ON public.%I',t.tabla);
  EXECUTE format('CREATE TRIGGER a_ejercicio_guardar BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION et_privado.guardar_ejercicio()',t.tabla);
 END LOOP;
 IF to_regclass('public.ingresos_taller') IS NOT NULL THEN
  DROP INDEX IF EXISTS public.idx_ingresos_taller_unidad_abierta;
  CREATE UNIQUE INDEX idx_ingresos_taller_unidad_abierta ON public.ingresos_taller(vehiculo_id,ejercicio_anual) WHERE estatus<>'Terminado';
 END IF;
END $$;
-- Las validaciones usadas desde funciones SECURITY DEFINER también respetan el ejercicio.
DO $$ DECLARE firma text; definicion text; BEGIN
 FOREACH firma IN ARRAY ARRAY['et_privado.rbac_puede(jsonb,text,text,jsonb)','et_privado.rbac_lectura(text,jsonb)','et_privado.lectura_con_contexto(text,jsonb,jsonb)'] LOOP
  IF to_regprocedure(firma) IS NULL THEN CONTINUE; END IF;
  definicion:=pg_get_functiondef(to_regprocedure(firma));
  IF position('barrera_ejercicio_anual' IN definicion)=0 THEN
   definicion:=regexp_replace(definicion,'\mBEGIN\M',$regla$BEGIN
    -- barrera_ejercicio_anual
    IF NOT et_privado.fila_del_ejercicio(r) THEN RETURN false; END IF;
   $regla$);
   EXECUTE definicion;
  END IF;
 END LOOP;
END $$;
-- Consultas RPC que leen como propietario de la tabla.
DO $$ DECLARE f record; definicion text; BEGIN
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
 AND p.proname IN ('consultar_flujo_siif','historial_flujo_siif','listar_cotizaciones_xml','historial_vale') LOOP
  definicion:=pg_get_functiondef(f.oid);
  IF position('ejercicio_anual' IN definicion)>0 THEN CONTINUE; END IF;
  definicion:=replace(definicion,'WHERE requisicion_id=','WHERE ejercicio_anual=et_privado.ejercicio_activo() AND requisicion_id=');
  definicion:=replace(definicion,'o.cotizacion_id=c.id ORDER BY','o.cotizacion_id=c.id WHERE c.ejercicio_anual=et_privado.ejercicio_activo() ORDER BY');
  definicion:=replace(definicion,'WHERE a.entidad_tipo=','WHERE a.ejercicio_anual=et_privado.ejercicio_activo() AND a.entidad_tipo=');
  EXECUTE definicion;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.estado_ejercicio_anual() RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$ SELECT et_privado.ejercicio_activo(); $$;
REVOKE ALL ON FUNCTION public.estado_ejercicio_anual() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.estado_ejercicio_anual() TO anon,authenticated;
-- Los folios generados usan el ejercicio elegido, conservando sus consecutivos y unicidad.
DO $$ DECLARE f record; definicion text; BEGIN
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('generar_folio','generar_folio_cotizacion_almacen','guardar_cotizacion_xml') LOOP
  definicion:=pg_get_functiondef(f.oid);
  definicion:=regexp_replace(definicion,'EXTRACT\(YEAR FROM CURRENT_DATE\)','et_privado.ejercicio_activo()','gi');
  definicion:=replace(definicion,'extract(year FROM now() AT TIME ZONE ''America/Hermosillo'')','et_privado.ejercicio_activo()');
  EXECUTE definicion;
 END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
