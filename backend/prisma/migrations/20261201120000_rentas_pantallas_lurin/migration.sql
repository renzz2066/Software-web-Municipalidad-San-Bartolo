-- Registro Tributario se divide en Personas, Predios y Declaraciones Juradas
-- (specs/rentas-pantallas-lurin-v1.md, M2). Sin cambios de schema.
-- 1) "rentas.registro-tributario" pasa a "rentas.personas" CONSERVANDO su id: los accesos
--    de "rol_nivel" siguen apuntando igual.
-- 2) Se crean "rentas.predios" y "rentas.declaraciones" bajo "rentas" (si no existen).
-- 3) Todo rol con acceso a Personas lo recibe también en los otros dos.
-- Idempotente y seguro en cualquier orden respecto al seed: el sync de niveles refresca
-- después nombre y orden por código.

DO $$
DECLARE
  v_viejo integer;
  v_personas integer;
  v_rentas integer;
  v_nuevo integer;
  v_codigo text;
BEGIN
  SELECT id INTO v_rentas FROM niveles WHERE codigo = 'rentas';
  IF v_rentas IS NULL THEN
    RETURN; -- base sin niveles todavía: el seed los crea completos
  END IF;

  SELECT id INTO v_viejo FROM niveles WHERE codigo = 'rentas.registro-tributario';
  SELECT id INTO v_personas FROM niveles WHERE codigo = 'rentas.personas';

  IF v_viejo IS NOT NULL AND v_personas IS NULL THEN
    -- Camino normal: mismo id, nuevo código.
    UPDATE niveles
       SET codigo = 'rentas.personas', nombre = 'Personas', "updatedAt" = now()
     WHERE id = v_viejo;
    v_personas := v_viejo;
  ELSIF v_viejo IS NOT NULL THEN
    -- Borde: el sync ya creó "rentas.personas". Re-apunta los accesos y borra la fila vieja.
    INSERT INTO "rol_nivel" ("rolId", "nivelId", "updatedAt")
      SELECT "rolId", v_personas, now() FROM "rol_nivel" WHERE "nivelId" = v_viejo
      ON CONFLICT DO NOTHING;
    DELETE FROM "rol_nivel" WHERE "nivelId" = v_viejo;
    DELETE FROM niveles WHERE id = v_viejo;
  END IF;

  IF v_personas IS NULL THEN
    RETURN; -- nunca existió el nivel viejo: nada que copiar
  END IF;

  FOREACH v_codigo IN ARRAY ARRAY['rentas.predios', 'rentas.declaraciones'] LOOP
    SELECT id INTO v_nuevo FROM niveles WHERE codigo = v_codigo;
    IF v_nuevo IS NULL THEN
      INSERT INTO niveles (codigo, tipo, nombre, "padreId", orden, "updatedAt")
      VALUES (
        v_codigo,
        'FUNCIONALIDAD',
        CASE v_codigo WHEN 'rentas.predios' THEN 'Predios' ELSE 'Declaraciones Juradas' END,
        v_rentas,
        CASE v_codigo WHEN 'rentas.predios' THEN 2 ELSE 3 END,
        now()
      )
      RETURNING id INTO v_nuevo;
    END IF;

    INSERT INTO "rol_nivel" ("rolId", "nivelId", "updatedAt")
      SELECT "rolId", v_nuevo, now() FROM "rol_nivel" WHERE "nivelId" = v_personas
      ON CONFLICT DO NOTHING;
  END LOOP;
END $$;
