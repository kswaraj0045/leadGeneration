CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS company_name_trgm_idx ON "Company" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS company_fts_idx ON "Company" USING GIN (
  to_tsvector('english', coalesce("name",'') || ' ' || coalesce("description",'') || ' ' || coalesce("hqCity",'') || ' ' || coalesce("hqCountry",''))
);
CREATE INDEX IF NOT EXISTS capability_name_trgm_idx ON "CompanyCapability" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS product_name_trgm_idx ON "CompanyProduct" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS service_name_trgm_idx ON "CompanyService" USING GIN ("name" gin_trgm_ops);
