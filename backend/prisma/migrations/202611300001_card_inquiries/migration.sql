ALTER TABLE "cards" ADD COLUMN "inquiries_enabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "card_inquiries" (
    "id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(50) NOT NULL,
    "email" VARCHAR(200) NOT NULL,
    "message" VARCHAR(2000) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "card_inquiries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "card_inquiries_card_id_created_at_idx" ON "card_inquiries"("card_id", "created_at");

ALTER TABLE "card_inquiries" ADD CONSTRAINT "card_inquiries_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
