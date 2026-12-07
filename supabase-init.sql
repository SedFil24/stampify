-- Create the cards table
CREATE TABLE cards (
    id TEXT PRIMARY KEY,
    customer_name TEXT DEFAULT 'Drahý zákazník',
    customer_email TEXT UNIQUE,
    points INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Create the points_log table
CREATE TABLE points_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    card_id TEXT REFERENCES cards(id) ON DELETE CASCADE,
    earned_at TIMESTAMP DEFAULT NOW(),
    staff_id TEXT
);

-- Create the campaigns table
CREATE TABLE campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT,
    points_cost INT,
    active_until TIMESTAMP
);