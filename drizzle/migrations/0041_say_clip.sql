CREATE TABLE public.say_clip (
  label text PRIMARY KEY,
  text text NOT NULL,
  fil text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('pending', 'done', 'error')),
  error text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
GRANT ALL ON public.say_clip TO service_role;
ALTER TABLE public.say_clip ENABLE ROW LEVEL SECURITY;