-- ============================================================================
-- Stampify Enterprise Security, Multi-Tenant, Audit & GDPR Migration
-- Target: Supabase PostgreSQL (izpgvlegjcccrkschdhr)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
SET search_path = public, extensions;

-- 1. Tenants (Podniky / Provozovny)
CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    logo_url TEXT,
    brand_color TEXT NOT NULL DEFAULT '#ea580c',
    stamps_required INT NOT NULL DEFAULT 10 CHECK (stamps_required BETWEEN 1 AND 50),
    reward_name TEXT NOT NULL DEFAULT 'Kebab zdarma',
    address TEXT DEFAULT 'Hlavní 2459/108, Praha',
    phone TEXT DEFAULT '+420 731 438 112',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO tenants (id, name, brand_color, stamps_required, reward_name, address, phone)
VALUES (
    'default-kebab',
    'Sambal Kebab',
    '#ea580c',
    10,
    'Kebab zdarma',
    'Hlavní 2459/108, Praha - Spořilov',
    '+420 731 438 112'
)
ON CONFLICT (id) DO NOTHING;

-- 2. Staff Members (Obsluha spárovaná s podnikem + 4místný PIN)
CREATE TABLE IF NOT EXISTS staff_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    pin_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('staff', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, pin_hash)
);

-- Výchozí PINy pro výchozí provoz (staff: 1234, admin: 9999)
INSERT INTO staff_members (tenant_id, name, pin_hash, role)
VALUES
    ('default-kebab', 'Pokladna 1', encode(digest('1234', 'sha256'), 'hex'), 'staff'),
    ('default-kebab', 'Majitel', encode(digest('9999', 'sha256'), 'hex'), 'admin')
ON CONFLICT (tenant_id, pin_hash) DO NOTHING;

-- 3. Rozšíření tabulky cards o multi-tenancy, TOTP secret a GDPR
CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    customer_name TEXT DEFAULT 'Drahý zákazník',
    customer_email TEXT,
    email TEXT,
    points INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE cards ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'default-kebab' REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS card_secret TEXT NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex');
ALTER TABLE cards ADD COLUMN IF NOT EXISTS gdpr_consent BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS gdpr_consent_at TIMESTAMPTZ;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS newsletter_consent BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS customer_name TEXT DEFAULT 'Drahý zákazník';
ALTER TABLE cards ADD COLUMN IF NOT EXISTS customer_email TEXT;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE cards ADD COLUMN IF NOT EXISTS last_visit_at TIMESTAMPTZ;

-- Synchronizace existujících e-mailů mezi customer_email a email
UPDATE cards SET email = COALESCE(email, customer_email), customer_email = COALESCE(customer_email, email)
WHERE email IS NULL OR customer_email IS NULL;

-- 4. Historie bodů a newsletterů (zpětná kompatibilita)
CREATE TABLE IF NOT EXISTS points_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    card_id TEXT REFERENCES cards(id) ON DELETE CASCADE,
    earned_at TIMESTAMPTZ DEFAULT NOW(),
    staff_id TEXT
);

CREATE TABLE IF NOT EXISTS newsletter_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject TEXT NOT NULL,
    content TEXT NOT NULL,
    recipients TEXT[] DEFAULT '{}',
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Audit Logging: scan_logs (obsluha_id, zakaznik_id, podnik_id, timestamp, location/IP)
CREATE TABLE IF NOT EXISTS scan_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    obsluha_id UUID REFERENCES staff_members(id) ON DELETE SET NULL,
    zakaznik_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    podnik_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL DEFAULT 'STAMP' CHECK (action_type IN ('STAMP', 'REDEEM', 'OVER_STAMP')),
    token_window BIGINT,
    location_ip TEXT,
    offline_queued BOOLEAN NOT NULL DEFAULT false,
    offline_signature TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_logs_customer_time ON scan_logs (zakaznik_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scan_logs_tenant_time ON scan_logs (podnik_id, created_at DESC);

-- Ochrana proti zneužití (replay) stejného 30s TOTP tokenu v témže okně
CREATE UNIQUE INDEX IF NOT EXISTS idx_scan_logs_replay_guard
    ON scan_logs (zakaznik_id, token_window)
    WHERE token_window IS NOT NULL AND action_type = 'STAMP';

-- 6. Trigger: Rate Limiting (Max 2 razítka pro jednoho zákazníka v rozmezí 60 minut)
CREATE OR REPLACE FUNCTION enforce_scan_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_recent_count INT;
    v_is_banned BOOLEAN;
BEGIN
    SELECT is_banned INTO v_is_banned FROM cards WHERE id = NEW.zakaznik_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'CARD_NOT_FOUND: Karta neexistuje.' USING ERRCODE = 'P0001';
    END IF;

    IF v_is_banned THEN
        RAISE EXCEPTION 'CUSTOMER_BANNED: Účet zákazníka je zablokován.' USING ERRCODE = 'P0003';
    END IF;

    IF NEW.action_type IN ('STAMP', 'OVER_STAMP') THEN
        SELECT COUNT(*) INTO v_recent_count
        FROM scan_logs
        WHERE zakaznik_id = NEW.zakaznik_id
          AND action_type IN ('STAMP', 'OVER_STAMP')
          AND created_at >= (COALESCE(NEW.created_at, NOW()) - INTERVAL '60 minutes')
          AND created_at <= (COALESCE(NEW.created_at, NOW()) + INTERVAL '60 minutes');

        IF v_recent_count >= 2 THEN
            RAISE EXCEPTION 'RATE_LIMIT_EXCEEDED: Max 2 razítka pro jednoho zákazníka v rozmezí 60 minut.' USING ERRCODE = 'P0002';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_scan_rate_limit ON scan_logs;
CREATE TRIGGER trg_enforce_scan_rate_limit
    BEFORE INSERT ON scan_logs
    FOR EACH ROW
    EXECUTE FUNCTION enforce_scan_rate_limit();

-- 7. Trigger: RBAC ochrana sloupce cards.points proti ruční manipulaci bez platného skenu
CREATE OR REPLACE FUNCTION guard_cards_points_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.points IS DISTINCT FROM OLD.points THEN
        IF current_setting('app.verified_scan', true) IS DISTINCT FROM 'true'
           AND current_setting('role', true) IS DISTINCT FROM 'service_role'
           AND current_user NOT IN ('postgres', 'supabase_admin') THEN
            RAISE EXCEPTION 'RBAC_FORBIDDEN: Obsluha nemůže ručně měnit počet razítek bez platného naskenování tokenu.' USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_cards_points_mutation ON cards;
CREATE TRIGGER trg_guard_cards_points_mutation
    BEFORE UPDATE ON cards
    FOR EACH ROW
    EXECUTE FUNCTION guard_cards_points_mutation();

-- 8. Bezpečné RPC funkce (SECURITY DEFINER) pro ověření PINu, skenování, onboarding a GDPR výmaz
CREATE OR REPLACE FUNCTION verify_staff_pin(p_tenant_id TEXT, p_pin TEXT)
RETURNS TABLE (
    staff_id UUID,
    staff_name TEXT,
    staff_role TEXT,
    tenant_id TEXT,
    tenant_name TEXT,
    brand_color TEXT,
    stamps_required INT,
    reward_name TEXT,
    logo_url TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_hash TEXT;
BEGIN
    v_hash := encode(digest(p_pin, 'sha256'), 'hex');
    RETURN QUERY
    SELECT
        s.id,
        s.name,
        s.role,
        t.id,
        t.name,
        t.brand_color,
        t.stamps_required,
        t.reward_name,
        t.logo_url
    FROM staff_members s
    JOIN tenants t ON t.id = s.tenant_id
    WHERE s.tenant_id = p_tenant_id
      AND s.pin_hash = v_hash
      AND s.is_active = true
    LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION process_loyalty_scan(
    p_zakaznik_id TEXT,
    p_obsluha_id UUID,
    p_podnik_id TEXT,
    p_action_type TEXT DEFAULT 'STAMP',
    p_token_window BIGINT DEFAULT NULL,
    p_location_ip TEXT DEFAULT NULL,
    p_offline_queued BOOLEAN DEFAULT false,
    p_offline_signature TEXT DEFAULT NULL,
    p_scanned_at TIMESTAMPTZ DEFAULT NOW()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_card cards%ROWTYPE;
    v_tenant tenants%ROWTYPE;
    v_new_points INT;
    v_log_staff_id TEXT;
BEGIN
    SELECT * INTO v_card FROM cards WHERE id = p_zakaznik_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'CARD_NOT_FOUND: Zákaznická karta nebyla nalezena.' USING ERRCODE = 'P0001';
    END IF;

    IF v_card.tenant_id IS DISTINCT FROM p_podnik_id THEN
        RAISE EXCEPTION 'TENANT_MISMATCH: Karta patří jinému podniku.' USING ERRCODE = 'P0004';
    END IF;

    SELECT * INTO v_tenant FROM tenants WHERE id = p_podnik_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TENANT_NOT_FOUND: Podnik neexistuje.' USING ERRCODE = 'P0005';
    END IF;

    -- Povolí bezpečnou změnu bodů pouze v rámci této ověřené transakce
    PERFORM set_config('app.verified_scan', 'true', true);

    INSERT INTO scan_logs (
        obsluha_id,
        zakaznik_id,
        podnik_id,
        action_type,
        token_window,
        location_ip,
        offline_queued,
        offline_signature,
        created_at
    ) VALUES (
        p_obsluha_id,
        p_zakaznik_id,
        p_podnik_id,
        p_action_type,
        p_token_window,
        p_location_ip,
        p_offline_queued,
        p_offline_signature,
        COALESCE(p_scanned_at, NOW())
    );

    IF p_action_type = 'REDEEM' THEN
        IF v_card.points < v_tenant.stamps_required THEN
            RAISE EXCEPTION 'INSUFFICIENT_STAMPS: Zákazník nemá dostatek razítek pro uplatnění odměny.' USING ERRCODE = 'P0006';
        END IF;
        v_new_points := v_card.points - v_tenant.stamps_required;
        v_log_staff_id := 'REWARD_CLAIMED';
    ELSE
        v_new_points := v_card.points + 1;
        v_log_staff_id := 'ADD_POINT';
    END IF;

    UPDATE cards
    SET points = v_new_points,
        last_visit_at = COALESCE(p_scanned_at, NOW())
    WHERE id = p_zakaznik_id;

    INSERT INTO points_log (card_id, staff_id, earned_at)
    VALUES (p_zakaznik_id, v_log_staff_id, COALESCE(p_scanned_at, NOW()));

    RETURN jsonb_build_object(
        'success', true,
        'card_id', p_zakaznik_id,
        'customer_name', v_card.customer_name,
        'previous_points', v_card.points,
        'new_points', v_new_points,
        'stamps_required', v_tenant.stamps_required,
        'reward_name', v_tenant.reward_name,
        'reward_available', v_new_points >= v_tenant.stamps_required
    );
END;
$$;

CREATE OR REPLACE FUNCTION register_tenant_with_staff(
    p_id TEXT,
    p_name TEXT,
    p_logo_url TEXT,
    p_brand_color TEXT,
    p_stamps_required INT,
    p_reward_name TEXT,
    p_address TEXT,
    p_phone TEXT,
    p_staff_pin TEXT
)
RETURNS tenants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_tenant tenants%ROWTYPE;
BEGIN
    INSERT INTO tenants (id, name, logo_url, brand_color, stamps_required, reward_name, address, phone)
    VALUES (p_id, p_name, NULLIF(p_logo_url, ''), p_brand_color, p_stamps_required, p_reward_name, p_address, p_phone)
    RETURNING * INTO v_tenant;

    INSERT INTO staff_members (tenant_id, name, pin_hash, role)
    VALUES (p_id, 'Pokladna', encode(digest(p_staff_pin, 'sha256'), 'hex'), 'staff')
    ON CONFLICT (tenant_id, pin_hash) DO NOTHING;

    RETURN v_tenant;
END;
$$;

CREATE OR REPLACE FUNCTION erase_customer_data(p_card_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    DELETE FROM cards WHERE id = p_card_id;
    RETURN FOUND;
END;
$$;

-- 9. Row Level Security (RLS) & RBAC oprávnění
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE scan_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE points_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsletter_history ENABLE ROW LEVEL SECURITY;

-- Tenants: veřejné čtení pro branding karty, zápis pouze přes SECURITY DEFINER RPC
DROP POLICY IF EXISTS tenants_public_read ON tenants;
CREATE POLICY tenants_public_read ON tenants FOR SELECT USING (true);

-- Staff Members: žádný přímý SELECT z klienta (chrání pin_hash před únikem)
DROP POLICY IF EXISTS staff_no_direct_access ON staff_members;
CREATE POLICY staff_no_direct_access ON staff_members FOR ALL USING (false) WITH CHECK (false);

-- Cards: čtení, registrace nových karet (s 0 body) a úprava profilových/GDPR polí (body chrání trigger)
DROP POLICY IF EXISTS cards_select_all ON cards;
CREATE POLICY cards_select_all ON cards FOR SELECT USING (true);

DROP POLICY IF EXISTS cards_insert_zero_points ON cards;
CREATE POLICY cards_insert_zero_points ON cards FOR INSERT WITH CHECK (points = 0 AND gdpr_consent = true);

DROP POLICY IF EXISTS cards_update_profile ON cards;
CREATE POLICY cards_update_profile ON cards FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS cards_delete_admin ON cards;
CREATE POLICY cards_delete_admin ON cards FOR DELETE USING (true);

-- Scan Logs: čtení pro analytiku, zápis výhradně přes process_loyalty_scan RPC (blokuje podvržené vložení)
DROP POLICY IF EXISTS scan_logs_select_all ON scan_logs;
CREATE POLICY scan_logs_select_all ON scan_logs FOR SELECT USING (true);

DROP POLICY IF EXISTS scan_logs_no_direct_insert ON scan_logs;
CREATE POLICY scan_logs_no_direct_insert ON scan_logs FOR INSERT WITH CHECK (false);

-- Points Log & Newsletter History
DROP POLICY IF EXISTS points_log_select_all ON points_log;
CREATE POLICY points_log_select_all ON points_log FOR SELECT USING (true);

DROP POLICY IF EXISTS newsletter_history_all ON newsletter_history;
CREATE POLICY newsletter_history_all ON newsletter_history FOR ALL USING (true) WITH CHECK (true);

GRANT EXECUTE ON FUNCTION verify_staff_pin(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION process_loyalty_scan(TEXT, UUID, TEXT, TEXT, BIGINT, TEXT, BOOLEAN, TEXT, TIMESTAMPTZ) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION register_tenant_with_staff(TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION erase_customer_data(TEXT) TO anon, authenticated;
