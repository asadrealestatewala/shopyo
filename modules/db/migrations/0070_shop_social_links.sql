ALTER TABLE "shops" ADD COLUMN "social_links" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
-- The links sellers already gave their live theme move to the shop, switched on, so they show in Settings and stay when the
-- shop changes theme. Only real links to that network; anything else stays in the theme, which keeps showing it as before.
UPDATE "shops" s
SET "social_links" = found."links"
FROM (
  SELECT t."shop_id", jsonb_object_agg(n."network", jsonb_build_object('url', trim(t."published"->'settings'->>(n."network" || '_url')), 'on', true)) AS "links"
  FROM "shop_themes" t
  JOIN (VALUES
    ('facebook', '^https?://([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me)/+[^/[:space:]]+[^[:space:]]*$'),
    ('instagram', '^https?://([a-z0-9-]+\.)*(instagram\.com|instagr\.am)/+[^/[:space:]]+[^[:space:]]*$'),
    ('tiktok', '^https?://([a-z0-9-]+\.)*tiktok\.com/+[^/[:space:]]+[^[:space:]]*$'),
    ('youtube', '^https?://([a-z0-9-]+\.)*(youtube\.com|youtu\.be)/+[^/[:space:]]+[^[:space:]]*$'),
    ('pinterest', '^https?://([a-z0-9-]+\.)*(pinterest\.(com|[a-z]{2}|com?\.[a-z]{2})|pin\.it)/+[^/[:space:]]+[^[:space:]]*$'),
    ('x', '^https?://([a-z0-9-]+\.)*(x|twitter)\.com/+[^/[:space:]]+[^[:space:]]*$')
  ) AS n("network", "pattern") ON trim(t."published"->'settings'->>(n."network" || '_url')) ~* n."pattern"
  WHERE t."role" = 'live'
  GROUP BY t."shop_id"
) found
WHERE found."shop_id" = s."id";
