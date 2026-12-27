-- Run this yourself in Neon SQL Editor. The website never creates tables.
-- The seed account is Admin / admin123. Change its password after first sign-in.

CREATE TABLE IF NOT EXISTS public.hvac_inquiries (
  request_id uuid PRIMARY KEY,
  organization text NOT NULL,
  contact_person text NOT NULL,
  facility_type text,
  unit_count integer,
  equipment_types text[] NOT NULL DEFAULT '{}',
  location text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  requirements text NOT NULL,
  plan text,
  service text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS admin_users_username_lower_idx ON public.admin_users (lower(username));

CREATE TABLE IF NOT EXISTS public.admin_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.admin_users(id) ON DELETE CASCADE,
  csrf_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_sessions_expires_idx ON public.admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS public.site_assets (
  id uuid PRIMARY KEY,
  mime_type text NOT NULL,
  data bytea NOT NULL,
  uploaded_by uuid REFERENCES public.admin_users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_content (
  page text NOT NULL,
  key text NOT NULL,
  type text NOT NULL CHECK (type IN ('text','attribute','image','block')),
  value text NOT NULL,
  updated_by uuid REFERENCES public.admin_users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(page,key)
);

CREATE TABLE IF NOT EXISTS public.admin_inquiry_state (
  request_id uuid PRIMARY KEY REFERENCES public.hvac_inquiries(request_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'new',
  note text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.admin_users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.admin_users (username,password_hash)
VALUES ('Admin','scrypt$1eaef60fa2b25f36985dadb64c242b1a$4c633ca40293b57281a3a8913b5cf1b30bf4edf4d5835682654e69cc0711edf64d52b5d50ba01d977a45933209cc6a53d55a4a1eccb3c5f94810452bdd416fd1')
ON CONFLICT (username) DO NOTHING;
