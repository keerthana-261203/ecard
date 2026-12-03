-- Convert existing per-saved-card category labels into per-user managed categories.
-- Notes, favorites, saved rows, and card links remain intact.
CREATE TABLE "saved_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "normalized_name" VARCHAR(60) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "saved_categories_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "saved_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "saved_categories" ("user_id", "name", "normalized_name")
SELECT sc."user_id", MIN(BTRIM(sc."personal_category")), LOWER(BTRIM(sc."personal_category"))
FROM "saved_connections" sc
WHERE sc."personal_category" IS NOT NULL AND BTRIM(sc."personal_category") <> ''
GROUP BY sc."user_id", LOWER(BTRIM(sc."personal_category"));

ALTER TABLE "saved_connections" ADD COLUMN "category_id" UUID;
UPDATE "saved_connections" sc
SET "category_id" = c."id"
FROM "saved_categories" c
WHERE c."user_id" = sc."user_id"
  AND c."normalized_name" = LOWER(BTRIM(sc."personal_category"))
  AND sc."personal_category" IS NOT NULL
  AND BTRIM(sc."personal_category") <> '';

ALTER TABLE "saved_connections"
  ADD CONSTRAINT "saved_connections_category_id_fkey"
  FOREIGN KEY ("category_id") REFERENCES "saved_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "saved_categories_user_id_normalized_name_key" ON "saved_categories"("user_id", "normalized_name");
CREATE INDEX "saved_categories_user_id_name_idx" ON "saved_categories"("user_id", "name");
CREATE INDEX "saved_connections_user_id_category_id_idx" ON "saved_connections"("user_id", "category_id");

-- Category deletion uses ON DELETE SET NULL: bookmarks, notes and favorites survive.
ALTER TABLE "saved_connections" DROP COLUMN "personal_category";
