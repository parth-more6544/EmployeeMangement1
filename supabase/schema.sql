-- FLOWOPS Supabase PostgreSQL Schema & Row-Level Security (RLS)
-- Optional migration reference for deploying FLOWOPS on Supabase Auth + Postgres

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('manager', 'employee')) DEFAULT 'employee',
  name TEXT NOT NULL,
  job_title TEXT NOT NULL DEFAULT 'Team Member',
  department TEXT NOT NULL DEFAULT 'Operations',
  avatar_url TEXT DEFAULT '',
  weekly_capacity_hours NUMERIC NOT NULL DEFAULT 40,
  bio TEXT DEFAULT '',
  skills TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  location TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tasks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  assigned_to UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Blocked', 'Completed')),
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
  estimated_hours NUMERIC NOT NULL DEFAULT 4,
  actual_hours NUMERIC NOT NULL DEFAULT 0,
  due_date DATE NOT NULL,
  blocker_reason TEXT DEFAULT '',
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.work_updates (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_id BIGINT REFERENCES public.tasks(id) ON DELETE SET NULL,
  summary TEXT NOT NULL,
  hours_spent NUMERIC NOT NULL DEFAULT 0,
  mood_workload TEXT NOT NULL DEFAULT 'Manageable' CHECK (mood_workload IN ('Manageable', 'Busy', 'Heavy', 'Overloaded')),
  blockers TEXT DEFAULT '',
  manager_comment TEXT DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.workload_reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_id BIGINT REFERENCES public.tasks(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Acknowledged', 'Resolved')),
  manager_response TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workload_reports ENABLE ROW LEVEL SECURITY;

-- Helper function to check manager role
CREATE OR REPLACE FUNCTION public.is_manager()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'manager'
  );
$$ LANGUAGE sql SECURITY DEFINER;

CREATE POLICY "Users view own profile or managers view all" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_manager());

CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (id = auth.uid());

CREATE POLICY "Employees view own tasks, managers view all" ON public.tasks
  FOR SELECT USING (assigned_to = auth.uid() OR public.is_manager());

CREATE POLICY "Managers manage all tasks" ON public.tasks
  FOR ALL USING (public.is_manager());

CREATE POLICY "Employees update own task status" ON public.tasks
  FOR UPDATE USING (assigned_to = auth.uid());

CREATE POLICY "Employees view/insert own updates, managers view all" ON public.work_updates
  FOR SELECT USING (user_id = auth.uid() OR public.is_manager());

CREATE POLICY "Employees insert own updates" ON public.work_updates
  FOR INSERT WITH CHECK (user_id = auth.uid());
