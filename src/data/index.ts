import { supabaseConfigured } from '../lib/supabase'
import type { Backend } from './backend'
import { createDemoBackend } from './demoBackend'
import { createSupabaseBackend } from './supabaseBackend'

export function createBackend(): Backend {
  return supabaseConfigured ? createSupabaseBackend() : createDemoBackend()
}
