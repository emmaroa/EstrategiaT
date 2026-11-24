BEGIN;
-- Extiende el permiso de 084. El trigger conserva la restricción de solo anexar.
CREATE OR REPLACE FUNCTION et_privado.puede_agregar_pedido_tecnico(r jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(et_privado.rbac_rol(et_privado.rbac_actor()->>'rol') IN ('tecnico','coordinador','coordinadorinfraestructura')
   AND et_privado.rbac_puede(et_privado.rbac_actor(),
     CASE WHEN et_privado.rbac_rol(et_privado.rbac_actor()->>'rol')='tecnico'
       THEN 'Peticiones' ELSE 'Peticiones de Coordinadores' END,'crear')
   AND et_privado.rbac_lectura('peticiones',r)
   AND NOT coalesce((r->>'rbac_cancelado')::boolean,false)
   AND r->>'estatus' IN ('Pendiente','Revisado por almacen')
   AND lower(coalesce(r->>'estado_autorizacion',''))<>'rechazada',false);
$$;
REVOKE ALL ON FUNCTION et_privado.puede_agregar_pedido_tecnico(jsonb) FROM PUBLIC;
NOTIFY pgrst,'reload schema';
COMMIT;
