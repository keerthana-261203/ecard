CREATE TYPE "card_status" AS ENUM ('draft', 'published');

CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(200) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "token_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "cards" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "slug" VARCHAR(60),
    "status" "card_status" NOT NULL DEFAULT 'draft',
    "template" VARCHAR(60) NOT NULL DEFAULT 'studio',
    "profile_name" VARCHAR(100) NOT NULL DEFAULT '',
    "profile_title" VARCHAR(120) NOT NULL DEFAULT '',
    "profile_company" VARCHAR(120) NOT NULL DEFAULT '',
    "profile_bio" VARCHAR(500) NOT NULL DEFAULT '',
    "profile_email" VARCHAR(200) NOT NULL DEFAULT '',
    "profile_phone" VARCHAR(50) NOT NULL DEFAULT '',
    "profile_website" VARCHAR(300) NOT NULL DEFAULT '',
    "profile_location" VARCHAR(120) NOT NULL DEFAULT '',
    "image_url" TEXT,
    "image_public_id" TEXT,
    "design_accent" CHAR(7) NOT NULL DEFAULT '#df6948',
    "design_background" CHAR(7) NOT NULL DEFAULT '#fffefa',
    "is_public" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "cards_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cards_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "cards_slug_key" ON "cards"("slug");
CREATE INDEX "cards_owner_id_updated_at_idx" ON "cards"("owner_id", "updated_at");
CREATE INDEX "cards_status_is_public_idx" ON "cards"("status", "is_public");

CREATE TABLE "card_links" (
    "id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "label" VARCHAR(40) NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "card_links_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "card_links_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "card_links_card_id_sort_order_key" ON "card_links"("card_id", "sort_order");

CREATE TABLE "saved_connections" (
    "user_id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "saved_connections_pkey" PRIMARY KEY ("user_id", "card_id"),
    CONSTRAINT "saved_connections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "saved_connections_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "saved_connections_card_id_idx" ON "saved_connections"("card_id");

CREATE TABLE "password_resets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "password_resets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "password_resets_token_hash_key" ON "password_resets"("token_hash");
CREATE INDEX "password_resets_user_id_expires_at_idx" ON "password_resets"("user_id", "expires_at");
