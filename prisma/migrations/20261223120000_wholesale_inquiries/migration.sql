ALTER TABLE "CallbackRequest" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'callback';
ALTER TABLE "CallbackRequest" ADD COLUMN "company" TEXT NOT NULL DEFAULT '';
ALTER TABLE "CallbackRequest" ADD COLUMN "subject" TEXT NOT NULL DEFAULT '';
ALTER TABLE "CallbackRequest" ADD COLUMN "comment" TEXT NOT NULL DEFAULT '';
