CREATE TABLE public.say_state (
  id text PRIMARY KEY,
  pending jsonb NOT NULL DEFAULT '[]'::jsonb,
  sent_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.say_ack (
  id text PRIMARY KEY,
  acked_at timestamptz NOT NULL DEFAULT now(),
  acked_by text
);
GRANT ALL ON public.say_state, public.say_ack TO service_role;
ALTER TABLE public.say_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.say_ack ENABLE ROW LEVEL SECURITY;