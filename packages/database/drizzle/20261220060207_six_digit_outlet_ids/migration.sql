CREATE FUNCTION app_private.require_six_digit_outlet_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.outlet_code !~ '^[1-9][0-9]{5}$' THEN
    RAISE EXCEPTION 'New outlets require a six-digit Outlet ID.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER outlets_require_six_digit_id
BEFORE INSERT ON public.outlets
FOR EACH ROW EXECUTE FUNCTION app_private.require_six_digit_outlet_id();
