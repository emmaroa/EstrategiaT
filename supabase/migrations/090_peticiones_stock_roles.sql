BEGIN;
CREATE OR REPLACE FUNCTION et_privado.validar_peticion_stock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE unidad_normal text; rol text;
BEGIN
 IF statement_timestamp() < timestamptz '2026-12-16 00:00:00-07' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.unidad IS NOT DISTINCT FROM OLD.unidad THEN RETURN NEW; END IF;
 END IF;
 unidad_normal:=regexp_replace(lower(translate(coalesce(NEW.unidad,''),'áéíóúÁÉÍÓÚ','aeiouAEIOU')),'[^a-z0-9]','','g');
 IF unidad_normal IN ('0','stk') OR unidad_normal LIKE '%stoc%' OR unidad_normal LIKE '%stok%' THEN
  rol:=et_privado.rbac_rol(et_privado.rbac_actor()->>'rol');
  IF rol NOT IN ('jefedealmacen','admin','administradordelsistema','superadmin') OR rol IS NULL THEN
   RAISE EXCEPTION 'Las peticiones de STOCK las hará el jefe de Almacén. Solicita tu pedido con él.' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION et_privado.validar_peticion_stock() FROM PUBLIC;
DROP TRIGGER IF EXISTS validar_peticion_stock ON public.peticiones;
CREATE TRIGGER validar_peticion_stock BEFORE INSERT OR UPDATE OF unidad ON public.peticiones
FOR EACH ROW EXECUTE FUNCTION et_privado.validar_peticion_stock();
COMMIT;
