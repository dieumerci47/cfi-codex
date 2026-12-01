import { useMutation } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/** Signale un contenu à l'équipe de modération (RPC `report_content`). */
export function useReportContent() {
  return useMutation({
    mutationFn: async ({ type, id, reason, details }) => {
      const { data, error } = await supabase.rpc('report_content', {
        p_type: type,
        p_id: id,
        p_reason: reason,
        p_details: details || null,
      })
      if (error) throw error
      return data
    },
  })
}
