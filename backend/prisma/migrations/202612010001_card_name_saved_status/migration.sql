ALTER TYPE "card_status" ADD VALUE IF NOT EXISTS 'saved';

ALTER TABLE "cards"
ADD COLUMN "card_name" VARCHAR(100) NOT NULL DEFAULT 'My Business Card';

UPDATE "cards"
SET "card_name" = CASE
  WHEN BTRIM("profile_name") <> '' THEN LEFT(BTRIM("profile_name"), 100)
  ELSE 'My Business Card'
END;
