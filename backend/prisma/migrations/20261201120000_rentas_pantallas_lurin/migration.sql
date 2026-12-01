-- Registro Tributario se divide en Personas, Predios y Declaraciones Juradas
-- (specs/rentas-pantallas-lurin-v1.md, M2). Sin cambios de schema.
-- Versión que NO rompe otras ramas sobre la misma base: crea "rentas.personas",
-- "rentas.predios" y "rentas.declaraciones" bajo "rentas" y les copia los accesos de
-- "rentas.registro-tributario", pero deja ese nivel en su lugar (main y las ramas que aún
-- lo usan siguen funcionando). Se borra en una migración de limpieza cuando todo esté en main.
-- Idempotente y seguro en cualquier orden respecto al seed: el sync de niveles refresca
-- después nombre y orden por código.

DO $$
DECLARE
  v_rentas integer;
  v_origen integer;
  v_nuevo integer;
  v_codigo text;
BEGIN
  SELECT id INTO v_rentas FROM niveles WHERE codigo = 'rentas';
  IF v_rentas IS NULL THEN
    RETURN; -- base sin niveles todavía: el seed los crea completos
  END IF;

  -- De dónde salen los accesos: el nivel viejo; si ya no existe (base donde se aplicó la
  -- versión anterior de esta migración, que lo renombraba), "rentas.personas".
  SELECT id INTO v_origen FROM niveles WHERE codigo = 'rentas.registro-tributario';
  IF v_origen IS NULL THEN
    SELECT id INTO v_origen FROM niveles WHERE codigo = 'rentas.personas';
  END IF;

  FOREACH v_codigo IN ARRAY ARRAY['rentas.personas', 'rentas.predios', 'rentas.declaraciones'] LOOP
    SELECT id INTO v_nuevo FROM niveles WHERE codigo = v_codigo;
    IF v_nuevo IS NULL THEN
      INSERT INTO niveles (codigo, tipo, nombre, "padreId", orden, "updatedAt")
      VALUES (
        v_codigo,
        'FUNCIONALIDAD',
        CASE v_codigo
          WHEN 'rentas.personas' THEN 'Personas'
          WHEN 'rentas.predios' THEN 'Predios'
          ELSE 'Declaraciones Juradas'
        END,
        v_rentas,
        CASE v_codigo
          WHEN 'rentas.personas' THEN 1
          WHEN 'rentas.predios' THEN 2
          ELSE 3
        END,
        now()
      )
      RETURNING id INTO v_nuevo;
    END IF;

    IF v_origen IS NOT NULL AND v_origen <> v_nuevo THEN
      INSERT INTO "rol_nivel" ("rolId", "nivelId", "updatedAt")
        SELECT "rolId", v_nuevo, now() FROM "rol_nivel" WHERE "nivelId" = v_origen
        ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
END $$;
