BEGIN;
CREATE OR REPLACE FUNCTION et_privado.normalizar_area_taller(v text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT lower(btrim(translate(coalesce(v,''),'ÁÉÍÓÚÜáéíóúü','AEIOUUaeiouu')));
$$;
CREATE OR REPLACE FUNCTION et_privado.area_unidad_taller(r jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE texto text:=et_privado.normalizar_area_taller(concat_ws(' ',r->>'grupo',r->>'descripcion',r->>'unidad_patrulla',r->>'modelo'));
 combustible text:=et_privado.normalizar_area_taller(r->>'combustible');
BEGIN
 IF texto LIKE '%colector%' THEN RETURN 'Colectores'; END IF;
 IF texto LIKE '%barredora%' THEN RETURN 'Barredoras'; END IF;
 IF combustible IN ('electrico','hibrido') THEN RETURN 'Electricas'; END IF;
 IF texto ~ 'motocicleta|moto\M' THEN RETURN 'Motocicletas'; END IF;
 IF et_privado.normalizar_area_taller(r->>'grupo') LIKE '%maquinaria pesada%' THEN RETURN 'Maquinaria Pesada'; END IF;
 IF combustible='gasolina' THEN RETURN 'Gasolina'; END IF;
 IF combustible='diesel' THEN RETURN 'Diesel'; END IF;
 RETURN 'Sin área';
END $$;
CREATE OR REPLACE FUNCTION et_privado.area_taller_permitida(area text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u jsonb:=et_privado.rbac_actor(); areas jsonb; valor text;
BEGIN
 IF u IS NULL THEN RETURN false; END IF;
 IF et_privado.rbac_rol(u->>'rol') NOT IN ('coordinador','coordinadorinfraestructura') THEN RETURN true; END IF;
 areas:=u->'areas_permitidas';
 IF jsonb_typeof(areas)='string' THEN
  valor:=areas#>>'{}';
  BEGIN areas:=valor::jsonb; EXCEPTION WHEN invalid_text_representation THEN areas:=to_jsonb(string_to_array(valor,',')); END;
 END IF;
 IF jsonb_typeof(areas) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM jsonb_array_elements_text(areas) a WHERE et_privado.normalizar_area_taller(a)=et_privado.normalizar_area_taller(area) AND et_privado.normalizar_area_taller(a)<>'');
END $$;
CREATE OR REPLACE FUNCTION et_privado.fila_taller_area_permitida(t text,r jsonb) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE u jsonb:=et_privado.rbac_actor(); unidad jsonb; cantidad integer; area text; clave text;
BEGIN
 IF u IS NULL THEN RETURN false; END IF;
 IF et_privado.rbac_rol(u->>'rol') NOT IN ('coordinador','coordinadorinfraestructura') THEN RETURN true; END IF;
 IF t='ingresos_taller' THEN
  SELECT to_jsonb(p) INTO unidad FROM public.parque_vehicular p WHERE p.id::text=r->>'vehiculo_id';
  RETURN unidad IS NOT NULL AND et_privado.area_taller_permitida(et_privado.area_unidad_taller(unidad));
 END IF;
 clave:=regexp_replace(et_privado.normalizar_area_taller(r->>'numero_economico'),'[^a-z0-9]','','g');
 SELECT count(*),jsonb_agg(to_jsonb(p))->0 INTO cantidad,unidad FROM public.parque_vehicular p
 WHERE clave<>'' AND clave IN (
  regexp_replace(et_privado.normalizar_area_taller(p.numero_economico),'[^a-z0-9]','','g'),
  regexp_replace(et_privado.normalizar_area_taller(p.numero_inventario),'[^a-z0-9]','','g'),
  regexp_replace(et_privado.normalizar_area_taller(p.unidad_patrulla),'[^a-z0-9]','','g'));
 IF cantidad=1 THEN area:=et_privado.area_unidad_taller(unidad);
 ELSIF et_privado.normalizar_area_taller(r->>'unidad_descripcion') LIKE '%colector%' THEN area:='Colectores';
 ELSIF et_privado.normalizar_area_taller(r->>'unidad_descripcion') LIKE '%barredora%' THEN area:='Barredoras';
 ELSE area:=r->>'area'; END IF;
 RETURN et_privado.area_taller_permitida(area);
END $$;
REVOKE ALL ON FUNCTION et_privado.normalizar_area_taller(text),et_privado.area_unidad_taller(jsonb),et_privado.area_taller_permitida(text),et_privado.fila_taller_area_permitida(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION et_privado.area_taller_permitida(text),et_privado.fila_taller_area_permitida(text,jsonb) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION et_privado.normalizar_area_taller(text),et_privado.area_unidad_taller(jsonb) TO anon,authenticated;
DO $$ DECLARE t text; definicion text; BEGIN
 FOREACH t IN ARRAY ARRAY['ingresos_taller','ingresos_taller_pendientes'] LOOP
  EXECUTE format('DROP POLICY IF EXISTS taller_areas_asignadas ON public.%I',t);
  EXECUTE format('CREATE POLICY taller_areas_asignadas ON public.%I AS RESTRICTIVE FOR ALL TO anon,authenticated USING (et_privado.fila_taller_area_permitida(%L,to_jsonb(%I))) WITH CHECK (et_privado.fila_taller_area_permitida(%L,to_jsonb(%I)))',t,t,t,t,t);
 END LOOP;
 -- Los reportes derivados también deben excluir las unidades de otras áreas.
 IF to_regclass('public.reporte_control_area_unidades') IS NOT NULL THEN
  definicion:=pg_get_viewdef('public.reporte_control_area_unidades'::regclass,true);
  IF position('area_taller_permitida' IN definicion)=0 THEN
   definicion:=regexp_replace(definicion,'CASE.*?END AS area','et_privado.area_unidad_taller(to_jsonb(p)) AS area','s');
   EXECUTE 'CREATE OR REPLACE VIEW public.reporte_control_area_unidades WITH (security_invoker=true) AS SELECT * FROM ('||rtrim(btrim(definicion),';')||') areas WHERE et_privado.area_taller_permitida(area)';
  END IF;
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
