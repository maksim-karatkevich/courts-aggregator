CREATE TABLE "hidden_club" (
	"user_id" text NOT NULL,
	"platform" text NOT NULL,
	"club_id" text NOT NULL,
	"club_name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "hidden_club_user_id_platform_club_id_pk" PRIMARY KEY("user_id","platform","club_id")
);
--> statement-breakpoint
ALTER TABLE "hidden_club" ADD CONSTRAINT "hidden_club_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;