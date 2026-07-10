import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://sodffcolfqlppcpcocni.supabase.co'
const supabaseKey = 'sb_publishable_bThbPWVgHvpcSq4G-4BZ1g_DJ35-QAh'

export const supabase = createClient(supabaseUrl, supabaseKey)
