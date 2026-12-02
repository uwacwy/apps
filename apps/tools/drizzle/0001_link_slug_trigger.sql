-- Generates links.url_slug when an insert leaves it empty. The row's
-- identity id is scrambled with an odd multiplier modulo 2^40 (a
-- bijection, so slugs from different ids differ) and written in a
-- base-58 alphabet without look-alike characters (0/O, I/l). When the
-- result collides with a custom slug, the salt changes and it retries.
CREATE FUNCTION link_slug_encode(n bigint) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  alphabet constant text := '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  result text := '';
BEGIN
  WHILE n > 0 LOOP
    result := substr(alphabet, (n % 58)::int + 1, 1) || result;
    n := n / 58;
  END LOOP;
  RETURN lpad(result, 7, '1');
END;
$$;
--> statement-breakpoint
CREATE FUNCTION link_slug_generate() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  modulus constant bigint := 1099511627776; -- 2^40
  salt bigint := 0;
  candidate text;
  v bigint;
BEGIN
  IF NEW.url_slug IS NOT NULL AND NEW.url_slug <> '' THEN
    RETURN NEW;
  END IF;
  LOOP
    -- Multiply and xor-shift: both steps are invertible mod 2^40.
    v := ((NEW.id + salt * 7919) * 2654435761) % modulus;
    v := v # (v >> 19);
    v := (v * 40503) % modulus;
    v := v # (v >> 17);
    candidate := link_slug_encode(v);
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM links WHERE lower(url_slug) = lower(candidate)
    );
    salt := salt + 1;
  END LOOP;
  NEW.url_slug := candidate;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER links_generate_slug
BEFORE INSERT ON links
FOR EACH ROW EXECUTE FUNCTION link_slug_generate();
--> statement-breakpoint
CREATE FUNCTION links_touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER links_touch_updated_at
BEFORE UPDATE ON links
FOR EACH ROW EXECUTE FUNCTION links_touch_updated_at();