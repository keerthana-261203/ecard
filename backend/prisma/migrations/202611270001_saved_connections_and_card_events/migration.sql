-- Preserve existing saved rows while giving each personal bookmark its own identity.
-- Null card_id rows represent deleted cards; no copied business details are retained.
ALTER TABLE "saved_connections" DROP CONSTRAINT "saved_connections_pkey";
ALTER TABLE "saved_connections" ADD COLUMN "id" UUID;
UPDATE "saved_connections" SET "id" = gen_random_uuid();
ALTER TABLE "saved_connections" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "saved_connections" ALTER COLUMN "card_id" DROP NOT NULL;
ALTER TABLE "saved_connections" ADD COLUMN "note" VARCHAR(2000);
ALTER TABLE "saved_connections" ADD COLUMN "is_favorite" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "saved_connections" ADD COLUMN "personal_category" VARCHAR(60);
ALTER TABLE "saved_connections" ADD COLUMN "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "saved_connections" ADD CONSTRAINT "saved_connections_pkey" PRIMARY KEY ("id");
ALTER TABLE "saved_connections" ADD CONSTRAINT "saved_connections_user_id_card_id_key" UNIQUE ("user_id", "card_id");
ALTER TABLE "saved_connections" DROP CONSTRAINT "saved_connections_card_id_fkey";
ALTER TABLE "saved_connections" ADD CONSTRAINT "saved_connections_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "saved_connections_user_id_is_favorite_idx" ON "saved_connections"("user_id", "is_favorite");

CREATE TYPE "card_event_type" AS ENUM ('qr_scan', 'phone_click', 'whatsapp_click', 'email_click');
CREATE TABLE "card_events" (
    "id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "type" "card_event_type" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "card_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "card_events_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "card_events_card_id_type_created_at_idx" ON "card_events"("card_id", "type", "created_at");
CREATE INDEX "card_events_type_created_at_idx" ON "card_events"("type", "created_at");
