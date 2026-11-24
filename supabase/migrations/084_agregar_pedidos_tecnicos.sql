BEGIN;
-- Permiso limitado a añadir contenido, sin conceder edición de peticiones ajenas.
CREATE OR REPLACE FUNCTION et_privado.puede_agregar_pedido_tecnico(r jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(et_privado.rbac_rol(et_privado.rbac_actor()->>'rol')='tecnico'
   AND et_privado.rbac_puede(et_privado.rbac_actor(),'Peticiones','crear')
   AND et_privado.rbac_lectura('peticiones',r)
   AND NOT coalesce((r->>'rbac_cancelado')::boolean,false)
   AND r->>'estatus' IN ('Pendiente','Revisado por almacen')
   AND lower(coalesce(r->>'estado_autorizacion',''))<>'rechazada',false);
$$;
REVOKE ALL ON FUNCTION et_privado.puede_agregar_pedido_tecnico(jsonb) FROM PUBLIC;

DO $$ DECLARE definicion text; ancla text; BEGIN
 definicion:=pg_get_functiondef('et_privado.rbac_escritura()'::regprocedure);
 IF position('agregar_pedidos_tecnicos' IN definicion)=0 THEN
  ancla:='IF TG_TABLE_NAME=''importaciones_siif'' THEN accion:=''importar''; END IF;';
  IF position(ancla IN definicion)=0 THEN RAISE EXCEPTION 'No se encontró la validación de escritura RBAC'; END IF;
  definicion:=replace(definicion,ancla,ancla || $regla$
   -- agregar_pedidos_tecnicos: conservar todo excepto texto añadido y updated_at.
   IF TG_TABLE_NAME='peticiones' AND TG_OP='UPDATE'
      AND et_privado.puede_agregar_pedido_tecnico(anterior)
      AND (anterior-ARRAY['peticion','observaciones','updated_at'])=(nuevo-ARRAY['peticion','observaciones','updated_at'])
      AND left(coalesce(nuevo->>'peticion',''),length(coalesce(anterior->>'peticion','')))=coalesce(anterior->>'peticion','')
      AND length(btrim(substring(nuevo->>'peticion' FROM length(coalesce(anterior->>'peticion',''))+1), E' \n\r\t'))>0
      AND (coalesce(anterior->>'peticion','')='' OR substring(nuevo->>'peticion' FROM length(anterior->>'peticion')+1 FOR 1)=E'\n')
      AND (anterior->'observaciones' IS NOT DISTINCT FROM nuevo->'observaciones'
        OR (left(coalesce(nuevo->>'observaciones',''),length(coalesce(anterior->>'observaciones','')))=coalesce(anterior->>'observaciones','')
          AND length(coalesce(nuevo->>'observaciones',''))>length(coalesce(anterior->>'observaciones',''))
          AND (coalesce(anterior->>'observaciones','')='' OR substring(nuevo->>'observaciones' FROM length(anterior->>'observaciones')+1 FOR 1)=E'\n')))
   THEN RETURN NEW; END IF;
  $regla$);
  EXECUTE definicion;
 END IF;
 definicion:=pg_get_functiondef('et_privado.seguridad_fila(text,jsonb,text)'::regprocedure);
 IF position('agregar_pedidos_tecnicos' IN definicion)=0 THEN
  ancla:='IF EXISTS(SELECT 1 FROM et_privado.rbac_tablas WHERE tabla=t) THEN';
  IF position(ancla IN definicion)=0 THEN RAISE EXCEPTION 'No se encontró la política central RLS'; END IF;
  definicion:=replace(definicion,ancla,$regla$
  -- agregar_pedidos_tecnicos: el trigger exige que únicamente se añada contenido.
  IF t='peticiones' AND a='editar' AND et_privado.puede_agregar_pedido_tecnico(r) THEN RETURN true; END IF;
  IF EXISTS(SELECT 1 FROM et_privado.rbac_tablas WHERE tabla=t) THEN$regla$);
  EXECUTE definicion;
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
