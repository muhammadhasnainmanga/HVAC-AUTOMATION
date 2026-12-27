-- Run manually in the Neon SQL Editor.
CREATE TABLE IF NOT EXISTS public.admin_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, category text NOT NULL, image_path text,
  is_current_contract boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.admin_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text NOT NULL UNIQUE,
  title text NOT NULL, summary text NOT NULL DEFAULT '', items jsonb NOT NULL DEFAULT '[]'::jsonb,
  detail text NOT NULL DEFAULT '', price_label text,
  sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.admin_about (
  key text PRIMARY KEY, value text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.admin_company_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), label text NOT NULL, value text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS public.admin_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), image_path text NOT NULL, caption text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.admin_testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote text NOT NULL, author text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.admin_settings (
  key text PRIMARY KEY, value text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now()
);
