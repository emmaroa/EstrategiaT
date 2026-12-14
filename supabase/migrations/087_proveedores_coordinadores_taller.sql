BEGIN;
-- El catálogo es compartido; las áreas restringen los ingresos, no proveedores.
DO $$ DECLARE definicion text; ancla text; BEGIN
 definicion:=pg_get_functiondef('et_privado.rbac_lectura(text,jsonb)'::regprocedure);
 IF position('proveedores_coordinadores_taller' IN definicion)=0 THEN
  ancla:='IF t=''usuarios'' THEN';
  IF position(ancla IN definicion)=0 THEN RAISE EXCEPTION 'No se encontró la regla de lectura RBAC'; END IF;
  definicion:=replace(definicion,ancla,$regla$
   -- proveedores_coordinadores_taller
   IF t='proveedores' AND et_privado.rbac_rol(u->>'rol') IN ('coordinador','coordinadorinfraestructura')
     AND et_privado.rbac_puede(u,'Control de Taller','ver') THEN RETURN true; END IF;
   IF t='usuarios' THEN$regla$);
  EXECUTE definicion;
 END IF;
 definicion:=pg_get_functiondef('et_privado.lectura_con_contexto(text,jsonb,jsonb)'::regprocedure);
 IF position('proveedores_coordinadores_taller' IN definicion)=0 THEN
  ancla:='IF t=''usuarios'' THEN';
  IF position(ancla IN definicion)=0 THEN RAISE EXCEPTION 'No se encontró la regla de lectura con contexto'; END IF;
  definicion:=replace(definicion,ancla,$regla$
   -- proveedores_coordinadores_taller
   IF t='proveedores' AND rol IN ('coordinador','coordinadorinfraestructura')
     AND (c->'modulos') ? 'Control de Taller' THEN RETURN true; END IF;
   IF t='usuarios' THEN$regla$);
  EXECUTE definicion;
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
