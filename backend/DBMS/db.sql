-- Up Migration Script

-- Create Enums
CREATE TYPE distributor_status AS ENUM ('Active', 'Completed', 'Archived');

-- 1. Create Distributor Performance & Coverage Table
CREATE TABLE IF NOT EXISTS distributor_performance_coverage (
    id SERIAL PRIMARY KEY,
    territory_coverage VARCHAR(255) NOT NULL,
    monthly_off_take INTEGER NOT NULL DEFAULT 0 CHECK (monthly_off_take >= 0),
    returns INTEGER NOT NULL DEFAULT 0 CHECK (returns >= 0),
    outstanding_dues NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (outstanding_dues >= 0),
    new_outlet_additions INTEGER NOT NULL DEFAULT 0 CHECK (new_outlet_additions >= 0),
    status distributor_status NOT NULL DEFAULT 'Active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Create Audit Logs Table
CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    distributor_id INTEGER REFERENCES distributor_performance_coverage(id) ON DELETE CASCADE,
    action_taken TEXT NOT NULL,
    status distributor_status NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create Indexes for Optimized Search and Sorting Performance
CREATE INDEX idx_distributor_territory ON distributor_performance_coverage USING gin (to_tsvector('english', territory_coverage));
CREATE INDEX idx_distributor_status ON distributor_performance_coverage(status);
CREATE INDEX idx_distributor_created_at ON distributor_performance_coverage(created_at DESC);
CREATE INDEX idx_audit_logs_distributor_id ON audit_logs(distributor_id);

-- Automated Timestamp Update Trigger Function
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply Triggers
CREATE TRIGGER update_distributor_modtime
    BEFORE UPDATE ON distributor_performance_coverage
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_audit_modtime
    BEFORE UPDATE ON audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();